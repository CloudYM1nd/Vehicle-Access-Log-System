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
  if (trip.status !== "READY_FOR_GATE") {
    return NextResponse.json(
      { error: "รายการนี้ไม่ได้อยู่ในสถานะรอปล่อยรถออกป้อม" },
      { status: 409 },
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.fleetTrip.update({
      where: { id },
      data: {
        status: "IN_USE",
        gateOutTime: now,
        guardOutId: session.userId,
      },
      include: {
        vehicle: { select: { licensePlate: true, province: true } },
        driver: { select: { fullName: true } },
        guardOut: { select: { fullName: true } },
      },
    });
    await tx.companyVehicle.update({
      where: { id: trip.vehicleId },
      data: { status: "IN_USE" },
    });
    return t;
  });

  return NextResponse.json({ item: updated });
}
