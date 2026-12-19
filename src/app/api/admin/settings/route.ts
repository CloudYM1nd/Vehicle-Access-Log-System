import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings, updateAppSettings } from "@/lib/settings";
import { updateSettingsSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const [settings, activePhotos, expiredPendingPhotos, deletedPhotos] =
    await Promise.all([
      getAppSettings(),
      prisma.logAttachment.count({ where: { deletedAt: null } }),
      prisma.logAttachment.count({
        where: { deletedAt: null, expiresAt: { lte: new Date() } },
      }),
      prisma.logAttachment.count({ where: { deletedAt: { not: null } } }),
    ]);

  return NextResponse.json({
    settings,
    storageStats: {
      activePhotos,
      expiredPendingPhotos,
      deletedPhotos,
    },
  });
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ค่าที่ตั้งไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const updated = await updateAppSettings(parsed.data);

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_SETTINGS",
      details: `อัปเดตตั้งค่าระบบ: แจ้งเตือนเกิน ${updated.overstayHours} ชม., เก็บภาพบัตร ${updated.idPhotoRetentionDays} วัน, เก็บภาพรถ ${updated.vehiclePhotoRetentionDays} วัน`,
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    console.error("[api/admin/settings PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกการตั้งค่าได้" },
      { status: 500 },
    );
  }
}
