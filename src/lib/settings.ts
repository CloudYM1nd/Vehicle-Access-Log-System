import { prisma } from "./prisma";
import { SETTING_KEYS } from "./constants";

export interface AppSettings {
  companyName: string;
  overstayHours: number;
  idPhotoRetentionDays: number;
  vehiclePhotoRetentionDays: number;
  guardCanViewOwnIdPhoto: boolean;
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
};

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await prisma.systemSetting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const parsePositiveInt = (val: string | undefined, fallback: number) => {
    if (!val) return fallback;
    const n = Number.parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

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
