import { describe, expect, it } from "vitest";
import {
  buildCheckpointQrValue,
  buildGuardPostQrValue,
  createCheckpointSchema,
  createSecurityIncidentSchema,
  createShiftTemplateSchema,
  evaluatePatrolSessionState,
  evaluateShiftCheckInLateness,
  formatGuardCode,
  parseCheckpointQr,
  parseGuardPostQr,
  patrolSyncBatchSchema,
} from "../guard-control";

describe("Guard Control — QR Codes & Formatters", () => {
  it("builds and parses Guard Post and Patrol Checkpoint QR payloads", () => {
    const postQr = buildGuardPostQrValue("POST-GATE-1", "SECRET123");
    expect(parseGuardPostQr(postQr)).toEqual({
      code: "POST-GATE-1",
      qrSecret: "SECRET123",
    });
    expect(parseGuardPostQr("post-lobby-a")).toEqual({
      code: "POST-LOBBY-A",
    });

    const cpQr = buildCheckpointQrValue("CP-03", "CP-03-ELEC");
    expect(parseCheckpointQr(cpQr)).toEqual({
      code: "CP-03",
      qrSecret: "CP-03-ELEC",
    });
    expect(parseCheckpointQr("cp-05")).toEqual({ code: "CP-05" });
  });

  it("formats PAT and SEC daily sequence codes", () => {
    expect(formatGuardCode("PAT", "20261226", 1)).toBe("PAT-20261226-001");
    expect(formatGuardCode("SEC", "20261226", 14)).toBe("SEC-20261226-014");
  });
});

describe("Guard Attendance — Shift Lateness Evaluation (Asia/Bangkok)", () => {
  it("marks early and within-grace check-ins as on time", () => {
    // Shift starts 06:00, grace 15m -> 05:50 and 06:15 are on-time
    expect(
      evaluateShiftCheckInLateness({
        checkInAt: new Date("2026-12-26T05:50:00+07:00"),
        shiftStartHHMM: "06:00",
        graceLateMin: 15,
      }),
    ).toEqual({ isLate: false, lateMinutes: 0 });

    expect(
      evaluateShiftCheckInLateness({
        checkInAt: new Date("2026-12-26T06:15:00+07:00"),
        shiftStartHHMM: "06:00",
        graceLateMin: 15,
      }),
    ).toEqual({ isLate: false, lateMinutes: 0 });
  });

  it("detects late arrival after grace period and across midnight wrap-around", () => {
    expect(
      evaluateShiftCheckInLateness({
        checkInAt: new Date("2026-12-26T06:28:00+07:00"),
        shiftStartHHMM: "06:00",
        graceLateMin: 15,
      }),
    ).toEqual({ isLate: true, lateMinutes: 28 });

    // Night shift starting at 23:45, guard arrives 00:10 (+25m late)
    expect(
      evaluateShiftCheckInLateness({
        checkInAt: new Date("2026-12-27T00:10:00+07:00"),
        shiftStartHHMM: "23:45",
        graceLateMin: 15,
      }),
    ).toEqual({ isLate: true, lateMinutes: 25 });
  });
});

describe("Guard Tour — Session Completion & Overdue Detection", () => {
  const dueAt = new Date("2026-12-26T10:45:00+07:00");

  it("tracks IN_PROGRESS, COMPLETED, and INCOMPLETE_OVERDUE accurately", () => {
    expect(
      evaluatePatrolSessionState({
        expectedCount: 5,
        uniqueScannedCount: 3,
        dueAt,
        now: new Date("2026-12-26T10:30:00+07:00"),
      }),
    ).toBe("IN_PROGRESS");

    expect(
      evaluatePatrolSessionState({
        expectedCount: 5,
        uniqueScannedCount: 5,
        dueAt,
        now: new Date("2026-12-26T10:40:00+07:00"),
      }),
    ).toBe("COMPLETED");

    expect(
      evaluatePatrolSessionState({
        expectedCount: 5,
        uniqueScannedCount: 2,
        dueAt,
        now: new Date("2026-12-26T10:50:00+07:00"),
      }),
    ).toBe("INCOMPLETE_OVERDUE");
  });
});

describe("Guard Control — Zod Schema Validation", () => {
  it("validates checkpoint, shift template, patrol sync batch, and incident payloads", () => {
    expect(
      createCheckpointSchema.safeParse({ code: "CP-06", name: "ดาดฟ้าอาคาร A" })
        .success,
    ).toBe(true);
    expect(
      createCheckpointSchema.safeParse({ code: "CP 06!", name: "Invalid" })
        .success,
    ).toBe(false);

    expect(
      createShiftTemplateSchema.safeParse({
        name: "กะเช้า",
        startTimeHHMM: "06:00",
        endTimeHHMM: "18:00",
        graceLateMin: 15,
      }).success,
    ).toBe(true);

    expect(
      patrolSyncBatchSchema.safeParse({
        scans: [
          {
            clientScanId: "uuid-scan-001",
            sessionId: "sess-1",
            checkpointQr: "VAL-CP:CP-01:SECRET",
            scannedAt: new Date().toISOString(),
            wasOfflineSync: true,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      createSecurityIncidentSchema.safeParse({
        category: "SAFETY_HAZARD",
        severity: "HIGH",
        title: "พบงูบริเวณโรงจอดรถ",
        location: "ลานจอดรถชั้น B1",
        description: "กั้นพื้นที่และประสานงานจับสัตว์มีพิษแล้ว",
      }).success,
    ).toBe(true);
  });
});
