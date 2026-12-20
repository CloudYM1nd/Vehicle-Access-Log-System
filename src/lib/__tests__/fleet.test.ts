import { describe, it, expect } from "vitest";
import {
  assertVehicleBookable,
  canManageZone,
  computeVehicleAlerts,
  formatFleetCode,
  hasTimeRangeOverlap,
  validateTripReturnMileage,
} from "../fleet";

describe("Company Fleet domain rules", () => {
  it("formats BK/TRP/INC/MNT codes cleanly", () => {
    expect(formatFleetCode("BK", "20261220", 1)).toBe("BK-20261220-001");
    expect(formatFleetCode("TRP", "20261220", 12)).toBe("TRP-20261220-012");
    expect(formatFleetCode("INC", "20261220", 5)).toBe("INC-20261220-005");
    expect(formatFleetCode("MNT", "20261220", 104)).toBe("MNT-20261220-104");
  });

  it("enforces Zone Admin scoping while allowing Super Admin across all zones", () => {
    expect(canManageZone({ role: "ADMIN", zoneId: null }, "zone-hq")).toBe(true);
    expect(canManageZone({ role: "ADMIN", zoneId: null }, "zone-plant")).toBe(true);

    expect(canManageZone({ role: "ADMIN", zoneId: "zone-hq" }, "zone-hq")).toBe(true);
    expect(canManageZone({ role: "ADMIN", zoneId: "zone-hq" }, "zone-plant")).toBe(false);

    expect(canManageZone({ role: "GUARD", zoneId: "zone-hq" }, "zone-hq")).toBe(false);
    expect(canManageZone({ role: "STAFF", zoneId: "zone-hq" }, "zone-hq")).toBe(false);
  });

  it("enforces Maintenance Lock blocking bookings/pickups until repair completes", () => {
    expect(
      assertVehicleBookable({
        status: "MAINTENANCE",
        isActive: true,
        licensePlate: "กท 5009",
      }).ok,
    ).toBe(false);

    expect(
      assertVehicleBookable({
        status: "RETIRED",
        isActive: true,
        licensePlate: "กท 5009",
      }).ok,
    ).toBe(false);

    expect(
      assertVehicleBookable({
        status: "AVAILABLE",
        isActive: true,
        licensePlate: "กท 5001",
      }).ok,
    ).toBe(true);
  });

  it("detects booking time overlaps accurately", () => {
    const existing = [
      {
        startTime: new Date("2026-12-21T09:00:00+07:00"),
        endTime: new Date("2026-12-21T13:00:00+07:00"),
      },
    ];

    // Overlapping
    expect(
      hasTimeRangeOverlap(
        new Date("2026-12-21T11:00:00+07:00"),
        new Date("2026-12-21T15:00:00+07:00"),
        existing,
      ),
    ).toBe(true);

    // Back-to-back non-overlapping (starts right at 13:00)
    expect(
      hasTimeRangeOverlap(
        new Date("2026-12-21T13:00:00+07:00"),
        new Date("2026-12-21T17:00:00+07:00"),
        existing,
      ),
    ).toBe(false);
  });

  it("validates return odometer and computes distanceKm", () => {
    expect(validateTripReturnMileage(50000, 49990).ok).toBe(false);
    expect(validateTripReturnMileage(50000, 50125)).toEqual({
      ok: true,
      distanceKm: 125,
    });
  });

  it("computes tax/PRB/insurance expiry and mileage service alerts", () => {
    const now = new Date("2026-12-20T00:00:00Z");
    const alerts = computeVehicleAlerts(
      {
        currentMileage: 49500,
        nextServiceMileage: 50000, // 500km remaining -> SERVICE_DUE_SOON
        taxExpiryDate: new Date("2026-12-15T00:00:00Z"), // expired -> TAX_EXPIRED
        prbExpiryDate: new Date("2027-01-05T00:00:00Z"), // 16 days -> PRB_EXPIRING
        insuranceExpiryDate: new Date("2027-06-01T00:00:00Z"), // ok
      },
      now,
    );

    const codes = alerts.map((a) => a.code);
    expect(codes).toContain("TAX_EXPIRED");
    expect(codes).toContain("PRB_EXPIRING");
    expect(codes).toContain("SERVICE_DUE_SOON");
    expect(codes).not.toContain("INSURANCE_EXPIRING");
  });
});
