import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  buildPreRegQrValue,
  createPreRegSchema,
  generateNextVmsCode,
  generateOpaqueToken,
  hashQrSecret,
} from "@/lib/vms";
import { normalizeLicensePlate } from "@/lib/log-id";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const mineOnly =
      session.role === "STAFF" || searchParams.get("mineOnly") === "true";

    const where: Prisma.PreRegistrationWhereInput = {};
    if (mineOnly) {
      where.hostUserId = session.userId;
    }
    if (
      status &&
      ["DRAFT_INVITE", "ACTIVE", "USED", "EXPIRED", "CANCELLED"].includes(status)
    ) {
      where.status = status as Prisma.EnumPreRegStatusFilter["equals"];
    }
    if (q) {
      where.OR = [
        { preRegCode: { contains: q, mode: "insensitive" } },
        { visitorName: { contains: q, mode: "insensitive" } },
        { visitorCompany: { contains: q, mode: "insensitive" } },
        { expectedPlate: { contains: q, mode: "insensitive" } },
        { purpose: { contains: q, mode: "insensitive" } },
      ];
    }

    const items = await prisma.preRegistration.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        hostUser: {
          select: { id: true, fullName: true, department: true, phone: true },
        },
        defaultStampPolicy: {
          select: { id: true, code: true, label: true, freeMinutes: true, waiveAllFee: true },
        },
        _count: { select: { passes: true } },
      },
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("[api/pre-registrations GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการลงทะเบียนล่วงหน้าได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = createPreRegSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "ข้อมูลลงทะเบียนผู้มาติดต่อล่วงหน้าไม่ถูกต้อง",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const validFrom = new Date(data.validFrom);
    const validUntil = new Date(data.validUntil);
    if (
      Number.isNaN(validFrom.getTime()) ||
      Number.isNaN(validUntil.getTime()) ||
      validUntil <= validFrom
    ) {
      return NextResponse.json(
        { error: "วันเวลาสิ้นสุดต้องมากกว่าวันเวลาเริ่มต้น" },
        { status: 400 },
      );
    }

    if (data.mode === "DIRECT" && !data.visitorName?.trim()) {
      return NextResponse.json(
        { error: "กรุณาระบุชื่อผู้มาติดต่อ (หรือเลือกโหมดส่งลิงก์ให้แขกกรอกเอง)" },
        { status: 400 },
      );
    }

    const inviteToken = generateOpaqueToken(18);
    const qrSecretHash = hashQrSecret(inviteToken);
    const initialStatus =
      data.mode === "SELF_REGISTER_LINK" && !data.visitorName?.trim()
        ? "DRAFT_INVITE"
        : "ACTIVE";

    const created = await prisma.$transaction(async (tx) => {
      const preRegCode = await generateNextVmsCode(tx, "PRE");
      return tx.preRegistration.create({
        data: {
          preRegCode,
          inviteToken,
          qrSecretHash,
          type: data.type,
          status: initialStatus,
          hostUserId: session.userId,
          hostDepartment: session.department || null,
          visitorName: data.visitorName?.trim() || null,
          visitorCompany: data.visitorCompany?.trim() || null,
          visitorPhone: data.visitorPhone?.trim() || null,
          visitorEmail: data.visitorEmail?.trim() || null,
          expectedPlate: data.expectedPlate?.trim()
            ? normalizeLicensePlate(data.expectedPlate)
            : null,
          expectedProvince: data.expectedProvince?.trim() || null,
          expectedVehicleType: data.expectedVehicleType ?? null,
          purpose: data.purpose.trim(),
          destination: data.destination?.trim() || session.department || null,
          validFrom,
          validUntil,
          maxEntries: data.type === "MULTI_DAY" ? Math.max(1, data.maxEntries) : 1,
          requirePreApproval: data.requirePreApproval,
          defaultStampPolicyId: data.defaultStampPolicyId || null,
          notes: data.notes?.trim() || null,
        },
        include: {
          hostUser: {
            select: { id: true, fullName: true, department: true },
          },
          defaultStampPolicy: {
            select: { id: true, code: true, label: true },
          },
        },
      });
    });

    const qrValue = buildPreRegQrValue(created.preRegCode, created.inviteToken);
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      width: 280,
      margin: 2,
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_PRE_REGISTRATION",
      targetId: created.preRegCode,
      details: `สร้าง Pre-Register ${created.preRegCode} (${created.visitorName || "รอแขกกรอกเอง"}) วัตถุประสงค์: ${created.purpose}`,
    });

    return NextResponse.json(
      {
        item: created,
        qrValue,
        qrDataUrl,
        invitePath: `/invite/${created.inviteToken}`,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[api/pre-registrations POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างรายการลงทะเบียนล่วงหน้าได้" },
      { status: 500 },
    );
  }
}
