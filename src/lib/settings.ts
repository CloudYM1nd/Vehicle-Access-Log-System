import { prisma } from "./prisma";
import { SETTING_KEYS } from "./constants";

export interface AppSettings {
  companyName: string;
  overstayHours: number;
  idPhotoRetentionDays: number;
  vehiclePhotoRetentionDays: number;
  guardCanViewOwnIdPhoto: boolean;
  parkingEnabled: boolean;
  parkingPromptPayId: string;
  parkingPromptPayName: string;
  thermalSlipWidth: "58mm" | "80mm";
}

const DEFAULT_SETTINGS: AppSettings = {
  companyName:
    process.env.DEFAULT_COMPANY_NAME || "บริษัท ตัวอย่าง จำกัด (สำนักงานใหญ่)",
  overstayHours: Number(process.env.DEFAULT_OVERSTAY_HOURS || 4),
  idPhotoRetentionDays: Number(process.env.ID_PHOTO_RETENTION_DAYS || 30),
  vehiclePhotoRetentionDays: Number(
    process.env.VEHICLE_PHOTO_RETENTION_DAYS || 90,
  ),
  guardCanViewOwnIdPhoto: false,
  parkingEnabled: true,
  parkingPromptPayId: process.env.PARKING_PROMPTPAY_ID || "",
  parkingPromptPayName: process.env.PARKING_PROMPTPAY_NAME || "",
  thermalSlipWidth: "80mm",
};

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await prisma.systemSetting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const parsePositiveInt = (val: string | undefined, fallback: number) => {
    if (!val) return fallback;
    const n = Number.parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  const rawWidth = map.get(SETTING_KEYS.THERMAL_SLIP_WIDTH);
  const thermalSlipWidth: "58mm" | "80mm" = rawWidth === "58mm" ? "58mm" : "80mm";
  const rawParkingEnabled = map.get(SETTING_KEYS.PARKING_ENABLED);

  return {
    companyName:
      map.get(SETTING_KEYS.COMPANY_NAME) || DEFAULT_SETTINGS.companyName,
    overstayHours: parsePositiveInt(
      map.get(SETTING_KEYS.OVERSTAY_HOURS),
      DEFAULT_SETTINGS.overstayHours,
    ),
    idPhotoRetentionDays: parsePositiveInt(
      map.get(SETTING_KEYS.ID_PHOTO_RETENTION_DAYS),
      DEFAULT_SETTINGS.idPhotoRetentionDays,
    ),
    vehiclePhotoRetentionDays: parsePositiveInt(
      map.get(SETTING_KEYS.VEHICLE_PHOTO_RETENTION_DAYS),
      DEFAULT_SETTINGS.vehiclePhotoRetentionDays,
    ),
    guardCanViewOwnIdPhoto:
      map.get(SETTING_KEYS.GUARD_CAN_VIEW_OWN_ID_PHOTO) === "true",
    parkingEnabled:
      rawParkingEnabled === undefined
        ? DEFAULT_SETTINGS.parkingEnabled
        : rawParkingEnabled === "true",
    parkingPromptPayId:
      map.get(SETTING_KEYS.PARKING_PROMPTPAY_ID) ??
      DEFAULT_SETTINGS.parkingPromptPayId,
    parkingPromptPayName:
      map.get(SETTING_KEYS.PARKING_PROMPTPAY_NAME) ??
      DEFAULT_SETTINGS.parkingPromptPayName,
    thermalSlipWidth,
  };
}

export async function updateAppSettings(
  updates: Partial<AppSettings>,
): Promise<AppSettings> {
  const pairs: Array<[string, string]> = [];

  if (updates.companyName !== undefined) {
    pairs.push([SETTING_KEYS.COMPANY_NAME, updates.companyName.trim()]);
  }
  if (updates.overstayHours !== undefined) {
    pairs.push([SETTING_KEYS.OVERSTAY_HOURS, String(updates.overstayHours)]);
  }
  if (updates.idPhotoRetentionDays !== undefined) {
    pairs.push([
      SETTING_KEYS.ID_PHOTO_RETENTION_DAYS,
      String(updates.idPhotoRetentionDays),
    ]);
  }
  if (updates.vehiclePhotoRetentionDays !== undefined) {
    pairs.push([
      SETTING_KEYS.VEHICLE_PHOTO_RETENTION_DAYS,
      String(updates.vehiclePhotoRetentionDays),
    ]);
  }
  if (updates.guardCanViewOwnIdPhoto !== undefined) {
    pairs.push([
      SETTING_KEYS.GUARD_CAN_VIEW_OWN_ID_PHOTO,
      updates.guardCanViewOwnIdPhoto ? "true" : "false",
    ]);
  }
  if (updates.parkingEnabled !== undefined) {
    pairs.push([
      SETTING_KEYS.PARKING_ENABLED,
      updates.parkingEnabled ? "true" : "false",
    ]);
  }
  if (updates.parkingPromptPayId !== undefined) {
    pairs.push([
      SETTING_KEYS.PARKING_PROMPTPAY_ID,
      updates.parkingPromptPayId.trim(),
    ]);
  }
  if (updates.parkingPromptPayName !== undefined) {
    pairs.push([
      SETTING_KEYS.PARKING_PROMPTPAY_NAME,
      updates.parkingPromptPayName.trim(),
    ]);
  }
  if (updates.thermalSlipWidth !== undefined) {
    pairs.push([SETTING_KEYS.THERMAL_SLIP_WIDTH, updates.thermalSlipWidth]);
  }

  await prisma.$transaction(
    pairs.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      }),
    ),
  );

  return getAppSettings();
}
