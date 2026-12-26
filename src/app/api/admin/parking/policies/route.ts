import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { parkingStampPolicySchema } from "@/lib/parking";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const items = await prisma.parkingStampPolicy.findMany({
    orderBy: [{ waiveAllFee: "asc" }, { freeMinutes: "asc" }],
  });
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = parkingStampPolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลสิทธิ์ตราประทับไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const exists = await prisma.parkingStampPolicy.findUnique({
      where: { code: parsed.data.code },
    });
    if (exists) {
      return NextResponse.json(
        { error: `รหัสสิทธิ์ "${parsed.data.code}" มีอยู่แล้ว` },
        { status: 409 },
      );
    }

    const created = await prisma.parkingStampPolicy.create({
      data: parsed.data,
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_STAMP_POLICY",
      targetId: created.code,
      details: `สร้างสิทธิ์ E-Stamp ${created.code} (${created.label})`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/admin/parking/policies POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างสิทธิ์ตราประทับได้" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "กรุณาระบุรหัสสิทธิ์" }, { status: 400 });
    }

    const updated = await prisma.parkingStampPolicy.update({
      where: { id },
      data: {
        ...(typeof body.label === "string" ? { label: body.label.trim() } : {}),
        ...(typeof body.freeMinutes === "number"
          ? { freeMinutes: Math.max(0, Math.round(body.freeMinutes)) }
          : {}),
        ...(typeof body.waiveAllFee === "boolean"
          ? { waiveAllFee: body.waiveAllFee }
          : {}),
        ...(typeof body.allowedRoles === "string"
          ? { allowedRoles: body.allowedRoles.trim() }
          : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_STAMP_POLICY",
      targetId: updated.code,
      details: `อัปเดตสิทธิ์ E-Stamp ${updated.code} สถานะ ${updated.isActive ? "เปิดใช้" : "ปิดใช้"}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/admin/parking/policies PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตสิทธิ์ตราประทับได้" },
      { status: 500 },
    );
  }
}
