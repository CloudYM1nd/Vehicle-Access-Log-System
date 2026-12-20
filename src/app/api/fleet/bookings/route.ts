import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createBookingSchema } from "@/lib/fleet-validators";
import {
  assertVehicleBookable,
  generateNextFleetCode,
  hasTimeRangeOverlap,
} from "@/lib/fleet";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const zoneId = searchParams.get("zoneId");
    const vehicleId = searchParams.get("vehicleId");
    const status = searchParams.get("status");
    const mine = searchParams.get("mine") === "true";
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const where: Prisma.FleetBookingWhereInput = {};

    if (mine) {
      where.requesterId = session.userId;
    } else if (session.role === "ADMIN" && session.zoneId) {
      where.zoneId = session.zoneId;
    } else if (zoneId && zoneId !== "ALL") {
      where.zoneId = zoneId;
    }

    if (vehicleId) where.vehicleId = vehicleId;
    if (
      status &&
      [
        "PENDING",
        "APPROVED",
        "REJECTED",
        "CANCELLED",
        "IN_PROGRESS",
        "COMPLETED",
      ].includes(status)
    ) {
      where.status = status as Prisma.EnumFleetBookingStatusFilter["equals"];
    }

    if (dateFrom || dateTo) {
      where.startTime = {};
      if (dateFrom) where.startTime.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      if (dateTo) where.startTime.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
    }

    const items = await prisma.fleetBooking.findMany({
      where,
      orderBy: [{ startTime: "desc" }],
      take: 150,
      include: {
        vehicle: {
          select: {
            id: true,
            licensePlate: true,
            province: true,
            brandModel: true,
            color: true,
            status: true,
            currentMileage: true,
          },
        },
        zone: { select: { id: true, name: true, code: true } },
        requester: {
          select: { id: true, fullName: true, department: true, username: true },
        },
        approver: { select: { id: true, fullName: true } },
        trip: { select: { id: true, tripCode: true, status: true } },
      },
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("[api/fleet/bookings GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการจองรถได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลการจองไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const startTime = new Date(parsed.data.startTime);
    const endTime = new Date(parsed.data.endTime);
    if (
      Number.isNaN(startTime.getTime()) ||
      Number.isNaN(endTime.getTime()) ||
      endTime <= startTime
    ) {
      return NextResponse.json(
        { error: "เวลาคืนรถต้องมากกว่าเวลาเริ่มใช้รถ" },
        { status: 400 },
      );
    }

    const vehicle = await prisma.companyVehicle.findUnique({
      where: { id: parsed.data.vehicleId },
    });
    if (!vehicle) {
      return NextResponse.json({ error: "ไม่พบรถบริษัทที่เลือก" }, { status: 404 });
    }

    // Enforce Maintenance Lock!
    const bookable = assertVehicleBookable(vehicle);
    if (!bookable.ok) {
      return NextResponse.json({ error: bookable.reason }, { status: 409 });
    }

    // Prevent overlapping APPROVED or IN_PROGRESS bookings
    const existingActive = await prisma.fleetBooking.findMany({
      where: {
        vehicleId: vehicle.id,
        status: { in: ["APPROVED", "IN_PROGRESS"] },
        endTime: { gt: startTime },
        startTime: { lt: endTime },
      },
      select: { startTime: true, endTime: true, bookingCode: true },
    });

    if (hasTimeRangeOverlap(startTime, endTime, existingActive)) {
      return NextResponse.json(
        {
          error: `ช่วงเวลาที่เลือกทับซ้อนกับคิวจองที่อนุมัติแล้ว (${existingActive[0]?.bookingCode}) กรุณาเลือกเวลาอื่นหรือรถคันอื่น`,
        },
        { status: 409 },
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const bookingCode = await generateNextFleetCode(tx, "BK");
      return tx.fleetBooking.create({
        data: {
          bookingCode,
          vehicleId: vehicle.id,
          zoneId: vehicle.zoneId,
          requesterId: session.userId,
          purpose: parsed.data.purpose,
          destination: parsed.data.destination,
          startTime,
          endTime,
          notes: parsed.data.notes || null,
          status: "PENDING",
        },
        include: {
          vehicle: { select: { licensePlate: true, province: true, brandModel: true } },
          zone: { select: { name: true } },
        },
      });
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/fleet/bookings POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างคำขอจองรถได้" },
      { status: 500 },
    );
  }
}
