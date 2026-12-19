import type { Prisma } from "@prisma/client";

const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Bangkok";

/**
 * Normalizes a Thai or alphanumeric license plate for reliable indexing and
 * 4-digit suffix lookup (removes spaces, hyphens, dots, and uppercases Latin chars).
 */
export function normalizeLicensePlate(plate: string): string {
  return plate
    .trim()
    .replace(/[\s\-_.]+/g, "")
    .toUpperCase();
}

/**
 * Returns YYYYMMDD formatted strictly in Asia/Bangkok (UTC+7) timezone.
 */
export function getBangkokDateKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date).replace(/-/g, "");
}

/**
 * Formats a daily sequence number into LOG-YYYYMMDD-001 (minimum 3 digits).
 */
export function formatLogCode(dateKey: string, sequenceNumber: number): string {
  const padded = String(sequenceNumber).padStart(3, "0");
  return `LOG-${dateKey}-${padded}`;
}

/**
 * Atomically generates the next daily LOG-YYYYMMDD-XXX code within a Prisma transaction.
 */
export async function generateNextLogCode(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const dateKey = getBangkokDateKey(now);
  const seq = await tx.dailySequence.upsert({
    where: { dateKey },
    update: { lastNumber: { increment: 1 } },
    create: { dateKey, lastNumber: 1 },
  });
  return formatLogCode(dateKey, seq.lastNumber);
}

/**
 * Calculates elapsed stay duration in whole minutes (clamped >= 0).
 */
export function calculateDurationMinutes(
  entryTime: Date,
  exitTime: Date = new Date(),
): number {
  const diffMs = exitTime.getTime() - entryTime.getTime();
  return Math.max(0, Math.round(diffMs / 60000));
}

/**
 * Formats minutes into a concise Thai human-readable duration string.
 */
export function formatDurationThai(minutes: number | null | undefined): string {
  if (minutes == null || minutes < 0) return "-";
  if (minutes < 1) return "น้อยกว่า 1 นาที";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} วัน`);
  if (hours > 0) parts.push(`${hours} ชม.`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins} นาที`);
  return parts.join(" ");
}

/**
 * Checks whether an INSIDE vehicle has exceeded the configured overstay threshold
 * or stayed overnight across Bangkok calendar dates.
 */
export function getOverstayStatus(
  entryTime: Date,
  overstayHours: number,
  now: Date = new Date(),
): {
  isOverstay: boolean;
  isOvernight: boolean;
  elapsedMinutes: number;
} {
  const elapsedMinutes = calculateDurationMinutes(entryTime, now);
  const entryDateKey = getBangkokDateKey(entryTime);
  const nowDateKey = getBangkokDateKey(now);
  const isOvernight = nowDateKey > entryDateKey;
  const isOverstay = elapsedMinutes >= overstayHours * 60 || isOvernight;
  return { isOverstay, isOvernight, elapsedMinutes };
}

/**
 * Formats a Date in Asia/Bangkok timezone for display and exports (YYYY-MM-DD HH:mm).
 */
export function formatBangkokDateTime(
  date: Date | string | null | undefined,
): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/**
 * Formats a Date into HH:mm in Asia/Bangkok timezone.
 */
export function formatBangkokTime(
  date: Date | string | null | undefined,
): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}
