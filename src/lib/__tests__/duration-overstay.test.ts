import { describe, it, expect } from "vitest";
import {
  calculateDurationMinutes,
  formatDurationThai,
  getOverstayStatus,
} from "../log-id";

describe("duration and overstay calculations", () => {
  it("calculates duration minutes accurately and clamps negative values", () => {
    const start = new Date("2026-12-16T02:00:00Z");
    const end = new Date("2026-12-16T04:35:00Z");
    expect(calculateDurationMinutes(start, end)).toBe(155);
    expect(calculateDurationMinutes(end, start)).toBe(0);
  });

  it("formats Thai duration strings readably", () => {
    expect(formatDurationThai(0)).toBe("น้อยกว่า 1 นาที");
    expect(formatDurationThai(45)).toBe("45 นาที");
    expect(formatDurationThai(125)).toBe("2 ชม. 5 นาที");
    expect(formatDurationThai(1500)).toBe("1 วัน 1 ชม.");
    expect(formatDurationThai(null)).toBe("-");
  });

  it("flags overstay when exceeding configured hours", () => {
    const entry = new Date("2026-12-16T02:00:00Z"); // 09:00 BKK
    const underLimit = new Date("2026-12-16T05:30:00Z"); // 12:30 BKK (3.5h)
    const overLimit = new Date("2026-12-16T06:15:00Z"); // 13:15 BKK (4.25h)

    expect(getOverstayStatus(entry, 4, underLimit)).toEqual({
      isOverstay: false,
      isOvernight: false,
      elapsedMinutes: 210,
    });

    expect(getOverstayStatus(entry, 4, overLimit)).toEqual({
      isOverstay: true,
      isOvernight: false,
      elapsedMinutes: 255,
    });
  });

  it("flags overnight vehicles across Asia/Bangkok midnight even under 4 hours", () => {
    const entry = new Date("2026-12-16T16:00:00Z"); // 23:00 BKK Dec 16
    const now = new Date("2026-12-16T18:00:00Z"); // 01:00 BKK Dec 17 (2h elapsed, next day!)

    const res = getOverstayStatus(entry, 4, now);
    expect(res.isOvernight).toBe(true);
    expect(res.isOverstay).toBe(true);
    expect(res.elapsedMinutes).toBe(120);
  });
});
