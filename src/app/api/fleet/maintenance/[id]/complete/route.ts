import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { completeMaintenanceSchema } from "@/lib/fleet-validators";
import { canManageZone } from "@/lib/fleet";
import {
  deleteStoredImage,
  getUploadRootDir,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const { id } = await context.params;
    const maintenance = await prisma.fleetMaintenance.findUnique({
      where: { id },
      include: { vehicle: true },
    });
    if (!maintenance) {
      return NextResponse.json({ error: "ไม่พบใบส่งซ่อม" }, { status: 404 });
    }
    if (!canManageZone(session, maintenance.zoneId)) {
      return NextResponse.json(
        { error: "คุณสามารถปิดงานซ่อมได้เฉพาะรถในโซนของตัวเองเท่านั้น" },
        { status: 403 },
      );
    }
    if (maintenance.status !== "IN_PROGRESS") {
      return NextResponse.json(
        { error: "ใบส่งซ่อมนี้ถูกปิดงานไปแล้ว" },
        { status: 409 },
      );
    }

    const body = await request.json();
    const parsed = completeMaintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลรับรถกลับไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const photoRecords: Array<{
      stage: "MAINTENANCE";
      angle: "RECEIPT" | "DAMAGE" | "FRONT" | "BACK" | "LEFT" | "RIGHT" | "ODOMETER";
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
        stage: "MAINTENANCE",
        angle: p.angle,
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption: p.caption || null,
      });
    }

    const finalMileage = Math.max(
      maintenance.vehicle.currentMileage,
      parsed.data.mileageAtReturn ?? maintenance.vehicle.currentMileage,
    );
    const shouldAdvanceService =
      maintenance.type === "SCHEDULED_SERVICE" &&
      parsed.data.updateNextServiceMileage;

    const updated = await prisma.$transaction(async (tx) => {
      const rec = await tx.fleetMaintenance.update({
        where: { id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          cost: parsed.data.cost,
          completedById: session.userId,
          notes: parsed.data.notes
            ? maintenance.notes
              ? `${maintenance.notes} | ปิดซ่อม: ${parsed.data.notes}`
              : parsed.data.notes
            : maintenance.notes,
          photos:
            photoRecords.length > 0 ? { create: photoRecords } : undefined,
        },
      });

      // UNLOCK vehicle back to AVAILABLE!
      await tx.companyVehicle.update({
        where: { id: maintenance.vehicleId },
        data: {
          status: "AVAILABLE",
          currentMileage: finalMileage,
          ...(shouldAdvanceService
            ? {
                nextServiceMileage:
                  finalMileage + maintenance.vehicle.serviceIntervalKm,
              }
            : {}),
        },
      });

      // Mark any linked incidents as RESOLVED
      await tx.fleetIncident.updateMany({
        where: { maintenanceId: maintenance.id, status: "SENT_TO_MAINTENANCE" },
        data: {
          status: "RESOLVED",
          resolvedAt: new Date(),
          resolvedNote: `ซ่อมเสร็จเรียบร้อยตามใบซ่อม ${maintenance.maintenanceCode}`,
        },
      });

      return rec;
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "COMPLETE_VEHICLE_MAINTENANCE",
      targetId: maintenance.maintenanceCode,
      details: `รับรถกลับจากซ่อม ${maintenance.maintenanceCode} (${maintenance.vehicle.licensePlate}) ค่าใช้จ่าย ${parsed.data.cost.toLocaleString()} บาท — ปลดล็อกพร้อมใช้งาน`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/fleet/maintenance/[id]/complete POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกการรับรถกลับจากซ่อมได้" },
      { status: 500 },
    );
  }
}
