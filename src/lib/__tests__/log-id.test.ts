import { describe, it, expect } from "vitest";
import {
  formatLogCode,
  getBangkokDateKey,
  normalizeLicensePlate,
} from "../log-id";

describe("log-id utilities", () => {
  it("normalizes Thai and alphanumeric license plates consistently", () => {
    expect(normalizeLicensePlate("กข 1234")).toBe("กข1234");
    expect(normalizeLicensePlate(" 3กท-8899 ")).toBe("3กท8899");
    expect(normalizeLicensePlate("ab-1234")).toBe("AB1234");
    expect(normalizeLicensePlate("1กฉ 7742").endsWith("7742")).toBe(true);
  });

  it("computes YYYYMMDD date key strictly in Asia/Bangkok (UTC+7)", () => {
    // 2026-12-16 17:30 UTC is 2026-12-17 00:30 in Bangkok (+7)
    const utcLateEvening = new Date("2026-12-16T17:30:00Z");
    expect(getBangkokDateKey(utcLateEvening)).toBe("20261217");

    // 2026-12-16 16:59 UTC is still 2026-12-16 23:59 in Bangkok (+7)
    const utcBeforeMidnightBkk = new Date("2026-12-16T16:59:00Z");
    expect(getBangkokDateKey(utcBeforeMidnightBkk)).toBe("20261216");
  });

  it("formats LOG-YYYYMMDD-XXX with zero padding and supports >999", () => {
    expect(formatLogCode("20261216", 1)).toBe("LOG-20261216-001");
    expect(formatLogCode("20261216", 42)).toBe("LOG-20261216-042");
    expect(formatLogCode("20261216", 1205)).toBe("LOG-20261216-1205");
  });
});
