import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { updateUserSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";
import { canAdminManageUser } from "@/lib/fleet";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    if (id === session.userId) {
      if (parsed.data.isActive === false) {
        return NextResponse.json(
          { error: "ไม่สามารถปิดใช้งานบัญชีที่กำลังล็อกอินอยู่ได้" },
          { status: 400 },
        );
      }
      if (parsed.data.role && parsed.data.role !== "ADMIN") {
        return NextResponse.json(
          { error: "ไม่สามารถลดสิทธิ์บัญชี Admin ของตัวเองได้" },
          { status: 400 },
        );
      }
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบผู้ใช้งาน" }, { status: 404 });
    }

    if (!canAdminManageUser(session, existing)) {
      return NextResponse.json(
        {
          error:
            "คุณไม่มีสิทธิ์แก้ไขบัญชีผู้ดูแลระดับสูงหรือผู้ใช้งานนอกโซนของตัวเอง",
        },
        { status: 403 },
      );
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.fullName !== undefined) data.fullName = parsed.data.fullName;
    if (parsed.data.role !== undefined) data.role = parsed.data.role;
    if (parsed.data.department !== undefined) {
      data.department = parsed.data.department || null;
    }
    if (parsed.data.email !== undefined) {
      data.email = parsed.data.email?.trim() || null;
    }
    if (parsed.data.phone !== undefined) {
      data.phone = parsed.data.phone?.trim() || null;
    }
    if (parsed.data.employeeCode !== undefined) {
      data.employeeCode = parsed.data.employeeCode?.trim() || null;
    }
    if (parsed.data.buildingFloor !== undefined) {
      data.buildingFloor = parsed.data.buildingFloor?.trim() || null;
    }
    if (parsed.data.zoneId !== undefined && !session.zoneId) {
      data.zoneId = parsed.data.zoneId || null;
    }
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.password) {
      data.passwordHash = await hashPassword(parsed.data.password);
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        department: true,
        email: true,
        phone: true,
        employeeCode: true,
        buildingFloor: true,
        zoneId: true,
        zone: { select: { id: true, name: true } },
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_USER",
      targetId: updated.id,
      details: `อัปเดตบัญชี ${updated.username} (${updated.fullName}) บทบาท ${updated.role} สถานะ ${updated.isActive ? "ใช้งาน" : "ระงับ"}${parsed.data.password ? " + รีเซ็ตรหัสผ่าน" : ""}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/admin/users/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตผู้ใช้งานได้" },
      { status: 500 },
    );
  }
}
