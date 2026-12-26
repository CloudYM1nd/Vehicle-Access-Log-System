import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import {
  calculateParkingFee,
  generatePromptPayPayload,
} from "@/lib/parking";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const log = await prisma.vehicleLog.findUnique({
      where: { id },
      include: {
        registeredVehicle: { select: { category: true, ownerName: true } },
        visitorPass: {
          select: {
            id: true,
            passCode: true,
            status: true,
            appliedStampPolicy: true,
          },
        },
        parkingPayment: true,
      },
    });

    if (!log) {
      return NextResponse.json({ error: "ไม่พบรายการบันทึกนี้" }, { status: 404 });
    }

    const [settings, rateRule] = await Promise.all([
      getAppSettings(),
      prisma.parkingRateRule.findUnique({
        where: { vehicleType: log.vehicleType },
      }),
    ]);

    const calculation = calculateParkingFee({
      entryTime: log.entryTime,
      exitTime: log.exitTime ?? new Date(),
      rule: rateRule,
      stampPolicy: log.visitorPass?.appliedStampPolicy ?? null,
      registeredVehicleCategory: log.registeredVehicle?.category ?? null,
      parkingEnabled: settings.parkingEnabled,
    });

    let promptPayPayload: string | null = null;
    let promptPayQrDataUrl: string | null = null;
    if (calculation.netAmountThb > 0 && settings.parkingPromptPayId) {
      promptPayPayload = generatePromptPayPayload(
        settings.parkingPromptPayId,
        calculation.netAmountThb,
      );
      if (promptPayPayload) {
        promptPayQrDataUrl = await QRCode.toDataURL(promptPayPayload, {
          width: 240,
          margin: 2,
        });
      }
    }

    return NextResponse.json({
      logId: log.id,
      logCode: log.logCode,
      licensePlate: log.licensePlate,
      province: log.province,
      vehicleType: log.vehicleType,
      parkingEnabled: settings.parkingEnabled,
      promptPayName: settings.parkingPromptPayName || settings.companyName,
      promptPayIdConfigured: Boolean(settings.parkingPromptPayId),
      rateRule,
      appliedStampPolicy: log.visitorPass?.appliedStampPolicy ?? null,
      calculation,
      promptPayQrDataUrl,
      existingPayment: log.parkingPayment,
    });
  } catch (err) {
    console.error("[api/logs/[id]/parking-preview GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถคำนวณค่าจอดรถได้" },
      { status: 500 },
    );
  }
}
