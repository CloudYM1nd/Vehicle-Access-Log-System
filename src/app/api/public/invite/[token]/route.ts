import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getAppSettings } from "@/lib/settings";
import { buildPreRegQrValue, publicFillPreRegSchema } from "@/lib/vms";
import { normalizeLicensePlate } from "@/lib/log-id";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!token || token.length < 10) {
    return NextResponse.json({ error: "ลิงก์คำเชิญไม่ถูกต้อง" }, { status: 400 });
  }

  const [settings, item] = await Promise.all([
    getAppSettings(),
    prisma.preRegistration.findUnique({
      where: { inviteToken: token },
      select: {
        preRegCode: true,
        type: true,
        status: true,
        visitorName: true,
        visitorCompany: true,
        visitorPhone: true,
        visitorEmail: true,
        expectedPlate: true,
        expectedProvince: true,
        expectedVehicleType: true,
        purpose: true,
        destination: true,
        validFrom: true,
        validUntil: true,
        maxEntries: true,
        usedEntries: true,
        notes: true,
        hostUser: {
          select: { fullName: true, department: true },
        },
        defaultStampPolicy: {
          select: { label: true },
        },
      },
    }),
  ]);

  if (!item) {
    return NextResponse.json(
      { error: "ไม่พบคำเชิญลงทะเบียนล่วงหน้านี้ หรือลิงก์อาจหมดอายุ" },
      { status: 404 },
    );
  }

  const qrValue = buildPreRegQrValue(item.preRegCode, token);
  const qrDataUrl =
    item.status === "ACTIVE" || item.status === "USED"
      ? await QRCode.toDataURL(qrValue, { width: 300, margin: 2 })
      : null;

  return NextResponse.json({
    companyName: settings.companyName,
    item,
    qrDataUrl,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const existing = await prisma.preRegistration.findUnique({
      where: { inviteToken: token },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "ไม่พบคำเชิญลงทะเบียนล่วงหน้านี้" },
        { status: 404 },
      );
    }

    if (existing.status === "CANCELLED" || existing.status === "EXPIRED") {
      return NextResponse.json(
        { error: "คำเชิญนี้ถูกยกเลิกหรือหมดอายุแล้ว" },
        { status: 410 },
      );
    }

    if (new Date() > existing.validUntil) {
      await prisma.preRegistration.update({
        where: { id: existing.id },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json(
        { error: "คำเชิญนี้หมดอายุแล้ว กรุณาติดต่อผู้เชิญเพื่อออกลิงก์ใหม่" },
        { status: 410 },
      );
    }

    const body = await request.json();
    const parsed = publicFillPreRegSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "กรุณากรอกข้อมูลให้ครบถ้วน",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const updated = await prisma.preRegistration.update({
      where: { id: existing.id },
      data: {
        visitorName: data.visitorName.trim(),
        visitorCompany: data.visitorCompany?.trim() || null,
        visitorPhone: data.visitorPhone.trim(),
        visitorEmail: data.visitorEmail?.trim() || null,
        expectedPlate: data.expectedPlate?.trim()
          ? normalizeLicensePlate(data.expectedPlate)
          : null,
        expectedProvince: data.expectedProvince?.trim() || null,
        expectedVehicleType: data.expectedVehicleType ?? null,
        notes: data.notes?.trim() || existing.notes,
        status: "ACTIVE",
      },
      select: {
        preRegCode: true,
        type: true,
        status: true,
        visitorName: true,
        visitorCompany: true,
        visitorPhone: true,
        expectedPlate: true,
        expectedProvince: true,
        expectedVehicleType: true,
        purpose: true,
        destination: true,
        validFrom: true,
        validUntil: true,
        maxEntries: true,
        usedEntries: true,
      },
    });

    const qrValue = buildPreRegQrValue(updated.preRegCode, token);
    const qrDataUrl = await QRCode.toDataURL(qrValue, {
      width: 300,
      margin: 2,
    });

    return NextResponse.json({ item: updated, qrDataUrl });
  } catch (err) {
    console.error("[api/public/invite/[token] POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกข้อมูลลงทะเบียนได้" },
      { status: 500 },
    );
  }
}
