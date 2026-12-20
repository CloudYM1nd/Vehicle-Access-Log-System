import ExcelJS from "exceljs";
import { formatBangkokDateTime } from "./log-id";
import {
  COMPANY_VEHICLE_STATUS_META,
  INCIDENT_SEVERITY_META,
  MAINTENANCE_TYPE_LABELS,
  TRIP_STATUS_META,
} from "./fleet";

export interface FleetVehicleSummaryRow {
  licensePlate: string;
  province: string;
  zoneName: string;
  brandModel: string;
  status: string;
  currentMileage: number;
  tripCount: number;
  totalDistanceKm: number;
  totalFuelCost: number;
  totalTollCost: number;
  totalMaintenanceCost: number;
}

export interface FleetTripExportRow {
  tripCode: string;
  licensePlate: string;
  province: string;
  zoneName: string;
  driverName: string;
  driverDepartment?: string | null;
  purpose: string;
  destination: string;
  status: string;
  startMileage: number;
  endMileage?: number | null;
  distanceKm?: number | null;
  fuelLevelOut: string;
  fuelLevelIn?: string | null;
  fuelCost?: number | null;
  tollCost?: number | null;
  otherCost?: number | null;
  staffCheckoutAt: Date;
  gateOutTime?: Date | null;
  guardOutName?: string | null;
  gateInTime?: Date | null;
  guardInName?: string | null;
  staffReturnAt?: Date | null;
  damageNotesOut?: string | null;
  damageNotesIn?: string | null;
}

export interface FleetMaintenanceExportRow {
  code: string;
  recordKind: "MAINTENANCE" | "INCIDENT";
  licensePlate: string;
  zoneName: string;
  typeOrSeverity: string;
  vendorOrLocation: string;
  description: string;
  date: Date;
  cost?: number | null;
  status: string;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

const TRIP_HEADERS = [
  "รหัสทริป",
  "ทะเบียนรถ",
  "จังหวัด",
  "โซนรถ",
  "ผู้ขับขี่ (พนักงาน)",
  "แผนก",
  "วัตถุประสงค์",
  "จุดหมาย",
  "สถานะ",
  "ไมล์ขาออก",
  "ไมล์ขาเข้า",
  "ระยะทาง (กม.)",
  "น้ำมันออก",
  "น้ำมันเข้า",
  "ค่าน้ำมัน (บาท)",
  "ค่าทางด่วน (บาท)",
  "ค่าใช้จ่ายอื่น (บาท)",
  "เวลาพนักงานเบิก",
  "เวลาออกป้อม (รปภ.)",
  "รปภ. ปล่อยรถ",
  "เวลาเข้าป้อม (รปภ.)",
  "รปภ. รับรถ",
  "เวลาพนักงานคืนรถ",
  "หมายเหตุตำหนิขาออก",
  "หมายเหตุตำหนิขาเข้า",
];

function tripToRow(t: FleetTripExportRow): Array<string | number> {
  return [
    t.tripCode,
    t.licensePlate,
    t.province,
    t.zoneName,
    t.driverName,
    t.driverDepartment ?? "",
    t.purpose,
    t.destination,
    TRIP_STATUS_META[t.status]?.label ?? t.status,
    t.startMileage,
    t.endMileage ?? "",
    t.distanceKm ?? "",
    t.fuelLevelOut,
    t.fuelLevelIn ?? "",
    t.fuelCost ?? 0,
    t.tollCost ?? 0,
    t.otherCost ?? 0,
    formatBangkokDateTime(t.staffCheckoutAt),
    t.gateOutTime ? formatBangkokDateTime(t.gateOutTime) : "-",
    t.guardOutName ?? "-",
    t.gateInTime ? formatBangkokDateTime(t.gateInTime) : "-",
    t.guardInName ?? "-",
    t.staffReturnAt ? formatBangkokDateTime(t.staffReturnAt) : "-",
    t.damageNotesOut ?? "",
    t.damageNotesIn ?? "",
  ];
}

export function generateFleetTripsCsvWithBom(trips: FleetTripExportRow[]): string {
  const lines = [
    TRIP_HEADERS.map(escapeCsvCell).join(","),
    ...trips.map((t) =>
      tripToRow(t)
        .map((c) => escapeCsvCell(String(c)))
        .join(","),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { name: "Tahoma", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
}

export async function generateFleetExcelBuffer(params: {
  companyName: string;
  dateRangeLabel: string;
  zoneLabel: string;
  vehicleSummaries: FleetVehicleSummaryRow[];
  trips: FleetTripExportRow[];
  maintenanceAndIncidents: FleetMaintenanceExportRow[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Vehicle Access Log System — Company Fleet";
  workbook.created = new Date();

  // Sheet 1: Vehicle Monthly Summary
  const s1 = workbook.addWorksheet("สรุปรายคัน", {
    views: [{ state: "frozen", ySplit: 3 }],
  });
  s1.mergeCells("A1:K1");
  s1.getCell("A1").value = `รายงานสรุปการใช้รถบริษัท — ${params.companyName}`;
  s1.getCell("A1").font = { name: "Tahoma", size: 14, bold: true };
  s1.mergeCells("A2:K2");
  s1.getCell("A2").value = `โซน: ${params.zoneLabel} | ช่วงข้อมูล: ${params.dateRangeLabel} | ส่งออกเมื่อ ${formatBangkokDateTime(new Date())}`;
  s1.getCell("A2").font = { name: "Tahoma", size: 10, color: { argb: "FF475569" } };

  const s1Header = s1.addRow([
    "ทะเบียนรถ",
    "จังหวัด",
    "โซน",
    "ยี่ห้อ / รุ่น",
    "สถานะปัจจุบัน",
    "เลขไมล์ล่าสุด",
    "จำนวนเที่ยว",
    "ระยะทางรวม (กม.)",
    "ค่าน้ำมันรวม (บาท)",
    "ค่าทางด่วนรวม (บาท)",
    "ค่าซ่อมบำรุงรวม (บาท)",
  ]);
  styleHeaderRow(s1Header);

  params.vehicleSummaries.forEach((v) => {
    s1.addRow([
      v.licensePlate,
      v.province,
      v.zoneName,
      v.brandModel,
      COMPANY_VEHICLE_STATUS_META[v.status]?.label ?? v.status,
      v.currentMileage,
      v.tripCount,
      v.totalDistanceKm,
      v.totalFuelCost,
      v.totalTollCost,
      v.totalMaintenanceCost,
    ]);
  });
  [16, 18, 18, 22, 18, 15, 13, 18, 18, 18, 20].forEach((w, idx) => {
    s1.getColumn(idx + 1).width = w;
  });

  // Sheet 2: Trip Ledger
  const s2 = workbook.addWorksheet("ประวัติการใช้รถ", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const s2Header = s2.addRow(TRIP_HEADERS);
  styleHeaderRow(s2Header);
  params.trips.forEach((t) => {
    s2.addRow(tripToRow(t));
  });
  [18, 15, 16, 16, 22, 18, 24, 22, 22, 12, 12, 14, 11, 11, 14, 14, 14, 18, 18, 18, 18, 18, 18, 24, 24].forEach(
    (w, idx) => {
      s2.getColumn(idx + 1).width = w;
    },
  );

  // Sheet 3: Maintenance & Incidents
  const s3 = workbook.addWorksheet("ซ่อมบำรุงและอุบัติเหตุ", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const s3Header = s3.addRow([
    "รหัส",
    "ประเภทเอกสาร",
    "ทะเบียนรถ",
    "โซน",
    "หมวดซ่อม / ความรุนแรง",
    "อู่-ศูนย์บริการ / สถานที่",
    "รายละเอียด",
    "วันที่",
    "ค่าใช้จ่าย (บาท)",
    "สถานะ",
  ]);
  styleHeaderRow(s3Header);
  params.maintenanceAndIncidents.forEach((m) => {
    s3.addRow([
      m.code,
      m.recordKind === "MAINTENANCE" ? "ส่งซ่อม/บำรุงรักษา" : "แจ้งอุบัติเหตุ",
      m.licensePlate,
      m.zoneName,
      m.recordKind === "MAINTENANCE"
        ? (MAINTENANCE_TYPE_LABELS[m.typeOrSeverity] ?? m.typeOrSeverity)
        : (INCIDENT_SEVERITY_META[m.typeOrSeverity]?.label ?? m.typeOrSeverity),
      m.vendorOrLocation,
      m.description,
      formatBangkokDateTime(m.date),
      m.cost ?? 0,
      m.status,
    ]);
  });
  [18, 20, 15, 16, 24, 24, 34, 18, 16, 18].forEach((w, idx) => {
    s3.getColumn(idx + 1).width = w;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
