import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { generateCsvWithBom, generateExcelBuffer } from "@/lib/export";
import { getBangkokDateKey, normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "xlsx").toLowerCase();
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const status = searchParams.get("status");
    const vehicleType = searchParams.get("vehicleType");
    const q = (searchParams.get("q") || "").trim();

    const where: Prisma.VehicleLogWhereInput = {};
    if (status === "INSIDE" || status === "EXITED") {
      where.status = status;
    }
    if (
      vehicleType &&
      ["CAR", "MOTORCYCLE", "PICKUP_TRUCK", "TAXI_RIDER", "OTHER"].includes(
        vehicleType,
      )
    ) {
      where.vehicleType = vehicleType as Prisma.EnumVehicleTypeFilter["equals"];
    }
    if (dateFrom || dateTo) {
      where.entryTime = {};
      if (dateFrom) where.entryTime.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      if (dateTo) where.entryTime.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
    }
    if (q) {
      const normalizedQ = normalizeLicensePlate(q);
      where.OR = [
        { plateNormalized: { contains: normalizedQ, mode: "insensitive" } },
        { licensePlate: { contains: q, mode: "insensitive" } },
        { logCode: { contains: q, mode: "insensitive" } },
        { visitorName: { contains: q, mode: "insensitive" } },
        { contactPerson: { contains: q, mode: "insensitive" } },
      ];
    }

    const [settings, logs] = await Promise.all([
      getAppSettings(),
      prisma.vehicleLog.findMany({
        where,
        orderBy: { entryTime: "desc" },
        take: 10000,
        include: {
          guardIn: { select: { fullName: true } },
          guardOut: { select: { fullName: true } },
          registeredVehicle: { select: { category: true } },
        },
      }),
    ]);

    const exportRows = logs.map((l) => ({
      logCode: l.logCode,
      licensePlate: l.licensePlate,
      province: l.province,
      vehicleType: l.vehicleType,
      registeredCategory: l.registeredVehicle?.category ?? null,
      purpose: l.purpose,
      destination: l.destination,
      contactPerson: l.contactPerson,
      visitorName: l.visitorName,
      status: l.status,
      entryTime: l.entryTime,
      exitTime: l.exitTime,
      durationMinutes: l.durationMinutes,
      guardInName: l.guardIn.fullName,
      guardOutName: l.guardOut?.fullName ?? null,
      notes: l.notes,
    }));

    const dateStamp = getBangkokDateKey(new Date());
    const dateRangeLabel =
      dateFrom || dateTo
        ? `${dateFrom || "เริ่มต้น"} ถึง ${dateTo || "ปัจจุบัน"}`
        : "ทั้งหมด";

    if (format === "csv") {
      const csv = generateCsvWithBom(exportRows);
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "EXPORT_CSV",
        details: `ส่งออกรายงาน CSV จำนวน ${exportRows.length} รายการ (${dateRangeLabel})`,
      });

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="vehicle-access-log-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const buffer = await generateExcelBuffer(exportRows, {
      companyName: settings.companyName,
      dateRangeLabel,
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "EXPORT_EXCEL",
      details: `ส่งออกรายงาน Excel (.xlsx) จำนวน ${exportRows.length} รายการ (${dateRangeLabel})`,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="vehicle-access-log-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[api/reports/export GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถส่งออกรายงานได้" },
      { status: 500 },
    );
  }
}
