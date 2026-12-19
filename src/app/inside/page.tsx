"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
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
  attachments: Array<{ id: string; kind: string; canView: boolean }>;
}

export default function InsidePage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [items, setItems] = useState<InsideLogItem[]>([]);
  const [overstayHours, setOverstayHours] = useState(4);
  const [q, setQ] = useState("");
  const [overstayOnly, setOverstayOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [checkoutTarget, setCheckoutTarget] = useState<InsideLogItem | null>(
    null,
  );
  const [checkoutNotes, setCheckoutNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<InsideLogItem | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);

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
      fetchInside();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchInside]);

  async function confirmCheckout() {
    if (!checkoutTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/logs/${checkoutTarget.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: checkoutNotes.trim() || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(
          `บันทึกขาออก ${checkoutTarget.licensePlate} เรียบร้อย (ระยะเวลาจอด ${formatDurationThai(data.item.durationMinutes)})`,
        );
        setCheckoutTarget(null);
        setCheckoutNotes("");
        fetchInside();
      } else {
        setToast(data.error || "บันทึกออกไม่สำเร็จ");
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
        setToast(`ลบรายการ ${deleteTarget.logCode} เรียบร้อยแล้ว`);
        setDeleteTarget(null);
        setDeleteReason("");
        fetchInside();
      } else {
        setToast(data.error || "ลบรายการไม่สำเร็จ");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const overstayCount = items.filter((i) => i.isOverstay).length;

  return (
    <AppShell
      title={`รถอยู่ด้านในขณะนี้ (${items.length} คัน)`}
      subtitle="ค้นหาเลขทะเบียน 4 ตัวท้าย แล้วกดบันทึกออกได้ใน 5–10 วินาที"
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
          <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2 shadow-sm">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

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
        <div className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2 shadow-xs">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="inside-search-input"
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="พิมพ์เลขทะเบียน 4 ตัวท้าย, ชื่อผู้ติดต่อ หรือรหัส LOG..."
              className="w-full h-12 pl-11 pr-10 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-600 outline-none text-base font-medium"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => fetchInside()}
            title="รีเฟรชรายการ"
            className="h-12 w-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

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
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutTarget(item);
                        setCheckoutNotes("");
                      }}
                      className="flex-1 h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ExitIcon className="w-5 h-5 text-emerald-400" />
                      บันทึกออก (Check-out)
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm Check-out Modal */}
      {checkoutTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">ยืนยันบันทึกรถขาออก</h2>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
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
                      {formatDurationThai(checkoutTarget.elapsedMinutes)}
                    </strong>
                  </p>
                </div>
              </div>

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
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCheckoutTarget(null)}
                  className="h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  id="confirm-checkout-btn"
                  type="button"
                  disabled={submitting}
                  onClick={confirmCheckout}
                  className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                >
                  {submitting ? "กำลังบันทึกออก..." : "ยืนยันบันทึกขาออก"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
                  onClick={confirmDeleteLog}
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
