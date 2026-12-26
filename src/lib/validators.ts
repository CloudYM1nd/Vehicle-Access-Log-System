import { z } from "zod";
import { normalizeLicensePlate } from "./log-id";

export const VEHICLE_TYPE_ENUM = z.enum([
  "CAR",
  "MOTORCYCLE",
  "PICKUP_TRUCK",
  "TAXI_RIDER",
  "OTHER",
]);

export const VEHICLE_CATEGORY_ENUM = z.enum([
  "EMPLOYEE",
  "COMPANY",
  "VIP",
  "BLACKLIST",
]);

export const loginSchema = z.object({
  username: z.string().trim().min(1, "กรุณากรอกชื่อผู้ใช้"),
  password: z.string().min(1, "กรุณากรอกรหัสผ่าน"),
});

export const photoUploadInputSchema = z.object({
  dataUrl: z.string().min(20),
  isMasked: z.boolean().optional().default(false),
});

export const checkInSchema = z.object({
  licensePlate: z
    .string()
    .trim()
    .min(2, "กรุณากรอกเลขทะเบียนรถ")
    .max(30, "เลขทะเบียนรถยาวเกินไป"),
  province: z.string().trim().min(1, "กรุณาเลือกจังหวัด").max(60),
  vehicleType: VEHICLE_TYPE_ENUM.default("CAR"),
  purpose: z.string().trim().min(1, "กรุณาระบุวัตถุประสงค์").max(120),
  destination: z.string().trim().max(120).optional().nullable(),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  visitorName: z.string().trim().max(120).optional().nullable(),
  visitorCompany: z.string().trim().max(120).optional().nullable(),
  visitorPhone: z.string().trim().max(30).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  registeredVehicleId: z.string().trim().optional().nullable(),
  preRegistrationId: z.string().trim().optional().nullable(),
  hostUserId: z.string().trim().optional().nullable(),
  requireHostApproval: z.boolean().optional().default(false),
  createVisitorPass: z.boolean().optional().default(true),
  vehiclePhoto: photoUploadInputSchema.optional().nullable(),
  idCardPhoto: photoUploadInputSchema.optional().nullable(),
});

export const checkOutSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
  paymentMethod: z
    .enum(["FREE_WAIVED", "CASH", "PROMPTPAY_QR", "COMPANY_BILLING"])
    .optional(),
  promptPayRef: z.string().trim().max(120).optional().nullable(),
});

export const updateLogSchema = z.object({
  licensePlate: z.string().trim().min(2).max(30).optional(),
  province: z.string().trim().min(1).max(60).optional(),
  vehicleType: VEHICLE_TYPE_ENUM.optional(),
  purpose: z.string().trim().min(1).max(120).optional(),
  destination: z.string().trim().max(120).optional().nullable(),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  visitorName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const deleteLogSchema = z.object({
  reason: z.string().trim().min(2, "กรุณาระบุเหตุผลการลบรายการ").max(300),
});

export const createVehicleSchema = z.object({
  licensePlate: z
    .string()
    .trim()
    .min(2, "กรุณากรอกเลขทะเบียนรถ")
    .max(30, "เลขทะเบียนรถยาวเกินไป"),
  province: z.string().trim().min(1, "กรุณาเลือกจังหวัด").max(60),
  vehicleType: VEHICLE_TYPE_ENUM.default("CAR"),
  category: VEHICLE_CATEGORY_ENUM.default("EMPLOYEE"),
  brandModel: z.string().trim().max(80).optional().nullable(),
  color: z.string().trim().max(40).optional().nullable(),
  ownerName: z.string().trim().min(1, "กรุณากรอกชื่อเจ้าของรถ / ผู้รับผิดชอบ").max(120),
  department: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateVehicleSchema = createVehicleSchema.partial();

export const strongPasswordSchema = z
  .string()
  .min(8, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร")
  .max(100, "รหัสผ่านยาวเกินไป")
  .regex(/[A-Za-z]/, "รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษอย่างน้อย 1 ตัว")
  .regex(/[0-9]/, "รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "กรุณากรอกรหัสผ่านเดิม"),
  newPassword: strongPasswordSchema,
});

export const USER_ROLE_ENUM = z.enum([
  "ADMIN",
  "SECURITY_SUPERVISOR",
  "GUARD",
  "RECEPTION",
  "STAFF",
]);

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร")
    .max(40)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข . _ หรือ - เท่านั้น",
    ),
  fullName: z.string().trim().min(1, "กรุณากรอกชื่อ-นามสกุล").max(120),
  password: strongPasswordSchema,
  role: USER_ROLE_ENUM.default("GUARD"),
  department: z.string().trim().max(120).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("รูปแบบอีเมลไม่ถูกต้อง")
    .max(150)
    .optional()
    .nullable()
    .or(z.literal("")),
  phone: z.string().trim().max(30).optional().nullable(),
  employeeCode: z.string().trim().max(40).optional().nullable(),
  buildingFloor: z.string().trim().max(80).optional().nullable(),
  zoneId: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  password: strongPasswordSchema.optional(),
  role: USER_ROLE_ENUM.optional(),
  department: z.string().trim().max(120).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("รูปแบบอีเมลไม่ถูกต้อง")
    .max(150)
    .optional()
    .nullable()
    .or(z.literal("")),
  phone: z.string().trim().max(30).optional().nullable(),
  employeeCode: z.string().trim().max(40).optional().nullable(),
  buildingFloor: z.string().trim().max(80).optional().nullable(),
  zoneId: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const updateSettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(150).optional(),
  overstayHours: z.coerce.number().int().min(1).max(72).optional(),
  idPhotoRetentionDays: z.coerce.number().int().min(1).max(365).optional(),
  vehiclePhotoRetentionDays: z.coerce.number().int().min(1).max(730).optional(),
  guardCanViewOwnIdPhoto: z.boolean().optional(),
  parkingEnabled: z.boolean().optional(),
  parkingPromptPayId: z.string().trim().max(30).optional(),
  parkingPromptPayName: z.string().trim().max(120).optional(),
  thermalSlipWidth: z.enum(["58mm", "80mm"]).optional(),
});

export interface ParsedVehicleCsvRow {
  rowNumber: number;
  licensePlate: string;
  plateNormalized: string;
  province: string;
  vehicleType: "CAR" | "MOTORCYCLE" | "PICKUP_TRUCK" | "TAXI_RIDER" | "OTHER";
  category: "EMPLOYEE" | "COMPANY" | "VIP" | "BLACKLIST";
  brandModel?: string;
  color?: string;
  ownerName: string;
  department?: string;
  phone?: string;
  notes?: string;
}

/**
 * Parses CSV text for bulk importing RegisteredVehicle entries.
 * Expected columns:
 * licensePlate,province,vehicleType,category,ownerName,department,brandModel,color,phone,notes
 */
export function parseVehiclesCsv(csvText: string): {
  validRows: ParsedVehicleCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
} {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return { validRows: [], errors: [{ rowNumber: 0, message: "ไฟล์ CSV ว่างเปล่า" }] };
  }

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { validRows: [], errors: [{ rowNumber: 0, message: "ไม่พบข้อมูลในไฟล์ CSV" }] };
  }

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  // Detect optional header line
  const firstCells = parseLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells[0]?.includes("plate") ||
    firstCells[0]?.includes("ทะเบียน") ||
    firstCells[1]?.includes("province") ||
    firstCells[1]?.includes("จังหวัด");

  const startIdx = hasHeader ? 1 : 0;
  const validRows: ParsedVehicleCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const rowNumber = i + 1;
    const cols = parseLine(lines[i]);
    const [
      licensePlate = "",
      province = "กรุงเทพมหานคร",
      rawType = "CAR",
      rawCategory = "EMPLOYEE",
      ownerName = "",
      department = "",
      brandModel = "",
      color = "",
      phone = "",
      notes = "",
    ] = cols;

    const parsed = createVehicleSchema.safeParse({
      licensePlate,
      province: province || "กรุงเทพมหานคร",
      vehicleType: rawType.toUpperCase() || "CAR",
      category: rawCategory.toUpperCase() || "EMPLOYEE",
      ownerName,
      department: department || undefined,
      brandModel: brandModel || undefined,
      color: color || undefined,
      phone: phone || undefined,
      notes: notes || undefined,
    });

    if (!parsed.success) {
      errors.push({
        rowNumber,
        message: parsed.error.issues.map((iss) => iss.message).join(", "),
      });
      continue;
    }

    validRows.push({
      rowNumber,
      licensePlate: parsed.data.licensePlate,
      plateNormalized: normalizeLicensePlate(parsed.data.licensePlate),
      province: parsed.data.province,
      vehicleType: parsed.data.vehicleType,
      category: parsed.data.category,
      ownerName: parsed.data.ownerName,
      department: parsed.data.department ?? undefined,
      brandModel: parsed.data.brandModel ?? undefined,
      color: parsed.data.color ?? undefined,
      phone: parsed.data.phone ?? undefined,
      notes: parsed.data.notes ?? undefined,
    });
  }

  return { validRows, errors };
}

export interface ParsedUserCsvRow {
  rowNumber: number;
  username: string;
  fullName: string;
  password: string;
  role: "ADMIN" | "SECURITY_SUPERVISOR" | "GUARD" | "RECEPTION" | "STAFF";
  department?: string;
  email?: string;
  phone?: string;
  employeeCode?: string;
  buildingFloor?: string;
}

/**
 * Parses CSV text for bulk importing local User accounts.
 * Expected columns:
 * username,fullName,password,role,department,email,phone,employeeCode,buildingFloor
 */
export function parseUsersCsv(csvText: string): {
  validRows: ParsedUserCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
} {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return {
      validRows: [],
      errors: [{ rowNumber: 0, message: "ไฟล์ CSV ว่างเปล่า" }],
    };
  }

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return {
      validRows: [],
      errors: [{ rowNumber: 0, message: "ไม่พบข้อมูลในไฟล์ CSV" }],
    };
  }

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const firstCells = parseLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells[0]?.includes("username") ||
    firstCells[0]?.includes("ชื่อผู้ใช้") ||
    firstCells[1]?.includes("fullname") ||
    firstCells[1]?.includes("ชื่อ");

  const startIdx = hasHeader ? 1 : 0;
  const validRows: ParsedUserCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const rowNumber = i + 1;
    const [
      username = "",
      fullName = "",
      password = "",
      rawRole = "STAFF",
      department = "",
      email = "",
      phone = "",
      employeeCode = "",
      buildingFloor = "",
    ] = parseLine(lines[i]);

    const parsed = createUserSchema.safeParse({
      username,
      fullName,
      password,
      role: rawRole.toUpperCase() || "STAFF",
      department: department || undefined,
      email: email || undefined,
      phone: phone || undefined,
      employeeCode: employeeCode || undefined,
      buildingFloor: buildingFloor || undefined,
    });

    if (!parsed.success) {
      errors.push({
        rowNumber,
        message: parsed.error.issues.map((iss) => iss.message).join(", "),
      });
      continue;
    }

    validRows.push({
      rowNumber,
      username: parsed.data.username,
      fullName: parsed.data.fullName,
      password: parsed.data.password,
      role: parsed.data.role,
      department: parsed.data.department || undefined,
      email: parsed.data.email || undefined,
      phone: parsed.data.phone || undefined,
      employeeCode: parsed.data.employeeCode || undefined,
      buildingFloor: parsed.data.buildingFloor || undefined,
    });
  }

  return { validRows, errors };
}
