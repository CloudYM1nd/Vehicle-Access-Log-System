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
  const [expiredLogs, expiredVisitors, expiredIncidentPhotos] = await Promise.all([
    prisma.logAttachment.findMany({
      where: {
        deletedAt: null,
        expiresAt: { lte: now },
      },
      select: {
        id: true,
        storagePath: true,
        kind: true,
      },
    }),
    prisma.visitorAttachment.findMany({
      where: {
        deletedAt: null,
        expiresAt: { lte: now },
      },
      select: {
        id: true,
        storagePath: true,
        kind: true,
      },
    }),
    prisma.securityIncidentPhoto.findMany({
      where: {
        deletedAt: null,
        expiresAt: { lte: now },
      },
      select: {
        id: true,
        storagePath: true,
      },
    }),
  ]);

  let deletedFiles = 0;
  let missingFiles = 0;

  for (const item of expiredLogs) {
    const removed = await deleteStoredImage(item.storagePath);
    if (removed) deletedFiles += 1;
    else missingFiles += 1;

    await prisma.logAttachment.update({
      where: { id: item.id },
      data: { deletedAt: now },
    });
  }

  for (const item of expiredVisitors) {
    const removed = await deleteStoredImage(item.storagePath);
    if (removed) deletedFiles += 1;
    else missingFiles += 1;

    await prisma.visitorAttachment.update({
      where: { id: item.id },
      data: { deletedAt: now },
    });
  }

  for (const item of expiredIncidentPhotos) {
    const removed = await deleteStoredImage(item.storagePath);
    if (removed) deletedFiles += 1;
    else missingFiles += 1;

    await prisma.securityIncidentPhoto.update({
      where: { id: item.id },
      data: { deletedAt: now },
    });
  }

  const totalScanned =
    expiredLogs.length + expiredVisitors.length + expiredIncidentPhotos.length;

  await recordAuditLog({
    userId: actor.userId ?? null,
    actorName: actor.actorName,
    action: "PURGE_EXPIRED_PHOTOS",
    details: `ล้างไฟล์ภาพหมดอายุตาม PDPA: ตรวจสอบ ${totalScanned} รายการ (ลบไฟล์จริง ${deletedFiles} ไฟล์, ไม่พบไฟล์บนดิสก์ ${missingFiles} ไฟล์)`,
  });

  return {
    scanned: totalScanned,
    deletedFiles,
    missingFiles,
    ranAt: now.toISOString(),
  };
}
