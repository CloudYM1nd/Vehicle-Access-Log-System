import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { canManageZone } from "@/lib/fleet";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const booking = await prisma.fleetBooking.findUnique({ where: { id } });
  if (!booking) {
    return NextResponse.json({ error: "ไม่พบคำขอจองรถ" }, { status: 404 });
  }

  const isOwner = booking.requesterId === session.userId;
  const isZoneAdmin = canManageZone(session, booking.zoneId);
  if (!isOwner && !isZoneAdmin) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์ยกเลิกคำขอจองนี้" },
      { status: 403 },
    );
  }

  if (!["PENDING", "APPROVED"].includes(booking.status)) {
    return NextResponse.json(
      { error: "ไม่สามารถยกเลิกคำขอที่กำลังใช้งานหรือเสร็จสิ้นแล้วได้" },
      { status: 409 },
    );
  }

  const updated = await prisma.fleetBooking.update({
    where: { id },
    data: { status: "CANCELLED" },
  });

  return NextResponse.json({ item: updated });
}
