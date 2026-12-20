import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { updateCompanyVehicleSchema } from "@/lib/fleet-validators";
import { canManageZone, computeVehicleAlerts } from "@/lib/fleet";
import { normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

function parseOptionalDate(val: string | null | undefined): Date | null | undefined {
  if (val === undefined) return undefined;
  if (!val || !val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const isStaff = session.role === "STAFF";
  const isGuard = session.role === "GUARD";

  const vehicle = await prisma.companyVehicle.findUnique({
    where: { id },
    include: {
      zone: true,
      trips: {
        where: isStaff ? { driverId: session.userId } : undefined,
        orderBy: { staffCheckoutAt: "desc" },
        take: 15,
        include: {
          driver: { select: { id: true, fullName: true, department: true } },
          guardOut: { select: { fullName: true } },
          guardIn: { select: { fullName: true } },
          photos: {
            select: {
              id: true,
              stage: true,
              angle: true,
              caption: true,
              createdAt: true,
            },
          },
        },
      },
      maintenance:
        isStaff || isGuard
          ? false
          : {
              orderBy: { sentAt: "desc" },
              take: 15,
            },
      incidents: isGuard
        ? false
        : {
            where: isStaff ? { reporterId: session.userId } : undefined,
            orderBy: { occurredAt: "desc" },
            take: 15,
            include: { reporter: { select: { fullName: true } } },
          },
    },
  });

  if (!vehicle) {
    return NextResponse.json({ error: "ไม่พบรถบริษัทคันนี้" }, { status: 404 });
  }

  if (session.role === "ADMIN" && !canManageZone(session, vehicle.zoneId)) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์ดูข้อมูลรถนอกโซนของตัวเอง" },
      { status: 403 },
    );
  }

  return NextResponse.json({
    item: {
      ...vehicle,
      maintenance: "maintenance" in vehicle ? vehicle.maintenance : [],
      incidents: "incidents" in vehicle ? vehicle.incidents : [],
      alerts: computeVehicleAlerts(vehicle),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.companyVehicle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรถบริษัทคันนี้" }, { status: 404 });
    }
    if (!canManageZone(session, existing.zoneId)) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์แก้ไขรถนอกโซนของตัวเอง" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const parsed = updateCompanyVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    if (data.zoneId && !canManageZone(session, data.zoneId)) {
      return NextResponse.json(
        { error: "ไม่สามารถย้ายรถไปโซนที่คุณไม่ได้ดูแลได้" },
        { status: 403 },
      );
    }

    const nextPlate = data.licensePlate?.trim() ?? existing.licensePlate;
    const nextNorm = normalizeLicensePlate(nextPlate);
    const nextProv = data.province?.trim() ?? existing.province;

    if (nextNorm !== existing.plateNormalized || nextProv !== existing.province) {
      const dup = await prisma.companyVehicle.findUnique({
        where: {
          plateNormalized_province: { plateNormalized: nextNorm, province: nextProv },
        },
      });
      if (dup && dup.id !== id) {
        return NextResponse.json(
          { error: `ทะเบียน ${nextPlate} (${nextProv}) ซ้ำกับรถบริษัทคันอื่น` },
          { status: 409 },
        );
      }
    }

    const updated = await prisma.companyVehicle.update({
      where: { id },
      data: {
        licensePlate: nextPlate,
        plateNormalized: nextNorm,
        province: nextProv,
        ...(data.zoneId !== undefined ? { zoneId: data.zoneId } : {}),
        ...(data.vehicleType !== undefined ? { vehicleType: data.vehicleType } : {}),
        ...(data.brandModel !== undefined ? { brandModel: data.brandModel } : {}),
        ...(data.color !== undefined ? { color: data.color || null } : {}),
        ...(data.assetCode !== undefined ? { assetCode: data.assetCode || null } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.currentMileage !== undefined
          ? { currentMileage: data.currentMileage }
          : {}),
        ...(data.serviceIntervalKm !== undefined
          ? { serviceIntervalKm: data.serviceIntervalKm }
          : {}),
        ...(data.nextServiceMileage !== undefined
          ? { nextServiceMileage: data.nextServiceMileage }
          : {}),
        ...(data.taxExpiryDate !== undefined
          ? { taxExpiryDate: parseOptionalDate(data.taxExpiryDate) }
          : {}),
        ...(data.prbExpiryDate !== undefined
          ? { prbExpiryDate: parseOptionalDate(data.prbExpiryDate) }
          : {}),
        ...(data.insuranceExpiryDate !== undefined
          ? { insuranceExpiryDate: parseOptionalDate(data.insuranceExpiryDate) }
          : {}),
        ...(data.insuranceCompany !== undefined
          ? { insuranceCompany: data.insuranceCompany || null }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
      },
      include: { zone: { select: { id: true, name: true } } },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_FLEET_VEHICLE",
      targetId: updated.id,
      details: `แก้ไขรถบริษัท: ${updated.licensePlate} (${updated.province}) สถานะ ${updated.status}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/fleet/vehicles/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถแก้ไขรถบริษัทได้" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.companyVehicle.findUnique({
      where: { id },
      include: {
        _count: { select: { trips: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรถบริษัทคันนี้" }, { status: 404 });
    }
    if (!canManageZone(session, existing.zoneId)) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ลบรถนอกโซนของตัวเอง" },
        { status: 403 },
      );
    }
    if (existing.status === "IN_USE") {
      return NextResponse.json(
        { error: "ไม่สามารถลบรถที่กำลังถูกใช้งานอยู่ได้ กรุณาคืนรถก่อน" },
        { status: 409 },
      );
    }

    // If vehicle already has trip history, soft-retire it so reports stay intact; otherwise hard delete
    if (existing._count.trips > 0) {
      await prisma.companyVehicle.update({
        where: { id },
        data: { isActive: false, status: "RETIRED" },
      });
    } else {
      await prisma.companyVehicle.delete({ where: { id } });
    }

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "DELETE_FLEET_VEHICLE",
      targetId: existing.id,
      details: `ลบ/ปลดระวางรถบริษัท: ${existing.licensePlate} (${existing.province})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/fleet/vehicles/[id] DELETE] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบรถบริษัทได้" },
      { status: 500 },
    );
  }
}
