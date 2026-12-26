export const THAI_PROVINCES: readonly string[] = [
  "กรุงเทพมหานคร",
  "นนทบุรี",
  "ปทุมธานี",
  "สมุทรปราการ",
  "สมุทรสาคร",
  "นครปฐม",
  "ชลบุรี",
  "ระยอง",
  "พระนครศรีอยุธยา",
  "เชียงใหม่",
  "ขอนแก่น",
  "นครราชสีมา",
  "ภูเก็ต",
  "สงขลา",
  "กระบี่",
  "กาญจนบุรี",
  "กาฬสินธุ์",
  "กำแพงเพชร",
  "จันทบุรี",
  "ฉะเชิงเทรา",
  "ชัยนาท",
  "ชัยภูมิ",
  "ชุมพร",
  "เชียงราย",
  "ตรัง",
  "ตราด",
  "ตาก",
  "นครนายก",
  "นครพนม",
  "นครศรีธรรมราช",
  "นครสวรรค์",
  "นราธิวาส",
  "น่าน",
  "บึงกาฬ",
  "บุรีรัมย์",
  "ประจวบคีรีขันธ์",
  "ปราจีนบุรี",
  "ปัตตานี",
  "พะเยา",
  "พังงา",
  "พัทลุง",
  "พิจิตร",
  "พิษณุโลก",
  "เพชรบุรี",
  "เพชรบูรณ์",
  "แพร่",
  "มหาสารคาม",
  "มุกดาหาร",
  "แม่ฮ่องสอน",
  "ยโสธร",
  "ยะลา",
  "ร้อยเอ็ด",
  "ระนอง",
  "ราชบุรี",
  "ลพบุรี",
  "ลำปาง",
  "ลำพูน",
  "เลย",
  "ศรีสะเกษ",
  "สกลนคร",
  "สตูล",
  "สมุทรสงคราม",
  "สระแก้ว",
  "สระบุรี",
  "สิงห์บุรี",
  "สุโขทัย",
  "สุพรรณบุรี",
  "สุราษฎร์ธานี",
  "สุรินทร์",
  "หนองคาย",
  "หนองบัวลำภู",
  "อ่างทอง",
  "อำนาจเจริญ",
  "อุดรธานี",
  "อุตรดิตถ์",
  "อุทัยธานี",
  "อุบลราชธานี",
] as const;

export const VEHICLE_TYPE_OPTIONS = [
  { value: "CAR", label: "รถยนต์ส่วนบุคคล", shortLabel: "รถยนต์" },
  { value: "MOTORCYCLE", label: "รถจักรยานยนต์", shortLabel: "มอเตอร์ไซค์" },
  {
    value: "PICKUP_TRUCK",
    label: "รถกระบะ / รถตู้ / รถส่งของ",
    shortLabel: "กระบะ/ส่งของ",
  },
  { value: "TAXI_RIDER", label: "รถแท็กซี่ / ไรเดอร์", shortLabel: "แท็กซี่/ไรเดอร์" },
  { value: "OTHER", label: "รถอื่นๆ", shortLabel: "อื่นๆ" },
] as const;

export type VehicleTypeKey = (typeof VEHICLE_TYPE_OPTIONS)[number]["value"];

export const VEHICLE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  VEHICLE_TYPE_OPTIONS.map((item) => [item.value, item.label]),
);

export const VEHICLE_CATEGORY_OPTIONS = [
  {
    value: "EMPLOYEE",
    label: "รถพนักงาน / ประจำ",
    shortLabel: "พนักงาน",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  {
    value: "COMPANY",
    label: "รถบริษัท / ส่วนกลาง",
    shortLabel: "รถบริษัท",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  {
    value: "VIP",
    label: "ผู้บริหาร / VIP / คู่ค้าประจำ",
    shortLabel: "VIP",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    value: "BLACKLIST",
    label: "รถเฝ้าระวัง / ห้ามเข้า (Blacklist)",
    shortLabel: "เฝ้าระวัง",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
] as const;

export type VehicleCategoryKey =
  (typeof VEHICLE_CATEGORY_OPTIONS)[number]["value"];

export const VEHICLE_CATEGORY_LABELS: Record<string, string> =
  Object.fromEntries(
    VEHICLE_CATEGORY_OPTIONS.map((item) => [item.value, item.label]),
  );

export const QUICK_OFFICE_PURPOSES = [
  "มาประชุม / ติดต่อสำนักงาน",
  "ส่งพัสดุ / เอกสาร",
  "ส่งอาหาร / ไรเดอร์",
  "ผู้รับเหมา / ซ่อมบำรุง",
  "ลูกค้า / คู่ค้า",
  "พนักงาน / รถประจำ",
] as const;

export const COMMON_OFFICE_DEPARTMENTS = [
  "ฝ่ายบุคคล (HR)",
  "ฝ่ายบัญชีและการเงิน",
  "ฝ่ายขายและการตลาด",
  "ฝ่ายไอที (IT)",
  "ฝ่ายจัดซื้อและธุรการ",
  "ฝ่ายบริหาร / ห้องประชุมใหญ่",
  "คลังสินค้า / รับส่งเอกสาร",
  "อาคารสถานที่ / ช่างซ่อมบำรุง",
] as const;

export const SETTING_KEYS = {
  COMPANY_NAME: "company_name",
  OVERSTAY_HOURS: "overstay_hours",
  ID_PHOTO_RETENTION_DAYS: "id_photo_retention_days",
  VEHICLE_PHOTO_RETENTION_DAYS: "vehicle_photo_retention_days",
  GUARD_CAN_VIEW_OWN_ID_PHOTO: "guard_can_view_own_id_photo",
  PARKING_ENABLED: "parking_enabled",
  PARKING_PROMPTPAY_ID: "parking_promptpay_id",
  PARKING_PROMPTPAY_NAME: "parking_promptpay_name",
  THERMAL_SLIP_WIDTH: "thermal_slip_width",
} as const;

export const USER_ROLE_OPTIONS = [
  {
    value: "ADMIN",
    label: "ผู้ดูแลระบบ (Admin)",
    shortLabel: "Admin",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  {
    value: "SECURITY_SUPERVISOR",
    label: "หัวหน้า รปภ. / ฝ่ายความปลอดภัย",
    shortLabel: "หัวหน้า รปภ.",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
  },
  {
    value: "GUARD",
    label: "เจ้าหน้าที่ รปภ. (ป้อม / เดินตรวจ)",
    shortLabel: "รปภ.",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  {
    value: "RECEPTION",
    label: "เจ้าหน้าที่จุดต้อนรับ / ล็อบบี้",
    shortLabel: "จุดต้อนรับ",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-200",
  },
  {
    value: "STAFF",
    label: "พนักงาน / ผู้เช่าพื้นที่",
    shortLabel: "พนักงาน",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
] as const;

export const USER_ROLE_LABELS: Record<string, string> = Object.fromEntries(
  USER_ROLE_OPTIONS.map((r) => [r.value, r.label]),
);

export const VISITOR_PASS_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PENDING_HOST_APPROVAL: {
    label: "รอพนักงานอนุมัติเข้าพื้นที่",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  APPROVED: {
    label: "อนุมัติแล้ว (พร้อมเข้าพื้นที่)",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  REJECTED: {
    label: "ไม่อนุมัติให้เข้าพื้นที่",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
  CHECKED_IN: {
    label: "อยู่ภายในพื้นที่",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CHECKED_OUT: {
    label: "ออกจากพื้นที่แล้ว",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

export const PRE_REG_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  DRAFT_INVITE: {
    label: "รอผู้มาติดต่อกรอกข้อมูล",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
  },
  ACTIVE: {
    label: "พร้อมใช้งาน (มี QR Pass)",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  USED: {
    label: "ใช้งานครบแล้ว",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  EXPIRED: {
    label: "หมดอายุ",
    badgeClass: "bg-rose-100 text-rose-700 border-rose-200",
  },
  CANCELLED: {
    label: "ยกเลิกแล้ว",
    badgeClass: "bg-slate-200 text-slate-600 border-slate-300",
  },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  FREE_WAIVED: "ยกเว้นค่าจอด / ฟรีตามสิทธิ์",
  CASH: "เงินสด (Cash)",
  PROMPTPAY_QR: "โอนผ่าน PromptPay QR",
  COMPANY_BILLING: "วางบิลบริษัท / แผนก",
};
