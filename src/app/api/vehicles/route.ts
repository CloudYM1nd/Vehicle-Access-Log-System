import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createVehicleSchema } from "@/lib/validators";
import { normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "GUARD"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const category = searchParams.get("category");
    const activeOnly = searchParams.get("activeOnly") === "true";
    const status = searchParams.get("status"); // active | inactive | all

    const where: Prisma.RegisteredVehicleWhereInput = {};

    if (activeOnly || status === "active") {
      where.isActive = true;
    } else if (status === "inactive") {
      where.isActive = false;
    }

    if (
      category &&
      ["EMPLOYEE", "COMPANY", "VIP", "BLACKLIST"].includes(category)
    ) {
      where.category = category as Prisma.EnumVehicleCategoryFilter["equals"];
    }

    if (q) {
      const normalizedQ = normalizeLicensePlate(q);
      where.OR = [
        { plateNormalized: { contains: normalizedQ, mode: "insensitive" } },
        { licensePlate: { contains: q, mode: "insensitive" } },
        { province: { contains: q, mode: "insensitive" } },
        { ownerName: { contains: q, mode: "insensitive" } },
        { department: { contains: q, mode: "insensitive" } },
        { brandModel: { contains: q, mode: "insensitive" } },
      ];
    }

    const items = await prisma.registeredVehicle.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
      take: 200,
      include: {
        _count: {
          select: { logs: true },
        },
      },
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("[api/vehicles GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดทะเบียนรถในระบบได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลรถไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const plateNormalized = normalizeLicensePlate(data.licensePlate);

    const duplicate = await prisma.registeredVehicle.findUnique({
      where: {
        plateNormalized_province: {
          plateNormalized,
          province: data.province.trim(),
        },
      },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          error: `ทะเบียน ${data.licensePlate} (${data.province}) มีอยู่ในระบบแล้ว`,
        },
        { status: 409 },
      );
    }

    const created = await prisma.registeredVehicle.create({
      data: {
        licensePlate: data.licensePlate.trim(),
        plateNormalized,
        province: data.province.trim(),
        vehicleType: data.vehicleType,
        category: data.category,
        brandModel: data.brandModel?.trim() || null,
        color: data.color?.trim() || null,
        ownerName: data.ownerName.trim(),
        department: data.department?.trim() || null,
        phone: data.phone?.trim() || null,
        notes: data.notes?.trim() || null,
        isActive: data.isActive ?? true,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_VEHICLE",
      targetId: created.id,
      details: `เพิ่มรถเข้าสู่ระบบ: ${created.licensePlate} (${created.province}) หมวด ${created.category} เจ้าของ ${created.ownerName}`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/vehicles POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเพิ่มรถเข้าสู่ระบบได้" },
      { status: 500 },
    );
  }
}
