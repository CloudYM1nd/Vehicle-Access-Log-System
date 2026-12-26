import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { createUserSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const users = await prisma.user.findMany({
    where: session.zoneId ? { zoneId: session.zoneId } : undefined,
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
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
      authProvider: true,
      zoneId: true,
      zone: { select: { id: true, code: true, name: true } },
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          logsCheckedIn: true,
          logsCheckedOut: true,
          fleetTripsDriven: true,
          preRegistrationsHosted: true,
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

    const cleanEmail = parsed.data.email?.trim() || null;
    if (cleanEmail) {
      const emailExists = await prisma.user.findUnique({
        where: { email: cleanEmail },
      });
      if (emailExists) {
        return NextResponse.json(
          { error: `อีเมล "${cleanEmail}" ถูกใช้งานแล้ว` },
          { status: 409 },
        );
      }
    }

    const cleanEmpCode = parsed.data.employeeCode?.trim() || null;
    if (cleanEmpCode) {
      const empExists = await prisma.user.findUnique({
        where: { employeeCode: cleanEmpCode },
      });
      if (empExists) {
        return NextResponse.json(
          { error: `รหัสพนักงาน "${cleanEmpCode}" ถูกใช้งานแล้ว` },
          { status: 409 },
        );
      }
    }

    // Zone Admins can only assign users to their own zone (cannot create Super Admins)
    const assignedZoneId = session.zoneId
      ? session.zoneId
      : parsed.data.zoneId || null;

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.user.create({
      data: {
        username: parsed.data.username,
        fullName: parsed.data.fullName,
        passwordHash,
        role: parsed.data.role,
        department: parsed.data.department || null,
        email: cleanEmail,
        phone: parsed.data.phone?.trim() || null,
        employeeCode: cleanEmpCode,
        buildingFloor: parsed.data.buildingFloor?.trim() || null,
        zoneId: assignedZoneId,
        isActive: parsed.data.isActive ?? true,
      },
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
      action: "CREATE_USER",
      targetId: created.id,
      details: `สร้างบัญชีผู้ใช้ ${created.username} (${created.fullName}) บทบาท ${created.role}${created.zone ? ` โซน ${created.zone.name}` : ""}`,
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
