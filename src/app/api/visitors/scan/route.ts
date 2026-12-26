import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { evaluatePreRegEligibility, parseScannedQrPayload } from "@/lib/vms";

/**
 * Universal QR Scan lookup for Gate (GUARD) and Reception (RECEPTION).
 * Accepts scanned QR string from camera or USB barcode scanner and resolves
 * PreRegistration, VisitorPass, or VehicleLog.
 */
export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const raw = typeof body?.code === "string" ? body.code.trim() : "";
    if (!raw) {
      return NextResponse.json(
        { error: "กรุณาสแกนหรือกรอกรหัส QR Code" },
        { status: 400 },
      );
    }

    const parsed = parseScannedQrPayload(raw);

    if (parsed.kind === "PRE_REG") {
      const preReg = await prisma.preRegistration.findFirst({
        where: parsed.token
          ? { inviteToken: parsed.token }
          : { preRegCode: parsed.code },
        include: {
          hostUser: {
            select: { id: true, fullName: true, department: true, phone: true },
          },
          defaultStampPolicy: {
            select: { id: true, code: true, label: true, freeMinutes: true, waiveAllFee: true },
          },
        },
      });
      if (!preReg) {
        return NextResponse.json(
          { error: "ไม่พบข้อมูล Pre-Register สำหรับ QR นี้" },
          { status: 404 },
        );
      }
      const eligibility = evaluatePreRegEligibility(preReg);
      return NextResponse.json({
        matchType: "PRE_REG",
        eligible: eligibility.ok,
        ineligibleReason: eligibility.ok ? null : eligibility.reason,
        preRegistration: preReg,
      });
    }

    if (parsed.kind === "VISITOR_PASS") {
      const pass = await prisma.visitorPass.findFirst({
        where: parsed.token
          ? { publicToken: parsed.token }
          : { passCode: parsed.code },
        include: {
          hostUser: { select: { id: true, fullName: true, department: true } },
          appliedStampPolicy: true,
          vehicleLog: {
            include: {
              registeredVehicle: { select: { category: true, ownerName: true } },
              parkingPayment: true,
            },
          },
          eStamps: {
            orderBy: { createdAt: "desc" },
            take: 5,
            include: {
              stampedBy: { select: { fullName: true } },
              stampPolicy: { select: { label: true } },
            },
          },
        },
      });
      if (!pass) {
        return NextResponse.json(
          { error: "ไม่พบบัตรผู้มาติดต่อ (Visitor Pass) สำหรับ QR นี้" },
          { status: 404 },
        );
      }
      return NextResponse.json({
        matchType: "VISITOR_PASS",
        visitorPass: pass,
      });
    }

    if (parsed.kind === "VEHICLE_LOG") {
      const log = await prisma.vehicleLog.findUnique({
        where: { logCode: parsed.code },
        include: {
          visitorPass: {
            include: { appliedStampPolicy: true },
          },
          registeredVehicle: { select: { category: true, ownerName: true } },
          parkingPayment: true,
        },
      });
      if (!log) {
        return NextResponse.json(
          { error: `ไม่พบบันทึกรถรหัส ${parsed.code}` },
          { status: 404 },
        );
      }
      return NextResponse.json({
        matchType: "VEHICLE_LOG",
        vehicleLog: log,
      });
    }

    return NextResponse.json(
      { error: "รูปแบบ QR Code ไม่ตรงกับระบบ (รองรับ PRE-, VIS-, LOG- และลิงก์ Pass)" },
      { status: 404 },
    );
  } catch (err) {
    console.error("[api/visitors/scan POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถตรวจสอบ QR Code ได้" },
      { status: 500 },
    );
  }
}
