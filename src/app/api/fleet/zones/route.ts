import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createZoneSchema } from "@/lib/fleet-validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  const items = await prisma.fleetZone.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: {
          vehicles: { where: { isActive: true } },
        },
      },
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  // Only Super Admin (zoneId === null) can create new fleet zones
  if (session.zoneId) {
    return NextResponse.json(
      { error: "เฉพาะ Super Admin (ไม่จำกัดโซน) เท่านั้นที่สร้างโซนใหม่ได้" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = createZoneSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลโซนไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const code = parsed.data.code.toUpperCase();
    const exists = await prisma.fleetZone.findUnique({ where: { code } });
    if (exists) {
      return NextResponse.json(
        { error: `รหัสโซน "${code}" มีอยู่ในระบบแล้ว` },
        { status: 409 },
      );
    }

    const created = await prisma.fleetZone.create({
      data: {
        code,
        name: parsed.data.name,
        description: parsed.data.description || null,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_FLEET_ZONE",
      targetId: created.id,
      details: `สร้างโซนรถบริษัท: ${created.name} (${created.code})`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/fleet/zones POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างโซนรถได้" },
      { status: 500 },
    );
  }
}
