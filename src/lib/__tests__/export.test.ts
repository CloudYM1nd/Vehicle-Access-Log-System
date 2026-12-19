import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { generateCsvWithBom, generateExcelBuffer } from "../export";

const sampleRows = [
  {
    logCode: "LOG-20261216-001",
    licensePlate: "กข 1234",
    province: "กรุงเทพมหานคร",
    vehicleType: "CAR",
    registeredCategory: "EMPLOYEE",
    purpose: "มาประชุม, ติดต่อสำนักงาน",
    destination: "ฝ่ายไอที (IT)",
    contactPerson: "คุณสมชาย",
    visitorName: "คุณณัฐพล",
    status: "EXITED",
    entryTime: new Date("2026-12-16T02:00:00Z"),
    exitTime: new Date("2026-12-16T03:30:00Z"),
    durationMinutes: 90,
    guardInName: "รปภ. สมชาย",
    guardOutName: "รปภ. สมชาย",
    notes: "=HYPERLINK(\"http://evil\")",
  },
];

describe("export utilities (CSV & Excel)", () => {
  it("generates UTF-8 BOM CSV with proper quoting and formula injection defense", () => {
    const csv = generateCsvWithBom(sampleRows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("รหัสบันทึก,ทะเบียนรถ,จังหวัด");
    // Comma inside purpose must be double-quoted
    expect(csv).toContain('"มาประชุม, ติดต่อสำนักงาน"');
    // Leading '=' formula in notes must be prefixed with single quote
    expect(csv).toContain("'=HYPERLINK(");
  });

  it("generates a valid .xlsx workbook readable by ExcelJS", async () => {
    const buf = await generateExcelBuffer(sampleRows, {
      companyName: "บริษัท ทดสอบ จำกัด",
      dateRangeLabel: "2026-12-16 ถึง 2026-12-16",
    });

    expect(buf.byteLength).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    const ws = wb.getWorksheet("ประวัติรถเข้า-ออก");
    expect(ws).toBeDefined();
    expect(ws?.getCell("A1").value).toContain("บริษัท ทดสอบ จำกัด");
    expect(ws?.getCell("A4").value).toBe("LOG-20261216-001");
    expect(ws?.getCell("B4").value).toBe("กข 1234");
  });
});
