import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  createSecurityIncidentSchema,
  generateNextGuardCode,
  SEC_INCIDENT_CATEGORY_LABELS,
  SEC_INCIDENT_SEVERITY_META,
  SEC_INCIDENT_STATUS_META,
} from "@/lib/guard-control";
import { getAppSettings } from "@/lib/settings";
import {
  deleteStoredImage,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
import { formatBangkokDateTime, getBangkokDateKey } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

function csvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const severity = searchParams.get("severity");
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const format = (searchParams.get("format") || "json").toLowerCase();

    const where: Prisma.SecurityIncidentWhereInput = {};
    if (
      category &&
      [
        "DAILY_LOG",
        "SECURITY_BREACH",
        "SAFETY_HAZARD",
        "MEDICAL_ACCIDENT",
        "LOST_AND_FOUND",
        "EQUIPMENT_DEFECT",
        "OTHER",
      ].includes(category)
    ) {
      where.category = category as Prisma.EnumSecurityIncidentCategoryFilter["equals"];
    }
    if (
      severity &&
      ["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(severity)
    ) {
      where.severity = severity as Prisma.EnumSecurityIncidentSeverityFilter["equals"];
    }
    if (status && ["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"].includes(status)) {
      where.status = status as Prisma.EnumSecurityIncidentStatusFilter["equals"];
    }
    if (q) {
      where.OR = [
        { incidentCode: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { location: { contains: q, mode: "insensitive" } },
      ];
    }

    const items = await prisma.securityIncident.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      take: 150,
      include: {
        reporter: { select: { id: true, fullName: true, role: true } },
        assignedTo: { select: { id: true, fullName: true } },
        photos: {
          where: { deletedAt: null },
          select: { id: true, caption: true, createdAt: true },
        },
      },
    });

    if (format === "csv") {
      const headers = [
        "รหัสเหตุการณ์",
        "วันเวลาเกิดเหตุ",
        "หมวดหมู่",
        "ระดับความรุนแรง",
        "สถานะ",
        "หัวข้อ",
        "สถานที่",
        "รายละเอียด",
        "ผู้บันทึก",
        "หมายเหตุการแก้ไข",
      ];
      const rows = items.map((inc) =>
        [
          inc.incidentCode,
          formatBangkokDateTime(inc.occurredAt),
          SEC_INCIDENT_CATEGORY_LABELS[inc.category] || inc.category,
          SEC_INCIDENT_SEVERITY_META[inc.severity]?.label || inc.severity,
          SEC_INCIDENT_STATUS_META[inc.status]?.label || inc.status,
          inc.title,
          inc.location,
          inc.description,
          inc.reporter.fullName,
          inc.resolvedNote || "-",
        ]
          .map(csvCell)
          .join(","),
      );
      const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
      const stamp = getBangkokDateKey(new Date());
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="security-incidents-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const openUrgentCount = items.filter(
      (i) =>
        (i.status === "OPEN" || i.status === "INVESTIGATING") &&
        (i.severity === "HIGH" || i.severity === "CRITICAL"),
    ).length;
    const openCount = items.filter(
      (i) => i.status === "OPEN" || i.status === "INVESTIGATING",
    ).length;

    return NextResponse.json({
      items,
      summary: {
        total: items.length,
        openCount,
        openUrgentCount,
      },
    });
  } catch (err) {
    console.error("[api/guard/incidents GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดสมุดบันทึกเหตุการณ์ได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const body = await request.json();
    const parsed = createSecurityIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลบันทึกเหตุการณ์ไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const settings = await getAppSettings();
    const now = new Date();
    const occurredAt = data.occurredAt ? new Date(data.occurredAt) : now;
    const safeOccurredAt = Number.isNaN(occurredAt.getTime()) ? now : occurredAt;

    const photosToCreate: Array<{
      storagePath: string;
      mimeType: string;
      sizeBytes: number;
      caption: string | null;
      expiresAt: Date;
    }> = [];

    for (const p of data.photos) {
      const parsedImg = parseImageDataUrl(p.dataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        undefined,
        "incidents",
      );
      savedPaths.push(saved.storagePath);
      photosToCreate.push({
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        caption: p.caption?.trim() || null,
        expiresAt: new Date(
          now.getTime() + settings.vehiclePhotoRetentionDays * 24 * 60 * 60 * 1000,
        ),
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const incidentCode = await generateNextGuardCode(tx, "SEC", now);
      return tx.securityIncident.create({
        data: {
          incidentCode,
          category: data.category,
          severity: data.severity,
          status: data.category === "DAILY_LOG" ? "CLOSED" : "OPEN",
          title: data.title,
          description: data.description,
          location: data.location,
          occurredAt: safeOccurredAt,
          reporterId: session.userId,
          resolvedAt: data.category === "DAILY_LOG" ? now : null,
          photos:
            photosToCreate.length > 0 ? { create: photosToCreate } : undefined,
        },
        include: {
          reporter: { select: { id: true, fullName: true } },
          photos: { select: { id: true, caption: true } },
        },
      });
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_SECURITY_INCIDENT",
      targetId: created.incidentCode,
      details: `บันทึกเหตุการณ์ ${created.incidentCode} [${created.severity}] ${created.title} (${created.location})`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/guard/incidents POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเหตุการณ์ได้" },
      { status: 500 },
    );
  }
}
