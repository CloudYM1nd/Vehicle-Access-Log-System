import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { username: parsed.data.username },
      include: { zone: { select: { name: true } } },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    const payload = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      department: user.department,
      zoneId: user.zoneId,
      zoneName: user.zone?.name ?? null,
    };

    await createSession(payload);

    await recordAuditLog({
      userId: user.id,
      actorName: user.fullName,
      action: "LOGIN",
      details: `เข้าสู่ระบบด้วยบทบาท ${user.role}${user.zone?.name ? ` (${user.zone.name})` : ""}`,
    });

    return NextResponse.json({ user: payload });
  } catch (err) {
    console.error("[auth/login] Error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดในการเข้าสู่ระบบ" },
      { status: 500 },
    );
  }
}
