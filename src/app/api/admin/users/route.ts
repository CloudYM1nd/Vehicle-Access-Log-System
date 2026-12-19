import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { createUserSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          logsCheckedIn: true,
          logsCheckedOut: true,
        },
      },
    },
  });

  return NextResponse.json({ items: users });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลผู้ใช้งานไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const exists = await prisma.user.findUnique({
      where: { username: parsed.data.username },
    });
    if (exists) {
      return NextResponse.json(
        { error: `ชื่อผู้ใช้ "${parsed.data.username}" ถูกใช้งานแล้ว` },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.user.create({
      data: {
        username: parsed.data.username,
        fullName: parsed.data.fullName,
        passwordHash,
        role: parsed.data.role,
        isActive: parsed.data.isActive ?? true,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_USER",
      targetId: created.id,
      details: `สร้างบัญชีผู้ใช้ ${created.username} (${created.fullName}) บทบาท ${created.role}`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/admin/users POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างผู้ใช้งานได้" },
      { status: 500 },
    );
  }
}
