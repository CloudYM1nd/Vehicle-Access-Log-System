"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  LogOut as ExitIcon,
  Clock,
  AlertTriangle,
  RefreshCw,
  Plus,
  X,
  Trash2,
  Camera,
  UserCheck,
  Stamp,
  Printer,
  Banknote,
  QrCode,
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
import { QrScannerInput } from "@/components/QrScannerInput";
import {
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_TYPE_LABELS,
} from "@/lib/constants";
import { formatBangkokTime, formatDurationThai } from "@/lib/log-id";

interface InsideLogItem {
  id: string;
  logCode: string;
  licensePlate: string;
  province: string;
  vehicleType: string;
  purpose: string;
  destination?: string | null;
  contactPerson?: string | null;
  visitorName?: string | null;
  notes?: string | null;
  entryTime: string;
  isOverstay: boolean;
  isOvernight: boolean;
  elapsedMinutes: number;
  guardIn: { fullName: string };
  registeredVehicle?: {
    id: string;
    category: string;
    ownerName: string;
  } | null;
  visitorPass?: {
    id: string;
    passCode: string;
    publicToken: string;
    status: string;
    appliedStampPolicy?: {
      id: string;
      code: string;
      label: string;
    } | null;
  } | null;
  attachments: Array<{ id: string; kind: string; canView: boolean }>;
}

interface ParkingPreviewData {
  parkingEnabled: boolean;
  promptPayName: string;
  promptPayIdConfigured: boolean;
  appliedStampPolicy?: { label: string } | null;
  calculation: {
    durationMinutes: number;
    isOvernight: boolean;
    graceMinutes: number;
    freeMinutesApplied: number;
    billableMinutes: number;
    billableHours: number;
    grossAmountThb: number;
    discountThb: number;
    netAmountThb: number;
    waivedReason: string | null;
    stampLabel: string | null;
  };
  promptPayQrDataUrl: string | null;
}

export default function InsidePage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [items, setItems] = useState<InsideLogItem[]>([]);
  const [overstayHours, setOverstayHours] = useState(4);
  const [q, setQ] = useState("");
  const [overstayOnly, setOverstayOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkoutDialogRef = useRef<HTMLDialogElement | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<InsideLogItem | null>(null);
  const [preview, setPreview] = useState<ParkingPreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "PROMPTPAY_QR" | "COMPANY_BILLING" | "FREE_WAIVED"
  >("CASH");
  const [promptPayRef, setPromptPayRef] = useState("");
  const [checkoutNotes, setCheckoutNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<InsideLogItem | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    receiptLogId?: string;
  } | null>(null);

  const fetchInside = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: "INSIDE", pageSize: "100" });
      if (q.trim()) params.set("q", q.trim());
      if (overstayOnly) params.set("overstayOnly", "true");
      const res = await fetch(`/api/logs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        if (data.overstayHours) setOverstayHours(data.overstayHours);
      }
    } finally {
      setLoading(false);
    }
  }, [q, overstayOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInside();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchInside]);

  async function openCheckoutModal(item: InsideLogItem) {
    setCheckoutTarget(item);
    setCheckoutNotes("");
    setPromptPayRef("");
    setPreview(null);
    setPreviewLoading(true);
    if (checkoutDialogRef.current && !checkoutDialogRef.current.open) {
      checkoutDialogRef.current.showModal();
    }
    try {
      const res = await fetch(`/api/logs/${item.id}/parking-preview`);
      if (res.ok) {
        const data: ParkingPreviewData = await res.json();
        setPreview(data);
        if (data.calculation.netAmountThb <= 0) {
          setPaymentMethod("FREE_WAIVED");
        } else {
          setPaymentMethod(data.promptPayQrDataUrl ? "PROMPTPAY_QR" : "CASH");
        }
      }
    } finally {
      setPreviewLoading(false);
    }
  }

  function closeCheckoutModal() {
    checkoutDialogRef.current?.close();
    setCheckoutTarget(null);
    setPreview(null);
  }

  async function handleQrQuickCheckout(code: string) {
    const res = await fetch("/api/visitors/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast({ message: data.error || "ไม่พบรถที่ตรงกับ QR Code นี้" });
      return;
    }

    const logId =
      data.matchType === "VISITOR_PASS"
        ? data.visitorPass?.vehicleLog?.id
        : data.matchType === "VEHICLE_LOG"
          ? data.vehicleLog?.id
          : null;

    if (!logId) {
      setToast({ message: "QR นี้ไม่ได้เชื่อมกับรถที่จอดอยู่ด้านใน" });
      return;
    }

    const matched = items.find((i) => i.id === logId);
    if (matched) {
      void openCheckoutModal(matched);
    } else {
      setToast({ message: "รถคันนี้บันทึกออกไปแล้ว หรือไม่พบในรายการปัจจุบัน" });
    }
  }

  async function confirmCheckout() {
    if (!checkoutTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/logs/${checkoutTarget.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: checkoutNotes.trim() || undefined,
          paymentMethod,
          promptPayRef: promptPayRef.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const paidThb = data.parkingPayment?.netAmountThb ?? 0;
        setToast({
          message: `บันทึกขาออก ${checkoutTarget.licensePlate} เรียบร้อย (${formatDurationThai(data.item.durationMinutes)} • ค่าจอด ${paidThb.toLocaleString()} บาท)`,
          receiptLogId: checkoutTarget.id,
        });
        closeCheckoutModal();
        void fetchInside();
      } else {
        setToast({ message: data.error || "บันทึกออกไม่สำเร็จ" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDeleteLog() {
    if (!deleteTarget || deleteReason.trim().length < 2) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/logs/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast({ message: `ลบรายการ ${deleteTarget.logCode} เรียบร้อยแล้ว` });
        setDeleteTarget(null);
        setDeleteReason("");
        void fetchInside();
      } else {
        setToast({ message: data.error || "ลบรายการไม่สำเร็จ" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const overstayCount = items.filter((i) => i.isOverstay).length;

  return (
    <AppShell
      title={`รถอยู่ด้านในขณะนี้ (${items.length} คัน)`}
      subtitle="ค้นหาเลขทะเบียน 4 ตัวท้าย หรือสแกน QR Pass • คำนวณค่าจอด Smart Parking + PromptPay QR อัตโนมัติ"
      onUserLoaded={(u) => setUser(u)}
      headerAction={
        <Link
          href="/check-in"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition"
        >
          <Plus className="w-4 h-4" />
          <span>บันทึกขาเข้า</span>
        </Link>
      }
    >
      <div className="space-y-4">
        {toast && (
          <div
            role="status"
            className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex flex-wrap items-center justify-between gap-2 shadow-sm"
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-2">
              {toast.receiptLogId && (
                <Link
                  href={`/print/receipt/${toast.receiptLogId}`}
                  target="_blank"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบเสร็จความร้อน
                </Link>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="ปิดการแจ้งเตือน"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Quick QR Scan for Exit */}
        <section className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-sky-600" />
            สแกน QR บัตรผู้มาติดต่อเพื่อคิดค่าจอดและบันทึกขาออกทันที
          </p>
          <QrScannerInput
            onScan={handleQrQuickCheckout}
            placeholder="สแกน QR Pass (VIS-...) เพื่อเปิดหน้าคิดค่าจอดรถ..."
            buttonLabel="ค้นหารถจาก QR"
          />
        </section>

        {/* Overstay Alert Bar */}
        {overstayCount > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-sm font-semibold">
                มีรถจอดเกินเวลา ({overstayHours} ชม. หรือค้างคืน) จำนวน{" "}
                <span className="text-rose-700 font-bold">
                  {overstayCount} คัน
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOverstayOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                overstayOnly
                  ? "bg-amber-700 text-white"
                  : "bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
              }`}
            >
              {overstayOnly ? "แสดงทั้งหมด" : "กรองเฉพาะรถเกินเวลา"}
            </button>
          </div>
        )}

        {/* Quick 4-digit Plate Search Bar */}
        <search className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2 shadow-xs">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="inside-search-input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="พิมพ์เลขทะเบียน 4 ตัวท้าย, ชื่อผู้ติดต่อ, รหัส LOG หรือ VIS..."
              className="w-full h-12 pl-11 pr-10 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-600 outline-none text-base font-medium"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="ล้างช่องค้นหา"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void fetchInside()}
            title="รีเฟรชรายการ"
            className="h-12 w-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </search>

        {/* Inside Vehicles List */}
        {loading && items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
            กำลังโหลดรายการรถอยู่ด้านใน...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-base font-bold text-slate-700">
              ไม่พบรถที่อยู่ด้านใน
            </p>
            <p className="text-sm text-slate-500">
              {q
                ? "ลองเปลี่ยนคำค้นหา หรือล้างช่องค้นหาเพื่อดูรถทั้งหมด"
                : "ขณะนี้ยังไม่มีรถจอดอยู่ภายในพื้นที่สำนักงาน"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {items.map((item) => {
              const cat = item.registeredVehicle
                ? VEHICLE_CATEGORY_OPTIONS.find(
                    (c) => c.value === item.registeredVehicle?.category,
                  )
                : null;
              return (
                <article
                  key={item.id}
                  className={`bg-white rounded-2xl border shadow-xs p-4 flex flex-col justify-between gap-3 transition ${
                    item.isOvernight
                      ? "border-rose-300 ring-1 ring-rose-100"
                      : item.isOverstay
                        ? "border-amber-300 ring-1 ring-amber-100"
                        : "border-slate-200"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="thai-plate">
                          <span className="thai-plate-number">
                            {item.licensePlate}
                          </span>
                          <span className="thai-plate-province">
                            {item.province}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-slate-500">
                            {item.logCode}
                            {item.visitorPass ? ` • ${item.visitorPass.passCode}` : ""}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 mt-0.5">
                            {VEHICLE_TYPE_LABELS[item.vehicleType] ||
                              item.vehicleType}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {cat && (
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cat.badgeClass}`}
                              >
                                {cat.shortLabel}
                              </span>
                            )}
                            {item.visitorPass?.appliedStampPolicy && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <Stamp className="w-3 h-3" />
                                {item.visitorPass.appliedStampPolicy.code}
                              </span>
                            )}
                            {item.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                <Camera className="w-3 h-3" />
                                {item.attachments.length} รูป
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            item.isOvernight
                              ? "bg-rose-100 text-rose-800"
                              : item.isOverstay
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {formatDurationThai(item.elapsedMinutes)}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-1">
                          เข้าเวลา {formatBangkokTime(item.entryTime)} น.
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1 text-slate-700">
                      <p>
                        <span className="text-slate-500">วัตถุประสงค์:</span>{" "}
                        <strong className="text-slate-900">
                          {item.purpose}
                        </strong>
                      </p>
                      {(item.destination || item.contactPerson) && (
                        <p>
                          <span className="text-slate-500">จุดหมาย/ผู้ติดต่อ:</span>{" "}
                          {[item.destination, item.contactPerson]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                      {item.visitorName && (
                        <p>
                          <span className="text-slate-500">ผู้มาติดต่อ:</span>{" "}
                          {item.visitorName}
                        </p>
                      )}
                      {item.visitorPass?.appliedStampPolicy && (
                        <p className="text-emerald-700 font-semibold">
                          ✓ ตราประทับ E-Stamp: {item.visitorPass.appliedStampPolicy.label}
                        </p>
                      )}
                      {item.notes && (
                        <p className="text-amber-800">
                          <span className="text-slate-500">หมายเหตุ:</span>{" "}
                          {item.notes}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 flex items-center gap-1 pt-0.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        บันทึกเข้าโดย: {item.guardIn.fullName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {user?.role === "ADMIN" && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(item);
                          setDeleteReason("");
                        }}
                        title="ลบรายการที่บันทึกผิด (Admin)"
                        className="h-12 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {item.visitorPass && (
                      <Link
                        href={`/print/pass/${item.visitorPass.id}`}
                        target="_blank"
                        title="พิมพ์สลิปบัตรผู้มาติดต่อ"
                        className="h-12 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center"
                      >
                        <Printer className="w-4 h-4" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void openCheckoutModal(item)}
                      className="flex-1 h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ExitIcon className="w-5 h-5 text-emerald-400" />
                      คิดค่าจอด &amp; บันทึกออก
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Native <dialog> Smart Parking Check-out Modal */}
      <dialog
        ref={checkoutDialogRef}
        aria-labelledby="checkout-dialog-title"
        onClose={() => {
          setCheckoutTarget(null);
          setPreview(null);
        }}
        className="w-full max-w-lg rounded-2xl p-0 border border-slate-200 shadow-2xl bg-white overflow-hidden"
      >
        {checkoutTarget && (
          <div>
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h1 id="checkout-dialog-title" className="font-bold text-base flex items-center gap-2">
                <Banknote className="w-5 h-5 text-emerald-400" />
                คิดค่าจอดรถ &amp; ยืนยันขาออก
              </h1>
              <button
                type="button"
                onClick={closeCheckoutModal}
                aria-label="ปิดหน้าต่างขาออก"
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto max-h-[82dvh]">
              <div className="flex items-center gap-3">
                <div className="thai-plate">
                  <span className="thai-plate-number">
                    {checkoutTarget.licensePlate}
                  </span>
                  <span className="thai-plate-province">
                    {checkoutTarget.province}
                  </span>
                </div>
                <div className="text-sm">
                  <p className="font-bold text-slate-900">
                    {checkoutTarget.logCode}
                  </p>
                  <p className="text-xs text-slate-600">
                    อยู่ด้านในแล้ว{" "}
                    <strong>
                      {formatDurationThai(
                        preview?.calculation.durationMinutes ??
                          checkoutTarget.elapsedMinutes,
                      )}
                    </strong>
                  </p>
                </div>
              </div>

              {/* Smart Parking Breakdown */}
              {previewLoading ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-500">
                  กำลังคำนวณค่าจอดรถและตรวจสอบตราประทับ E-Stamp...
                </div>
              ) : preview ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">สิทธิ์จอดฟรี (Grace / E-Stamp):</span>
                    <strong className="text-slate-900">
                      {preview.calculation.freeMinutesApplied} นาที
                      {preview.calculation.stampLabel
                        ? ` (${preview.calculation.stampLabel})`
                        : ""}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ค่าจอดก่อนส่วนลด:</span>
                    <span>{preview.calculation.grossAmountThb.toLocaleString()} บาท</span>
                  </div>
                  {preview.calculation.discountThb > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>ส่วนลด E-Stamp:</span>
                      <span>-{preview.calculation.discountThb.toLocaleString()} บาท</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-base font-extrabold">
                    <span className="text-slate-900">ยอดชำระสุทธิ:</span>
                    <span
                      className={
                        preview.calculation.netAmountThb > 0
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }
                    >
                      {preview.calculation.netAmountThb.toLocaleString()} บาท
                    </span>
                  </div>
                  {preview.calculation.waivedReason && (
                    <p className="text-emerald-700 font-semibold">
                      ✓ {preview.calculation.waivedReason}
                    </p>
                  )}
                </div>
              ) : null}

              {/* Payment Method & PromptPay QR */}
              {preview && preview.calculation.netAmountThb > 0 && (
                <div className="space-y-3">
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs font-bold text-slate-700">
                      ช่องทางรับชำระค่าจอดรถ
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "PROMPTPAY_QR", label: "PromptPay QR" },
                          { id: "CASH", label: "เงินสด (Cash)" },
                          { id: "COMPANY_BILLING", label: "วางบิลแผนก" },
                          { id: "FREE_WAIVED", label: "อนุโลมยกเว้น" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id)}
                          className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                            paymentMethod === m.id
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {paymentMethod === "PROMPTPAY_QR" && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-center space-y-2">
                      {preview.promptPayQrDataUrl ? (
                        <>
                          <p className="text-xs font-bold text-sky-900">
                            สแกนจ่ายพร้อมเพย์ ({preview.promptPayName}) —{" "}
                            {preview.calculation.netAmountThb.toLocaleString()} บาท
                          </p>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={preview.promptPayQrDataUrl}
                            alt="PromptPay QR Code"
                            className="w-44 h-44 mx-auto rounded-lg bg-white p-2 border border-sky-200"
                          />
                          <input
                            type="text"
                            value={promptPayRef}
                            onChange={(e) => setPromptPayRef(e.target.value)}
                            placeholder="เลขอ้างอิงสลิปโอน (ไม่บังคับ)"
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs outline-none"
                          />
                        </>
                      ) : (
                        <p className="text-xs text-amber-800">
                          ยังไม่ได้ตั้งค่าเลข PromptPay ในหน้าตั้งค่า Admin — สามารถรับชำระเป็นเงินสดหรือตั้งค่าเพิ่มได้
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="checkout-notes"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  หมายเหตุขาออก (ไม่บังคับ)
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={checkoutNotes}
                  onChange={(e) => setCheckoutNotes(e.target.value)}
                  placeholder="เช่น คืนบัตรผู้มาติดต่อเรียบร้อย"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeCheckoutModal}
                  className="h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  id="confirm-checkout-btn"
                  type="button"
                  disabled={submitting}
                  onClick={() => void confirmCheckout()}
                  className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                >
                  {submitting
                    ? "กำลังบันทึกออก..."
                    : preview &&
                        preview.calculation.netAmountThb > 0 &&
                        paymentMethod !== "FREE_WAIVED"
                      ? `รับชำระ ${preview.calculation.netAmountThb.toLocaleString()} บาท & บันทึกออก`
                      : "ยืนยันบันทึกขาออก"}
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>

      {/* Admin Delete Erroneous Log Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">ลบรายการบันทึกที่กรอกผิด</h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700">
                คุณกำลังจะลบรายการ{" "}
                <strong>
                  {deleteTarget.logCode} ({deleteTarget.licensePlate}{" "}
                  {deleteTarget.province})
                </strong>{" "}
                ไฟล์ภาพที่แนบจะถูกลบออกจากดิสก์ทันที และระบบจะเก็บประวัติการลบใน
                Audit Log
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  เหตุผลการลบรายการ *
                </label>
                <input
                  type="text"
                  required
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="เช่น รปภ. บันทึกซ้ำ / พิมพ์ทะเบียนผิด"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-rose-600 outline-none text-sm"
                />
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={submitting || deleteReason.trim().length < 2}
                  onClick={() => void confirmDeleteLog()}
                  className="flex-1 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
                >
                  {submitting ? "กำลังลบ..." : "ยืนยันลบรายการ"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
