"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, X, CalendarClock, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BOOKING_STATUS_META } from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface AdminBookingItem {
  id: string;
  bookingCode: string;
  purpose: string;
  destination: string;
  startTime: string;
  endTime: string;
  status: string;
  rejectReason?: string | null;
  vehicle: { licensePlate: string; province: string; brandModel: string; status: string };
  zone: { name: string };
  requester: { fullName: string; department?: string | null };
  approver?: { fullName: string } | null;
}

export default function AdminFleetBookingsPage() {
  const [items, setItems] = useState<AdminBookingItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/fleet/bookings${qs}`);
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function handleReview(
    b: AdminBookingItem,
    decision: "APPROVED" | "REJECTED",
  ) {
    let rejectReason = "";
    if (decision === "REJECTED") {
      rejectReason = window.prompt("ระบุเหตุผลที่ไม่อนุมัติ:") || "";
      if (!rejectReason.trim()) return;
    }

    setBusyId(b.id);
    try {
      const res = await fetch(`/api/fleet/bookings/${b.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectReason }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(
          decision === "APPROVED"
            ? `อนุมัติคำขอจอง ${b.bookingCode} (${b.vehicle.licensePlate}) แล้ว`
            : `ไม่อนุมัติคำขอจอง ${b.bookingCode} แล้ว`,
        );
        loadBookings();
      } else {
        setToast(data.error || "ดำเนินการไม่สำเร็จ");
      }
    } finally {
      setBusyId(null);
    }
  }

  const pendingCount = items.filter((b) => b.status === "PENDING").length;

  return (
    <AppShell
      title={`ปฏิทินและอนุมัติจองรถบริษัท (${pendingCount} รออนุมัติ)`}
      subtitle="ตรวจสอบคิวไม่ให้ทับซ้อนและกดอนุมัติคำขอใช้รถบริษัทในโซนของคุณ"
    >
      <div className="space-y-4">
        {toast && (
          <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            { value: "ALL", label: "ทั้งหมด" },
            { value: "PENDING", label: "รออนุมัติ" },
            { value: "APPROVED", label: "อนุมัติแล้ว" },
            { value: "IN_PROGRESS", label: "กำลังใช้งาน" },
            { value: "COMPLETED", label: "คืนรถแล้ว" },
            { value: "REJECTED", label: "ไม่อนุมัติ" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                statusFilter === tab.value
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">รหัส / รถบริษัท</th>
                  <th className="py-3 px-4">ผู้ขอใช้รถ / จุดหมาย</th>
                  <th className="py-3 px-4">ช่วงเวลาที่จอง</th>
                  <th className="py-3 px-4">สถานะ</th>
                  <th className="py-3 px-4 text-right">การอนุมัติ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      กำลังโหลดรายการจอง...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      ไม่พบรายการจองรถ
                    </td>
                  </tr>
                ) : (
                  items.map((b) => {
                    const meta = BOOKING_STATUS_META[b.status];
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">
                            {b.vehicle.licensePlate}{" "}
                            <span className="text-xs font-normal text-slate-500">
                              ({b.vehicle.brandModel})
                            </span>
                          </p>
                          <p className="text-xs font-mono text-slate-400">
                            {b.bookingCode} • {b.zone.name}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-bold text-slate-800">
                            {b.requester.fullName}
                            {b.requester.department
                              ? ` (${b.requester.department})`
                              : ""}
                          </p>
                          <p className="text-slate-600">
                            {b.destination} • {b.purpose}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                            <span>{formatBangkokDateTime(b.startTime)}</span>
                          </div>
                          <p className="text-slate-400 pl-4">
                            ถึง {formatBangkokDateTime(b.endTime)}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {meta && (
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          )}
                          {b.rejectReason && (
                            <p className="text-[11px] text-rose-600 mt-0.5">
                              {b.rejectReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {b.status === "PENDING" ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => handleReview(b, "APPROVED")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                อนุมัติ
                              </button>
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => handleReview(b, "REJECTED")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                ไม่อนุมัติ
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {b.approver ? `โดย ${b.approver.fullName}` : "-"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
