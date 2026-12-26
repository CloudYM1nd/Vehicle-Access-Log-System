import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { checkInSchema } from "@/lib/validators";
import {
  generateNextLogCode,
  getOverstayStatus,
  normalizeLicensePlate,
} from "@/lib/log-id";
import { getAppSettings } from "@/lib/settings";
import {
  canViewAttachment,
  deleteStoredImage,
  ImageValidationError,
  parseImageDataUrl,
  saveUploadedImage,
} from "@/lib/storage";
import {
  buildPassQrValue,
  evaluatePreRegEligibility,
  generateNextVmsCode,
  generateOpaqueToken,
} from "@/lib/vms";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const vehicleType = searchParams.get("vehicleType");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const overstayOnly = searchParams.get("overstayOnly") === "true";
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") || "1", 10) || 1,
    );
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("pageSize") || "30", 10) || 30),
    );

    const settings = await getAppSettings();
    const now = new Date();
    const where: Prisma.VehicleLogWhereInput = {};

    if (status === "INSIDE" || status === "EXITED") {
      where.status = status;
    }
    if (
      vehicleType &&
      ["CAR", "MOTORCYCLE", "PICKUP_TRUCK", "TAXI_RIDER", "OTHER"].includes(
        vehicleType,
      )
    ) {
      where.vehicleType = vehicleType as Prisma.EnumVehicleTypeFilter["equals"];
    }

    if (dateFrom || dateTo) {
      where.entryTime = {};
      if (dateFrom) {
        where.entryTime.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      }
      if (dateTo) {
        where.entryTime.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
      }
    }

    if (q) {
      const normalizedQ = normalizeLicensePlate(q);
      where.OR = [
        { plateNormalized: { contains: normalizedQ, mode: "insensitive" } },
        { licensePlate: { contains: q, mode: "insensitive" } },
        { logCode: { contains: q, mode: "insensitive" } },
        { province: { contains: q, mode: "insensitive" } },
        { visitorName: { contains: q, mode: "insensitive" } },
        { contactPerson: { contains: q, mode: "insensitive" } },
        { destination: { contains: q, mode: "insensitive" } },
        { purpose: { contains: q, mode: "insensitive" } },
        {
          visitorPass: {
            passCode: { contains: q, mode: "insensitive" },
          },
        },
      ];
    }

    if (overstayOnly) {
      const thresholdDate = new Date(
        now.getTime() - settings.overstayHours * 60 * 60 * 1000,
      );
      where.status = "INSIDE";
      where.entryTime = {
        ...(where.entryTime as Prisma.DateTimeFilter | undefined),
        lte: thresholdDate,
      };
    }

    const [total, items] = await Promise.all([
      prisma.vehicleLog.count({ where }),
      prisma.vehicleLog.findMany({
        where,
        orderBy: { entryTime: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          guardIn: { select: { id: true, fullName: true, username: true } },
          guardOut: { select: { id: true, fullName: true, username: true } },
          registeredVehicle: {
            select: {
              id: true,
              category: true,
              ownerName: true,
              department: true,
              brandModel: true,
              color: true,
            },
          },
          visitorPass: {
            select: {
              id: true,
              passCode: true,
              publicToken: true,
              entryMode: true,
              status: true,
              hostName: true,
              hostDepartment: true,
              lobbyCheckInAt: true,
              appliedStampPolicy: {
                select: {
                  id: true,
                  code: true,
                  label: true,
                  freeMinutes: true,
                  waiveAllFee: true,
                },
              },
            },
          },
          parkingPayment: {
            select: {
              id: true,
              receiptCode: true,
              netAmountThb: true,
              discountThb: true,
              method: true,
              status: true,
              paidAt: true,
            },
          },
          attachments: {
            select: {
              id: true,
              kind: true,
              isMasked: true,
              deletedAt: true,
              expiresAt: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    const enriched = items.map((item) => {
      const overstay =
        item.status === "INSIDE"
          ? getOverstayStatus(item.entryTime, settings.overstayHours, now)
          : {
              isOverstay: false,
              isOvernight: false,
              elapsedMinutes: item.durationMinutes ?? 0,
            };

      const attachments = item.attachments.map((att) => ({
        ...att,
        canView:
          att.deletedAt === null &&
          canViewAttachment({
            role: session.role,
            userId: session.userId,
            attachmentKind: att.kind,
            logGuardInId: item.guardInId,
            logEntryTime: item.entryTime,
            guardCanViewOwnIdPhoto: settings.guardCanViewOwnIdPhoto,
            now,
          }),
      }));

      return {
        ...item,
        attachments,
        ...overstay,
      };
    });

    return NextResponse.json({
      items: enriched,
      total,
      page,
      pageSize,
      overstayHours: settings.overstayHours,
      parkingEnabled: settings.parkingEnabled,
    });
  } catch (err) {
    console.error("[api/logs GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการบันทึกได้" },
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

  const savedPaths: string[] = [];

  try {
    const body = await request.json();
    const parsed = checkInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลขาเข้าไม่ครบถ้วน" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const plateNormalized = normalizeLicensePlate(data.licensePlate);
    const settings = await getAppSettings();
    const now = new Date();

    // Validate Pre-Registration if provided
    let preReg = null;
    if (data.preRegistrationId) {
      preReg = await prisma.preRegistration.findUnique({
        where: { id: data.preRegistrationId },
        include: {
          hostUser: { select: { id: true, fullName: true, department: true } },
        },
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

    // Auto-match registered vehicle if not explicitly passed
    let registeredVehicleId = data.registeredVehicleId || null;
    let matchedVehicleCategory: string | null = null;
    if (registeredVehicleId) {
      const v = await prisma.registeredVehicle.findUnique({
        where: { id: registeredVehicleId },
        select: { category: true },
      });
      matchedVehicleCategory = v?.category ?? null;
    } else {
      const matched = await prisma.registeredVehicle.findFirst({
        where: {
          plateNormalized,
          province: data.province,
          isActive: true,
        },
        select: { id: true, category: true },
      });
      if (matched) {
        registeredVehicleId = matched.id;
        matchedVehicleCategory = matched.category;
      }
    }

    // Resolve internal host if specified
    let hostUserId = data.hostUserId || preReg?.hostUserId || null;
    let hostName = data.contactPerson?.trim() || preReg?.hostUser?.fullName || null;
    let hostDepartment =
      data.destination?.trim() || preReg?.hostUser?.department || null;

    if (hostUserId) {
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

    // Prepare optional attachments before DB write
    const attachmentsToCreate: Array<{
      kind: "VEHICLE_PHOTO" | "ID_CARD_PHOTO";
      storagePath: string;
      mimeType: string;
      sizeBytes: number;
      isMasked: boolean;
      expiresAt: Date;
    }> = [];

    if (data.vehiclePhoto?.dataUrl) {
      const parsedImg = parseImageDataUrl(data.vehiclePhoto.dataUrl);
      const saved = await saveUploadedImage(parsedImg.buffer, parsedImg.mimeType);
      savedPaths.push(saved.storagePath);
      attachmentsToCreate.push({
        kind: "VEHICLE_PHOTO",
        storagePath: saved.storagePath,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        isMasked: Boolean(data.vehiclePhoto.isMasked),
        expiresAt: new Date(
          now.getTime() + settings.vehiclePhotoRetentionDays * 24 * 60 * 60 * 1000,
        ),
      });
    }

    if (data.idCardPhoto?.dataUrl) {
      const parsedImg = parseImageDataUrl(data.idCardPhoto.dataUrl);
      const saved = await saveUploadedImage(parsedImg.buffer, parsedImg.mimeType);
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

    // Auto-create a unified VisitorPass for external visitors or Pre-Registered entries
    const isExemptRegistered =
      matchedVehicleCategory &&
      ["EMPLOYEE", "COMPANY", "VIP"].includes(matchedVehicleCategory);
    const shouldCreatePass =
      Boolean(preReg) ||
      Boolean(hostUserId) ||
      (data.createVisitorPass !== false && !isExemptRegistered);

    const created = await prisma.$transaction(async (tx) => {
      let visitorPassId: string | null = null;
      let createdPass: {
        id: string;
        passCode: string;
        publicToken: string;
        status: string;
      } | null = null;

      if (shouldCreatePass) {
        const passCode = await generateNextVmsCode(tx, "VIS", now);
        const publicToken = generateOpaqueToken(18);
        const requireApproval =
          data.requireHostApproval || Boolean(preReg?.requirePreApproval);
        const pass = await tx.visitorPass.create({
          data: {
            passCode,
            publicToken,
            entryMode: "VEHICLE",
            status: requireApproval ? "PENDING_HOST_APPROVAL" : "CHECKED_IN",
            preRegistrationId: preReg?.id ?? null,
            hostUserId,
            hostName,
            hostDepartment,
            visitorName:
              data.visitorName?.trim() ||
              preReg?.visitorName ||
              `ผู้ขับขี่ ${data.licensePlate.trim()}`,
            visitorCompany:
              data.visitorCompany?.trim() || preReg?.visitorCompany || null,
            visitorPhone: data.visitorPhone?.trim() || preReg?.visitorPhone || null,
            purpose: data.purpose.trim(),
            destination: data.destination?.trim() || hostDepartment || null,
            gateCheckInAt: now,
            appliedStampPolicyId: preReg?.defaultStampPolicyId ?? null,
            notes: data.notes?.trim() || null,
          },
          select: {
            id: true,
            passCode: true,
            publicToken: true,
            status: true,
          },
        });
        visitorPassId = pass.id;
        createdPass = pass;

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
      }

      const logCode = await generateNextLogCode(tx, now);
      const log = await tx.vehicleLog.create({
        data: {
          logCode,
          licensePlate: data.licensePlate.trim(),
          plateNormalized,
          province: data.province.trim(),
          vehicleType: data.vehicleType,
          purpose: data.purpose.trim(),
          destination: data.destination?.trim() || hostDepartment || null,
          contactPerson: hostName || null,
          visitorName: data.visitorName?.trim() || preReg?.visitorName || null,
          notes: data.notes?.trim() || null,
          status: "INSIDE",
          entryTime: now,
          guardInId: session.userId,
          registeredVehicleId,
          visitorPassId,
          attachments:
            attachmentsToCreate.length > 0
              ? { create: attachmentsToCreate }
              : undefined,
        },
        include: {
          guardIn: { select: { id: true, fullName: true } },
          registeredVehicle: {
            select: { id: true, category: true, ownerName: true, department: true },
          },
          visitorPass: {
            select: {
              id: true,
              passCode: true,
              publicToken: true,
              status: true,
              appliedStampPolicy: { select: { code: true, label: true } },
            },
          },
          attachments: {
            select: { id: true, kind: true, isMasked: true },
          },
        },
      });

      return { log, createdPass };
    });

    let passQrDataUrl: string | null = null;
    if (created.createdPass) {
      const qrVal = buildPassQrValue(
        created.createdPass.passCode,
        created.createdPass.publicToken,
      );
      passQrDataUrl = await QRCode.toDataURL(qrVal, { width: 220, margin: 2 });
    }

    return NextResponse.json(
      {
        item: created.log,
        passQrDataUrl,
        passPath: created.createdPass
          ? `/pass/${created.createdPass.publicToken}`
          : null,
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
    console.error("[api/logs POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกรถขาเข้าได้" },
      { status: 500 },
    );
  }
}
