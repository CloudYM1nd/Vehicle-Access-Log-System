import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { buildPassQrValue } from "@/lib/vms";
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
  const item = await prisma.visitorPass.findUnique({
    where: { id },
    include: {
      hostUser: {
        select: { id: true, fullName: true, department: true, phone: true },
      },
      appliedStampPolicy: true,
      vehicleLog: {
        include: {
          parkingPayment: true,
          registeredVehicle: { select: { category: true, ownerName: true } },
        },
      },
      eStamps: {
        orderBy: { createdAt: "desc" },
        include: {
          stampedBy: { select: { fullName: true, role: true } },
          stampPolicy: { select: { code: true, label: true } },
        },
      },
      attachments: {
        select: { id: true, kind: true, isMasked: true, createdAt: true },
      },
    },
  });

  if (!item) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลบัตรผู้มาติดต่อนี้" },
      { status: 404 },
    );
  }

  if (
    session.role === "STAFF" &&
    item.hostUserId !== session.userId &&
    (!session.department || item.hostDepartment !== session.department)
  ) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์ดูข้อมูลผู้มาติดต่อรายนี้" },
      { status: 403 },
    );
  }

  const qrValue = buildPassQrValue(item.passCode, item.publicToken);
  const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 260, margin: 2 });

  return NextResponse.json({
    item,
    qrValue,
    qrDataUrl,
    passPath: `/pass/${item.publicToken}`,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.visitorPass.findUnique({
      where: { id },
      include: { vehicleLog: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "ไม่พบข้อมูลบัตรผู้มาติดต่อนี้" },
        { status: 404 },
      );
    }

    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const now = new Date();

    if (action === "LOBBY_CHECK_IN") {
      if (existing.status === "REJECTED") {
        return NextResponse.json(
          { error: "ผู้มาติดต่อรายนี้ถูกปฏิเสธการเข้าพื้นที่แล้ว" },
          { status: 409 },
        );
      }
      if (existing.status === "CHECKED_OUT") {
        return NextResponse.json(
          { error: "บัตรผู้มาติดต่อนี้เช็กเอาต์ออกไปแล้ว" },
          { status: 409 },
        );
      }

      const updated = await prisma.visitorPass.update({
        where: { id },
        data: {
          entryMode: existing.vehicleLog ? "VEHICLE_AND_LOBBY" : existing.entryMode,
          status: "CHECKED_IN",
          lobbyCheckInAt: existing.lobbyCheckInAt ?? now,
          lobbyCheckInById: existing.lobbyCheckInById ?? session.userId,
          badgeNumber:
            typeof body.badgeNumber === "string" && body.badgeNumber.trim()
              ? body.badgeNumber.trim()
              : existing.badgeNumber,
          notes:
            typeof body.notes === "string" && body.notes.trim()
              ? body.notes.trim()
              : existing.notes,
        },
      });

      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "VISITOR_LOBBY_CHECK_IN",
        targetId: updated.passCode,
        details: `เช็กอินจุดต้อนรับสำหรับ ${updated.passCode} (${updated.visitorName})`,
      });

      return NextResponse.json({ item: updated });
    }

    if (action === "CHECK_OUT") {
      if (existing.status === "CHECKED_OUT") {
        return NextResponse.json(
          { error: "ผู้มาติดต่อรายนี้เช็กเอาต์ออกไปแล้ว" },
          { status: 409 },
        );
      }

      const updated = await prisma.visitorPass.update({
        where: { id },
        data: {
          status: "CHECKED_OUT",
          checkOutAt: now,
          checkedOutById: session.userId,
          notes:
            typeof body.notes === "string" && body.notes.trim()
              ? existing.notes
                ? `${existing.notes} | ออก: ${body.notes.trim()}`
                : body.notes.trim()
              : existing.notes,
        },
      });

      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "VISITOR_CHECK_OUT",
        targetId: updated.passCode,
        details: `เช็กเอาต์ผู้มาติดต่อ ${updated.passCode} (${updated.visitorName})`,
      });

      return NextResponse.json({ item: updated });
    }

    return NextResponse.json({ error: "คำสั่งไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("[api/visitors/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตสถานะผู้มาติดต่อได้" },
      { status: 500 },
    );
  }
}
