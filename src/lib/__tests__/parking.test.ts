import { describe, expect, it } from "vitest";
import {
  calculateParkingFee,
  crc16Ccitt,
  generatePromptPayPayload,
  type ParkingRateRuleInput,
} from "../parking";

const CAR_RULE: ParkingRateRuleInput = {
  vehicleType: "CAR",
  gracePeriodMin: 30,
  hourlyRateThb: 20,
  roundUpAfterMin: 15,
  dailyMaxThb: 200,
  overnightFeeThb: 200,
  isActive: true,
};

describe("Smart Parking Fee Calculation Engine", () => {
  it("waives fee within grace period", () => {
    const entry = new Date("2026-12-26T09:00:00+07:00");
    const exit = new Date("2026-12-26T09:28:00+07:00");
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      rule: CAR_RULE,
    });
    expect(res.durationMinutes).toBe(28);
    expect(res.netAmountThb).toBe(0);
    expect(res.waivedReason).toContain("30");
  });

  it("charges hourly rate with roundUpAfterMin threshold", () => {
    const entry = new Date("2026-12-26T09:00:00+07:00");
    // 1h 40m = 100m -> minus 30m grace = 70m billable -> 1h 10m (10 <= 15) => 1 hr = 20 THB
    const exit1 = new Date("2026-12-26T10:40:00+07:00");
    const r1 = calculateParkingFee({
      entryTime: entry,
      exitTime: exit1,
      rule: CAR_RULE,
    });
    expect(r1.billableMinutes).toBe(70);
    expect(r1.billableHours).toBe(1);
    expect(r1.netAmountThb).toBe(20);

    // 2h 00m = 120m -> minus 30m grace = 90m billable -> 1h 30m (30 > 15) => 2 hrs = 40 THB
    const exit2 = new Date("2026-12-26T11:00:00+07:00");
    const r2 = calculateParkingFee({
      entryTime: entry,
      exitTime: exit2,
      rule: CAR_RULE,
    });
    expect(r2.billableHours).toBe(2);
    expect(r2.netAmountThb).toBe(40);
  });

  it("applies E-Stamp partial free hours and records discountThb", () => {
    const entry = new Date("2026-12-26T09:00:00+07:00");
    // 3h 30m = 210m -> without stamp: 180m billable = 3 hrs = 60 THB
    // with FREE_2H (120m): 90m billable = 2 hrs = 40 THB -> discount = 20 THB
    const exit = new Date("2026-12-26T12:30:00+07:00");
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      rule: CAR_RULE,
      stampPolicy: {
        id: "p1",
        code: "FREE_2H",
        label: "ประทับตราจอดฟรี 2 ชั่วโมง",
        freeMinutes: 120,
        waiveAllFee: false,
      },
    });
    expect(res.grossAmountThb).toBe(60);
    expect(res.netAmountThb).toBe(40);
    expect(res.discountThb).toBe(20);
  });

  it("waives entire fee including overnight when stampPolicy.waiveAllFee is true", () => {
    const entry = new Date("2026-12-25T20:00:00+07:00");
    const exit = new Date("2026-12-26T10:00:00+07:00");
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      rule: CAR_RULE,
      stampPolicy: {
        id: "p-all",
        code: "FREE_ALL_DAY",
        label: "ยกเว้นค่าจอดทั้งหมด (VIP)",
        freeMinutes: 0,
        waiveAllFee: true,
      },
    });
    expect(res.isOvernight).toBe(true);
    expect(res.grossAmountThb).toBeGreaterThan(200);
    expect(res.netAmountThb).toBe(0);
    expect(res.discountThb).toBe(res.grossAmountThb);
  });

  it("adds overnight surcharge and respects daily max cap", () => {
    const entry = new Date("2026-12-25T10:00:00+07:00");
    const exit = new Date("2026-12-26T09:00:00+07:00"); // 23h -> capped at 200 + 200 overnight = 400
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      rule: CAR_RULE,
    });
    expect(res.isOvernight).toBe(true);
    expect(res.overnightDays).toBe(1);
    expect(res.netAmountThb).toBe(400);
  });

  it("auto-exempts registered EMPLOYEE, COMPANY, and VIP vehicles", () => {
    const entry = new Date("2026-12-26T08:00:00+07:00");
    const exit = new Date("2026-12-26T17:00:00+07:00");
    for (const cat of ["EMPLOYEE", "COMPANY", "VIP"]) {
      const res = calculateParkingFee({
        entryTime: entry,
        exitTime: exit,
        rule: CAR_RULE,
        registeredVehicleCategory: cat,
      });
      expect(res.netAmountThb).toBe(0);
    }
  });
});

describe("Thai PromptPay EMVCo QR Generator", () => {
  it("computes standard CRC-16/CCITT-FALSE checksum", () => {
    // Official CRC-16/CCITT-FALSE check vector for "123456789" is 0x29B1
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });

  it("generates valid EMVCo payload for 10-digit Thai mobile number with amount", () => {
    const payload = generatePromptPayPayload("081-234-5678", 60);
    expect(payload).not.toBeNull();
    expect(payload!).toContain("000201");
    expect(payload!).toContain("010212"); // Dynamic QR
    expect(payload!).toContain("A000000677010111");
    expect(payload!).toContain("01130066812345678");
    expect(payload!).toContain("5303764"); // THB
    expect(payload!).toContain("540560.00");
    expect(payload!).toContain("5802TH");
    // Verify trailing CRC matches recomputed CRC
    const body = payload!.slice(0, -4);
    const crc = payload!.slice(-4);
    expect(crc16Ccitt(body)).toBe(crc);
  });

  it("generates valid EMVCo payload for 13-digit corporate Tax ID", () => {
    const payload = generatePromptPayPayload("0105559999999", 120);
    expect(payload).not.toBeNull();
    expect(payload!).toContain("02130105559999999");
    expect(payload!).toContain("5406120.00");
    expect(crc16Ccitt(payload!.slice(0, -4))).toBe(payload!.slice(-4));
  });

  it("returns null for invalid PromptPay IDs", () => {
    expect(generatePromptPayPayload("12345", 50)).toBeNull();
    expect(generatePromptPayPayload("", 50)).toBeNull();
  });
});
