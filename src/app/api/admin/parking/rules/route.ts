import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { parkingRateRuleUpdateSchema } from "@/lib/parking";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const items = await prisma.parkingRateRule.findMany({
    orderBy: { vehicleType: "asc" },
  });
  return NextResponse.json({ items });
}

export async function PUT(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = parkingRateRuleUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลอัตราค่าจอดรถไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const saved = await prisma.parkingRateRule.upsert({
      where: { vehicleType: d.vehicleType },
      update: {
        name: d.name,
        gracePeriodMin: d.gracePeriodMin,
        hourlyRateThb: d.hourlyRateThb,
        roundUpAfterMin: d.roundUpAfterMin,
        dailyMaxThb: d.dailyMaxThb ?? null,
        overnightFeeThb: d.overnightFeeThb,
        isActive: d.isActive,
      },
      create: {
        vehicleType: d.vehicleType,
        name: d.name,
        gracePeriodMin: d.gracePeriodMin,
        hourlyRateThb: d.hourlyRateThb,
        roundUpAfterMin: d.roundUpAfterMin,
        dailyMaxThb: d.dailyMaxThb ?? null,
        overnightFeeThb: d.overnightFeeThb,
        isActive: d.isActive,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_PARKING_RULE",
      targetId: saved.vehicleType,
      details: `อัปเดตอัตราค่าจอด ${saved.name}: ฟรี ${saved.gracePeriodMin} นาที, ${saved.hourlyRateThb} บาท/ชม., ค้างคืน ${saved.overnightFeeThb} บาท`,
    });

    return NextResponse.json({ item: saved });
  } catch (err) {
    console.error("[api/admin/parking/rules PUT] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกอัตราค่าจอดรถได้" },
      { status: 500 },
    );
  }
}
