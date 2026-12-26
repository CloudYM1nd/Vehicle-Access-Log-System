import type { Prisma } from "@prisma/client";
import { getBangkokDateKey } from "./log-id";

export const FUEL_LEVEL_OPTIONS = [
  { value: "E", label: "ใกล้หมด (E)" },
  { value: "1/4", label: "1/4 ถัง" },
  { value: "1/2", label: "1/2 ถัง" },
  { value: "3/4", label: "3/4 ถัง" },
  { value: "F", label: "เต็มถัง (F)" },
] as const;

export const FLEET_PHOTO_ANGLES = [
  { value: "FRONT", label: "ด้านหน้ารถ", requiredForPreTrip: true },
  { value: "BACK", label: "ด้านหลังรถ", requiredForPreTrip: true },
  { value: "LEFT", label: "ด้านซ้ายรถ", requiredForPreTrip: true },
  { value: "RIGHT", label: "ด้านขวารถ", requiredForPreTrip: true },
  { value: "ODOMETER", label: "หน้าปัดเลขไมล์", requiredForPreTrip: true },
  { value: "DAMAGE", label: "จุดตำหนิ / รอยขีดข่วน", requiredForPreTrip: false },
] as const;

export const COMPANY_VEHICLE_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  AVAILABLE: {
    label: "ว่าง (พร้อมใช้)",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  IN_USE: {
    label: "กำลังใช้งาน",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  MAINTENANCE: {
    label: "ส่งซ่อม / เข้าศูนย์",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  RETIRED: {
    label: "ปลดระวาง",
    badgeClass: "bg-slate-200 text-slate-700 border-slate-300",
  },
};

export const BOOKING_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "รออนุมัติ",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  APPROVED: {
    label: "อนุมัติแล้ว (พร้อมเบิก)",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  REJECTED: {
    label: "ไม่อนุมัติ",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  CANCELLED: {
    label: "ยกเลิกแล้ว",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
  IN_PROGRESS: {
    label: "กำลังใช้งาน",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  COMPLETED: {
    label: "คืนรถเรียบร้อย",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
};

export const TRIP_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  READY_FOR_GATE: {
    label: "พนักงานเบิกแล้ว (รอออกป้อม)",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  IN_USE: {
    label: "ออกป้อมแล้ว (กำลังใช้งาน)",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  RETURNED_TO_GATE: {
    label: "เข้าป้อมแล้ว (รอพนักงานปิดงาน)",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  COMPLETED: {
    label: "คืนรถสมบูรณ์",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "ยกเลิกทริป",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
  SCHEDULED_SERVICE: "เช็กระยะตามกำหนด",
  REPAIR: "ซ่อมบำรุงทั่วไป",
  ACCIDENT_REPAIR: "ซ่อมจากอุบัติเหตุ / เคลมประกัน",
  TIRE_BATTERY: "เปลี่ยนยาง / แบตเตอรี่",
  OTHER: "อื่นๆ",
};

export const INCIDENT_SEVERITY_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  MINOR: {
    label: "เล็กน้อย (รอยขีดข่วน)",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  MODERATE: {
    label: "ปานกลาง (เสียหายบางส่วน)",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
  },
  SEVERE: {
    label: "รุนแรง / ขับต่อไม่ได้",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
};

export const INCIDENT_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  REPORTED: {
    label: "แจ้งเหตุใหม่",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  REVIEWING: {
    label: "กำลังตรวจสอบ",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  SENT_TO_MAINTENANCE: {
    label: "ส่งซ่อมแล้ว",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  RESOLVED: {
    label: "ปิดเคสแล้ว",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
};

export type FleetCodePrefix = "BK" | "TRP" | "INC" | "MNT";

export function formatFleetCode(
  prefix: FleetCodePrefix,
  dateKey: string,
  seq: number,
): string {
  return `${prefix}-${dateKey}-${String(seq).padStart(3, "0")}`;
}

/**
 * Generates an atomic daily code (BK/TRP/INC/MNT-YYYYMMDD-001) in Asia/Bangkok timezone.
 */
export async function generateNextFleetCode(
  tx: Prisma.TransactionClient,
  prefix: FleetCodePrefix,
  now: Date = new Date(),
): Promise<string> {
  const dateKey = getBangkokDateKey(now);
  const seqKey = `${prefix}-${dateKey}`;
  const seq = await tx.dailySequence.upsert({
    where: { dateKey: seqKey },
    update: { lastNumber: { increment: 1 } },
    create: { dateKey: seqKey, lastNumber: 1 },
  });
  return formatFleetCode(prefix, dateKey, seq.lastNumber);
}

/**
 * Zone-based RBAC: Super Admin (zoneId === null) manages all zones;
 * Zone Admin manages strictly their assigned zoneId.
 */
export function canManageZone(
  session: {
    role: "ADMIN" | "SECURITY_SUPERVISOR" | "GUARD" | "RECEPTION" | "STAFF";
    zoneId?: string | null;
  },
  targetZoneId: string,
): boolean {
  if (session.role !== "ADMIN") return false;
  if (!session.zoneId) return true; // Super Admin
  return session.zoneId === targetZoneId;
}

/**
 * Prevents horizontal/vertical privilege escalation in user management:
 * - Super Admin (zoneId === null) may manage all accounts.
 * - Zone Admin may manage ONLY accounts inside their own zone and NEVER Super Admins.
 */
export function canAdminManageUser(
  actor: {
    role: "ADMIN" | "SECURITY_SUPERVISOR" | "GUARD" | "RECEPTION" | "STAFF";
    zoneId?: string | null;
  },
  target: {
    role: "ADMIN" | "SECURITY_SUPERVISOR" | "GUARD" | "RECEPTION" | "STAFF";
    zoneId?: string | null;
  },
): boolean {
  if (actor.role !== "ADMIN") return false;
  if (!actor.zoneId) return true; // Super Admin
  if (target.role === "ADMIN" && !target.zoneId) return false; // Never modify Super Admin
  return target.zoneId === actor.zoneId;
}

/**
 * Checks whether a vehicle is currently locked from new bookings or pickups.
 */
export function assertVehicleBookable(vehicle: {
  status: string;
  isActive: boolean;
  licensePlate: string;
}): { ok: true } | { ok: false; reason: string } {
  if (!vehicle.isActive || vehicle.status === "RETIRED") {
    return {
      ok: false,
      reason: `รถทะเบียน ${vehicle.licensePlate} ปิดการใช้งานหรือปลดระวางแล้ว`,
    };
  }
  if (vehicle.status === "MAINTENANCE") {
    return {
      ok: false,
      reason: `รถทะเบียน ${vehicle.licensePlate} อยู่ระหว่างส่งซ่อม/เข้าศูนย์ ไม่สามารถจองหรือเบิกใช้ได้จนกว่าจะซ่อมเสร็จ`,
    };
  }
  return { ok: true };
}

/**
 * Detects time overlap between [startA, endA] and any existing [startB, endB].
 */
export function hasTimeRangeOverlap(
  startA: Date,
  endA: Date,
  existingRanges: Array<{ startTime: Date; endTime: Date }>,
): boolean {
  const aStart = startA.getTime();
  const aEnd = endA.getTime();
  return existingRanges.some((r) => {
    const bStart = r.startTime.getTime();
    const bEnd = r.endTime.getTime();
    return aStart < bEnd && aEnd > bStart;
  });
}

/**
 * Validates odometer reading and returns computed trip distance.
 */
export function validateTripReturnMileage(
  startMileage: number,
  endMileage: number,
): { ok: true; distanceKm: number } | { ok: false; error: string } {
  if (!Number.isFinite(endMileage) || endMileage < 0) {
    return { ok: false, error: "เลขไมล์ขาเข้าไม่ถูกต้อง" };
  }
  if (endMileage < startMileage) {
    return {
      ok: false,
      error: `เลขไมล์ขาเข้า (${endMileage.toLocaleString()}) ต้องไม่น้อยกว่าเลขไมล์ขาออก (${startMileage.toLocaleString()})`,
    };
  }
  return { ok: true, distanceKm: Math.round(endMileage - startMileage) };
}

export interface FleetVehicleAlert {
  code:
    | "TAX_EXPIRED"
    | "TAX_EXPIRING"
    | "PRB_EXPIRED"
    | "PRB_EXPIRING"
    | "INSURANCE_EXPIRED"
    | "INSURANCE_EXPIRING"
    | "SERVICE_OVERDUE"
    | "SERVICE_DUE_SOON";
  level: "DANGER" | "WARNING";
  label: string;
}

/**
 * Computes expiry alerts (Tax, PRB, Insurance within 30 days) and mileage service alerts (within 1,000 km).
 */
export function computeVehicleAlerts(
  vehicle: {
    currentMileage: number;
    nextServiceMileage?: number | null;
    taxExpiryDate?: Date | string | null;
    prbExpiryDate?: Date | string | null;
    insuranceExpiryDate?: Date | string | null;
  },
  now: Date = new Date(),
  warnDays: number = 30,
  serviceWarnKm: number = 1000,
): FleetVehicleAlert[] {
  const alerts: FleetVehicleAlert[] = [];
  const msPerDay = 24 * 60 * 60 * 1000;

  const checkDate = (
    raw: Date | string | null | undefined,
    labelPrefix: string,
    expiredCode: FleetVehicleAlert["code"],
    expiringCode: FleetVehicleAlert["code"],
  ) => {
    if (!raw) return;
    const d = typeof raw === "string" ? new Date(raw) : raw;
    if (Number.isNaN(d.getTime())) return;
    const daysLeft = Math.ceil((d.getTime() - now.getTime()) / msPerDay);
    if (daysLeft < 0) {
      alerts.push({
        code: expiredCode,
        level: "DANGER",
        label: `${labelPrefix}หมดอายุแล้ว (${Math.abs(daysLeft)} วัน)`,
      });
    } else if (daysLeft <= warnDays) {
      alerts.push({
        code: expiringCode,
        level: "WARNING",
        label: `${labelPrefix}จะหมดอายุใน ${daysLeft} วัน`,
      });
    }
  };

  checkDate(vehicle.taxExpiryDate, "ภาษีประจำปี", "TAX_EXPIRED", "TAX_EXPIRING");
  checkDate(vehicle.prbExpiryDate, "พ.ร.บ. ", "PRB_EXPIRED", "PRB_EXPIRING");
  checkDate(
    vehicle.insuranceExpiryDate,
    "ประกันภัย",
    "INSURANCE_EXPIRED",
    "INSURANCE_EXPIRING",
  );

  if (
    vehicle.nextServiceMileage != null &&
    vehicle.nextServiceMileage > 0
  ) {
    const remainingKm = vehicle.nextServiceMileage - vehicle.currentMileage;
    if (remainingKm <= 0) {
      alerts.push({
        code: "SERVICE_OVERDUE",
        level: "DANGER",
        label: `เกินรอบเช็กระยะแล้ว (${Math.abs(remainingKm).toLocaleString()} กม.)`,
      });
    } else if (remainingKm <= serviceWarnKm) {
      alerts.push({
        code: "SERVICE_DUE_SOON",
        level: "WARNING",
        label: `ใกล้ถึงรอบเช็กระยะ (อีก ${remainingKm.toLocaleString()} กม.)`,
      });
    }
  }

  return alerts;
}
