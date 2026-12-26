"use client";

import { use, useEffect, useState } from "react";
import { Printer, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { formatBangkokDateTime } from "@/lib/log-id";

interface PassPrintResponse {
  item: {
    id: string;
    passCode: string;
    entryMode: string;
    status: string;
    visitorName: string;
    visitorCompany?: string | null;
    purpose: string;
    destination?: string | null;
    hostName?: string | null;
    hostDepartment?: string | null;
    badgeNumber?: string | null;
    gateCheckInAt?: string | null;
    lobbyCheckInAt?: string | null;
    createdAt: string;
    appliedStampPolicy?: { label: string } | null;
    vehicleLog?: {
      logCode: string;
      licensePlate: string;
      province: string;
    } | null;
  };
  qrDataUrl: string;
}

export default function PrintVisitorPassPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<PassPrintResponse | null>(null);
  const [companyName, setCompanyName] = useState("ระบบผู้มาติดต่อ");
  const [slipWidth, setSlipWidth] = useState<"58mm" | "80mm">("80mm");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/visitors/${encodeURIComponent(id)}`).then((r) =>
        r.ok ? r.json() : Promise.reject(new Error("ไม่พบข้อมูลบัตรผู้มาติดต่อ")),
      ),
      fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([passRes, meRes]) => {
        setData(passRes);
        if (meRes?.settings?.companyName) setCompanyName(meRes.settings.companyName);
        if (meRes?.settings?.thermalSlipWidth) {
          setSlipWidth(meRes.settings.thermalSlipWidth);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ"));
  }, [id]);

  if (error) {
    return (
      <main className="p-8 text-center space-y-3">
        <p className="text-rose-700 font-semibold">{error}</p>
        <Link href="/reception" className="text-sky-700 underline text-sm">
          กลับหน้าจุดต้อนรับ
        </Link>
      </main>
    );
  }

  if (!data) {
    return <main className="p-8 text-center text-slate-500">กำลังเตรียมสลิปพิมพ์...</main>;
  }

  const { item, qrDataUrl } = data;

  return (
    <main className="min-h-screen bg-slate-200 py-6 px-4">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print max-w-md mx-auto mb-4 flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
        <Link
          href="/reception"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับ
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
            พิมพ์สลิป
          </button>
        </div>
      </div>

      {/* Thermal Slip Body */}
      <article
        className={`${slipWidth === "58mm" ? "thermal-slip-58 text-[11px]" : "thermal-slip-80 text-xs"} p-4 shadow-md border border-slate-300 font-sans`}
      >
        <div className="text-center border-b border-dashed border-black pb-2 mb-2">
          <p className="font-bold text-sm leading-tight">{companyName}</p>
          <p className="font-bold tracking-wider uppercase mt-0.5">
            VISITOR PASS / บัตรผู้มาติดต่อ
          </p>
          <p className="font-mono font-bold text-sm mt-1">{item.passCode}</p>
        </div>

        <div className="text-center my-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUrl}
            alt={`QR ${item.passCode}`}
            className={`${slipWidth === "58mm" ? "w-32 h-32" : "w-40 h-40"} mx-auto`}
          />
        </div>

        <div className="space-y-1 border-t border-dashed border-black pt-2">
          <p>
            <strong>ชื่อ:</strong> {item.visitorName}
          </p>
          {item.visitorCompany && (
            <p>
              <strong>บริษัท:</strong> {item.visitorCompany}
            </p>
          )}
          <p>
            <strong>ติดต่อ:</strong>{" "}
            {[item.hostName, item.hostDepartment || item.destination]
              .filter(Boolean)
              .join(" / ") || "-"}
          </p>
          <p>
            <strong>วัตถุประสงค์:</strong> {item.purpose}
          </p>
          {item.vehicleLog && (
            <p className="font-bold">
              ทะเบียนรถ: {item.vehicleLog.licensePlate} ({item.vehicleLog.province})
            </p>
          )}
          {item.badgeNumber && (
            <p>
              <strong>เลขบัตรแลก:</strong> #{item.badgeNumber}
            </p>
          )}
          <p>
            <strong>เวลาเข้า:</strong>{" "}
            {formatBangkokDateTime(
              item.gateCheckInAt || item.lobbyCheckInAt || item.createdAt,
            )}
          </p>
          {item.appliedStampPolicy && (
            <p className="font-bold border border-black p-1 text-center mt-1">
              E-STAMP: {item.appliedStampPolicy.label}
            </p>
          )}
        </div>

        <div className="border-t border-dashed border-black mt-3 pt-2 text-center text-[10px]">
          <p>กรุณาแสดง QR นี้ให้ผู้รับติดต่อประทับตรา E-Stamp</p>
          <p>และคืน/สแกนที่ป้อมทางออกทุกครั้ง</p>
        </div>
      </article>
    </main>
  );
}
