import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { checkOutSchema } from "@/lib/validators";
import { calculateDurationMinutes } from "@/lib/log-id";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN", "GUARD"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const rawBody = await request.text();
    const parsedBody = rawBody ? JSON.parse(rawBody) : {};
    const parsed = checkOutSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลขาออกไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.vehicleLog.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }
    if (existing.status === "EXITED") {
      return NextResponse.json(
        { error: "รถคันนี้ถูกบันทึกออกไปแล้ว" },
        { status: 409 },
      );
    }

    const exitTime = new Date();
    const durationMinutes = calculateDurationMinutes(existing.entryTime, exitTime);
    const mergedNotes = parsed.data.notes
      ? existing.notes
        ? `${existing.notes} | ขาออก: ${parsed.data.notes}`
        : parsed.data.notes
      : existing.notes;

    const updated = await prisma.vehicleLog.update({
      where: { id },
      data: {
        status: "EXITED",
        exitTime,
        durationMinutes,
        guardOutId: session.userId,
        notes: mergedNotes,
      },
      include: {
        guardIn: { select: { id: true, fullName: true } },
        guardOut: { select: { id: true, fullName: true } },
      },
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/logs/checkout POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกรถขาออกได้" },
      { status: 500 },
    );
  }
}
