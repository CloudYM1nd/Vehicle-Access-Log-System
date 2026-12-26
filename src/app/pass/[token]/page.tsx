"use client";

import { use, useEffect, useState } from "react";
import {
  BadgeCheck,
  CarFront,
  Clock,
  AlertCircle,
  RefreshCw,
  Stamp,
} from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  VISITOR_PASS_STATUS_META,
} from "@/lib/constants";
import { formatBangkokDateTime } from "@/lib/log-id";

interface PublicPassData {
  passCode: string;
  entryMode: string;
  status: string;
  visitorName: string;
  visitorCompany?: string | null;
  visitorCount: number;
  purpose: string;
  destination?: string | null;
  hostName?: string | null;
  hostDepartment?: string | null;
  badgeNumber?: string | null;
  gateCheckInAt?: string | null;
  lobbyCheckInAt?: string | null;
  checkOutAt?: string | null;
  appliedStampPolicy?: {
    code: string;
    label: string;
    freeMinutes: number;
    waiveAllFee: boolean;
  } | null;
  vehicleLog?: {
    logCode: string;
    licensePlate: string;
    province: string;
    vehicleType: string;
    status: string;
    entryTime: string;
    exitTime?: string | null;
    parkingPayment?: {
      receiptCode: string;
      netAmountThb: number;
      method: string;
      status: string;
    } | null;
  } | null;
}

export default function PublicDigitalPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [companyName, setCompanyName] = useState("");
  const [pass, setPass] = useState<PublicPassData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadPass() {
    setLoading(true);
    try {
      const res = await fetch(`/api/public/pass/${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ไม่พบข้อมูลบัตรผู้มาติดต่อ");
        return;
      }
      setCompanyName(data.companyName || "");
      setPass(data.item);
      setQrDataUrl(data.qrDataUrl || null);
      setError(null);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPass();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (loading && !pass) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <p className="text-slate-600 font-medium">กำลังโหลดบัตรผู้มาติดต่อดิจิทัล...</p>
      </main>
    );
  }

  if (error || !pass) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">ไม่พบบัตรผู้มาติดต่อ</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </main>
    );
  }

  const statusMeta = VISITOR_PASS_STATUS_META[pass.status] || {
    label: pass.status,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  };

  return (
    <main className="min-h-screen bg-slate-100 py-6 px-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <header className="bg-slate-900 text-white px-5 py-5 flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider flex items-center gap-1">
              <BadgeCheck className="w-3.5 h-3.5" />
              Digital Visitor Pass
            </p>
            <h1 className="text-lg font-bold mt-0.5">{companyName}</h1>
            <p className="text-xs font-mono text-slate-300 mt-0.5">
              {pass.passCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPass()}
            aria-label="รีเฟรชสถานะบัตร"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </header>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full border ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
            {pass.badgeNumber && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                บัตร #{pass.badgeNumber}
              </span>
            )}
          </div>

          {/* QR Code */}
          {qrDataUrl && (
            <div className="text-center py-2">
              <div className="inline-block p-3.5 bg-white rounded-2xl border-2 border-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR Code บัตร ${pass.passCode}`}
                  className="w-52 h-52 mx-auto"
                />
              </div>
              <p className="text-xs text-slate-500 mt-2">
                แสดง QR นี้ที่จุดต้อนรับ พนักงานผู้รับติดต่อ (E-Stamp) หรือป้อมขาออก
              </p>
            </div>
          )}

          {/* E-Stamp Banner */}
          {pass.appliedStampPolicy ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5">
              <Stamp className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold text-emerald-900">
                  ประทับตรา E-Stamp แล้ว
                </p>
                <p className="text-emerald-700 mt-0.5">
                  {pass.appliedStampPolicy.label}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              ยังไม่ได้ประทับตรา E-Stamp (กรุณาขอให้พนักงานผู้รับติดต่อประทับตราก่อนนำรถออกเพื่อรับสิทธิ์ลดค่าจอด)
            </div>
          )}

          {/* Visitor & Vehicle Info */}
          <dl className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-2">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">ผู้มาติดต่อ</dt>
              <dd className="font-bold text-slate-900 text-right">
                {pass.visitorName}
                {pass.visitorCompany ? ` (${pass.visitorCompany})` : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">วัตถุประสงค์</dt>
              <dd className="font-semibold text-slate-800 text-right">
                {pass.purpose}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">ผู้รับติดต่อ / แผนก</dt>
              <dd className="font-semibold text-slate-800 text-right">
                {[pass.hostName, pass.hostDepartment || pass.destination]
                  .filter(Boolean)
                  .join(" • ") || "-"}
              </dd>
            </div>
            {pass.vehicleLog && (
              <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
                <dt className="text-slate-500 flex items-center gap-1">
                  <CarFront className="w-3.5 h-3.5" />
                  ทะเบียนรถ
                </dt>
                <dd className="font-bold text-slate-900">
                  {pass.vehicleLog.licensePlate} ({pass.vehicleLog.province})
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
              <dt className="text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                เวลาเข้าพื้นที่
              </dt>
              <dd className="font-medium text-slate-800">
                {formatBangkokDateTime(
                  pass.gateCheckInAt || pass.lobbyCheckInAt || pass.vehicleLog?.entryTime,
                )}
              </dd>
            </div>
            {pass.checkOutAt && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">เวลาออก</dt>
                <dd className="font-medium text-slate-800">
                  {formatBangkokDateTime(pass.checkOutAt)}
                </dd>
              </div>
            )}
            {pass.vehicleLog?.parkingPayment && (
              <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
                <dt className="text-slate-500">ค่าจอดรถ</dt>
                <dd className="font-bold text-emerald-700">
                  {pass.vehicleLog.parkingPayment.netAmountThb} บาท (
                  {PAYMENT_METHOD_LABELS[pass.vehicleLog.parkingPayment.method] ||
                    pass.vehicleLog.parkingPayment.method}
                  )
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </main>
  );
}
