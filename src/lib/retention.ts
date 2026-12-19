import { prisma } from "./prisma";
import { deleteStoredImage } from "./storage";
import { recordAuditLog } from "./audit";

export interface RetentionRunSummary {
  scanned: number;
  deletedFiles: number;
  missingFiles: number;
  ranAt: string;
}

export async function runRetentionPurge(actor: {
  userId?: string | null;
  actorName: string;
}): Promise<RetentionRunSummary> {
  const now = new Date();
  const expired = await prisma.logAttachment.findMany({
    where: {
      deletedAt: null,
      expiresAt: { lte: now },
    },
    select: {
      id: true,
      storagePath: true,
      kind: true,
    },
  });

  let deletedFiles = 0;
  let missingFiles = 0;

  for (const item of expired) {
    const removed = await deleteStoredImage(item.storagePath);
    if (removed) {
      deletedFiles += 1;
    } else {
      missingFiles += 1;
    }

    await prisma.logAttachment.update({
      where: { id: item.id },
      data: { deletedAt: now },
    });
  }

  await recordAuditLog({
    userId: actor.userId ?? null,
    actorName: actor.actorName,
    action: "PURGE_EXPIRED_PHOTOS",
    details: `ล้างไฟล์ภาพหมดอายุตาม PDPA: ตรวจสอบ ${expired.length} รายการ (ลบไฟล์จริง ${deletedFiles} ไฟล์, ไม่พบไฟล์บนดิสก์ ${missingFiles} ไฟล์)`,
  });

  return {
    scanned: expired.length,
    deletedFiles,
    missingFiles,
    ranAt: now.toISOString(),
  };
}
