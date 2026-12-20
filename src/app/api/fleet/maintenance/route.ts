import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createMaintenanceSchema } from "@/lib/fleet-validators";
import { canManageZone, generateNextFleetCode } from "@/lib/fleet";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const zoneId = searchParams.get("zoneId");

  const where: Prisma.FleetMaintenanceWhereInput = {};
  if (session.zoneId) {
    where.zoneId = session.zoneId;
  } else if (zoneId && zoneId !== "ALL") {
    where.zoneId = zoneId;
  }

  if (status && ["IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(status)) {
    where.status = status as Prisma.EnumMaintenanceStatusFilter["equals"];
  }

  const items = await prisma.fleetMaintenance.findMany({
    where,
    orderBy: [{ status: "asc" }, { sentAt: "desc" }],
    take: 150,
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
      createdBy: { select: { fullName: true } },
      completedBy: { select: { fullName: true } },
      photos: { select: { id: true, angle: true, caption: true } },
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createMaintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลส่งซ่อมไม่ครบถ้วน" },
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
    if (!canManageZone(session, vehicle.zoneId)) {
      return NextResponse.json(
        { error: "คุณสามารถส่งซ่อมได้เฉพาะรถในโซนของตัวเองเท่านั้น" },
        { status: 403 },
      );
    }
    if (vehicle.status === "MAINTENANCE") {
      return NextResponse.json(
        { error: `รถ ${vehicle.licensePlate} อยู่ระหว่างส่งซ่อมอยู่แล้ว` },
        { status: 409 },
      );
    }

    const expectedReturnAt = data.expectedReturnAt
      ? new Date(data.expectedReturnAt)
      : null;

    const created = await prisma.$transaction(async (tx) => {
      const maintenanceCode = await generateNextFleetCode(tx, "MNT");
      const record = await tx.fleetMaintenance.create({
        data: {
          maintenanceCode,
          vehicleId: vehicle.id,
          zoneId: vehicle.zoneId,
          type: data.type,
          vendorName: data.vendorName,
          description: data.description,
          mileageAtService: data.mileageAtService ?? vehicle.currentMileage,
          expectedReturnAt:
            expectedReturnAt && !Number.isNaN(expectedReturnAt.getTime())
              ? expectedReturnAt
              : null,
          notes: data.notes || null,
          status: "IN_PROGRESS",
          createdById: session.userId,
        },
        include: {
          vehicle: { select: { licensePlate: true, province: true } },
        },
      });

      // LOCK vehicle in MAINTENANCE status so no future booking or pickup can proceed
      await tx.companyVehicle.update({
        where: { id: vehicle.id },
        data: { status: "MAINTENANCE" },
      });

      if (data.incidentId) {
        await tx.fleetIncident.updateMany({
          where: { id: data.incidentId, zoneId: vehicle.zoneId },
          data: {
            status: "SENT_TO_MAINTENANCE",
            maintenanceId: record.id,
          },
        });
      }

      return record;
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "SEND_VEHICLE_MAINTENANCE",
      targetId: created.maintenanceCode,
      details: `ส่งรถซ่อม ${created.maintenanceCode}: ${vehicle.licensePlate} (${data.vendorName}) — ล็อกห้ามเบิกจนกว่าจะซ่อมเสร็จ`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/fleet/maintenance POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกส่งซ่อมได้" },
      { status: 500 },
    );
  }
}
