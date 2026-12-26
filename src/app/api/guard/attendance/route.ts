import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  ATTENDANCE_STATUS_META,
  evaluateShiftCheckInLateness,
  guardCheckInSchema,
  guardCheckOutSchema,
  parseGuardPostQr,
} from "@/lib/guard-control";
import {
  deleteStoredImage,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
import {
  calculateDurationMinutes,
  formatBangkokDateTime,
  getBangkokDateKey,
} from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

function csvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "json").toLowerCase();
    const mineOnly =
      session.role === "GUARD" || searchParams.get("mineOnly") === "true";

    const [items, activeShift, shifts, posts] = await Promise.all([
      prisma.guardAttendance.findMany({
        where: mineOnly ? { guardId: session.userId } : undefined,
        orderBy: { checkInAt: "desc" },
        take: 100,
        include: {
          guard: { select: { id: true, fullName: true, username: true } },
          shiftTemplate: {
            select: { id: true, name: true, startTimeHHMM: true, endTimeHHMM: true },
          },
          post: { select: { id: true, code: true, name: true } },
        },
      }),
      prisma.guardAttendance.findFirst({
        where: {
          guardId: session.userId,
          checkOutAt: null,
        },
        orderBy: { checkInAt: "desc" },
        include: {
          shiftTemplate: true,
          post: true,
        },
      }),
      prisma.guardShiftTemplate.findMany({
        where: { isActive: true },
        orderBy: { startTimeHHMM: "asc" },
      }),
      prisma.guardPost.findMany({
        where: { isActive: true },
        orderBy: { code: "asc" },
      }),
    ]);

    if (format === "csv" && session.role !== "GUARD") {
      const headers = [
        "เจ้าหน้าที่ รปภ.",
        "ป้อม / จุดปฏิบัติงาน",
        "กะงาน",
        "เวลาเข้ากะ",
        "เวลาออกกะ",
        "ชั่วโมงปฏิบัติงาน (นาที)",
        "มาสาย (นาที)",
        "สถานะ",
        "บันทึกส่งมอบเวร",
      ];
      const rows = items.map((a) =>
        [
          a.guard.fullName,
          a.postName,
          a.shiftTemplate?.name || "-",
          formatBangkokDateTime(a.checkInAt),
          formatBangkokDateTime(a.checkOutAt),
          a.checkOutAt ? calculateDurationMinutes(a.checkInAt, a.checkOutAt) : "-",
          a.isLate ? a.lateMinutes : 0,
          ATTENDANCE_STATUS_META[a.status]?.label || a.status,
          a.handoverNote || "-",
        ]
          .map(csvCell)
          .join(","),
      );
      const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
      const stamp = getBangkokDateKey(new Date());
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="guard-attendance-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({
      activeShift,
      items,
      shifts,
      posts,
    });
  } catch (err) {
    console.error("[api/guard/attendance GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลลงเวลา รปภ. ได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  let savedPhotoPath: string | null = null;

  try {
    const body = await request.json();
    const parsed = guardCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลลงเวลาเข้ากะไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const existingOpen = await prisma.guardAttendance.findFirst({
      where: { guardId: session.userId, checkOutAt: null },
    });
    if (existingOpen) {
      return NextResponse.json(
        {
          error: `คุณกำลังอยู่ในกะที่ ${existingOpen.postName} อยู่แล้ว กรุณาลงเวลาออกกะเดิมก่อน`,
        },
        { status: 409 },
      );
    }

    const qr = parseGuardPostQr(parsed.data.postQrCode);
    const post = await prisma.guardPost.findFirst({
      where: {
        isActive: true,
        ...(qr.qrSecret
          ? { qrSecret: qr.qrSecret }
          : { code: qr.code || parsed.data.postQrCode.trim().toUpperCase() }),
      },
    });
    if (!post) {
      return NextResponse.json(
        { error: "QR Code ป้อมประจำจุดไม่ถูกต้อง หรือถูกปิดใช้งานแล้ว" },
        { status: 404 },
      );
    }

    let shiftTemplate = null;
    if (parsed.data.shiftTemplateId) {
      shiftTemplate = await prisma.guardShiftTemplate.findUnique({
        where: { id: parsed.data.shiftTemplateId },
      });
    }

    const parsedImg = parseImageDataUrl(parsed.data.selfieDataUrl);
    const saved = await saveUploadedImage(
      parsedImg.buffer,
      parsedImg.mimeType,
      undefined,
      "guard-attendance",
    );
    savedPhotoPath = saved.storagePath;

    const now = new Date();
    const lateness = shiftTemplate
      ? evaluateShiftCheckInLateness({
          checkInAt: now,
          shiftStartHHMM: shiftTemplate.startTimeHHMM,
          graceLateMin: shiftTemplate.graceLateMin,
        })
      : { isLate: false, lateMinutes: 0 };

    const created = await prisma.guardAttendance.create({
      data: {
        guardId: session.userId,
        shiftTemplateId: shiftTemplate?.id ?? null,
        postId: post.id,
        postName: post.name,
        postQrCode: post.code,
        checkInAt: now,
        checkInPhotoPath: saved.storagePath,
        checkInLat: parsed.data.lat ?? null,
        checkInLng: parsed.data.lng ?? null,
        isLate: lateness.isLate,
        lateMinutes: lateness.lateMinutes,
        status: lateness.isLate ? "LATE" : "ON_DUTY",
      },
      include: {
        shiftTemplate: true,
        post: true,
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "GUARD_CHECK_IN",
      targetId: created.id,
      details: `ลงเวลาเข้ากะที่ ${post.name} (${shiftTemplate?.name || "ไม่ระบุกะ"})${lateness.isLate ? ` [สาย ${lateness.lateMinutes} นาที]` : ""}`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    if (savedPhotoPath) {
      await deleteStoredImage(savedPhotoPath).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/guard/attendance POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเวลาเข้ากะได้" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  let savedPhotoPath: string | null = null;

  try {
    const body = await request.json();
    const parsed = guardCheckOutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลลงเวลาออกกะไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.guardAttendance.findUnique({
      where: { id: parsed.data.attendanceId },
    });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการลงเวลาเข้ากะ" }, { status: 404 });
    }
    if (existing.guardId !== session.userId && session.role === "GUARD") {
      return NextResponse.json(
        { error: "ไม่สามารถลงเวลาออกกะแทนเจ้าหน้าที่ท่านอื่นได้" },
        { status: 403 },
      );
    }
    if (existing.checkOutAt) {
      return NextResponse.json(
        { error: "รายการนี้ลงเวลาออกกะไปแล้ว" },
        { status: 409 },
      );
    }

    if (parsed.data.selfieDataUrl) {
      const parsedImg = parseImageDataUrl(parsed.data.selfieDataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        undefined,
        "guard-attendance",
      );
      savedPhotoPath = saved.storagePath;
    }

    const now = new Date();
    const updated = await prisma.guardAttendance.update({
      where: { id: existing.id },
      data: {
        checkOutAt: now,
        checkOutPhotoPath: savedPhotoPath,
        checkOutLat: parsed.data.lat ?? null,
        checkOutLng: parsed.data.lng ?? null,
        handoverNote: parsed.data.handoverNote?.trim() || null,
        status: "COMPLETED",
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "GUARD_CHECK_OUT",
      targetId: updated.id,
      details: `ลงเวลาออกกะที่ ${updated.postName}${updated.handoverNote ? ` | ส่งมอบเวร: ${updated.handoverNote}` : ""}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    if (savedPhotoPath) {
      await deleteStoredImage(savedPhotoPath).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/guard/attendance PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเวลาออกกะได้" },
      { status: 500 },
    );
  }
}
