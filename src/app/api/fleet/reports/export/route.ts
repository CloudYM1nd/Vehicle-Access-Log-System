import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { getBangkokDateKey } from "@/lib/log-id";
import {
  generateFleetExcelBuffer,
  generateFleetTripsCsvWithBom,
} from "@/lib/fleet-export";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "xlsx").toLowerCase();
    const requestedZoneId = searchParams.get("zoneId");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const activeZoneId = session.zoneId
      ? session.zoneId
      : requestedZoneId && requestedZoneId !== "ALL"
        ? requestedZoneId
        : null;

    const tripWhere: Prisma.FleetTripWhereInput = {
      ...(activeZoneId ? { zoneId: activeZoneId } : {}),
    };
    const maintWhere: Prisma.FleetMaintenanceWhereInput = {
      ...(activeZoneId ? { zoneId: activeZoneId } : {}),
    };
    const incWhere: Prisma.FleetIncidentWhereInput = {
      ...(activeZoneId ? { zoneId: activeZoneId } : {}),
    };

    if (dateFrom || dateTo) {
      const range: Prisma.DateTimeFilter = {};
      if (dateFrom) range.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      if (dateTo) range.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
      tripWhere.staffCheckoutAt = range;
      maintWhere.sentAt = range;
      incWhere.occurredAt = range;
    }

    const [settings, zoneObj, vehicles, trips, maintenances, incidents] =
      await Promise.all([
        getAppSettings(),
        activeZoneId
          ? prisma.fleetZone.findUnique({ where: { id: activeZoneId } })
          : Promise.resolve(null),
        prisma.companyVehicle.findMany({
          where: {
            isActive: true,
            ...(activeZoneId ? { zoneId: activeZoneId } : {}),
          },
          include: { zone: { select: { name: true } } },
        }),
        prisma.fleetTrip.findMany({
          where: tripWhere,
          orderBy: { staffCheckoutAt: "desc" },
          include: {
            vehicle: { select: { licensePlate: true, province: true } },
            zone: { select: { name: true } },
            driver: { select: { fullName: true, department: true } },
            guardOut: { select: { fullName: true } },
            guardIn: { select: { fullName: true } },
          },
        }),
        prisma.fleetMaintenance.findMany({
          where: maintWhere,
          orderBy: { sentAt: "desc" },
          include: {
            vehicle: { select: { licensePlate: true } },
            zone: { select: { name: true } },
          },
        }),
        prisma.fleetIncident.findMany({
          where: incWhere,
          orderBy: { occurredAt: "desc" },
          include: {
            vehicle: { select: { licensePlate: true } },
            zone: { select: { name: true } },
          },
        }),
      ]);

    const tripRows = trips.map((t) => ({
      tripCode: t.tripCode,
      licensePlate: t.vehicle.licensePlate,
      province: t.vehicle.province,
      zoneName: t.zone.name,
      driverName: t.driver.fullName,
      driverDepartment: t.driver.department,
      purpose: t.purpose,
      destination: t.destination,
      status: t.status,
      startMileage: t.startMileage,
      endMileage: t.endMileage,
      distanceKm: t.distanceKm,
      fuelLevelOut: t.fuelLevelOut,
      fuelLevelIn: t.fuelLevelIn,
      fuelCost: t.fuelCost,
      tollCost: t.tollCost,
      otherCost: t.otherCost,
      staffCheckoutAt: t.staffCheckoutAt,
      gateOutTime: t.gateOutTime,
      guardOutName: t.guardOut?.fullName ?? null,
      gateInTime: t.gateInTime,
      guardInName: t.guardIn?.fullName ?? null,
      staffReturnAt: t.staffReturnAt,
      damageNotesOut: t.damageNotesOut,
      damageNotesIn: t.damageNotesIn,
    }));

    const dateStamp = getBangkokDateKey(new Date());
    const dateRangeLabel =
      dateFrom || dateTo
        ? `${dateFrom || "เริ่มต้น"} ถึง ${dateTo || "ปัจจุบัน"}`
        : "ทั้งหมด";
    const zoneLabel = zoneObj?.name || "ทุกโซน";

    if (format === "csv") {
      const csv = generateFleetTripsCsvWithBom(tripRows);
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "EXPORT_FLEET_CSV",
        details: `ส่งออกรายงานรถบริษัท CSV (${zoneLabel}) จำนวน ${tripRows.length} ทริป`,
      });
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="company-fleet-report-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const vehicleSummaries = vehicles.map((v) => {
      const vt = trips.filter((t) => t.vehicleId === v.id);
      const vm = maintenances.filter((m) => m.vehicleId === v.id);
      return {
        licensePlate: v.licensePlate,
        province: v.province,
        zoneName: v.zone.name,
        brandModel: v.brandModel,
        status: v.status,
        currentMileage: v.currentMileage,
        tripCount: vt.length,
        totalDistanceKm: vt.reduce((s, t) => s + (t.distanceKm ?? 0), 0),
        totalFuelCost: vt.reduce((s, t) => s + (t.fuelCost ?? 0), 0),
        totalTollCost: vt.reduce((s, t) => s + (t.tollCost ?? 0), 0),
        totalMaintenanceCost: vm.reduce((s, m) => s + (m.cost ?? 0), 0),
      };
    });

    const maintenanceAndIncidents = [
      ...maintenances.map((m) => ({
        code: m.maintenanceCode,
        recordKind: "MAINTENANCE" as const,
        licensePlate: m.vehicle.licensePlate,
        zoneName: m.zone.name,
        typeOrSeverity: m.type,
        vendorOrLocation: m.vendorName,
        description: m.description,
        date: m.sentAt,
        cost: m.cost,
        status: m.status,
      })),
      ...incidents.map((inc) => ({
        code: inc.incidentCode,
        recordKind: "INCIDENT" as const,
        licensePlate: inc.vehicle.licensePlate,
        zoneName: inc.zone.name,
        typeOrSeverity: inc.severity,
        vendorOrLocation: inc.location,
        description: inc.description,
        date: inc.occurredAt,
        cost: 0,
        status: inc.status,
      })),
    ];

    const buf = await generateFleetExcelBuffer({
      companyName: settings.companyName,
      dateRangeLabel,
      zoneLabel,
      vehicleSummaries,
      trips: tripRows,
      maintenanceAndIncidents,
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "EXPORT_FLEET_EXCEL",
      details: `ส่งออกรายงานรถบริษัท Excel 3 ชีต (${zoneLabel}) จำนวน ${tripRows.length} ทริป`,
    });

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="company-fleet-report-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[api/fleet/reports/export GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถส่งออกรายงานรถบริษัทได้" },
      { status: 500 },
    );
  }
}
