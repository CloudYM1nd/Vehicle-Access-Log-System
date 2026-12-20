import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "GUARD"]);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const trip = await prisma.fleetTrip.findUnique({ where: { id } });
  if (!trip) {
    return NextResponse.json({ error: "ไม่พบรายการทริปรถบริษัท" }, { status: 404 });
  }
  if (!["READY_FOR_GATE", "IN_USE"].includes(trip.status)) {
    return NextResponse.json(
      { error: "รถคันนี้ถูกรับเข้าป้อมหรือคืนรถไปแล้ว" },
      { status: 409 },
    );
  }

  const now = new Date();
  const updated = await prisma.fleetTrip.update({
    where: { id },
    data: {
      status: "RETURNED_TO_GATE",
      gateOutTime: trip.gateOutTime ?? trip.staffCheckoutAt,
      gateInTime: now,
      guardInId: session.userId,
    },
    include: {
      vehicle: { select: { licensePlate: true, province: true } },
      driver: { select: { fullName: true } },
      guardIn: { select: { fullName: true } },
    },
  });

  return NextResponse.json({ item: updated });
}
