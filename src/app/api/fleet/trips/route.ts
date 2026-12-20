import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { startFleetTripSchema } from "@/lib/fleet-validators";
import {
  assertVehicleBookable,
  generateNextFleetCode,
} from "@/lib/fleet";
import {
  deleteStoredImage,
  getUploadRootDir,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const zoneId = searchParams.get("zoneId");
    const vehicleId = searchParams.get("vehicleId");
    const mine = searchParams.get("mine") === "true";
    const gateQueue = searchParams.get("gateQueue") === "true";
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const where: Prisma.FleetTripWhereInput = {};

    if (mine || session.role === "STAFF") {
      where.driverId = session.userId;
    } else if (session.role === "ADMIN" && session.zoneId) {
      where.zoneId = session.zoneId;
    } else if (zoneId && zoneId !== "ALL") {
      where.zoneId = zoneId;
    }

    if (vehicleId) where.vehicleId = vehicleId;

    if (gateQueue) {
      where.status = { in: ["READY_FOR_GATE", "IN_USE", "RETURNED_TO_GATE"] };
    } else if (
      status &&
      [
        "READY_FOR_GATE",
        "IN_USE",
        "RETURNED_TO_GATE",
        "COMPLETED",
        "CANCELLED",
      ].includes(status)
    ) {
      where.status = status as Prisma.EnumFleetTripStatusFilter["equals"];
    }

    if (dateFrom || dateTo) {
      where.staffCheckoutAt = {};
      if (dateFrom) {
        where.staffCheckoutAt.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      }
      if (dateTo) {
        where.staffCheckoutAt.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
      }
    }

    const items = await prisma.fleetTrip.findMany({
      where,
      orderBy: { staffCheckoutAt: "desc" },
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
        driver: {
          select: { id: true, fullName: true, department: true, username: true },
        },
        guardOut: { select: { id: true, fullName: true } },
        guardIn: { select: { id: true, fullName: true } },
        booking: {
          select: { id: true, bookingCode: true, startTime: true, endTime: true },
        },
        photos: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            stage: true,
            angle: true,
            caption: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("[api/fleet/trips GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการใช้รถบริษัทได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const body = await request.json();
    const parsed = startFleetTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลเบิกรถไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const vehicle = await prisma.companyVehicle.findUnique({
      where: { id: data.vehicleId },
    });
    if (!vehicle) {
      return NextResponse.json({ error: "ไม่พบรถบริษัทที่เลือก" }, { status: 404 });
    }

    // Block if vehicle is in MAINTENANCE or RETIRED
    const bookable = assertVehicleBookable(vehicle);
    if (!bookable.ok) {
      return NextResponse.json({ error: bookable.reason }, { status: 409 });
    }

    // Block if vehicle already has an active trip
    const activeTrip = await prisma.fleetTrip.findFirst({
      where: {
        vehicleId: vehicle.id,
        status: { in: ["READY_FOR_GATE", "IN_USE", "RETURNED_TO_GATE"] },
      },
      include: { driver: { select: { fullName: true } } },
    });
    if (activeTrip) {
      return NextResponse.json(
        {
          error: `รถ ${vehicle.licensePlate} ถูกเบิกใช้งานอยู่โดย ${activeTrip.driver.fullName} (${activeTrip.tripCode})`,
        },
        { status: 409 },
      );
    }

    if (data.startMileage < vehicle.currentMileage) {
      return NextResponse.json(
        {
          error: `เลขไมล์ขาออก (${data.startMileage.toLocaleString()}) ต้องไม่น้อยกว่าเลขไมล์ล่าสุดของรถ (${vehicle.currentMileage.toLocaleString()} กม.)`,
        },
        { status: 400 },
      );
    }

    // Validate booking if provided
    if (data.bookingId) {
      const booking = await prisma.fleetBooking.findUnique({
        where: { id: data.bookingId },
      });
      if (!booking || booking.vehicleId !== vehicle.id) {
        return NextResponse.json(
          { error: "ไม่พบรายการจองรถที่ตรงกัน" },
          { status: 404 },
        );
      }
      if (booking.status !== "APPROVED") {
        return NextResponse.json(
          { error: "รายการจองนี้ยังไม่ได้รับการอนุมัติจาก Admin" },
          { status: 409 },
        );
      }
      if (session.role === "STAFF" && booking.requesterId !== session.userId) {
        return NextResponse.json(
          { error: "คุณสามารถเบิกรถจากคำขอจองของตัวเองเท่านั้น" },
          { status: 403 },
        );
      }
    }

    // Save pre-trip 360° photos to private UPLOAD_DIR/fleet/
    const photoRecords: Array<{
      stage: "PRE_TRIP";
      angle:
        | "FRONT"
        | "BACK"
        | "LEFT"
        | "RIGHT"
        | "ODOMETER"
        | "DAMAGE"
        | "RECEIPT";
      storagePath: string;
      mimeType: string;
      sizeBytes: number;
      caption: string | null;
    }> = [];

    for (const p of data.photos) {
      const parsedImg = parseImageDataUrl(p.dataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        getUploadRootDir(),
        "fleet",
      );
      savedPaths.push(saved.storagePath);
      photoRecords.push({
        stage: "PRE_TRIP",
        angle: p.angle,
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption: p.caption || null,
      });
    }

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const tripCode = await generateNextFleetCode(tx, "TRP", now);
      const trip = await tx.fleetTrip.create({
        data: {
          tripCode,
          vehicleId: vehicle.id,
          zoneId: vehicle.zoneId,
          bookingId: data.bookingId || null,
          driverId: session.userId,
          purpose: data.purpose,
          destination: data.destination,
          status: "READY_FOR_GATE",
          startMileage: data.startMileage,
          fuelLevelOut: data.fuelLevelOut,
          damageNotesOut: data.damageNotesOut || null,
          staffCheckoutAt: now,
          photos:
            photoRecords.length > 0 ? { create: photoRecords } : undefined,
        },
        include: {
          vehicle: { select: { licensePlate: true, province: true, brandModel: true } },
          driver: { select: { fullName: true } },
          photos: { select: { id: true, stage: true, angle: true } },
        },
      });

      await tx.companyVehicle.update({
        where: { id: vehicle.id },
        data: {
          status: "IN_USE",
          currentMileage: data.startMileage,
        },
      });

      if (data.bookingId) {
        await tx.fleetBooking.update({
          where: { id: data.bookingId },
          data: { status: "IN_PROGRESS" },
        });
      }

      return trip;
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/fleet/trips POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเบิกรถได้" },
      { status: 500 },
    );
  }
}
