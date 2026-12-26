import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { buildPreRegQrValue } from "@/lib/vms";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const item = await prisma.preRegistration.findUnique({
    where: { id },
    include: {
      hostUser: {
        select: { id: true, fullName: true, department: true, phone: true },
      },
      defaultStampPolicy: {
        select: { id: true, code: true, label: true, freeMinutes: true, waiveAllFee: true },
      },
      passes: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          passCode: true,
          status: true,
          gateCheckInAt: true,
          lobbyCheckInAt: true,
          checkOutAt: true,
        },
      },
    },
  });

  if (!item) {
    return NextResponse.json(
      { error: "ไม่พบรายการลงทะเบียนล่วงหน้านี้" },
      { status: 404 },
    );
  }
  if (session.role === "STAFF" && item.hostUserId !== session.userId) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์ดูคำเชิญของพนักงานท่านอื่น" },
      { status: 403 },
    );
  }

  const qrValue = buildPreRegQrValue(item.preRegCode, item.inviteToken);
  const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 280, margin: 2 });

  return NextResponse.json({
    item,
    qrValue,
    qrDataUrl,
    invitePath: `/invite/${item.inviteToken}`,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.preRegistration.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "ไม่พบรายการลงทะเบียนล่วงหน้านี้" },
        { status: 404 },
      );
    }

    if (session.role === "STAFF" && existing.hostUserId !== session.userId) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์แก้ไขหรือยกเลิกคำเชิญของท่านอื่น" },
        { status: 403 },
      );
    }

    const body = await request.json();
    if (body?.action === "CANCEL") {
      const updated = await prisma.preRegistration.update({
        where: { id },
        data: { status: "CANCELLED" },
      });

      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "CANCEL_PRE_REGISTRATION",
        targetId: updated.preRegCode,
        details: `ยกเลิกรายการ Pre-Register ${updated.preRegCode}`,
      });

      return NextResponse.json({ item: updated });
    }

    return NextResponse.json({ error: "คำสั่งไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("[api/pre-registrations/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตรายการได้" },
      { status: 500 },
    );
  }
}
