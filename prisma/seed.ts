import { PrismaClient, VehicleCategory, VehicleType, LogStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  formatLogCode,
  getBangkokDateKey,
  normalizeLicensePlate,
} from "../src/lib/log-id";
import { SETTING_KEYS } from "../src/lib/constants";

const prisma = new PrismaClient();

async function main() {
  console.log("[seed] Seeding Vehicle Access Log System...");

  // 1. Default users (Admin + 2 Security Guards)
  const adminHash = await bcrypt.hash("admin1234", 10);
  const guardHash = await bcrypt.hash("guard1234", 10);

  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      passwordHash: adminHash,
      fullName: "ผู้ดูแลระบบสำนักงาน",
      role: "ADMIN",
      isActive: true,
    },
  });

  const guard1 = await prisma.user.upsert({
    where: { username: "guard01" },
    update: {},
    create: {
      username: "guard01",
      passwordHash: guardHash,
      fullName: "รปภ. สมชาย ใจดี (กะเช้า)",
      role: "GUARD",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { username: "guard02" },
    update: {},
    create: {
      username: "guard02",
      passwordHash: guardHash,
      fullName: "รปภ. วิชัย มั่นคง (กะดึก)",
      role: "GUARD",
      isActive: true,
    },
  });

  // 2. Default system settings
  const defaultSettings: Array<[string, string]> = [
    [SETTING_KEYS.COMPANY_NAME, "บริษัท ตัวอย่าง จำกัด (สำนักงานใหญ่)"],
    [SETTING_KEYS.OVERSTAY_HOURS, "4"],
    [SETTING_KEYS.ID_PHOTO_RETENTION_DAYS, "30"],
    [SETTING_KEYS.VEHICLE_PHOTO_RETENTION_DAYS, "90"],
    [SETTING_KEYS.GUARD_CAN_VIEW_OWN_ID_PHOTO, "false"],
  ];

  for (const [key, value] of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }

  // 3. Seed Registered Vehicles (Employee, Company Fleet, VIP, Blacklist)
  const sampleVehicles: Array<{
    licensePlate: string;
    province: string;
    vehicleType: VehicleType;
    category: VehicleCategory;
    brandModel: string;
    color: string;
    ownerName: string;
    department: string;
    phone: string;
    notes?: string;
  }> = [
    {
      licensePlate: "กข 1234",
      province: "กรุงเทพมหานคร",
      vehicleType: "CAR",
      category: "EMPLOYEE",
      brandModel: "Honda Civic",
      color: "ขาว",
      ownerName: "คุณณัฐพล รัตนชัย",
      department: "ฝ่ายไอที (IT)",
      phone: "081-234-5678",
      notes: "ที่จอดประจำชั้น 2",
    },
    {
      licensePlate: "3กท 8899",
      province: "กรุงเทพมหานคร",
      vehicleType: "CAR",
      category: "VIP",
      brandModel: "Mercedes-Benz E-Class",
      color: "ดำ",
      ownerName: "คุณศิริพร วรวัฒน์",
      department: "ฝ่ายบริหาร / ห้องประชุมใหญ่",
      phone: "089-999-0001",
      notes: "รถผู้บริหาร (ช่องจอด VIP-01)",
    },
    {
      licensePlate: "บธ 4520",
      province: "นนทบุรี",
      vehicleType: "PICKUP_TRUCK",
      category: "COMPANY",
      brandModel: "Toyota Hilux Revo",
      color: "บรอนซ์เงิน",
      ownerName: "รถส่วนกลางสำนักงาน #01",
      department: "ฝ่ายจัดซื้อและธุรการ",
      phone: "02-111-2233",
      notes: "รถบริษัทสำหรับส่งเอกสาร/อุปกรณ์",
    },
    {
      licensePlate: "1กฉ 7742",
      province: "ปทุมธานี",
      vehicleType: "MOTORCYCLE",
      category: "EMPLOYEE",
      brandModel: "Honda PCX 160",
      color: "เทา",
      ownerName: "คุณกิตติพงษ์ สุขสันต์",
      department: "ฝ่ายบัญชีและการเงิน",
      phone: "086-456-7890",
    },
    {
      licensePlate: "ขค 9090",
      province: "สมุทรปราการ",
      vehicleType: "CAR",
      category: "BLACKLIST",
      brandModel: "Toyota Vios",
      color: "แดง",
      ownerName: "บุคคลภายนอก (เฝ้าระวัง)",
      department: "-",
      phone: "-",
      notes: "ห้ามเข้าพื้นที่โดยไม่ได้รับอนุญาตจากฝ่ายบริหาร (แจ้งหัวหน้า รปภ. ทันที)",
    },
  ];

  const createdVehicles = [];
  for (const v of sampleVehicles) {
    const plateNormalized = normalizeLicensePlate(v.licensePlate);
    const saved = await prisma.registeredVehicle.upsert({
      where: {
        plateNormalized_province: {
          plateNormalized,
          province: v.province,
        },
      },
      update: {},
      create: {
        ...v,
        plateNormalized,
      },
    });
    createdVehicles.push(saved);
  }

  // 4. Seed sample logs only if none exist yet (idempotent)
  const existingLogs = await prisma.vehicleLog.count();
  if (existingLogs === 0) {
    const now = new Date();
    const dateKey = getBangkokDateKey(now);
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);
    const minsAgo = (m: number) => new Date(now.getTime() - m * 60 * 1000);

    const sampleLogs: Array<{
      licensePlate: string;
      province: string;
      vehicleType: VehicleType;
      purpose: string;
      destination: string;
      contactPerson: string;
      visitorName: string;
      notes?: string;
      status: LogStatus;
      entryTime: Date;
      exitTime?: Date;
      durationMinutes?: number;
      registeredVehicleId?: string;
    }> = [
      {
        licensePlate: "กข 1234",
        province: "กรุงเทพมหานคร",
        vehicleType: "CAR",
        purpose: "พนักงาน / รถประจำ",
        destination: "ฝ่ายไอที (IT)",
        contactPerson: "คุณณัฐพล รัตนชัย",
        visitorName: "คุณณัฐพล รัตนชัย",
        status: "INSIDE",
        entryTime: hoursAgo(2),
        registeredVehicleId: createdVehicles[0]?.id,
      },
      {
        licensePlate: "4กม 5120",
        province: "ชลบุรี",
        vehicleType: "PICKUP_TRUCK",
        purpose: "ผู้รับเหมา / ซ่อมบำรุง",
        destination: "อาคารสถานที่ / ช่างซ่อมบำรุง",
        contactPerson: "คุณประเสริฐ (ช่างอาคาร)",
        visitorName: "บจก. เอ็นจิเนียริ่ง เซอร์วิส",
        notes: "ขนเครื่องมือซ่อมระบบแอร์ชั้น 3 (จอดเกิน 4 ชม.)",
        status: "INSIDE",
        entryTime: hoursAgo(5.5),
      },
      {
        licensePlate: "2กฬ 3318",
        province: "กรุงเทพมหานคร",
        vehicleType: "CAR",
        purpose: "มาประชุม / ติดต่อสำนักงาน",
        destination: "ฝ่ายบริหาร / ห้องประชุมใหญ่",
        contactPerson: "คุณปวีณา",
        visitorName: "คุณธนากร (ลูกค้า)",
        notes: "แลกบัตร Visitor #04",
        status: "INSIDE",
        entryTime: minsAgo(42),
      },
      {
        licensePlate: "8กจ 6411",
        province: "นนทบุรี",
        vehicleType: "MOTORCYCLE",
        purpose: "ส่งพัสดุ / เอกสาร",
        destination: "คลังสินค้า / รับส่งเอกสาร",
        contactPerson: "เคาน์เตอร์ประชาสัมพันธ์",
        visitorName: "พนักงานส่งพัสดุ Flash",
        status: "EXITED",
        entryTime: hoursAgo(3),
        exitTime: new Date(hoursAgo(3).getTime() + 14 * 60 * 1000),
        durationMinutes: 14,
      },
      {
        licensePlate: "ทม 2045",
        province: "กรุงเทพมหานคร",
        vehicleType: "TAXI_RIDER",
        purpose: "ส่งอาหาร / ไรเดอร์",
        destination: "ฝ่ายบุคคล (HR)",
        contactPerson: "คุณอรทัย",
        visitorName: "ไรเดอร์ส่งอาหาร",
        status: "EXITED",
        entryTime: hoursAgo(1.5),
        exitTime: new Date(hoursAgo(1.5).getTime() + 8 * 60 * 1000),
        durationMinutes: 8,
      },
    ];

    for (let i = 0; i < sampleLogs.length; i += 1) {
      const log = sampleLogs[i];
      const seqNum = i + 1;
      await prisma.vehicleLog.create({
        data: {
          logCode: formatLogCode(dateKey, seqNum),
          licensePlate: log.licensePlate,
          plateNormalized: normalizeLicensePlate(log.licensePlate),
          province: log.province,
          vehicleType: log.vehicleType,
          purpose: log.purpose,
          destination: log.destination,
          contactPerson: log.contactPerson,
          visitorName: log.visitorName,
          notes: log.notes,
          status: log.status,
          entryTime: log.entryTime,
          exitTime: log.exitTime ?? null,
          durationMinutes: log.durationMinutes ?? null,
          guardInId: guard1.id,
          guardOutId: log.status === "EXITED" ? guard1.id : null,
          registeredVehicleId: log.registeredVehicleId ?? null,
        },
      });
    }

    await prisma.dailySequence.upsert({
      where: { dateKey },
      update: { lastNumber: sampleLogs.length },
      create: { dateKey, lastNumber: sampleLogs.length },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        actorName: admin.fullName,
        action: "SYSTEM_SEED",
        details: "ติดตั้งข้อมูลเริ่มต้น (ผู้ใช้, ทะเบียนรถในระบบ และรายการตัวอย่าง)",
      },
    });
  }

  // 5. Phase 2 — Seed Fleet Zones, Staff & Zone Admin accounts, and Company Vehicles
  const zoneHq = await prisma.fleetZone.upsert({
    where: { code: "HQ" },
    update: {},
    create: {
      code: "HQ",
      name: "โซนสำนักงานใหญ่ (HQ)",
      description: "รถส่วนกลางและรถผู้บริหารประจำอาคารสำนักงานใหญ่",
    },
  });

  const zonePlant = await prisma.fleetZone.upsert({
    where: { code: "PLANT_A" },
    update: {},
    create: {
      code: "PLANT_A",
      name: "โซนโรงงาน / คลังสินค้า",
      description: "รถกระบะและรถขนส่งประจำโรงงานและคลังสินค้า",
    },
  });

  const staffHash = await bcrypt.hash("staff1234", 10);

  await prisma.user.upsert({
    where: { username: "admin_hq" },
    update: {},
    create: {
      username: "admin_hq",
      passwordHash: adminHash,
      fullName: "ผู้ดูแลรถโซนสำนักงานใหญ่",
      role: "ADMIN",
      department: "ฝ่ายธุรการ / ยานพาหนะ",
      zoneId: zoneHq.id,
      isActive: true,
    },
  });

  const staff1 = await prisma.user.upsert({
    where: { username: "staff01" },
    update: {},
    create: {
      username: "staff01",
      passwordHash: staffHash,
      fullName: "คุณธนกฤต พนักงานขาย",
      role: "STAFF",
      department: "ฝ่ายขายและการตลาด",
      zoneId: zoneHq.id,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { username: "staff02" },
    update: {},
    create: {
      username: "staff02",
      passwordHash: staffHash,
      fullName: "คุณปิยะนุช วิศวกรโครงการ",
      role: "STAFF",
      department: "ฝ่ายวิศวกรรม / อาคารสถานที่",
      zoneId: zonePlant.id,
      isActive: true,
    },
  });

  const existingFleetCount = await prisma.companyVehicle.count();
  if (existingFleetCount === 0) {
    const now = new Date();
    const daysFromNow = (d: number) =>
      new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
    const dateKey = getBangkokDateKey(now);

    const fleetCar1 = await prisma.companyVehicle.create({
      data: {
        zoneId: zoneHq.id,
        licensePlate: "กท 5001",
        plateNormalized: normalizeLicensePlate("กท 5001"),
        province: "กรุงเทพมหานคร",
        vehicleType: "CAR",
        brandModel: "Toyota Corolla Altis 1.8",
        color: "บรอนซ์เงิน",
        assetCode: "FLEET-HQ-01",
        status: "AVAILABLE",
        currentMileage: 49350,
        serviceIntervalKm: 10000,
        nextServiceMileage: 50000, // Near service due alert!
        taxExpiryDate: daysFromNow(18), // Expiring soon alert!
        prbExpiryDate: daysFromNow(18),
        insuranceExpiryDate: daysFromNow(140),
        insuranceCompany: "วิริยะประกันภัย ชั้น 1",
        notes: "รถส่วนกลางสำหรับออกไปพบลูกค้า/ประชุมภายนอก",
      },
    });

    await prisma.companyVehicle.create({
      data: {
        zoneId: zoneHq.id,
        licensePlate: "ฮท 8020",
        plateNormalized: normalizeLicensePlate("ฮท 8020"),
        province: "กรุงเทพมหานคร",
        vehicleType: "PICKUP_TRUCK",
        brandModel: "Toyota Commuter Van",
        color: "ขาว",
        assetCode: "FLEET-HQ-02",
        status: "AVAILABLE",
        currentMileage: 82400,
        serviceIntervalKm: 10000,
        nextServiceMileage: 90000,
        taxExpiryDate: daysFromNow(210),
        prbExpiryDate: daysFromNow(210),
        insuranceExpiryDate: daysFromNow(180),
        insuranceCompany: "กรุงเทพประกันภัย ชั้น 1",
        notes: "รถตู้รับส่งทีมงาน/ดูงานต่างจังหวัด",
      },
    });

    const fleetPlantTruck = await prisma.companyVehicle.create({
      data: {
        zoneId: zonePlant.id,
        licensePlate: "บธ 4520",
        plateNormalized: normalizeLicensePlate("บธ 4520"),
        province: "นนทบุรี",
        vehicleType: "PICKUP_TRUCK",
        brandModel: "Toyota Hilux Revo Smart Cab",
        color: "ขาว",
        assetCode: "FLEET-PL-01",
        status: "AVAILABLE",
        currentMileage: 64120,
        serviceIntervalKm: 10000,
        nextServiceMileage: 70000,
        taxExpiryDate: daysFromNow(95),
        prbExpiryDate: daysFromNow(95),
        insuranceExpiryDate: daysFromNow(95),
        insuranceCompany: "ทิพยประกันภัย ชั้น 1",
      },
    });

    const fleetMaintenanceCar = await prisma.companyVehicle.create({
      data: {
        zoneId: zoneHq.id,
        licensePlate: "กท 5009",
        plateNormalized: normalizeLicensePlate("กท 5009"),
        province: "กรุงเทพมหานคร",
        vehicleType: "CAR",
        brandModel: "Honda City e:HEV",
        color: "เทา",
        assetCode: "FLEET-HQ-03",
        status: "MAINTENANCE",
        currentMileage: 31200,
        serviceIntervalKm: 10000,
        nextServiceMileage: 40000,
        taxExpiryDate: daysFromNow(160),
        prbExpiryDate: daysFromNow(160),
        insuranceExpiryDate: daysFromNow(160),
        insuranceCompany: "วิริยะประกันภัย ชั้น 1",
        notes: "ส่งซ่อมระบบเบรกและเช็กระยะ 30,000 กม.",
      },
    });

    await prisma.fleetMaintenance.create({
      data: {
        maintenanceCode: `MNT-${dateKey}-001`,
        vehicleId: fleetMaintenanceCar.id,
        zoneId: zoneHq.id,
        type: "SCHEDULED_SERVICE",
        vendorName: "ศูนย์บริการฮอนด้า พระราม 9",
        description: "เช็กระยะ 30,000 กม. และตรวจเช็กผ้าเบรกหน้า",
        mileageAtService: 31200,
        expectedReturnAt: daysFromNow(2),
        status: "IN_PROGRESS",
        createdById: admin.id,
      },
    });

    await prisma.dailySequence.upsert({
      where: { dateKey: `MNT-${dateKey}` },
      update: { lastNumber: 1 },
      create: { dateKey: `MNT-${dateKey}`, lastNumber: 1 },
    });

    // Sample approved booking ready for Staff pickup demo
    await prisma.fleetBooking.create({
      data: {
        bookingCode: `BK-${dateKey}-001`,
        vehicleId: fleetCar1.id,
        zoneId: zoneHq.id,
        requesterId: staff1.id,
        purpose: "เข้าพบลูกค้าและนำเสนอโครงการ",
        destination: "นิคมอุตสาหกรรมอมตะซิตี้ ชลบุรี",
        startTime: new Date(now.getTime() + 30 * 60 * 1000),
        endTime: new Date(now.getTime() + 5 * 60 * 60 * 1000),
        status: "APPROVED",
        approverId: admin.id,
        approvedAt: now,
      },
    });

    // Sample pending booking awaiting Admin approval
    await prisma.fleetBooking.create({
      data: {
        bookingCode: `BK-${dateKey}-002`,
        vehicleId: fleetPlantTruck.id,
        zoneId: zonePlant.id,
        requesterId: staff1.id,
        purpose: "ขนอุปกรณ์ตรวจสอบหน้างาน",
        destination: "คลังสินค้าบางนา กม.18",
        startTime: daysFromNow(1),
        endTime: new Date(daysFromNow(1).getTime() + 6 * 60 * 60 * 1000),
        status: "PENDING",
      },
    });

    await prisma.dailySequence.upsert({
      where: { dateKey: `BK-${dateKey}` },
      update: { lastNumber: 2 },
      create: { dateKey: `BK-${dateKey}`, lastNumber: 2 },
    });
  }

  // 6. Savety Phase 1 — Seed Security Supervisor, Reception, Parking Rates & E-Stamp Policies
  const supervisorHash = await bcrypt.hash("super1234", 10);
  const receptionHash = await bcrypt.hash("recep1234", 10);

  await prisma.user.upsert({
    where: { username: "supervisor01" },
    update: {},
    create: {
      username: "supervisor01",
      passwordHash: supervisorHash,
      fullName: "หัวหน้า รปภ. ประเสริฐ รักษาการ",
      role: "SECURITY_SUPERVISOR",
      department: "ฝ่ายรักษาความปลอดภัย",
      employeeCode: "SEC-001",
      phone: "081-000-0101",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { username: "reception01" },
    update: {},
    create: {
      username: "reception01",
      passwordHash: receptionHash,
      fullName: "คุณพิมพ์ชนก จุดต้อนรับล็อบบี้",
      role: "RECEPTION",
      department: "ประชาสัมพันธ์ / ต้อนรับ",
      employeeCode: "REC-001",
      buildingFloor: "อาคาร A ชั้น 1",
      phone: "02-111-0001",
      isActive: true,
    },
  });

  const parkingSettingDefaults: Array<[string, string]> = [
    [SETTING_KEYS.PARKING_ENABLED, "true"],
    [SETTING_KEYS.PARKING_PROMPTPAY_ID, "0105559999999"],
    [SETTING_KEYS.PARKING_PROMPTPAY_NAME, "บริษัท ตัวอย่าง จำกัด"],
    [SETTING_KEYS.THERMAL_SLIP_WIDTH, "80mm"],
  ];
  for (const [key, value] of parkingSettingDefaults) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }

  const defaultParkingRules: Array<{
    name: string;
    vehicleType: VehicleType;
    gracePeriodMin: number;
    hourlyRateThb: number;
    roundUpAfterMin: number;
    dailyMaxThb: number;
    overnightFeeThb: number;
  }> = [
    {
      name: "รถยนต์ส่วนบุคคล",
      vehicleType: "CAR",
      gracePeriodMin: 30,
      hourlyRateThb: 20,
      roundUpAfterMin: 15,
      dailyMaxThb: 200,
      overnightFeeThb: 200,
    },
    {
      name: "รถจักรยานยนต์",
      vehicleType: "MOTORCYCLE",
      gracePeriodMin: 30,
      hourlyRateThb: 10,
      roundUpAfterMin: 15,
      dailyMaxThb: 50,
      overnightFeeThb: 50,
    },
    {
      name: "รถกระบะ / รถตู้ / รถส่งของ",
      vehicleType: "PICKUP_TRUCK",
      gracePeriodMin: 30,
      hourlyRateThb: 30,
      roundUpAfterMin: 15,
      dailyMaxThb: 300,
      overnightFeeThb: 300,
    },
    {
      name: "รถแท็กซี่ / ไรเดอร์",
      vehicleType: "TAXI_RIDER",
      gracePeriodMin: 20,
      hourlyRateThb: 20,
      roundUpAfterMin: 15,
      dailyMaxThb: 200,
      overnightFeeThb: 200,
    },
    {
      name: "รถอื่นๆ",
      vehicleType: "OTHER",
      gracePeriodMin: 30,
      hourlyRateThb: 20,
      roundUpAfterMin: 15,
      dailyMaxThb: 200,
      overnightFeeThb: 200,
    },
  ];

  for (const rule of defaultParkingRules) {
    await prisma.parkingRateRule.upsert({
      where: { vehicleType: rule.vehicleType },
      update: {},
      create: rule,
    });
  }

  const defaultStampPolicies = [
    {
      code: "FREE_2H",
      label: "ประทับตราจอดฟรี 2 ชั่วโมง",
      freeMinutes: 120,
      waiveAllFee: false,
      allowedRoles: "STAFF,RECEPTION,SECURITY_SUPERVISOR,ADMIN",
    },
    {
      code: "FREE_4H",
      label: "ประทับตราจอดฟรี 4 ชั่วโมง (ประชุม/ผู้รับเหมา)",
      freeMinutes: 240,
      waiveAllFee: false,
      allowedRoles: "STAFF,RECEPTION,SECURITY_SUPERVISOR,ADMIN",
    },
    {
      code: "FREE_ALL_DAY",
      label: "ยกเว้นค่าจอดทั้งหมด (VIP / แขกผู้บริหาร)",
      freeMinutes: 0,
      waiveAllFee: true,
      allowedRoles: "RECEPTION,SECURITY_SUPERVISOR,ADMIN",
    },
  ];

  for (const policy of defaultStampPolicies) {
    await prisma.parkingStampPolicy.upsert({
      where: { code: policy.code },
      update: {},
      create: policy,
    });
  }

  // 7. Savety Phase 2 — Seed Guard Shifts, Posts, Patrol Checkpoints & Default Route
  const defaultShifts = [
    {
      name: "กะเช้า (06:00 - 18:00)",
      startTimeHHMM: "06:00",
      endTimeHHMM: "18:00",
      graceLateMin: 15,
    },
    {
      name: "กะดึก (18:00 - 06:00)",
      startTimeHHMM: "18:00",
      endTimeHHMM: "06:00",
      graceLateMin: 15,
    },
  ];
  for (const shift of defaultShifts) {
    await prisma.guardShiftTemplate.upsert({
      where: { name: shift.name },
      update: {},
      create: shift,
    });
  }

  const defaultPosts = [
    {
      code: "POST-GATE-1",
      qrSecret: "POST-GATE-1-MAIN",
      name: "ป้อมทางเข้าหลัก (ประตู 1)",
      location: "ทางเข้าหน้าโครงการ",
    },
    {
      code: "POST-LOBBY-A",
      qrSecret: "POST-LOBBY-A-MAIN",
      name: "จุดตรวจล็อบบี้ อาคาร A",
      location: "อาคาร A ชั้น 1",
    },
  ];
  for (const post of defaultPosts) {
    await prisma.guardPost.upsert({
      where: { code: post.code },
      update: {},
      create: post,
    });
  }

  const defaultCheckpoints = [
    {
      code: "CP-01",
      qrSecret: "CP-01-GATE1",
      name: "ป้อมทางเข้าหลัก ประตู 1",
      zoneLabel: "โซนด้านหน้า",
      description: "ตรวจเช็กไม้กั้น กล้องวงจรปิด และไฟส่องสว่างทางเข้า",
    },
    {
      code: "CP-02",
      qrSecret: "CP-02-PARK-B1",
      name: "ลานจอดรถชั้นใต้ดิน B1",
      zoneLabel: "อาคาร A",
      description: "ตรวจเช็กความเรียบร้อยลานจอดรถและทางหนีไฟ",
    },
    {
      code: "CP-03",
      qrSecret: "CP-03-ELEC-ROOM",
      name: "ห้องไฟฟ้าและตู้ MDB อาคาร A",
      zoneLabel: "อาคาร A",
      description: "ตรวจสอบประตูห้องไฟฟ้าล็อกสนิท ไม่มีกลิ่นไหม้หรือเสียงผิดปกติ",
    },
    {
      code: "CP-04",
      qrSecret: "CP-04-WAREHOUSE",
      name: "คลังสินค้าและจุดโหลดสินค้าด้านหลัง",
      zoneLabel: "โซนโรงงาน",
      description: "ตรวจเช็กประตูล็อกโกดังและรั้วด้านหลัง",
    },
    {
      code: "CP-05",
      qrSecret: "CP-05-EAST-FENCE",
      name: "แนวรั้วด้านตะวันออก / ประตูหนีไฟ",
      zoneLabel: "โซนโรงงาน",
      description: "ตรวจสอบแนวรั้วรอบโครงการและไฟส่องสว่างรอบนอก",
    },
  ];

  const savedCheckpoints = [];
  for (const cp of defaultCheckpoints) {
    const saved = await prisma.patrolCheckpoint.upsert({
      where: { code: cp.code },
      update: {},
      create: cp,
    });
    savedCheckpoints.push(saved);
  }

  const defaultRoute = await prisma.patrolRoute.upsert({
    where: { name: "สายตรวจรอบอาคารสำนักงานและโรงงาน" },
    update: {},
    create: {
      name: "สายตรวจรอบอาคารสำนักงานและโรงงาน",
      description: "รอบเดินตรวจมาตรฐาน 5 จุดสำคัญ (ทุก 1 ชั่วโมง)",
      intervalMinutes: 60,
      maxDurationMinutes: 45,
    },
  });

  for (let i = 0; i < savedCheckpoints.length; i += 1) {
    const cp = savedCheckpoints[i];
    await prisma.patrolRouteCheckpoint.upsert({
      where: {
        routeId_checkpointId: {
          routeId: defaultRoute.id,
          checkpointId: cp.id,
        },
      },
      update: { sequenceNo: i + 1 },
      create: {
        routeId: defaultRoute.id,
        checkpointId: cp.id,
        sequenceNo: i + 1,
      },
    });
  }

  console.log(
    "[seed] Done! Logins: admin/admin1234, supervisor01/super1234, guard01/guard1234, reception01/recep1234, staff01/staff1234",
  );
}

main()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
