import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { reviewBookingSchema } from "@/lib/fleet-validators";
import {
  assertVehicleBookable,
  canManageZone,
  hasTimeRangeOverlap,
} from "@/lib/fleet";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = reviewBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลการอนุมัติไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const booking = await prisma.fleetBooking.findUnique({
      where: { id },
      include: { vehicle: true },
    });
    if (!booking) {
      return NextResponse.json({ error: "ไม่พบคำขอจองรถ" }, { status: 404 });
    }
    if (!canManageZone(session, booking.zoneId)) {
      return NextResponse.json(
        { error: "คุณสามารถอนุมัติคำขอได้เฉพาะรถในโซนของตัวเองเท่านั้น" },
        { status: 403 },
      );
    }
    if (booking.status !== "PENDING") {
      return NextResponse.json(
        { error: "คำขอนี้ถูกดำเนินการไปแล้ว" },
        { status: 409 },
      );
    }

    if (parsed.data.decision === "APPROVED") {
      const bookable = assertVehicleBookable(booking.vehicle);
      if (!bookable.ok) {
        return NextResponse.json({ error: bookable.reason }, { status: 409 });
      }

      const conflicting = await prisma.fleetBooking.findMany({
        where: {
          id: { not: booking.id },
          vehicleId: booking.vehicleId,
          status: { in: ["APPROVED", "IN_PROGRESS"] },
          endTime: { gt: booking.startTime },
          startTime: { lt: booking.endTime },
        },
        select: { startTime: true, endTime: true, bookingCode: true },
      });

      if (hasTimeRangeOverlap(booking.startTime, booking.endTime, conflicting)) {
        return NextResponse.json(
          {
            error: `ไม่สามารถอนุมัติได้ เนื่องจากเวลาชนกับคิว ${conflicting[0]?.bookingCode}`,
          },
          { status: 409 },
        );
      }
    }

    const updated = await prisma.fleetBooking.update({
      where: { id },
      data: {
        status: parsed.data.decision,
        approverId: session.userId,
        approvedAt: new Date(),
        rejectReason:
          parsed.data.decision === "REJECTED"
            ? parsed.data.rejectReason || "ไม่อนุมัติโดยผู้ดูแลโซน"
            : null,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action:
        parsed.data.decision === "APPROVED"
          ? "APPROVE_FLEET_BOOKING"
          : "REJECT_FLEET_BOOKING",
      targetId: updated.bookingCode,
      details: `${parsed.data.decision === "APPROVED" ? "อนุมัติ" : "ไม่อนุมัติ"}คำขอจอง ${updated.bookingCode} (${booking.vehicle.licensePlate})`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/fleet/bookings/[id]/review POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกการอนุมัติได้" },
      { status: 500 },
    );
  }
}
