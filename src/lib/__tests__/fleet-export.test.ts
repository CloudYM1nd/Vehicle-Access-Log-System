import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import {
  generateFleetExcelBuffer,
  generateFleetTripsCsvWithBom,
} from "../fleet-export";

describe("Fleet monthly Excel (3 sheets) & CSV export", () => {
  const sampleTrips = [
    {
      tripCode: "TRP-20261220-001",
      licensePlate: "กท 5001",
      province: "กรุงเทพมหานคร",
      zoneName: "โซนสำนักงานใหญ่ (HQ)",
      driverName: "คุณธนกฤต พนักงานขาย",
      driverDepartment: "ฝ่ายขายและการตลาด",
      purpose: "พบลูกค้า",
      destination: "ชลบุรี",
      status: "COMPLETED",
      startMileage: 49350,
      endMileage: 49510,
      distanceKm: 160,
      fuelLevelOut: "3/4",
      fuelLevelIn: "1/2",
      fuelCost: 800,
      tollCost: 120,
      otherCost: 0,
      staffCheckoutAt: new Date("2026-12-20T02:00:00Z"),
      gateOutTime: new Date("2026-12-20T02:05:00Z"),
      guardOutName: "รปภ. สมชาย",
      gateInTime: new Date("2026-12-20T08:00:00Z"),
      guardInName: "รปภ. สมชาย",
      staffReturnAt: new Date("2026-12-20T08:10:00Z"),
      damageNotesOut: "ปกติ",
      damageNotesIn: "ปกติ",
    },
  ];

  it("generates UTF-8 BOM CSV for Fleet trips", () => {
    const csv = generateFleetTripsCsvWithBom(sampleTrips);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("TRP-20261220-001");
    expect(csv).toContain("กท 5001");
  });

  it("generates a 3-sheet Excel workbook readable by ExcelJS", async () => {
    const buf = await generateFleetExcelBuffer({
      companyName: "บริษัท ทดสอบ จำกัด",
      dateRangeLabel: "2026-12-01 ถึง 2026-12-31",
      zoneLabel: "โซนสำนักงานใหญ่ (HQ)",
      vehicleSummaries: [
        {
          licensePlate: "กท 5001",
          province: "กรุงเทพมหานคร",
          zoneName: "โซนสำนักงานใหญ่ (HQ)",
          brandModel: "Toyota Altis",
          status: "AVAILABLE",
          currentMileage: 49510,
          tripCount: 1,
          totalDistanceKm: 160,
          totalFuelCost: 800,
          totalTollCost: 120,
          totalMaintenanceCost: 4500,
        },
      ],
      trips: sampleTrips,
      maintenanceAndIncidents: [
        {
          code: "MNT-20261220-001",
          recordKind: "MAINTENANCE",
          licensePlate: "กท 5001",
          zoneName: "โซนสำนักงานใหญ่ (HQ)",
          typeOrSeverity: "SCHEDULED_SERVICE",
          vendorOrLocation: "ศูนย์โตโยต้า",
          description: "เช็กระยะ 50,000 กม.",
          date: new Date("2026-12-20T03:00:00Z"),
          cost: 4500,
          status: "COMPLETED",
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "สรุปรายคัน",
      "ประวัติการใช้รถ",
      "ซ่อมบำรุงและอุบัติเหตุ",
    ]);
    expect(wb.getWorksheet("สรุปรายคัน")?.getCell("A4").value).toBe("กท 5001");
    expect(wb.getWorksheet("ประวัติการใช้รถ")?.getCell("A2").value).toBe(
      "TRP-20261220-001",
    );
    expect(wb.getWorksheet("ซ่อมบำรุงและอุบัติเหตุ")?.getCell("A2").value).toBe(
      "MNT-20261220-001",
    );
  });
});
