import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { canViewAttachment, readStoredImage } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "GUARD"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const attachment = await prisma.logAttachment.findUnique({
      where: { id },
      include: {
        vehicleLog: {
          select: {
            logCode: true,
            licensePlate: true,
            guardInId: true,
            entryTime: true,
          },
        },
      },
    });

    if (!attachment || attachment.deletedAt) {
      return NextResponse.json(
        { error: "ไม่พบไฟล์ภาพ หรือไฟล์ถูกลบตามนโยบาย PDPA แล้ว" },
        { status: 404 },
      );
    }

    const settings = await getAppSettings();
    const allowed = canViewAttachment({
      role: session.role,
      userId: session.userId,
      attachmentKind: attachment.kind,
      logGuardInId: attachment.vehicleLog.guardInId,
      logEntryTime: attachment.vehicleLog.entryTime,
      guardCanViewOwnIdPhoto: settings.guardCanViewOwnIdPhoto,
    });

    if (!allowed) {
      return NextResponse.json(
        { error: "ไม่มีสิทธิ์เข้าถึงภาพบัตรยืนยันตัวตนตามนโยบาย PDPA" },
        { status: 403 },
      );
    }

    const buffer = await readStoredImage(attachment.storagePath);

    if (attachment.kind === "ID_CARD_PHOTO") {
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "VIEW_ID_PHOTO",
        targetId: attachment.vehicleLog.logCode,
        details: `เปิดดูภาพบัตรยืนยันตัวตนของรายการ ${attachment.vehicleLog.logCode} (${attachment.vehicleLog.licensePlate})`,
      });
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[api/files/[id] GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอ่านไฟล์รูปภาพได้" },
      { status: 404 },
    );
  }
}
