import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createCompanyVehicleSchema } from "@/lib/fleet-validators";
import { canManageZone, computeVehicleAlerts } from "@/lib/fleet";
import { normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

function parseOptionalDate(val: string | null | undefined): Date | null {
  if (!val || !val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const requestedZoneId = searchParams.get("zoneId");
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const manageOnly = searchParams.get("manageOnly") === "true";

    const where: Prisma.CompanyVehicleWhereInput = { isActive: true };

    // Zone Admin managing their own zone sees strictly their zone
    if (session.role === "ADMIN" && session.zoneId && manageOnly) {
      where.zoneId = session.zoneId;
    } else if (requestedZoneId && requestedZoneId !== "ALL") {
      where.zoneId = requestedZoneId;
    } else if (session.role === "ADMIN" && session.zoneId) {
      // Default to own zone for Zone Admins unless they explicitly request ALL for viewing
      where.zoneId = session.zoneId;
    }

    if (
      status &&
      ["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"].includes(status)
    ) {
      where.status = status as Prisma.EnumCompanyVehicleStatusFilter["equals"];
    }

    if (q) {
      const normalized = normalizeLicensePlate(q);
      where.OR = [
        { plateNormalized: { contains: normalized, mode: "insensitive" } },
        { licensePlate: { contains: q, mode: "insensitive" } },
        { brandModel: { contains: q, mode: "insensitive" } },
        { assetCode: { contains: q, mode: "insensitive" } },
      ];
    }

    const now = new Date();
    const vehicles = await prisma.companyVehicle.findMany({
      where,
      orderBy: [{ status: "asc" }, { licensePlate: "asc" }],
      include: {
        zone: { select: { id: true, code: true, name: true } },
        trips: {
          where: {
            status: { in: ["READY_FOR_GATE", "IN_USE", "RETURNED_TO_GATE"] },
          },
          orderBy: { staffCheckoutAt: "desc" },
          take: 1,
          include: {
            driver: { select: { id: true, fullName: true, department: true } },
          },
        },
        maintenance: {
          where: { status: "IN_PROGRESS" },
          orderBy: { sentAt: "desc" },
          take: 1,
        },
        _count: {
          select: {
            trips: true,
            maintenance: true,
            incidents: { where: { status: { not: "RESOLVED" } } },
          },
        },
      },
    });

    const items = vehicles.map((v) => ({
      ...v,
      activeTrip: v.trips[0] ?? null,
      activeMaintenance: v.maintenance[0] ?? null,
      alerts: computeVehicleAlerts(v, now),
    }));

    return NextResponse.json({
      items,
      scopedZoneId: session.role === "ADMIN" ? session.zoneId ?? null : null,
    });
  } catch (err) {
    console.error("[api/fleet/vehicles GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการรถบริษัทได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createCompanyVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลรถบริษัทไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    if (!canManageZone(session, data.zoneId)) {
      return NextResponse.json(
        { error: "คุณสามารถเพิ่มรถได้เฉพาะในโซนที่ตัวเองดูแลเท่านั้น" },
        { status: 403 },
      );
    }

    const plateNormalized = normalizeLicensePlate(data.licensePlate);
    const duplicate = await prisma.companyVehicle.findUnique({
      where: {
        plateNormalized_province: {
          plateNormalized,
          province: data.province.trim(),
        },
      },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `รถบริษัททะเบียน ${data.licensePlate} (${data.province}) มีอยู่ในระบบแล้ว` },
        { status: 409 },
      );
    }

    const nextServiceMileage =
      data.nextServiceMileage ??
      data.currentMileage + (data.serviceIntervalKm || 10000);

    const created = await prisma.companyVehicle.create({
      data: {
        zoneId: data.zoneId,
        licensePlate: data.licensePlate.trim(),
        plateNormalized,
        province: data.province.trim(),
        vehicleType: data.vehicleType,
        brandModel: data.brandModel.trim(),
        color: data.color?.trim() || null,
        assetCode: data.assetCode?.trim() || null,
        currentMileage: data.currentMileage,
        serviceIntervalKm: data.serviceIntervalKm,
        nextServiceMileage,
        taxExpiryDate: parseOptionalDate(data.taxExpiryDate),
        prbExpiryDate: parseOptionalDate(data.prbExpiryDate),
        insuranceExpiryDate: parseOptionalDate(data.insuranceExpiryDate),
        insuranceCompany: data.insuranceCompany?.trim() || null,
        notes: data.notes?.trim() || null,
      },
      include: { zone: { select: { id: true, name: true } } },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_FLEET_VEHICLE",
      targetId: created.id,
      details: `เพิ่มรถบริษัท: ${created.licensePlate} (${created.province}) โซน ${created.zone.name} เลขไมล์ ${created.currentMileage.toLocaleString()} กม.`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/fleet/vehicles POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเพิ่มรถบริษัทได้" },
      { status: 500 },
    );
  }
}
