import { describe, it, expect } from "vitest";
import { createVehicleSchema, deleteLogSchema, parseVehiclesCsv } from "../validators";

describe("vehicle registry validation & CSV bulk import", () => {
  it("validates creating a registered vehicle across all 4 categories", () => {
    const valid = createVehicleSchema.safeParse({
      licensePlate: "กข 5566",
      province: "กรุงเทพมหานคร",
      vehicleType: "CAR",
      category: "VIP",
      ownerName: "คุณวิภาวี",
      department: "ฝ่ายบริหาร",
    });
    expect(valid.success).toBe(true);

    const invalid = createVehicleSchema.safeParse({
      licensePlate: "",
      province: "กรุงเทพมหานคร",
      ownerName: "",
    });
    expect(invalid.success).toBe(false);
  });

  it("requires a meaningful reason when deleting an erroneous access log", () => {
    expect(deleteLogSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(deleteLogSchema.safeParse({ reason: "บันทึกทะเบียนซ้ำ" }).success).toBe(
      true,
    );
  });

  it("parses UTF-8 BOM CSV with header and reports invalid rows cleanly", () => {
    const csv =
      "\uFEFFlicensePlate,province,vehicleType,category,ownerName,department,brandModel,color,phone,notes\n" +
      '5กพ 1122,กรุงเทพมหานคร,CAR,EMPLOYEE,"คุณสมหญิง, ฝ่ายขาย",ฝ่ายขาย,Mazda 3,แดง,081-000-0000,จอดชั้น 2\n' +
      "ขค 9999,นนทบุรี,PICKUP_TRUCK,BLACKLIST,บุคคลเฝ้าระวัง,,,,,ห้ามเข้า\n" +
      ",กรุงเทพมหานคร,CAR,EMPLOYEE,,\n";

    const result = parseVehiclesCsv(csv);
    expect(result.validRows).toHaveLength(2);
    expect(result.validRows[0].plateNormalized).toBe("5กพ1122");
    expect(result.validRows[0].ownerName).toBe("คุณสมหญิง, ฝ่ายขาย");
    expect(result.validRows[1].category).toBe("BLACKLIST");
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].rowNumber).toBe(4);
  });
});
