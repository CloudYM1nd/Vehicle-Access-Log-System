import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  evaluatePatrolSessionState,
  parseCheckpointQr,
  patrolSyncBatchSchema,
} from "@/lib/guard-control";
import {
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";

/**
 * Idempotent batch sync endpoint for both live Guard Tour scans and Offline IndexedDB Queue flushes.
 * Each scan is keyed by `clientScanId` so retries never create duplicate scans.
 */
export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = patrolSyncBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลสแกนจุดตรวจไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const results: Array<{
      clientScanId: string;
      status: "SYNCED" | "DUPLICATE_OK" | "ERROR";
      checkpointName?: string;
      sessionStatus?: string;
      error?: string;
    }> = [];

    for (const scan of parsed.data.scans) {
      try {
        // Idempotency check
        const already = await prisma.patrolScan.findUnique({
          where: { clientScanId: scan.clientScanId },
          include: { checkpoint: { select: { name: true } } },
        });
        if (already) {
          results.push({
            clientScanId: scan.clientScanId,
            status: "DUPLICATE_OK",
            checkpointName: already.checkpoint.name,
          });
          continue;
        }

        const patrolSession = await prisma.patrolSession.findUnique({
          where: { id: scan.sessionId },
          include: {
            route: {
              include: { stops: true },
            },
          },
        });
        if (!patrolSession) {
          results.push({
            clientScanId: scan.clientScanId,
            status: "ERROR",
            error: "ไม่พบรอบเดินตรวจที่อ้างอิง",
          });
          continue;
        }

        const parsedQr = parseCheckpointQr(scan.checkpointQr);
        const checkpoint = await prisma.patrolCheckpoint.findFirst({
          where: {
            isActive: true,
            ...(parsedQr.qrSecret
              ? { qrSecret: parsedQr.qrSecret }
              : { code: parsedQr.code || scan.checkpointQr.trim().toUpperCase() }),
          },
        });

        if (!checkpoint) {
          results.push({
            clientScanId: scan.clientScanId,
            status: "ERROR",
            error: `ไม่พบจุดตรวจสำหรับ QR "${scan.checkpointQr}"`,
          });
          continue;
        }

        const belongsToRoute = patrolSession.route.stops.some(
          (s) => s.checkpointId === checkpoint.id,
        );
        if (!belongsToRoute) {
          results.push({
            clientScanId: scan.clientScanId,
            status: "ERROR",
            error: `จุดตรวจ ${checkpoint.code} (${checkpoint.name}) ไม่อยู่ในสายตรวจรอบนี้`,
          });
          continue;
        }

        if (checkpoint.requirePhoto && !scan.photoDataUrl) {
          results.push({
            clientScanId: scan.clientScanId,
            status: "ERROR",
            error: `จุดตรวจ ${checkpoint.name} บังคับต้องถ่ายภาพยืนยัน`,
          });
          continue;
        }

        let photoPath: string | null = null;
        if (scan.photoDataUrl) {
          const parsedImg = parseImageDataUrl(scan.photoDataUrl);
          const saved = await saveUploadedImage(
            parsedImg.buffer,
            parsedImg.mimeType,
            undefined,
            "guard-tour",
          );
          photoPath = saved.storagePath;
        }

        const scannedAt = new Date(scan.scannedAt);
        const validScannedAt = Number.isNaN(scannedAt.getTime())
          ? new Date()
          : scannedAt;

        await prisma.patrolScan.create({
          data: {
            clientScanId: scan.clientScanId,
            sessionId: patrolSession.id,
            checkpointId: checkpoint.id,
            guardId: session.userId,
            scannedAt: validScannedAt,
            syncedAt: new Date(),
            wasOfflineSync: scan.wasOfflineSync,
            photoPath,
            lat: scan.lat ?? null,
            lng: scan.lng ?? null,
            note: scan.note?.trim() || null,
            isAbnormal: scan.isAbnormal,
          },
        });

        // Recompute unique scanned checkpoints for this session
        const allScans = await prisma.patrolScan.findMany({
          where: { sessionId: patrolSession.id },
          select: { checkpointId: true },
        });
        const uniqueScanned = new Set(allScans.map((s) => s.checkpointId)).size;
        const nextStatus = evaluatePatrolSessionState({
          expectedCount: patrolSession.expectedCount,
          uniqueScannedCount: uniqueScanned,
          dueAt: patrolSession.dueAt,
        });

        await prisma.patrolSession.update({
          where: { id: patrolSession.id },
          data: {
            scannedCount: uniqueScanned,
            status: nextStatus,
            completedAt:
              nextStatus === "COMPLETED"
                ? patrolSession.completedAt ?? new Date()
                : patrolSession.completedAt,
          },
        });

        results.push({
          clientScanId: scan.clientScanId,
          status: "SYNCED",
          checkpointName: checkpoint.name,
          sessionStatus: nextStatus,
        });
      } catch (innerErr) {
        results.push({
          clientScanId: scan.clientScanId,
          status: "ERROR",
          error:
            innerErr instanceof ImageValidationError
              ? innerErr.message
              : "บันทึกการสแกนจุดตรวจไม่สำเร็จ",
        });
      }
    }

    const syncedCount = results.filter(
      (r) => r.status === "SYNCED" || r.status === "DUPLICATE_OK",
    ).length;

    return NextResponse.json({
      results,
      syncedCount,
      failedCount: results.length - syncedCount,
    });
  } catch (err) {
    console.error("[api/guard/tour/scans/sync POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถซิงก์ข้อมูลจุดตรวจได้" },
      { status: 500 },
    );
  }
}
