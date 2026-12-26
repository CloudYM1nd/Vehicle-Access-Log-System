"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { PAYMENT_METHOD_LABELS, VEHICLE_TYPE_LABELS } from "@/lib/constants";
import { formatBangkokDateTime, formatDurationThai } from "@/lib/log-id";

interface ReceiptLogResponse {
  item: {
    id: string;
    logCode: string;
    licensePlate: string;
    province: string;
    vehicleType: string;
    entryTime: string;
    exitTime?: string | null;
    durationMinutes?: number | null;
    visitorPass?: {
      passCode: string;
      appliedStampPolicy?: { label: string } | null;
    } | null;
    parkingPayment?: {
      receiptCode: string;
      durationMinutes: number;
      freeMinutesApplied: number;
      billableMinutes: number;
      grossAmountThb: number;
      discountThb: number;
      netAmountThb: number;
      method: string;
      status: string;
      promptPayRef?: string | null;
      paidAt: string;
      notes?: string | null;
      collectedBy?: { fullName: string } | null;
    } | null;
  };
  settings?: {
    companyName?: string;
    thermalSlipWidth?: "58mm" | "80mm";
  };
}

export default function PrintParkingReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<ReceiptLogResponse | null>(null);
  const [slipWidth, setSlipWidth] = useState<"58mm" | "80mm">("80mm");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/logs/${encodeURIComponent(id)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "ไม่พบข้อมูลใบเสร็จค่าจอดรถ");
        setData(json);
        if (json.settings?.thermalSlipWidth) {
          setSlipWidth(json.settings.thermalSlipWidth);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ"));
  }, [id]);

  if (error) {
    return (
      <main className="p-8 text-center space-y-3">
        <p className="text-rose-700 font-semibold">{error}</p>
        <Link href="/inside" className="text-sky-700 underline text-sm">
          กลับหน้ารถอยู่ด้านใน
        </Link>
      </main>
    );
  }

  if (!data) {
    return <main className="p-8 text-center text-slate-500">กำลังเตรียมใบเสร็จ...</main>;
  }

  const { item, settings } = data;
  const payment = item.parkingPayment;

  return (
    <main className="min-h-screen bg-slate-200 py-6 px-4">
      <div className="no-print max-w-md mx-auto mb-4 flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
        <Link
          href="/inside"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้ารถอยู่ด้านใน
        </Link>
        <div className="flex items-center gap-2">
          <select
            aria-label="ขนาดกระดาษความร้อน"
            value={slipWidth}
            onChange={(e) => setSlipWidth(e.target.value as "58mm" | "80mm")}
            className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="80mm">กระดาษ 80mm</option>
            <option value="58mm">กระดาษ 58mm</option>
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ใบเสร็จ
          </button>
        </div>
      </div>

      <article
        className={`${slipWidth === "58mm" ? "thermal-slip-58 text-[11px]" : "thermal-slip-80 text-xs"} p-4 shadow-md border border-slate-300 font-sans`}
      >
        <div className="text-center border-b border-dashed border-black pb-2 mb-2">
          <p className="font-bold text-sm leading-tight">
            {settings?.companyName || "อาคารสำนักงาน"}
          </p>
          <p className="font-bold mt-0.5">ใบเสร็จ / ใบบันทึกค่าจอดรถ</p>
          <p className="font-mono font-bold mt-0.5">
            {payment?.receiptCode || item.logCode}
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between">
            <span>ทะเบียนรถ:</span>
            <strong>
              {item.licensePlate} ({item.province})
            </strong>
          </div>
          <div className="flex justify-between">
            <span>ประเภทรถ:</span>
            <span>{VEHICLE_TYPE_LABELS[item.vehicleType] || item.vehicleType}</span>
          </div>
          <div className="flex justify-between">
            <span>เวลาเข้า:</span>
            <span>{formatBangkokDateTime(item.entryTime)}</span>
          </div>
          <div className="flex justify-between">
            <span>เวลาออก:</span>
            <span>{formatBangkokDateTime(item.exitTime)}</span>
          </div>
          <div className="flex justify-between">
            <span>ระยะเวลาจอด:</span>
            <strong>{formatDurationThai(payment?.durationMinutes ?? item.durationMinutes)}</strong>
          </div>
          {item.visitorPass?.appliedStampPolicy && (
            <div className="flex justify-between">
              <span>ตราประทับ:</span>
              <span className="font-semibold text-right">
                {item.visitorPass.appliedStampPolicy.label}
              </span>
            </div>
          )}
        </div>

        {payment && (
          <div className="border-t border-b border-dashed border-black my-2.5 py-2 space-y-1">
            <div className="flex justify-between">
              <span>ค่าจอดก่อนส่วนลด:</span>
              <span>{payment.grossAmountThb.toLocaleString()} บาท</span>
            </div>
            <div className="flex justify-between">
              <span>ส่วนลด E-Stamp:</span>
              <span>-{payment.discountThb.toLocaleString()} บาท</span>
            </div>
            <div className="flex justify-between text-sm font-bold pt-1">
              <span>ยอดชำระสุทธิ:</span>
              <span>{payment.netAmountThb.toLocaleString()} บาท</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span>ช่องทางชำระ:</span>
              <span>{PAYMENT_METHOD_LABELS[payment.method] || payment.method}</span>
            </div>
            {payment.promptPayRef && (
              <div className="flex justify-between text-[11px]">
                <span>อ้างอิงโอน:</span>
                <span className="font-mono">{payment.promptPayRef}</span>
              </div>
            )}
          </div>
        )}

        <div className="text-center text-[10px] space-y-0.5 mt-2">
          <p>ผู้รับชำระ: {payment?.collectedBy?.fullName || "-"}</p>
          <p>พิมพ์เมื่อ: {formatBangkokDateTime(new Date())}</p>
          <p className="font-semibold pt-1">ขอบคุณที่ใช้บริการ</p>
        </div>
      </article>
    </main>
  );
}
