import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createIncidentSchema } from "@/lib/fleet-validators";
import { generateNextFleetCode } from "@/lib/fleet";
import {
  deleteStoredImage,
  getUploadRootDir,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
import { canManageZone } from "@/lib/fleet";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const zoneId = searchParams.get("zoneId");

  const where: Prisma.FleetIncidentWhereInput = {};
  if (session.role === "STAFF") {
    where.reporterId = session.userId;
  } else if (session.zoneId) {
    where.zoneId = session.zoneId;
  } else if (zoneId && zoneId !== "ALL") {
    where.zoneId = zoneId;
  }

  if (
    status &&
    ["REPORTED", "REVIEWING", "SENT_TO_MAINTENANCE", "RESOLVED"].includes(status)
  ) {
    where.status = status as Prisma.EnumIncidentStatusFilter["equals"];
  }

  const items = await prisma.fleetIncident.findMany({
    where,
    orderBy: { occurredAt: "desc" },
    take: 100,
    include: {
      vehicle: {
        select: {
          id: true,
          licensePlate: true,
          province: true,
          brandModel: true,
          status: true,
          currentMileage: true,
        },
      },
      zone: { select: { id: true, name: true } },
      reporter: { select: { id: true, fullName: true, department: true } },
      trip: { select: { id: true, tripCode: true } },
      maintenance: { select: { id: true, maintenanceCode: true, status: true } },
      photos: { select: { id: true, angle: true, caption: true } },
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "STAFF"]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const body = await request.json();
    const parsed = createIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลแจ้งอุบัติเหตุไม่ครบถ้วน" },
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

    if (data.tripId) {
      const linkedTrip = await prisma.fleetTrip.findUnique({
        where: { id: data.tripId },
        select: { id: true, vehicleId: true, driverId: true, zoneId: true },
      });
      if (
        !linkedTrip ||
        linkedTrip.vehicleId !== vehicle.id ||
        (session.role === "STAFF" && linkedTrip.driverId !== session.userId) ||
        (session.role === "ADMIN" && !canManageZone(session, linkedTrip.zoneId))
      ) {
        return NextResponse.json(
          { error: "ไม่พบรายการทริปที่เชื่อมโยงหรือไม่มีสิทธิ์อ้างอิงทริปนี้" },
          { status: 403 },
        );
      }
    }

    const photoRecords: Array<{
      stage: "INCIDENT";
      angle: "DAMAGE" | "FRONT" | "BACK" | "LEFT" | "RIGHT" | "ODOMETER" | "RECEIPT";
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
        stage: "INCIDENT",
        angle: p.angle,
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption: p.caption || null,
      });
    }

    const occurredAt = data.occurredAt ? new Date(data.occurredAt) : new Date();
    const created = await prisma.$transaction(async (tx) => {
      const incidentCode = await generateNextFleetCode(tx, "INC");
      return tx.fleetIncident.create({
        data: {
          incidentCode,
          vehicleId: vehicle.id,
          zoneId: vehicle.zoneId,
          tripId: data.tripId || null,
          reporterId: session.userId,
          occurredAt: Number.isNaN(occurredAt.getTime()) ? new Date() : occurredAt,
          location: data.location,
          severity: data.severity,
          description: data.description,
          otherPartyInfo: data.otherPartyInfo || null,
          insuranceClaimNo: data.insuranceClaimNo || null,
          canDrive: data.canDrive,
          status: "REPORTED",
          photos:
            photoRecords.length > 0 ? { create: photoRecords } : undefined,
        },
        include: {
          vehicle: { select: { licensePlate: true, province: true } },
          photos: { select: { id: true, angle: true } },
        },
      });
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "REPORT_FLEET_INCIDENT",
      targetId: created.incidentCode,
      details: `แจ้งอุบัติเหตุ ${created.incidentCode} รถ ${vehicle.licensePlate} (${data.severity}) สถานที่: ${data.location}`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/fleet/incidents POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกแจ้งอุบัติเหตุได้" },
      { status: 500 },
    );
  }
}
