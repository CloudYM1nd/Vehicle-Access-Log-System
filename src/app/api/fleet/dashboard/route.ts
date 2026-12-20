import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { computeVehicleAlerts } from "@/lib/fleet";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const requestedZoneId = searchParams.get("zoneId");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  const activeZoneId = session.zoneId
    ? session.zoneId
    : requestedZoneId && requestedZoneId !== "ALL"
      ? requestedZoneId
      : null;

  const vehicleWhere: Prisma.CompanyVehicleWhereInput = {
    isActive: true,
    ...(activeZoneId ? { zoneId: activeZoneId } : {}),
  };

  const tripWhere: Prisma.FleetTripWhereInput = {
    ...(activeZoneId ? { zoneId: activeZoneId } : {}),
  };
  if (dateFrom || dateTo) {
    tripWhere.staffCheckoutAt = {};
    if (dateFrom) tripWhere.staffCheckoutAt.gte = new Date(`${dateFrom}T00:00:00+07:00`);
    if (dateTo) tripWhere.staffCheckoutAt.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
  }

  const maintenanceWhere: Prisma.FleetMaintenanceWhereInput = {
    ...(activeZoneId ? { zoneId: activeZoneId } : {}),
  };
  if (dateFrom || dateTo) {
    maintenanceWhere.sentAt = {};
    if (dateFrom) maintenanceWhere.sentAt.gte = new Date(`${dateFrom}T00:00:00+07:00`);
    if (dateTo) maintenanceWhere.sentAt.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
  }

  const [vehicles, trips, maintenances, pendingBookings, openIncidents] =
    await Promise.all([
      prisma.companyVehicle.findMany({
        where: vehicleWhere,
        include: { zone: { select: { name: true } } },
      }),
      prisma.fleetTrip.findMany({
        where: tripWhere,
        include: {
          vehicle: { select: { id: true, licensePlate: true, province: true } },
          driver: { select: { id: true, fullName: true, department: true } },
          photos: { select: { id: true, stage: true, angle: true, caption: true } },
          guardOut: { select: { fullName: true } },
          guardIn: { select: { fullName: true } },
        },
        orderBy: { staffCheckoutAt: "desc" },
        take: 100,
      }),
      prisma.fleetMaintenance.findMany({
        where: maintenanceWhere,
      }),
      prisma.fleetBooking.count({
        where: {
          status: "PENDING",
          ...(activeZoneId ? { zoneId: activeZoneId } : {}),
        },
      }),
      prisma.fleetIncident.count({
        where: {
          status: { in: ["REPORTED", "REVIEWING"] },
          ...(activeZoneId ? { zoneId: activeZoneId } : {}),
        },
      }),
    ]);

  const now = new Date();
  const alertVehicles = vehicles
    .map((v) => ({
      id: v.id,
      licensePlate: v.licensePlate,
      province: v.province,
      brandModel: v.brandModel,
      zoneName: v.zone.name,
      alerts: computeVehicleAlerts(v, now),
    }))
    .filter((v) => v.alerts.length > 0);

  const totalDistanceKm = trips.reduce((acc, t) => acc + (t.distanceKm ?? 0), 0);
  const totalFuelAndToll = trips.reduce(
    (acc, t) => acc + (t.fuelCost ?? 0) + (t.tollCost ?? 0) + (t.otherCost ?? 0),
    0,
  );
  const totalMaintenanceCost = maintenances.reduce(
    (acc, m) => acc + (m.cost ?? 0),
    0,
  );

  // Per-vehicle rollups
  const vehicleStats = vehicles.map((v) => {
    const vTrips = trips.filter((t) => t.vehicleId === v.id);
    const vMaint = maintenances.filter((m) => m.vehicleId === v.id);
    return {
      id: v.id,
      licensePlate: v.licensePlate,
      province: v.province,
      zoneName: v.zone.name,
      brandModel: v.brandModel,
      status: v.status,
      currentMileage: v.currentMileage,
      tripCount: vTrips.length,
      totalDistanceKm: vTrips.reduce((s, t) => s + (t.distanceKm ?? 0), 0),
      totalFuelCost: vTrips.reduce((s, t) => s + (t.fuelCost ?? 0), 0),
      totalTollCost: vTrips.reduce((s, t) => s + (t.tollCost ?? 0), 0),
      totalMaintenanceCost: vMaint.reduce((s, m) => s + (m.cost ?? 0), 0),
    };
  });

  return NextResponse.json({
    scopedZoneId: session.zoneId ?? null,
    kpis: {
      totalVehicles: vehicles.length,
      availableCount: vehicles.filter((v) => v.status === "AVAILABLE").length,
      inUseCount: vehicles.filter((v) => v.status === "IN_USE").length,
      maintenanceCount: vehicles.filter((v) => v.status === "MAINTENANCE").length,
      pendingBookings,
      openIncidents,
      alertVehicleCount: alertVehicles.length,
      totalTrips: trips.length,
      totalDistanceKm,
      totalFuelAndToll,
      totalMaintenanceCost,
    },
    alertVehicles,
    vehicleStats,
    recentTrips: trips,
  });
}
