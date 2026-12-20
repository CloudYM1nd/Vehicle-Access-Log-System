import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { returnFleetTripSchema } from "@/lib/fleet-validators";
import { canManageZone, validateTripReturnMileage } from "@/lib/fleet";
import {
  deleteStoredImage,
  getUploadRootDir,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = returnFleetTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลคืนรถไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const trip = await prisma.fleetTrip.findUnique({
      where: { id },
      include: { vehicle: true },
    });
    if (!trip) {
      return NextResponse.json({ error: "ไม่พบรายการทริปรถบริษัท" }, { status: 404 });
    }

    const isDriver = trip.driverId === session.userId;
    const isZoneAdmin = canManageZone(session, trip.zoneId);
    if (!isDriver && !isZoneAdmin) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ปิดงานคืนรถของทริปนี้" },
        { status: 403 },
      );
    }

    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return NextResponse.json(
        { error: "ทริปนี้ถูกปิดงานไปแล้ว" },
        { status: 409 },
      );
    }

    const mileageCheck = validateTripReturnMileage(
      trip.startMileage,
      parsed.data.endMileage,
    );
    if (!mileageCheck.ok) {
      return NextResponse.json({ error: mileageCheck.error }, { status: 400 });
    }

    const photoRecords: Array<{
      stage: "POST_TRIP";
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

    for (const p of parsed.data.photos) {
      const parsedImg = parseImageDataUrl(p.dataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        getUploadRootDir(),
        "fleet",
      );
      savedPaths.push(saved.storagePath);
      photoRecords.push({
        stage: "POST_TRIP",
        angle: p.angle,
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption: p.caption || null,
      });
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const t = await tx.fleetTrip.update({
        where: { id },
        data: {
          status: "COMPLETED",
          endMileage: parsed.data.endMileage,
          distanceKm: mileageCheck.distanceKm,
          fuelLevelIn: parsed.data.fuelLevelIn,
          fuelCost: parsed.data.fuelCost ?? 0,
          tollCost: parsed.data.tollCost ?? 0,
          otherCost: parsed.data.otherCost ?? 0,
          damageNotesIn: parsed.data.damageNotesIn || null,
          staffReturnAt: now,
          gateInTime: trip.gateInTime ?? now,
          photos:
            photoRecords.length > 0 ? { create: photoRecords } : undefined,
        },
        include: {
          vehicle: { select: { licensePlate: true, province: true } },
          photos: { select: { id: true, stage: true, angle: true } },
        },
      });

      // Only release vehicle back to AVAILABLE if it was not sent to MAINTENANCE mid-trip
      const nextVehicleStatus =
        trip.vehicle.status === "MAINTENANCE" ? "MAINTENANCE" : "AVAILABLE";
      await tx.companyVehicle.update({
        where: { id: trip.vehicleId },
        data: {
          status: nextVehicleStatus,
          currentMileage: Math.max(
            trip.vehicle.currentMileage,
            parsed.data.endMileage,
          ),
        },
      });

      if (trip.bookingId) {
        await tx.fleetBooking.update({
          where: { id: trip.bookingId },
          data: { status: "COMPLETED" },
        });
      }

      return t;
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/fleet/trips/[id]/return POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกคืนรถได้" },
      { status: 500 },
    );
  }
}
