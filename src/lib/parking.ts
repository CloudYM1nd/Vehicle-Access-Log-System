import { z } from "zod";
import { calculateDurationMinutes, getBangkokDateKey } from "./log-id";
import { VEHICLE_TYPE_ENUM } from "./validators";

export interface ParkingRateRuleInput {
  vehicleType: string;
  gracePeriodMin: number;
  hourlyRateThb: number;
  roundUpAfterMin: number;
  dailyMaxThb?: number | null;
  overnightFeeThb: number;
  isActive: boolean;
}

export interface ParkingStampPolicyInput {
  id: string;
  code: string;
  label: string;
  freeMinutes: number;
  waiveAllFee: boolean;
}

export interface ParkingFeeCalculation {
  durationMinutes: number;
  isOvernight: boolean;
  overnightDays: number;
  graceMinutes: number;
  stampFreeMinutes: number;
  freeMinutesApplied: number;
  billableMinutes: number;
  billableHours: number;
  grossAmountThb: number;
  discountThb: number;
  netAmountThb: number;
  waivedReason: string | null;
  stampLabel: string | null;
}

function computeHourlyCost(
  billableMinutes: number,
  hourlyRateThb: number,
  roundUpAfterMin: number,
  dailyMaxThb?: number | null,
): { billableHours: number; amount: number } {
  if (billableMinutes <= 0 || hourlyRateThb <= 0) {
    return { billableHours: 0, amount: 0 };
  }
  const fullHours = Math.floor(billableMinutes / 60);
  const remainder = billableMinutes % 60;
  let billableHours = fullHours;
  if (fullHours === 0) {
    billableHours = 1;
  } else if (remainder > roundUpAfterMin) {
    billableHours += 1;
  }

  let amount = billableHours * hourlyRateThb;
  if (dailyMaxThb != null && dailyMaxThb > 0) {
    // Cap per 24h block
    const days = Math.max(1, Math.ceil(billableHours / 24));
    amount = Math.min(amount, days * dailyMaxThb);
  }
  return { billableHours, amount };
}

/**
 * Pure Smart Parking calculation engine.
 * Applies registered-vehicle exemptions, grace period, E-Stamp discounts/waivers,
 * hourly rounding rules, daily maximum cap, and overnight fee.
 */
export function calculateParkingFee(params: {
  entryTime: Date;
  exitTime?: Date;
  rule: ParkingRateRuleInput | null;
  stampPolicy?: ParkingStampPolicyInput | null;
  registeredVehicleCategory?: string | null;
  parkingEnabled?: boolean;
}): ParkingFeeCalculation {
  const exitTime = params.exitTime ?? new Date();
  const durationMinutes = calculateDurationMinutes(params.entryTime, exitTime);
  const entryKey = getBangkokDateKey(params.entryTime);
  const exitKey = getBangkokDateKey(exitTime);
  const isOvernight = exitKey > entryKey;

  // Approximate number of calendar nights crossed in Bangkok time
  const entryDate = new Date(
    `${entryKey.slice(0, 4)}-${entryKey.slice(4, 6)}-${entryKey.slice(6, 8)}T00:00:00+07:00`,
  );
  const exitDate = new Date(
    `${exitKey.slice(0, 4)}-${exitKey.slice(4, 6)}-${exitKey.slice(6, 8)}T00:00:00+07:00`,
  );
  const overnightDays = isOvernight
    ? Math.max(1, Math.round((exitDate.getTime() - entryDate.getTime()) / 86_400_000))
    : 0;

  if (params.parkingEnabled === false) {
    return {
      durationMinutes,
      isOvernight,
      overnightDays,
      graceMinutes: 0,
      stampFreeMinutes: 0,
      freeMinutesApplied: durationMinutes,
      billableMinutes: 0,
      billableHours: 0,
      grossAmountThb: 0,
      discountThb: 0,
      netAmountThb: 0,
      waivedReason: "ระบบเก็บค่าจอดรถปิดใช้งานอยู่",
      stampLabel: params.stampPolicy?.label ?? null,
    };
  }

  if (
    params.registeredVehicleCategory &&
    ["EMPLOYEE", "COMPANY", "VIP"].includes(params.registeredVehicleCategory)
  ) {
    return {
      durationMinutes,
      isOvernight,
      overnightDays,
      graceMinutes: 0,
      stampFreeMinutes: 0,
      freeMinutesApplied: durationMinutes,
      billableMinutes: 0,
      billableHours: 0,
      grossAmountThb: 0,
      discountThb: 0,
      netAmountThb: 0,
      waivedReason: `รถลงทะเบียนประเภท ${params.registeredVehicleCategory} ได้รับสิทธิ์ยกเว้นค่าจอด`,
      stampLabel: params.stampPolicy?.label ?? null,
    };
  }

  const rule = params.rule;
  if (!rule || !rule.isActive) {
    return {
      durationMinutes,
      isOvernight,
      overnightDays,
      graceMinutes: 0,
      stampFreeMinutes: 0,
      freeMinutesApplied: durationMinutes,
      billableMinutes: 0,
      billableHours: 0,
      grossAmountThb: 0,
      discountThb: 0,
      netAmountThb: 0,
      waivedReason: "ไม่มีเงื่อนไขเก็บค่าจอดสำหรับรถประเภทนี้",
      stampLabel: params.stampPolicy?.label ?? null,
    };
  }

  const graceMinutes = Math.max(0, rule.gracePeriodMin);
  const overnightCharge =
    isOvernight && rule.overnightFeeThb > 0
      ? overnightDays * rule.overnightFeeThb
      : 0;

  // Gross cost before any E-Stamp (still respects grace period)
  const grossBillableMin = Math.max(0, durationMinutes - graceMinutes);
  const grossCalc = computeHourlyCost(
    grossBillableMin,
    rule.hourlyRateThb,
    rule.roundUpAfterMin,
    rule.dailyMaxThb,
  );
  const grossAmountThb = grossCalc.amount + overnightCharge;

  if (params.stampPolicy?.waiveAllFee) {
    return {
      durationMinutes,
      isOvernight,
      overnightDays,
      graceMinutes,
      stampFreeMinutes: durationMinutes,
      freeMinutesApplied: durationMinutes,
      billableMinutes: 0,
      billableHours: 0,
      grossAmountThb,
      discountThb: grossAmountThb,
      netAmountThb: 0,
      waivedReason: params.stampPolicy.label,
      stampLabel: params.stampPolicy.label,
    };
  }

  const stampFreeMinutes = Math.max(0, params.stampPolicy?.freeMinutes ?? 0);
  // Effective free window: max(graceMinutes, stampFreeMinutes) when stamp grants a total free period,
  // or grace + stamp when both apply. In Thai office buildings, a "Free 2h E-Stamp" typically replaces
  // the short 30m grace period with 120m total free parking.
  const freeMinutesApplied = Math.max(graceMinutes, stampFreeMinutes);
  const billableMinutes = Math.max(0, durationMinutes - freeMinutesApplied);
  const netCalc = computeHourlyCost(
    billableMinutes,
    rule.hourlyRateThb,
    rule.roundUpAfterMin,
    rule.dailyMaxThb,
  );
  const netAmountThb = netCalc.amount + overnightCharge;
  const discountThb = Math.max(0, grossAmountThb - netAmountThb);

  const waivedReason =
    netAmountThb === 0
      ? stampFreeMinutes > graceMinutes && params.stampPolicy
        ? params.stampPolicy.label
        : `จอดภายในเวลาฟรี ${graceMinutes} นาที`
      : null;

  return {
    durationMinutes,
    isOvernight,
    overnightDays,
    graceMinutes,
    stampFreeMinutes,
    freeMinutesApplied,
    billableMinutes,
    billableHours: netCalc.billableHours,
    grossAmountThb,
    discountThb,
    netAmountThb,
    waivedReason,
    stampLabel: params.stampPolicy?.label ?? null,
  };
}

// ============================================================
// Thai PromptPay EMVCo QR Payload Generator (Pure TypeScript)
// ============================================================

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

/**
 * Computes CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF)
 * per EMVCo Merchant-Presented QR Code Specification.
 */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Generates an EMVCo-compliant Thai PromptPay QR payload string.
 * Supports 10-digit Thai mobile number, 13-digit National ID / Tax ID, and 15-digit e-Wallet ID.
 */
export function generatePromptPayPayload(
  rawPromptPayId: string,
  amountThb?: number,
): string | null {
  const digits = rawPromptPayId.replace(/[^0-9]/g, "");
  if (!digits) return null;

  let targetSubTag: string;
  let targetValue: string;

  if (digits.length === 10 && digits.startsWith("0")) {
    // Thai mobile phone: 0066 + 9 remaining digits
    targetSubTag = "01";
    targetValue = `0066${digits.slice(1)}`;
  } else if (digits.length === 13) {
    // Thai National ID or Corporate Tax ID
    targetSubTag = "02";
    targetValue = digits;
  } else if (digits.length === 15) {
    // PromptPay e-Wallet ID
    targetSubTag = "03";
    targetValue = digits;
  } else {
    return null;
  }

  const merchantAccount =
    tlv("00", "A000000677010111") + tlv(targetSubTag, targetValue);

  const hasAmount =
    typeof amountThb === "number" && Number.isFinite(amountThb) && amountThb > 0;

  const segments = [
    tlv("00", "01"), // Payload Format Indicator
    tlv("01", hasAmount ? "12" : "11"), // 12 = Dynamic (with amount), 11 = Static
    tlv("29", merchantAccount), // PromptPay Merchant Account Info
    tlv("58", "TH"), // Country Code
    tlv("53", "764"), // Transaction Currency (THB)
  ];

  if (hasAmount) {
    segments.push(tlv("54", amountThb.toFixed(2)));
  }

  const payloadWithoutCrc = `${segments.join("")}6304`;
  const checksum = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${checksum}`;
}

export const parkingRateRuleUpdateSchema = z.object({
  vehicleType: VEHICLE_TYPE_ENUM,
  name: z.string().trim().min(1).max(100),
  gracePeriodMin: z.coerce.number().int().min(0).max(1440),
  hourlyRateThb: z.coerce.number().int().min(0).max(5000),
  roundUpAfterMin: z.coerce.number().int().min(0).max(59),
  dailyMaxThb: z.coerce.number().int().min(0).max(50000).nullable().optional(),
  overnightFeeThb: z.coerce.number().int().min(0).max(10000),
  isActive: z.boolean(),
});

export const parkingStampPolicySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "รหัสสิทธิ์ต้องเป็น A-Z, 0-9 หรือ _ เท่านั้น"),
  label: z.string().trim().min(2).max(120),
  freeMinutes: z.coerce.number().int().min(0).max(1440),
  waiveAllFee: z.boolean().default(false),
  allowedRoles: z.string().trim().min(1).max(200),
  isActive: z.boolean().default(true),
});

export const parkingCheckoutSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
  paymentMethod: z
    .enum(["FREE_WAIVED", "CASH", "PROMPTPAY_QR", "COMPANY_BILLING"])
    .optional(),
  promptPayRef: z.string().trim().max(120).optional().nullable(),
  waiveNote: z.string().trim().max(300).optional().nullable(),
});
