import ExcelJS from "exceljs";
import {
  VEHICLE_CATEGORY_LABELS,
  VEHICLE_TYPE_LABELS,
} from "./constants";
import { formatBangkokDateTime, formatDurationThai } from "./log-id";

export interface ExportLogRow {
  logCode: string;
  licensePlate: string;
  province: string;
  vehicleType: string;
  registeredCategory?: string | null;
  purpose: string;
  destination?: string | null;
  contactPerson?: string | null;
  visitorName?: string | null;
  status: string;
  entryTime: Date;
  exitTime?: Date | null;
  durationMinutes?: number | null;
  guardInName: string;
  guardOutName?: string | null;
  notes?: string | null;
}

const HEADERS = [
  "รหัสบันทึก",
  "ทะเบียนรถ",
  "จังหวัด",
  "ประเภทรถ",
  "กลุ่มรถในระบบ",
  "วัตถุประสงค์",
  "แผนก / จุดหมาย",
  "ผู้ติดต่อ",
  "ชื่อผู้มาติดต่อ",
  "สถานะ",
  "เวลาเข้า",
  "เวลาออก",
  "ระยะเวลาที่อยู่ด้านใน",
  "รปภ. ผู้บันทึกเข้า",
  "รปภ. ผู้บันทึกออก",
  "หมายเหตุ",
];

function rowToCells(row: ExportLogRow): string[] {
  return [
    row.logCode,
    row.licensePlate,
    row.province,
    VEHICLE_TYPE_LABELS[row.vehicleType] ?? row.vehicleType,
    row.registeredCategory
      ? (VEHICLE_CATEGORY_LABELS[row.registeredCategory] ??
        row.registeredCategory)
      : "ผู้มาติดต่อทั่วไป",
    row.purpose,
    row.destination ?? "",
    row.contactPerson ?? "",
    row.visitorName ?? "",
    row.status === "INSIDE" ? "อยู่ด้านใน" : "ออกแล้ว",
    formatBangkokDateTime(row.entryTime),
    row.exitTime ? formatBangkokDateTime(row.exitTime) : "-",
    row.durationMinutes != null ? formatDurationThai(row.durationMinutes) : "-",
    row.guardInName,
    row.guardOutName ?? "-",
    row.notes ?? "",
  ];
}

function escapeCsvCell(value: string): string {
  // Guard against CSV formula injection in Excel
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Generates a UTF-8 CSV with BOM (\uFEFF) so Thai characters open cleanly in Microsoft Excel on Windows.
 */
export function generateCsvWithBom(rows: ExportLogRow[]): string {
  const lines = [
    HEADERS.map(escapeCsvCell).join(","),
    ...rows.map((row) => rowToCells(row).map(escapeCsvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/**
 * Generates a formatted Excel (.xlsx) workbook buffer using ExcelJS.
 */
export async function generateExcelBuffer(
  rows: ExportLogRow[],
  meta: { companyName: string; dateRangeLabel?: string },
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Vehicle Access Log System";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("ประวัติรถเข้า-ออก", {
    views: [{ state: "frozen", ySplit: 3 }],
  });

  // Title banner
  sheet.mergeCells("A1:P1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = `รายงานประวัติรถเข้า-ออก — ${meta.companyName}`;
  titleCell.font = { name: "Tahoma", size: 14, bold: true, color: { argb: "FF0F172A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).height = 28;

  // Subtitle / Date range
  sheet.mergeCells("A2:P2");
  const subCell = sheet.getCell("A2");
  subCell.value = `ช่วงข้อมูล: ${meta.dateRangeLabel || "ทั้งหมด"} | จำนวน ${rows.length} รายการ | ส่งออกเมื่อ ${formatBangkokDateTime(new Date())}`;
  subCell.font = { name: "Tahoma", size: 10, color: { argb: "FF475569" } };
  sheet.getRow(2).height = 20;

  // Table header
  const headerRow = sheet.addRow(HEADERS);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Tahoma", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // Data rows
  rows.forEach((row, index) => {
    const excelRow = sheet.addRow(rowToCells(row));
    excelRow.height = 20;
    const isEven = index % 2 === 1;
    excelRow.eachCell((cell) => {
      cell.font = { name: "Tahoma", size: 10, color: { argb: "FF1E293B" } };
      if (isEven) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cell.border = {
        top: { style: "hair", color: { argb: "FFE2E8F0" } },
        bottom: { style: "hair", color: { argb: "FFE2E8F0" } },
        left: { style: "hair", color: { argb: "FFE2E8F0" } },
        right: { style: "hair", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  // Set sensible column widths
  const widths = [20, 16, 18, 22, 20, 26, 22, 18, 20, 13, 18, 18, 18, 18, 18, 28];
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
