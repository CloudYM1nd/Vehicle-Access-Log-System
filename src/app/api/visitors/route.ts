import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import {
  buildPassQrValue,
  createVisitorPassSchema,
  evaluatePreRegEligibility,
  generateNextVmsCode,
  generateOpaqueToken,
} from "@/lib/vms";
import {
  deleteStoredImage,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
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
    const entryMode = searchParams.get("entryMode");
    const q = (searchParams.get("q") || "").trim();
    const mineOnly =
      session.role === "STAFF" || searchParams.get("mineOnly") === "true";

    const where: Prisma.VisitorPassWhereInput = {};
    if (mineOnly) {
      where.OR = [
        { hostUserId: session.userId },
        ...(session.department
          ? [{ hostDepartment: { equals: session.department, mode: "insensitive" as const } }]
          : []),
      ];
    }

    if (
      status &&
      [
        "PENDING_HOST_APPROVAL",
        "APPROVED",
        "REJECTED",
        "CHECKED_IN",
        "CHECKED_OUT",
      ].includes(status)
    ) {
      where.status = status as Prisma.EnumVisitorPassStatusFilter["equals"];
    }

    if (
      entryMode &&
      ["VEHICLE", "WALK_IN", "VEHICLE_AND_LOBBY"].includes(entryMode)
    ) {
      where.entryMode = entryMode as Prisma.EnumVisitorEntryModeFilter["equals"];
    }

    if (q) {
      const searchCond: Prisma.VisitorPassWhereInput[] = [
        { passCode: { contains: q, mode: "insensitive" } },
        { visitorName: { contains: q, mode: "insensitive" } },
        { visitorCompany: { contains: q, mode: "insensitive" } },
        { visitorPhone: { contains: q, mode: "insensitive" } },
        { hostName: { contains: q, mode: "insensitive" } },
        { destination: { contains: q, mode: "insensitive" } },
        { badgeNumber: { contains: q, mode: "insensitive" } },
        {
          vehicleLog: {
            licensePlate: { contains: q, mode: "insensitive" },
          },
        },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }];
        delete where.OR;
      } else {
        where.OR = searchCond;
      }
    }

    const items = await prisma.visitorPass.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        hostUser: {
          select: { id: true, fullName: true, department: true, phone: true },
        },
        appliedStampPolicy: {
          select: { id: true, code: true, label: true, freeMinutes: true, waiveAllFee: true },
        },
        vehicleLog: {
          select: {
            id: true,
            logCode: true,
            licensePlate: true,
            province: true,
            vehicleType: true,
            status: true,
            entryTime: true,
            exitTime: true,
            parkingPayment: {
              select: {
                receiptCode: true,
                netAmountThb: true,
                method: true,
                status: true,
              },
            },
          },
        },
        eStamps: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: {
            stampedBy: { select: { fullName: true, role: true } },
            stampPolicy: { select: { code: true, label: true } },
          },
        },
      },
    });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("[api/visitors GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการผู้มาติดต่อได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
  ]);
  if (errorResponse || !session) return errorResponse;

  const savedPaths: string[] = [];

  try {
    const body = await request.json();
    const parsed = createVisitorPassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "ข้อมูลลงทะเบียนผู้มาติดต่อไม่ครบถ้วน",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const settings = await getAppSettings();
    const now = new Date();

    // Validate PreRegistration if provided
    let preReg = null;
    if (data.preRegistrationId) {
      preReg = await prisma.preRegistration.findUnique({
        where: { id: data.preRegistrationId },
        include: { hostUser: { select: { id: true, fullName: true, department: true } } },
      });
      if (!preReg) {
        return NextResponse.json(
          { error: "ไม่พบข้อมูล Pre-Register ที่ระบุ" },
          { status: 404 },
        );
      }
      const eligibility = evaluatePreRegEligibility(preReg, now);
      if (!eligibility.ok) {
        return NextResponse.json({ error: eligibility.reason }, { status: 409 });
      }
    }

    // Resolve host user info if linked
    let hostUserId = data.hostUserId || preReg?.hostUserId || null;
    let hostName = data.hostName?.trim() || preReg?.hostUser?.fullName || null;
    let hostDepartment =
      data.hostDepartment?.trim() || preReg?.hostUser?.department || null;

    if (hostUserId && (!hostName || !hostDepartment)) {
      const host = await prisma.user.findUnique({
        where: { id: hostUserId },
        select: { fullName: true, department: true },
      });
      if (host) {
        hostName = hostName || host.fullName;
        hostDepartment = hostDepartment || host.department;
      } else {
        hostUserId = null;
      }
    }

    // Check linked VehicleLog if provided
    let linkedVehicleLog = null;
    if (data.vehicleLogId) {
      linkedVehicleLog = await prisma.vehicleLog.findUnique({
        where: { id: data.vehicleLogId },
        select: { id: true, visitorPassId: true, entryTime: true },
      });
      if (!linkedVehicleLog) {
        return NextResponse.json(
          { error: "ไม่พบบันทึกรถที่ต้องการเชื่อมโยง" },
          { status: 404 },
        );
      }
      if (linkedVehicleLog.visitorPassId) {
        return NextResponse.json(
          { error: "บันทึกรถคันนี้เชื่อมโยงกับ Visitor Pass อื่นแล้ว" },
          { status: 409 },
        );
      }
    }

    // Save optional attachments
    const attachmentsToCreate: Array<{
      kind: string;
      storagePath: string;
      mimeType: string;
      sizeBytes: number;
      isMasked: boolean;
      expiresAt: Date;
    }> = [];

    if (data.idCardPhoto?.dataUrl) {
      const parsedImg = parseImageDataUrl(data.idCardPhoto.dataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        undefined,
        "visitors",
      );
      savedPaths.push(saved.storagePath);
      attachmentsToCreate.push({
        kind: "ID_CARD_PHOTO",
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        isMasked: Boolean(data.idCardPhoto.isMasked),
        expiresAt: new Date(
          now.getTime() + settings.idPhotoRetentionDays * 24 * 60 * 60 * 1000,
        ),
      });
    }

    if (data.visitorPhoto?.dataUrl) {
      const parsedImg = parseImageDataUrl(data.visitorPhoto.dataUrl);
      const saved = await saveUploadedImage(
        parsedImg.buffer,
        parsedImg.mimeType,
        undefined,
        "visitors",
      );
      savedPaths.push(saved.storagePath);
      attachmentsToCreate.push({
        kind: "VISITOR_PHOTO",
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        isMasked: false,
        expiresAt: new Date(
          now.getTime() + settings.vehiclePhotoRetentionDays * 24 * 60 * 60 * 1000,
        ),
      });
    }

    const requireApproval =
      data.requireHostApproval || Boolean(preReg?.requirePreApproval);
    const initialStatus = requireApproval ? "PENDING_HOST_APPROVAL" : "CHECKED_IN";
    const entryMode = linkedVehicleLog ? "VEHICLE_AND_LOBBY" : data.entryMode;
    const publicToken = generateOpaqueToken(18);

    const created = await prisma.$transaction(async (tx) => {
      const passCode = await generateNextVmsCode(tx, "VIS", now);
      const pass = await tx.visitorPass.create({
        data: {
          passCode,
          publicToken,
          entryMode,
          status: initialStatus,
          preRegistrationId: preReg?.id ?? null,
          hostUserId,
          hostName,
          hostDepartment,
          visitorName: data.visitorName.trim(),
          visitorCompany: data.visitorCompany?.trim() || preReg?.visitorCompany || null,
          visitorPhone: data.visitorPhone?.trim() || preReg?.visitorPhone || null,
          visitorCount: data.visitorCount,
          purpose: data.purpose.trim(),
          destination: data.destination?.trim() || hostDepartment || null,
          badgeNumber: data.badgeNumber?.trim() || null,
          gateCheckInAt: linkedVehicleLog?.entryTime ?? null,
          lobbyCheckInAt:
            entryMode === "WALK_IN" || entryMode === "VEHICLE_AND_LOBBY" ? now : null,
          lobbyCheckInById:
            entryMode === "WALK_IN" || entryMode === "VEHICLE_AND_LOBBY"
              ? session.userId
              : null,
          appliedStampPolicyId: preReg?.defaultStampPolicyId ?? null,
          notes: data.notes?.trim() || null,
          attachments:
            attachmentsToCreate.length > 0
              ? { create: attachmentsToCreate }
              : undefined,
        },
        include: {
          hostUser: { select: { id: true, fullName: true, department: true } },
          appliedStampPolicy: { select: { id: true, code: true, label: true } },
        },
      });

      if (linkedVehicleLog) {
        await tx.vehicleLog.update({
          where: { id: linkedVehicleLog.id },
          data: { visitorPassId: pass.id },
        });
      }

      if (preReg) {
        const nextUsed = preReg.usedEntries + 1;
        await tx.preRegistration.update({
          where: { id: preReg.id },
          data: {
            usedEntries: nextUsed,
            status: nextUsed >= preReg.maxEntries ? "USED" : preReg.status,
          },
        });
      }

      return pass;
    });

    const qrValue = buildPassQrValue(created.passCode, created.publicToken);
    const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 260, margin: 2 });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "CREATE_VISITOR_PASS",
      targetId: created.passCode,
      details: `ออกบัตรผู้มาติดต่อ ${created.passCode} (${created.visitorName}) โหมด ${created.entryMode} สถานะ ${created.status}`,
    });

    return NextResponse.json(
      {
        item: created,
        qrValue,
        qrDataUrl,
        passPath: `/pass/${created.publicToken}`,
      },
      { status: 201 },
    );
  } catch (err) {
    for (const p of savedPaths) {
      await deleteStoredImage(p).catch(() => {});
    }
    if (err instanceof ImageValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[api/visitors POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างบัตรผู้มาติดต่อได้" },
      { status: 500 },
    );
  }
}
