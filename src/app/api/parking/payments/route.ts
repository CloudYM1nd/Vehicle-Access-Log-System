import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { formatBangkokDateTime, getBangkokDateKey } from "@/lib/log-id";
import { PAYMENT_METHOD_LABELS } from "@/lib/constants";

function csvCell(val: string | number | null | undefined): string {
  const s = val == null ? "" : String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const format = (searchParams.get("format") || "json").toLowerCase();

    const where: Prisma.ParkingPaymentWhereInput = {};
    if (dateFrom || dateTo) {
      where.paidAt = {};
      if (dateFrom) where.paidAt.gte = new Date(`${dateFrom}T00:00:00+07:00`);
      if (dateTo) where.paidAt.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
    }

    const items = await prisma.parkingPayment.findMany({
      where,
      orderBy: { paidAt: "desc" },
      take: 500,
      include: {
        collectedBy: { select: { fullName: true } },
        vehicleLog: {
          select: {
            logCode: true,
            licensePlate: true,
            province: true,
            vehicleType: true,
            entryTime: true,
            exitTime: true,
            visitorPass: {
              select: {
                passCode: true,
                appliedStampPolicy: { select: { label: true } },
              },
            },
          },
        },
      },
    });

    if (format === "csv") {
      const headers = [
        "เลขที่ใบเสร็จ",
        "รหัสบันทึก",
        "ทะเบียนรถ",
        "จังหวัด",
        "เวลาเข้า",
        "เวลาออก",
        "จอดรวม (นาที)",
        "สิทธิ์ฟรี (นาที)",
        "ยอดก่อนลด (บาท)",
        "ส่วนลด E-Stamp (บาท)",
        "ยอดสุทธิ (บาท)",
        "วิธีชำระ",
        "ผู้รับชำระ",
        "หมายเหตุ",
      ];
      const rows = items.map((p) =>
        [
          p.receiptCode,
          p.vehicleLog.logCode,
          p.vehicleLog.licensePlate,
          p.vehicleLog.province,
          formatBangkokDateTime(p.vehicleLog.entryTime),
          formatBangkokDateTime(p.vehicleLog.exitTime),
          p.durationMinutes,
          p.freeMinutesApplied,
          p.grossAmountThb,
          p.discountThb,
          p.netAmountThb,
          PAYMENT_METHOD_LABELS[p.method] || p.method,
          p.collectedBy?.fullName || "-",
          p.notes || "-",
        ]
          .map(csvCell)
          .join(","),
      );
      const csv = `\uFEFF${[headers.map(csvCell).join(","), ...rows].join("\r\n")}`;
      const stamp = getBangkokDateKey(new Date());
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="parking-revenue-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const summary = items.reduce(
      (acc, p) => {
        acc.totalTransactions += 1;
        acc.totalNetThb += p.netAmountThb;
        acc.totalDiscountThb += p.discountThb;
        if (p.method === "CASH") acc.cashThb += p.netAmountThb;
        if (p.method === "PROMPTPAY_QR") acc.promptPayThb += p.netAmountThb;
        if (p.status === "WAIVED") acc.waivedCount += 1;
        return acc;
      },
      {
        totalTransactions: 0,
        totalNetThb: 0,
        totalDiscountThb: 0,
        cashThb: 0,
        promptPayThb: 0,
        waivedCount: 0,
      },
    );

    return NextResponse.json({ items, summary });
  } catch (err) {
    console.error("[api/parking/payments GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายงานค่าจอดรถได้" },
      { status: 500 },
    );
  }
}
