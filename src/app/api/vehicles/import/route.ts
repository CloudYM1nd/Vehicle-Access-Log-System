import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { parseVehiclesCsv } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const csvText = typeof body?.csvText === "string" ? body.csvText : "";
    const { validRows, errors } = parseVehiclesCsv(csvText);

    let createdCount = 0;
    let skippedDuplicates = 0;

    for (const row of validRows) {
      const existing = await prisma.registeredVehicle.findUnique({
        where: {
          plateNormalized_province: {
            plateNormalized: row.plateNormalized,
            province: row.province,
          },
        },
        select: { id: true },
      });

      if (existing) {
        skippedDuplicates += 1;
        continue;
      }

      await prisma.registeredVehicle.create({
        data: {
          licensePlate: row.licensePlate,
          plateNormalized: row.plateNormalized,
          province: row.province,
          vehicleType: row.vehicleType,
          category: row.category,
          brandModel: row.brandModel || null,
          color: row.color || null,
          ownerName: row.ownerName,
          department: row.department || null,
          phone: row.phone || null,
          notes: row.notes || null,
          isActive: true,
        },
      });
      createdCount += 1;
    }

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "IMPORT_VEHICLES",
      details: `นำเข้าทะเบียนรถจาก CSV: เพิ่มสำเร็จ ${createdCount} คัน, ข้ามซ้ำ ${skippedDuplicates} คัน, ผิดพลาด ${errors.length} แถว`,
    });

    return NextResponse.json({
      createdCount,
      skippedDuplicates,
      errors,
    });
  } catch (err) {
    console.error("[api/vehicles/import POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถนำเข้าข้อมูล CSV ได้" },
      { status: 500 },
    );
  }
}
