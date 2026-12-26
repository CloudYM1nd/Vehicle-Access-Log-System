import { describe, expect, it } from "vitest";
import {
  canUseStampPolicy,
  evaluatePreRegEligibility,
  parseScannedQrPayload,
} from "../vms";
import { parseUsersCsv } from "../validators";
import { getDefaultHomeRoute } from "../session-token";

describe("VMS QR Scanner Payload Parser", () => {
  it("parses structured VAL-PRE and VAL-PASS payloads", () => {
    expect(parseScannedQrPayload("VAL-PRE:PRE-20261226-001:abcToken123")).toEqual({
      kind: "PRE_REG",
      code: "PRE-20261226-001",
      token: "abcToken123",
    });
    expect(parseScannedQrPayload("VAL-PASS:VIS-20261226-005:passTok999")).toEqual({
      kind: "VISITOR_PASS",
      code: "VIS-20261226-005",
      token: "passTok999",
    });
  });

  it("parses full Digital Pass & Invite URLs as well as direct codes", () => {
    expect(
      parseScannedQrPayload("https://gate.company.co.th/pass/tok_xyz_123"),
    ).toEqual({
      kind: "VISITOR_PASS",
      token: "tok_xyz_123",
    });
    expect(
      parseScannedQrPayload("https://gate.company.co.th/invite/inv_abc_999"),
    ).toEqual({
      kind: "PRE_REG",
      token: "inv_abc_999",
    });
    expect(parseScannedQrPayload("pre-20261226-009")).toEqual({
      kind: "PRE_REG",
      code: "PRE-20261226-009",
    });
    expect(parseScannedQrPayload("VIS-20261226-011")).toEqual({
      kind: "VISITOR_PASS",
      code: "VIS-20261226-011",
    });
    expect(parseScannedQrPayload("LOG-20261226-003")).toEqual({
      kind: "VEHICLE_LOG",
      code: "LOG-20261226-003",
    });
  });
});

describe("Pre-Registration Eligibility & E-Stamp Role Policy", () => {
  const now = new Date("2026-12-26T10:00:00+07:00");
  const validFrom = new Date("2026-12-26T08:00:00+07:00");
  const validUntil = new Date("2026-12-26T18:00:00+07:00");

  it("approves active multi-day contractor pass within valid window and quota", () => {
    const res = evaluatePreRegEligibility(
      {
        status: "ACTIVE",
        validFrom,
        validUntil,
        maxEntries: 5,
        usedEntries: 2,
      },
      now,
    );
    expect(res.ok).toBe(true);
  });

  it("blocks draft, cancelled, expired, early, and exhausted pre-registrations", () => {
    expect(
      evaluatePreRegEligibility(
        { status: "DRAFT_INVITE", validFrom, validUntil, maxEntries: 1, usedEntries: 0 },
        now,
      ).ok,
    ).toBe(false);
    expect(
      evaluatePreRegEligibility(
        { status: "CANCELLED", validFrom, validUntil, maxEntries: 1, usedEntries: 0 },
        now,
      ).ok,
    ).toBe(false);
    expect(
      evaluatePreRegEligibility(
        { status: "ACTIVE", validFrom, validUntil, maxEntries: 1, usedEntries: 1 },
        now,
      ).ok,
    ).toBe(false);
    expect(
      evaluatePreRegEligibility(
        {
          status: "ACTIVE",
          validFrom,
          validUntil,
          maxEntries: 1,
          usedEntries: 0,
        },
        new Date("2026-12-26T07:00:00+07:00"),
      ).ok,
    ).toBe(false);
    expect(
      evaluatePreRegEligibility(
        {
          status: "ACTIVE",
          validFrom,
          validUntil,
          maxEntries: 1,
          usedEntries: 0,
        },
        new Date("2026-12-26T19:00:00+07:00"),
      ).ok,
    ).toBe(false);
  });

  it("enforces role permissions on E-Stamp policies and routes all 5 roles properly", () => {
    expect(canUseStampPolicy("ADMIN", "RECEPTION")).toBe(true);
    expect(canUseStampPolicy("STAFF", "STAFF,RECEPTION,ADMIN")).toBe(true);
    expect(canUseStampPolicy("STAFF", "RECEPTION,SECURITY_SUPERVISOR,ADMIN")).toBe(false);
    expect(canUseStampPolicy("RECEPTION", "RECEPTION,SECURITY_SUPERVISOR,ADMIN")).toBe(true);

    expect(getDefaultHomeRoute("ADMIN")).toBe("/dashboard");
    expect(getDefaultHomeRoute("SECURITY_SUPERVISOR")).toBe("/inside");
    expect(getDefaultHomeRoute("GUARD")).toBe("/check-in");
    expect(getDefaultHomeRoute("RECEPTION")).toBe("/reception");
    expect(getDefaultHomeRoute("STAFF")).toBe("/portal");
  });
});

describe("CSV Bulk User Import Parser (Local Auth)", () => {
  it("parses valid rows across all 5 roles and flags weak passwords", () => {
    const csv = `username,fullName,password,role,department,email,phone,employeeCode,buildingFloor
staff_a,คุณเอ พนักงาน,Pass2026,STAFF,ฝ่ายขาย,a@company.co.th,0811112222,EMP-1,ชั้น 3
recep_b,คุณบี ต้อนรับ,Recep2026,RECEPTION,ประชาสัมพันธ์,,021112222,REC-2,ชั้น 1
bad_pw,รหัสอ่อน,1234,STAFF,IT,,,,`;

    const res = parseUsersCsv(csv);
    expect(res.validRows).toHaveLength(2);
    expect(res.validRows[0]?.role).toBe("STAFF");
    expect(res.validRows[1]?.role).toBe("RECEPTION");
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]?.rowNumber).toBe(4);
  });
});
