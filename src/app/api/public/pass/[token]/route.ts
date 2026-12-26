import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getAppSettings } from "@/lib/settings";
import { buildPassQrValue } from "@/lib/vms";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!token || token.length < 10) {
    return NextResponse.json({ error: "รหัสบัตรผู้มาติดต่อไม่ถูกต้อง" }, { status: 400 });
  }

  const [settings, pass] = await Promise.all([
    getAppSettings(),
    prisma.visitorPass.findUnique({
      where: { publicToken: token },
      select: {
        passCode: true,
        entryMode: true,
        status: true,
        visitorName: true,
        visitorCompany: true,
        visitorCount: true,
        purpose: true,
        destination: true,
        hostName: true,
        hostDepartment: true,
        badgeNumber: true,
        gateCheckInAt: true,
        lobbyCheckInAt: true,
        checkOutAt: true,
        createdAt: true,
        appliedStampPolicy: {
          select: { code: true, label: true, freeMinutes: true, waiveAllFee: true },
        },
        vehicleLog: {
          select: {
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
      },
    }),
  ]);

  if (!pass) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลบัตรผู้มาติดต่อดิจิทัลนี้" },
      { status: 404 },
    );
  }

  const qrValue = buildPassQrValue(pass.passCode, token);
  const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 280, margin: 2 });

  return NextResponse.json({
    companyName: settings.companyName,
    item: pass,
    qrDataUrl,
  });
}
