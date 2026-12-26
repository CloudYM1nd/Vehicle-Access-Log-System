import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { checkOutSchema } from "@/lib/validators";
import { getAppSettings } from "@/lib/settings";
import { calculateParkingFee } from "@/lib/parking";
import { generateNextVmsCode } from "@/lib/vms";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const rawBody = await request.text();
    const parsedBody = rawBody ? JSON.parse(rawBody) : {};
    const parsed = checkOutSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลขาออกไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.vehicleLog.findUnique({
      where: { id },
      include: {
        registeredVehicle: { select: { category: true } },
        visitorPass: {
          include: { appliedStampPolicy: true },
        },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }
    if (existing.status === "EXITED") {
      return NextResponse.json(
        { error: "รถคันนี้ถูกบันทึกออกไปแล้ว" },
        { status: 409 },
      );
    }

    const [settings, rateRule] = await Promise.all([
      getAppSettings(),
      prisma.parkingRateRule.findUnique({
        where: { vehicleType: existing.vehicleType },
      }),
    ]);

    const exitTime = new Date();
    const calc = calculateParkingFee({
      entryTime: existing.entryTime,
      exitTime,
      rule: rateRule,
      stampPolicy: existing.visitorPass?.appliedStampPolicy ?? null,
      registeredVehicleCategory: existing.registeredVehicle?.category ?? null,
      parkingEnabled: settings.parkingEnabled,
    });

    const isFree = calc.netAmountThb <= 0;
    const paymentMethod = isFree
      ? "FREE_WAIVED"
      : parsed.data.paymentMethod || "CASH";
    const paymentStatus = isFree || paymentMethod === "FREE_WAIVED" ? "WAIVED" : "PAID";

    const mergedNotes = parsed.data.notes
      ? existing.notes
        ? `${existing.notes} | ขาออก: ${parsed.data.notes}`
        : parsed.data.notes
      : existing.notes;

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.vehicleLog.update({
        where: { id },
        data: {
          status: "EXITED",
          exitTime,
          durationMinutes: calc.durationMinutes,
          guardOutId: session.userId,
          notes: mergedNotes,
        },
        include: {
          guardIn: { select: { id: true, fullName: true } },
          guardOut: { select: { id: true, fullName: true } },
          visitorPass: {
            select: { id: true, passCode: true, appliedStampPolicy: true },
          },
        },
      });

      if (existing.visitorPassId) {
        await tx.visitorPass.update({
          where: { id: existing.visitorPassId },
          data: {
            status: "CHECKED_OUT",
            checkOutAt: exitTime,
            checkedOutById: session.userId,
          },
        });
      }

      const receiptCode = await generateNextVmsCode(tx, "PKG", exitTime);
      const parkingPayment = await tx.parkingPayment.create({
        data: {
          receiptCode,
          vehicleLogId: existing.id,
          durationMinutes: calc.durationMinutes,
          freeMinutesApplied: calc.freeMinutesApplied,
          billableMinutes: calc.billableMinutes,
          grossAmountThb: calc.grossAmountThb,
          discountThb: calc.discountThb,
          netAmountThb: paymentMethod === "FREE_WAIVED" ? 0 : calc.netAmountThb,
          method: paymentMethod,
          status: paymentStatus,
          collectedById: session.userId,
          promptPayRef: parsed.data.promptPayRef?.trim() || null,
          paidAt: exitTime,
          notes: calc.waivedReason || parsed.data.notes?.trim() || null,
        },
      });

      return { updated, parkingPayment };
    });

    if (result.parkingPayment.netAmountThb > 0) {
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "PARKING_PAYMENT",
        targetId: result.parkingPayment.receiptCode,
        details: `รับชำระค่าจอด ${existing.licensePlate} (${existing.logCode}) ยอด ${result.parkingPayment.netAmountThb} บาท (${result.parkingPayment.method})`,
      });
    }

    return NextResponse.json({
      item: result.updated,
      parkingPayment: result.parkingPayment,
      calculation: calc,
    });
  } catch (err) {
    console.error("[api/logs/checkout POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกรถขาออกได้" },
      { status: 500 },
    );
  }
}
