import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { parseUsersCsv } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const csvText = typeof body?.csvText === "string" ? body.csvText : "";
    const { validRows, errors } = parseUsersCsv(csvText);

    if (validRows.length === 0) {
      return NextResponse.json(
        {
          error:
            errors[0]?.message || "ไม่พบรายการผู้ใช้งานที่ถูกต้องในไฟล์ CSV",
          errors,
        },
        { status: 400 },
      );
    }

    let created = 0;
    let skipped = 0;
    const rowErrors = [...errors];

    for (const row of validRows) {
      // Zone Admins cannot create Super Admins or assign outside their zone
      if (session.zoneId && row.role === "ADMIN") {
        skipped += 1;
        rowErrors.push({
          rowNumber: row.rowNumber,
          message: `แถว ${row.rowNumber}: Admin ประจำโซนไม่สามารถนำเข้าบัญชี ADMIN ได้`,
        });
        continue;
      }

      const existing = await prisma.user.findUnique({
        where: { username: row.username },
        select: { id: true },
      });
      if (existing) {
        skipped += 1;
        rowErrors.push({
          rowNumber: row.rowNumber,
          message: `แถว ${row.rowNumber}: ชื่อผู้ใช้ "${row.username}" มีอยู่แล้ว`,
        });
        continue;
      }

      try {
        const passwordHash = await hashPassword(row.password);
        await prisma.user.create({
          data: {
            username: row.username,
            fullName: row.fullName,
            passwordHash,
            role: row.role,
            department: row.department || null,
            email: row.email || null,
            phone: row.phone || null,
            employeeCode: row.employeeCode || null,
            buildingFloor: row.buildingFloor || null,
            zoneId: session.zoneId ?? null,
            isActive: true,
          },
        });
        created += 1;
      } catch {
        skipped += 1;
        rowErrors.push({
          rowNumber: row.rowNumber,
          message: `แถว ${row.rowNumber}: อีเมลหรือรหัสพนักงานซ้ำในระบบ`,
        });
      }
    }

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "IMPORT_USERS_CSV",
      details: `นำเข้าบัญชีผู้ใช้งานจาก CSV: สร้างสำเร็จ ${created} บัญชี, ข้าม/ผิดพลาด ${skipped + errors.length} รายการ`,
    });

    return NextResponse.json({
      summary: {
        totalParsed: validRows.length,
        created,
        skipped,
        errorCount: rowErrors.length,
      },
      errors: rowErrors,
    });
  } catch (err) {
    console.error("[api/admin/users/import POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถนำเข้าข้อมูลผู้ใช้งานได้" },
      { status: 500 },
    );
  }
}
