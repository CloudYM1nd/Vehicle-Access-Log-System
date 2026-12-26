import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { deleteLogSchema, updateLogSchema } from "@/lib/validators";
import { normalizeLicensePlate } from "@/lib/log-id";
import { getAppSettings } from "@/lib/settings";
import { canViewAttachment, deleteStoredImage } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const settings = await getAppSettings();
    const item = await prisma.vehicleLog.findUnique({
      where: { id },
      include: {
        guardIn: { select: { id: true, fullName: true, username: true } },
        guardOut: { select: { id: true, fullName: true, username: true } },
        registeredVehicle: true,
        visitorPass: {
          include: { appliedStampPolicy: true },
        },
        parkingPayment: {
          include: { collectedBy: { select: { fullName: true } } },
        },
        attachments: true,
      },
    });

    if (!item) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }

    const attachments = item.attachments.map((att) => ({
      id: att.id,
      kind: att.kind,
      isMasked: att.isMasked,
      sizeBytes: att.sizeBytes,
      expiresAt: att.expiresAt,
      deletedAt: att.deletedAt,
      createdAt: att.createdAt,
      canView:
        att.deletedAt === null &&
        canViewAttachment({
          role: session.role,
          userId: session.userId,
          attachmentKind: att.kind,
          logGuardInId: item.guardInId,
          logEntryTime: item.entryTime,
          guardCanViewOwnIdPhoto: settings.guardCanViewOwnIdPhoto,
        }),
    }));

    return NextResponse.json({ item: { ...item, attachments }, settings });
  } catch (err) {
    console.error("[api/logs/[id] GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายละเอียดได้" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateLogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.vehicleLog.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }

    // Guards may only update notes; Admins can correct any field
    const updateData =
      session.role === "ADMIN"
        ? {
            ...(parsed.data.licensePlate !== undefined
              ? {
                  licensePlate: parsed.data.licensePlate,
                  plateNormalized: normalizeLicensePlate(parsed.data.licensePlate),
                }
              : {}),
            ...(parsed.data.province !== undefined
              ? { province: parsed.data.province }
              : {}),
            ...(parsed.data.vehicleType !== undefined
              ? { vehicleType: parsed.data.vehicleType }
              : {}),
            ...(parsed.data.purpose !== undefined
              ? { purpose: parsed.data.purpose }
              : {}),
            ...(parsed.data.destination !== undefined
              ? { destination: parsed.data.destination || null }
              : {}),
            ...(parsed.data.contactPerson !== undefined
              ? { contactPerson: parsed.data.contactPerson || null }
              : {}),
            ...(parsed.data.visitorName !== undefined
              ? { visitorName: parsed.data.visitorName || null }
              : {}),
            ...(parsed.data.notes !== undefined
              ? { notes: parsed.data.notes || null }
              : {}),
          }
        : {
            notes: parsed.data.notes ?? existing.notes,
          };

    const updated = await prisma.vehicleLog.update({
      where: { id },
      data: updateData,
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_LOG",
      targetId: updated.logCode,
      details: `แก้ไขรายการ ${updated.logCode} (${updated.licensePlate} ${updated.province})`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/logs/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถแก้ไขรายการได้" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const raw = await request.text();
    const parsed = deleteLogSchema.safeParse(raw ? JSON.parse(raw) : {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "กรุณาระบุเหตุผลการลบรายการ" },
        { status: 400 },
      );
    }

    const existing = await prisma.vehicleLog.findUnique({
      where: { id },
      include: { attachments: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }

    // Delete physical PDPA attachment files from disk
    for (const att of existing.attachments) {
      if (!att.deletedAt) {
        await deleteStoredImage(att.storagePath).catch(() => {});
      }
    }

    await prisma.vehicleLog.delete({ where: { id } });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "DELETE_LOG",
      targetId: existing.logCode,
      details: `ลบรายการ ${existing.logCode} ทะเบียน ${existing.licensePlate} (${existing.province}) | เหตุผล: ${parsed.data.reason}`,
    });

    return NextResponse.json({ ok: true, deletedLogCode: existing.logCode });
  } catch (err) {
    console.error("[api/logs/[id] DELETE] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบรายการได้" },
      { status: 500 },
    );
  }
}
