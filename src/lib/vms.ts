import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { getBangkokDateKey } from "./log-id";
import { photoUploadInputSchema, VEHICLE_TYPE_ENUM } from "./validators";
import type { AppUserRole } from "./session-token";

export type VmsCodePrefix = "PRE" | "VIS" | "PKG";

export function formatVmsCode(
  prefix: VmsCodePrefix,
  dateKey: string,
  seq: number,
): string {
  return `${prefix}-${dateKey}-${String(seq).padStart(3, "0")}`;
}

export async function generateNextVmsCode(
  tx: Prisma.TransactionClient,
  prefix: VmsCodePrefix,
  now: Date = new Date(),
): Promise<string> {
  const dateKey = getBangkokDateKey(now);
  const seqKey = `${prefix}-${dateKey}`;
  const seq = await tx.dailySequence.upsert({
    where: { dateKey: seqKey },
    update: { lastNumber: { increment: 1 } },
    create: { dateKey: seqKey, lastNumber: 1 },
  });
  return formatVmsCode(prefix, dateKey, seq.lastNumber);
}

export function generateOpaqueToken(bytes = 20): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashQrSecret(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function buildPreRegQrValue(preRegCode: string, inviteToken: string): string {
  return `VAL-PRE:${preRegCode}:${inviteToken}`;
}

export function buildPassQrValue(passCode: string, publicToken: string): string {
  return `VAL-PASS:${passCode}:${publicToken}`;
}

export type ParsedQrScan =
  | { kind: "PRE_REG"; code?: string; token?: string }
  | { kind: "VISITOR_PASS"; code?: string; token?: string }
  | { kind: "VEHICLE_LOG"; code: string }
  | { kind: "RAW_SEARCH"; query: string };

/**
 * Parses QR code strings scanned via camera or USB keyboard-wedge scanners.
 * Supports structured VAL-PRE / VAL-PASS tokens, full URLs (/pass/[token], /invite/[token]),
 * and direct code lookups (PRE-..., VIS-..., LOG-...).
 */
export function parseScannedQrPayload(rawInput: string): ParsedQrScan {
  const text = rawInput.trim();
  if (!text) return { kind: "RAW_SEARCH", query: "" };

  if (text.startsWith("VAL-PRE:")) {
    const [, code, token] = text.split(":");
    return {
      kind: "PRE_REG",
      code: code?.trim() || undefined,
      token: token?.trim() || undefined,
    };
  }

  if (text.startsWith("VAL-PASS:")) {
    const [, code, token] = text.split(":");
    return {
      kind: "VISITOR_PASS",
      code: code?.trim() || undefined,
      token: token?.trim() || undefined,
    };
  }

  // Handle full URLs like https://gate.company.co.th/pass/<token> or /invite/<token>
  const passUrlMatch = /\/pass\/([A-Za-z0-9_-]+)/.exec(text);
  if (passUrlMatch) {
    return { kind: "VISITOR_PASS", token: passUrlMatch[1] };
  }

  const inviteUrlMatch = /\/invite\/([A-Za-z0-9_-]+)/.exec(text);
  if (inviteUrlMatch) {
    return { kind: "PRE_REG", token: inviteUrlMatch[1] };
  }

  const upper = text.toUpperCase();
  if (/^PRE-\d{8}-\d+$/.test(upper)) {
    return { kind: "PRE_REG", code: upper };
  }
  if (/^VIS-\d{8}-\d+$/.test(upper)) {
    return { kind: "VISITOR_PASS", code: upper };
  }
  if (/^LOG-\d{8}-\d+$/.test(upper)) {
    return { kind: "VEHICLE_LOG", code: upper };
  }

  return { kind: "RAW_SEARCH", query: text };
}

export function canUseStampPolicy(
  role: AppUserRole,
  allowedRolesCsv: string,
): boolean {
  if (role === "ADMIN") return true;
  const allowed = allowedRolesCsv
    .split(",")
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);
  return allowed.includes(role);
}

export function evaluatePreRegEligibility(
  preReg: {
    status: string;
    validFrom: Date;
    validUntil: Date;
    maxEntries: number;
    usedEntries: number;
  },
  now: Date = new Date(),
): { ok: true } | { ok: false; reason: string } {
  if (preReg.status === "CANCELLED") {
    return { ok: false, reason: "คำเชิญล่วงหน้านี้ถูกยกเลิกแล้ว" };
  }
  if (preReg.status === "DRAFT_INVITE") {
    return {
      ok: false,
      reason: "ผู้มาติดต่อยังไม่ได้กรอกข้อมูลลงทะเบียนล่วงหน้าให้ครบถ้วน",
    };
  }
  if (preReg.status === "EXPIRED" || now.getTime() > preReg.validUntil.getTime()) {
    return { ok: false, reason: "QR Pass ลงทะเบียนล่วงหน้านี้หมดอายุแล้ว" };
  }
  if (now.getTime() < preReg.validFrom.getTime()) {
    return {
      ok: false,
      reason: "QR Pass นี้ยังไม่ถึงช่วงเวลาที่อนุญาตให้เข้าพื้นที่",
    };
  }
  if (preReg.status === "USED" || preReg.usedEntries >= preReg.maxEntries) {
    return {
      ok: false,
      reason: `QR Pass นี้ถูกใช้งานครบจำนวนครั้งที่กำหนดแล้ว (${preReg.usedEntries}/${preReg.maxEntries})`,
    };
  }
  return { ok: true };
}

export const createPreRegSchema = z.object({
  mode: z.enum(["DIRECT", "SELF_REGISTER_LINK"]).default("DIRECT"),
  type: z.enum(["SINGLE_VISIT", "MULTI_DAY"]).default("SINGLE_VISIT"),
  visitorName: z.string().trim().max(120).optional().nullable(),
  visitorCompany: z.string().trim().max(120).optional().nullable(),
  visitorPhone: z.string().trim().max(30).optional().nullable(),
  visitorEmail: z
    .string()
    .trim()
    .email("รูปแบบอีเมลไม่ถูกต้อง")
    .max(150)
    .optional()
    .nullable()
    .or(z.literal("")),
  expectedPlate: z.string().trim().max(30).optional().nullable(),
  expectedProvince: z.string().trim().max(60).optional().nullable(),
  expectedVehicleType: VEHICLE_TYPE_ENUM.optional().nullable(),
  purpose: z.string().trim().min(1, "กรุณาระบุวัตถุประสงค์").max(120),
  destination: z.string().trim().max(120).optional().nullable(),
  validFrom: z.string().min(1, "กรุณาระบุวันเวลาเริ่มต้น"),
  validUntil: z.string().min(1, "กรุณาระบุวันเวลาสิ้นสุด"),
  maxEntries: z.coerce.number().int().min(1).max(100).default(1),
  requirePreApproval: z.boolean().optional().default(false),
  defaultStampPolicyId: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const publicFillPreRegSchema = z.object({
  visitorName: z.string().trim().min(2, "กรุณากรอกชื่อ-นามสกุลผู้มาติดต่อ").max(120),
  visitorCompany: z.string().trim().max(120).optional().nullable(),
  visitorPhone: z.string().trim().min(6, "กรุณากรอกเบอร์โทรศัพท์ติดต่อ").max(30),
  visitorEmail: z
    .string()
    .trim()
    .email("รูปแบบอีเมลไม่ถูกต้อง")
    .max(150)
    .optional()
    .nullable()
    .or(z.literal("")),
  expectedPlate: z.string().trim().max(30).optional().nullable(),
  expectedProvince: z.string().trim().max(60).optional().nullable(),
  expectedVehicleType: VEHICLE_TYPE_ENUM.optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createVisitorPassSchema = z.object({
  entryMode: z.enum(["VEHICLE", "WALK_IN", "VEHICLE_AND_LOBBY"]).default("WALK_IN"),
  preRegistrationId: z.string().trim().optional().nullable(),
  vehicleLogId: z.string().trim().optional().nullable(),
  hostUserId: z.string().trim().optional().nullable(),
  hostName: z.string().trim().max(120).optional().nullable(),
  hostDepartment: z.string().trim().max(120).optional().nullable(),
  visitorName: z.string().trim().min(1, "กรุณากรอกชื่อผู้มาติดต่อ").max(120),
  visitorCompany: z.string().trim().max(120).optional().nullable(),
  visitorPhone: z.string().trim().max(30).optional().nullable(),
  visitorCount: z.coerce.number().int().min(1).max(100).default(1),
  purpose: z.string().trim().min(1, "กรุณาระบุวัตถุประสงค์").max(120),
  destination: z.string().trim().max(120).optional().nullable(),
  badgeNumber: z.string().trim().max(40).optional().nullable(),
  requireHostApproval: z.boolean().optional().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
  idCardPhoto: photoUploadInputSchema.optional().nullable(),
  visitorPhoto: photoUploadInputSchema.optional().nullable(),
});

export const eStampActionSchema = z.object({
  action: z.enum(["PRE_ENTRY_APPROVE", "PRE_ENTRY_REJECT", "EXIT_PARKING_STAMP"]),
  stampPolicyId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(400).optional().nullable(),
});
