import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth, verifyPassword } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลรหัสผ่านไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, username: true, fullName: true, passwordHash: true },
    });
    if (!user) {
      return NextResponse.json({ error: "ไม่พบบัญชีผู้ใช้งาน" }, { status: 404 });
    }

    const valid = await verifyPassword(
      parsed.data.currentPassword,
      user.passwordHash,
    );
    if (!valid) {
      return NextResponse.json(
        { error: "รหัสผ่านเดิมไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const nextHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash },
    });

    await recordAuditLog({
      userId: user.id,
      actorName: user.fullName,
      action: "CHANGE_PASSWORD",
      targetId: user.id,
      details: `ผู้ใช้งาน ${user.username} เปลี่ยนรหัสผ่านด้วยตนเอง`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/auth/change-password POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเปลี่ยนรหัสผ่านได้" },
      { status: 500 },
    );
  }
}
