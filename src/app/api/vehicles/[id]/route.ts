import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { updateVehicleSchema } from "@/lib/validators";
import { normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "GUARD"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const item = await prisma.registeredVehicle.findUnique({
      where: { id },
      include: {
        _count: { select: { logs: true } },
      },
    });
    if (!item) {
      return NextResponse.json({ error: "ไม่พบข้อมูลรถในระบบ" }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (err) {
    console.error("[api/vehicles/[id] GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลรถได้" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.registeredVehicle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบข้อมูลรถในระบบ" }, { status: 404 });
    }

    const nextPlate = parsed.data.licensePlate?.trim() ?? existing.licensePlate;
    const nextNormalized = normalizeLicensePlate(nextPlate);
    const nextProvince = parsed.data.province?.trim() ?? existing.province;

    if (
      nextNormalized !== existing.plateNormalized ||
      nextProvince !== existing.province
    ) {
      const duplicate = await prisma.registeredVehicle.findUnique({
        where: {
          plateNormalized_province: {
            plateNormalized: nextNormalized,
            province: nextProvince,
          },
        },
      });
      if (duplicate && duplicate.id !== id) {
        return NextResponse.json(
          { error: `ทะเบียน ${nextPlate} (${nextProvince}) ซ้ำกับรายการที่มีอยู่แล้ว` },
          { status: 409 },
        );
      }
    }

    const updated = await prisma.registeredVehicle.update({
      where: { id },
      data: {
        licensePlate: nextPlate,
        plateNormalized: nextNormalized,
        province: nextProvince,
        ...(parsed.data.vehicleType !== undefined
          ? { vehicleType: parsed.data.vehicleType }
          : {}),
        ...(parsed.data.category !== undefined
          ? { category: parsed.data.category }
          : {}),
        ...(parsed.data.brandModel !== undefined
          ? { brandModel: parsed.data.brandModel?.trim() || null }
          : {}),
        ...(parsed.data.color !== undefined
          ? { color: parsed.data.color?.trim() || null }
          : {}),
        ...(parsed.data.ownerName !== undefined
          ? { ownerName: parsed.data.ownerName.trim() }
          : {}),
        ...(parsed.data.department !== undefined
          ? { department: parsed.data.department?.trim() || null }
          : {}),
        ...(parsed.data.phone !== undefined
          ? { phone: parsed.data.phone?.trim() || null }
          : {}),
        ...(parsed.data.notes !== undefined
          ? { notes: parsed.data.notes?.trim() || null }
          : {}),
        ...(parsed.data.isActive !== undefined
          ? { isActive: parsed.data.isActive }
          : {}),
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_VEHICLE",
      targetId: updated.id,
      details: `แก้ไขทะเบียนรถในระบบ: ${updated.licensePlate} (${updated.province}) หมวด ${updated.category} สถานะ ${updated.isActive ? "ใช้งาน" : "ปิดใช้งาน"}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/vehicles/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถแก้ไขข้อมูลรถได้" },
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
    const existing = await prisma.registeredVehicle.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบข้อมูลรถในระบบ" }, { status: 404 });
    }

    // onDelete: SetNull on VehicleLog ensures historical access logs are preserved safely
    await prisma.registeredVehicle.delete({ where: { id } });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "DELETE_VEHICLE",
      targetId: existing.id,
      details: `ลบรถออกจากระบบ: ${existing.licensePlate} (${existing.province}) เจ้าของ ${existing.ownerName}`,
    });

    return NextResponse.json({
      ok: true,
      deletedPlate: existing.licensePlate,
    });
  } catch (err) {
    console.error("[api/vehicles/[id] DELETE] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบรถออกจากระบบได้" },
      { status: 500 },
    );
  }
}
