import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { getBangkokDateKey } from "./log-id";

export type GuardCodePrefix = "PAT" | "SEC";

export function formatGuardCode(
  prefix: GuardCodePrefix,
  dateKey: string,
  seq: number,
): string {
  return `${prefix}-${dateKey}-${String(seq).padStart(3, "0")}`;
}

export async function generateNextGuardCode(
  tx: Prisma.TransactionClient,
  prefix: GuardCodePrefix,
  now: Date = new Date(),
): Promise<string> {
  const dateKey = getBangkokDateKey(now);
  const seqKey = `${prefix}-${dateKey}`;
  const seq = await tx.dailySequence.upsert({
    where: { dateKey: seqKey },
    update: { lastNumber: { increment: 1 } },
    create: { dateKey: seqKey, lastNumber: 1 },
  });
  return formatGuardCode(prefix, dateKey, seq.lastNumber);
}

export function buildGuardPostQrValue(code: string, qrSecret: string): string {
  return `VAL-POST:${code}:${qrSecret}`;
}

export function buildCheckpointQrValue(code: string, qrSecret: string): string {
  return `VAL-CP:${code}:${qrSecret}`;
}

export function parseGuardPostQr(raw: string): {
  code?: string;
  qrSecret?: string;
} {
  const text = raw.trim();
  if (!text) return {};
  if (text.startsWith("VAL-POST:")) {
    const [, code, secret] = text.split(":");
    return {
      code: code?.trim().toUpperCase() || undefined,
      qrSecret: secret?.trim() || undefined,
    };
  }
  return { code: text.toUpperCase() };
}

export function parseCheckpointQr(raw: string): {
  code?: string;
  qrSecret?: string;
} {
  const text = raw.trim();
  if (!text) return {};
  if (text.startsWith("VAL-CP:")) {
    const [, code, secret] = text.split(":");
    return {
      code: code?.trim().toUpperCase() || undefined,
      qrSecret: secret?.trim() || undefined,
    };
  }
  return { code: text.toUpperCase() };
}

/**
 * Evaluates whether a guard clock-in is late relative to a shift's HH:mm start time
 * in Asia/Bangkok (UTC+7). Handles clock-ins up to 4 hours early as on-time.
 */
export function evaluateShiftCheckInLateness(params: {
  checkInAt: Date;
  shiftStartHHMM: string;
  graceLateMin: number;
}): { isLate: boolean; lateMinutes: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(params.shiftStartHHMM.trim());
  if (!match) return { isLate: false, lateMinutes: 0 };

  const shiftHour = Number.parseInt(match[1], 10);
  const shiftMin = Number.parseInt(match[2], 10);

  // Extract Bangkok hour & minute
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(params.checkInAt);

  const curHour = Number.parseInt(
    parts.find((p) => p.type === "hour")?.value || "0",
    10,
  );
  const curMin = Number.parseInt(
    parts.find((p) => p.type === "minute")?.value || "0",
    10,
  );

  const shiftTotalMin = shiftHour * 60 + shiftMin;
  const curTotalMin = curHour * 60 + curMin;

  // Shortest signed wrap-around difference in [-720, +720] minutes
  let diffMin = curTotalMin - shiftTotalMin;
  if (diffMin > 720) diffMin -= 1440;
  if (diffMin < -720) diffMin += 1440;

  if (diffMin <= params.graceLateMin) {
    return { isLate: false, lateMinutes: 0 };
  }
  return { isLate: true, lateMinutes: diffMin };
}

export function evaluatePatrolSessionState(params: {
  expectedCount: number;
  uniqueScannedCount: number;
  dueAt: Date;
  now?: Date;
}): "COMPLETED" | "INCOMPLETE_OVERDUE" | "IN_PROGRESS" {
  if (params.expectedCount > 0 && params.uniqueScannedCount >= params.expectedCount) {
    return "COMPLETED";
  }
  const now = params.now ?? new Date();
  if (now.getTime() > params.dueAt.getTime()) {
    return "INCOMPLETE_OVERDUE";
  }
  return "IN_PROGRESS";
}

export const ATTENDANCE_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  ON_DUTY: {
    label: "กำลังปฏิบัติหน้าที่",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  LATE: {
    label: "เข้ากะสาย (กำลังปฏิบัติหน้าที่)",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  COMPLETED: {
    label: "ออกกะเรียบร้อย",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  MISSED_CHECKOUT: {
    label: "ยังไม่ลงเวลาออกกะ",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

export const PATROL_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  IN_PROGRESS: {
    label: "กำลังเดินตรวจ",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  COMPLETED: {
    label: "ตรวจครบทุกจุด",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  INCOMPLETE_OVERDUE: {
    label: "เลยเวลา / ตรวจไม่ครบ",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
};

export const SEC_INCIDENT_CATEGORY_OPTIONS = [
  { value: "DAILY_LOG", label: "บันทึกประจำวัน / ส่งมอบเวร" },
  { value: "SECURITY_BREACH", label: "ผู้บุกรุก / เหตุผิดปกติ" },
  { value: "SAFETY_HAZARD", label: "สัตว์มีพิษ / อัคคีภัย / อันตราย" },
  { value: "MEDICAL_ACCIDENT", label: "เจ็บป่วยฉุกเฉิน / อุบัติเหตุ" },
  { value: "LOST_AND_FOUND", label: "ทรัพย์สินสูญหาย / พบของ" },
  { value: "EQUIPMENT_DEFECT", label: "อุปกรณ์ความปลอดภัยชำรุด (กล้อง/ไฟ/ไม้กั้น)" },
  { value: "OTHER", label: "เหตุการณ์อื่นๆ" },
] as const;

export const SEC_INCIDENT_CATEGORY_LABELS: Record<string, string> =
  Object.fromEntries(
    SEC_INCIDENT_CATEGORY_OPTIONS.map((c) => [c.value, c.label]),
  );

export const SEC_INCIDENT_SEVERITY_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  INFO: {
    label: "ปกติ / บันทึกทั่วไป",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  LOW: {
    label: "ต่ำ (Low)",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  MEDIUM: {
    label: "ปานกลาง (Medium)",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  HIGH: {
    label: "สูง / เหตุด่วน (High)",
    badgeClass: "bg-orange-100 text-orange-900 border-orange-300",
  },
  CRITICAL: {
    label: "วิกฤต / ฉุกเฉิน (Critical)",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
};

export const SEC_INCIDENT_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: "เปิดเคส / รอตรวจสอบ",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  INVESTIGATING: {
    label: "กำลังดำเนินการ",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
  },
  RESOLVED: {
    label: "แก้ไขเรียบร้อย",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CLOSED: {
    label: "ปิดเคสแล้ว",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

// ============================================================
// Zod Schemas for Phase 2 APIs
// ============================================================

export const guardCheckInSchema = z.object({
  shiftTemplateId: z.string().trim().optional().nullable(),
  postQrCode: z.string().trim().min(2, "กรุณาสแกน QR ประจำป้อมหรือเลือกจุดปฏิบัติงาน"),
  selfieDataUrl: z.string().min(20, "กรุณาถ่ายภาพ Selfie ยืนยันการเข้ากะ"),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
});

export const guardCheckOutSchema = z.object({
  attendanceId: z.string().trim().min(1),
  selfieDataUrl: z.string().min(20, "กรุณาถ่ายภาพ Selfie ยืนยันการออกกะ").optional().nullable(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  handoverNote: z.string().trim().max(1000).optional().nullable(),
});

export const startPatrolSessionSchema = z.object({
  routeId: z.string().trim().min(1, "กรุณาเลือกสายตรวจ"),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const patrolScanItemSchema = z.object({
  clientScanId: z.string().trim().min(6).max(100),
  sessionId: z.string().trim().min(1),
  checkpointQr: z.string().trim().min(2),
  scannedAt: z.string().min(10),
  wasOfflineSync: z.boolean().optional().default(false),
  photoDataUrl: z.string().min(20).optional().nullable(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
  isAbnormal: z.boolean().optional().default(false),
});

export const patrolSyncBatchSchema = z.object({
  scans: z.array(patrolScanItemSchema).min(1).max(50),
});

export const createCheckpointSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "รหัสจุดตรวจใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข - และ _"),
  name: z.string().trim().min(2, "กรุณากรอกชื่อจุดตรวจ").max(120),
  zoneLabel: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(300).optional().nullable(),
  requirePhoto: z.boolean().optional().default(true),
});

export const createRouteSchema = z.object({
  name: z.string().trim().min(2, "กรุณากรอกชื่อสายตรวจ").max(120),
  description: z.string().trim().max(300).optional().nullable(),
  intervalMinutes: z.coerce.number().int().min(10).max(1440).default(60),
  maxDurationMinutes: z.coerce.number().int().min(5).max(480).default(45),
  checkpointIds: z
    .array(z.string().trim().min(1))
    .min(1, "กรุณาเลือกจุดตรวจอย่างน้อย 1 จุด"),
});

export const createGuardPostSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "รหัสป้อมใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข - และ _"),
  name: z.string().trim().min(2).max(120),
  location: z.string().trim().max(120).optional().nullable(),
});

export const createShiftTemplateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  startTimeHHMM: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "รูปแบบเวลาต้องเป็น HH:mm เช่น 06:00"),
  endTimeHHMM: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "รูปแบบเวลาต้องเป็น HH:mm เช่น 18:00"),
  graceLateMin: z.coerce.number().int().min(0).max(120).default(15),
});

export const createSecurityIncidentSchema = z.object({
  category: z.enum([
    "DAILY_LOG",
    "SECURITY_BREACH",
    "SAFETY_HAZARD",
    "MEDICAL_ACCIDENT",
    "LOST_AND_FOUND",
    "EQUIPMENT_DEFECT",
    "OTHER",
  ]),
  severity: z.enum(["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("INFO"),
  title: z.string().trim().min(2, "กรุณาระบุหัวข้อเหตุการณ์").max(160),
  description: z.string().trim().min(2, "กรุณาระบุรายละเอียดเหตุการณ์").max(2000),
  location: z.string().trim().min(1, "กรุณาระบุสถานที่เกิดเหตุ").max(160),
  occurredAt: z.string().optional().nullable(),
  photos: z
    .array(
      z.object({
        dataUrl: z.string().min(20),
        caption: z.string().trim().max(200).optional().nullable(),
      }),
    )
    .max(6)
    .optional()
    .default([]),
});

export const updateSecurityIncidentSchema = z.object({
  status: z.enum(["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"]).optional(),
  severity: z.enum(["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  assignedToId: z.string().trim().optional().nullable(),
  resolvedNote: z.string().trim().max(1000).optional().nullable(),
});
