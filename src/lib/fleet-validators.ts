import { z } from "zod";
import { VEHICLE_TYPE_ENUM } from "./validators";

export const createZoneSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "กรุณากรอกรหัสโซน")
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, "รหัสโซนต้องเป็นภาษาอังกฤษหรือตัวเลขเท่านั้น"),
  name: z.string().trim().min(1, "กรุณากรอกชื่อโซน").max(100),
  description: z.string().trim().max(300).optional().nullable(),
});

export const createCompanyVehicleSchema = z.object({
  zoneId: z.string().trim().min(1, "กรุณาเลือกโซนรถ"),
  licensePlate: z.string().trim().min(2, "กรุณากรอกทะเบียนรถ").max(30),
  province: z.string().trim().min(1, "กรุณาเลือกจังหวัด").max(60),
  vehicleType: VEHICLE_TYPE_ENUM.default("CAR"),
  brandModel: z.string().trim().min(1, "กรุณากรอกยี่ห้อ/รุ่นรถ").max(100),
  color: z.string().trim().max(40).optional().nullable(),
  assetCode: z.string().trim().max(40).optional().nullable(),
  currentMileage: z.coerce.number().int().min(0).default(0),
  serviceIntervalKm: z.coerce.number().int().min(1000).max(100000).default(10000),
  nextServiceMileage: z.coerce.number().int().min(0).optional().nullable(),
  taxExpiryDate: z.string().optional().nullable(),
  prbExpiryDate: z.string().optional().nullable(),
  insuranceExpiryDate: z.string().optional().nullable(),
  insuranceCompany: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateCompanyVehicleSchema = createCompanyVehicleSchema
  .partial()
  .extend({
    status: z.enum(["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"]).optional(),
    isActive: z.boolean().optional(),
  });

export const createBookingSchema = z.object({
  vehicleId: z.string().trim().min(1, "กรุณาเลือกรถบริษัท"),
  purpose: z.string().trim().min(2, "กรุณาระบุวัตถุประสงค์").max(200),
  destination: z.string().trim().min(2, "กรุณาระบุจุดหมายปลายทาง").max(200),
  startTime: z.string().min(1, "กรุณาเลือกเวลาเริ่มใช้รถ"),
  endTime: z.string().min(1, "กรุณาเลือกเวลาคืนรถ"),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const reviewBookingSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  rejectReason: z.string().trim().max(300).optional().nullable(),
});

export const fleetPhotoInputSchema = z.object({
  angle: z.enum([
    "FRONT",
    "BACK",
    "LEFT",
    "RIGHT",
    "ODOMETER",
    "DAMAGE",
    "RECEIPT",
  ]),
  dataUrl: z.string().min(20),
  caption: z.string().trim().max(200).optional().nullable(),
});

export const startFleetTripSchema = z.object({
  bookingId: z.string().trim().optional().nullable(),
  vehicleId: z.string().trim().min(1, "กรุณาเลือกรถบริษัท"),
  purpose: z.string().trim().min(2, "กรุณาระบุวัตถุประสงค์").max(200),
  destination: z.string().trim().min(2, "กรุณาระบุจุดหมาย").max(200),
  startMileage: z.coerce.number().int().min(0, "เลขไมล์ต้องไม่ติดลบ"),
  fuelLevelOut: z.enum(["E", "1/4", "1/2", "3/4", "F"]).default("3/4"),
  damageNotesOut: z.string().trim().max(500).optional().nullable(),
  photos: z.array(fleetPhotoInputSchema).max(10).default([]),
});

export const returnFleetTripSchema = z.object({
  endMileage: z.coerce.number().int().min(0, "เลขไมล์ขาเข้าไม่ถูกต้อง"),
  fuelLevelIn: z.enum(["E", "1/4", "1/2", "3/4", "F"]).default("1/2"),
  fuelCost: z.coerce.number().min(0).optional().nullable(),
  tollCost: z.coerce.number().min(0).optional().nullable(),
  otherCost: z.coerce.number().min(0).optional().nullable(),
  damageNotesIn: z.string().trim().max(500).optional().nullable(),
  photos: z.array(fleetPhotoInputSchema).max(10).default([]),
});

export const createIncidentSchema = z.object({
  vehicleId: z.string().trim().min(1, "กรุณาเลือกรถที่เกิดเหตุ"),
  tripId: z.string().trim().optional().nullable(),
  occurredAt: z.string().optional().nullable(),
  location: z.string().trim().min(2, "กรุณาระบุสถานที่เกิดเหตุ").max(200),
  severity: z.enum(["MINOR", "MODERATE", "SEVERE"]).default("MINOR"),
  description: z.string().trim().min(4, "กรุณาระบุรายละเอียดเหตุการณ์").max(1000),
  otherPartyInfo: z.string().trim().max(300).optional().nullable(),
  insuranceClaimNo: z.string().trim().max(100).optional().nullable(),
  canDrive: z.boolean().default(true),
  photos: z.array(fleetPhotoInputSchema).max(8).default([]),
});

export const updateIncidentSchema = z.object({
  status: z
    .enum(["REPORTED", "REVIEWING", "SENT_TO_MAINTENANCE", "RESOLVED"])
    .optional(),
  insuranceClaimNo: z.string().trim().max(100).optional().nullable(),
  resolvedNote: z.string().trim().max(500).optional().nullable(),
});

export const createMaintenanceSchema = z.object({
  vehicleId: z.string().trim().min(1, "กรุณาเลือกรถที่จะส่งซ่อม"),
  incidentId: z.string().trim().optional().nullable(),
  type: z
    .enum([
      "SCHEDULED_SERVICE",
      "REPAIR",
      "ACCIDENT_REPAIR",
      "TIRE_BATTERY",
      "OTHER",
    ])
    .default("REPAIR"),
  vendorName: z.string().trim().min(1, "กรุณาระบุชื่ออู่หรือศูนย์บริการ").max(150),
  description: z.string().trim().min(2, "กรุณาระบุอาการหรือรายการซ่อม").max(500),
  mileageAtService: z.coerce.number().int().min(0).optional(),
  expectedReturnAt: z.string().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const completeMaintenanceSchema = z.object({
  cost: z.coerce.number().min(0).default(0),
  mileageAtReturn: z.coerce.number().int().min(0).optional().nullable(),
  updateNextServiceMileage: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().nullable(),
  photos: z.array(fleetPhotoInputSchema).max(6).default([]),
});
