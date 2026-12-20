"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Wrench,
  CheckCircle2,
  X,
  ArrowRight,
  MapPin,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  BOOKING_STATUS_META,
  COMPANY_VEHICLE_STATUS_META,
} from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface ZoneOption {
  id: string;
  name: string;
  code: string;
}

interface FleetVehicleOption {
  id: string;
  zoneId: string;
  licensePlate: string;
  province: string;
  brandModel: string;
  color?: string | null;
  status: "AVAILABLE" | "IN_USE" | "MAINTENANCE" | "RETIRED";
  currentMileage: number;
  zone: { id: string; name: string };
}

interface BookingCalendarItem {
  id: string;
  bookingCode: string;
  purpose: string;
  destination: string;
  startTime: string;
  endTime: string;
  status: string;
  vehicle: { licensePlate: string; province: string; brandModel: string };
  requester: { fullName: string };
  zone: { name: string };
}

function defaultLocalDatetime(hoursFromNow: number): string {
  const d = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FleetBookPage() {
  const [zones, setZones] = useState<ZoneOption[]>([]);
  const [selectedZone, setSelectedZone] = useState("ALL");
  const [vehicles, setVehicles] = useState<FleetVehicleOption[]>([]);
  const [bookings, setBookings] = useState<BookingCalendarItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [vehicleId, setVehicleId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [startTime, setStartTime] = useState(() => defaultLocalDatetime(1));
  const [endTime, setEndTime] = useState(() => defaultLocalDatetime(5));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const zParam = selectedZone !== "ALL" ? `?zoneId=${selectedZone}` : "";
      const [zRes, vRes, bRes] = await Promise.all([
        fetch("/api/fleet/zones"),
        fetch(`/api/fleet/vehicles${zParam}`),
        fetch(`/api/fleet/bookings${zParam}`),
      ]);
      if (zRes.ok) {
        const z = await zRes.json();
        setZones(z.items || []);
      }
      if (vRes.ok) {
        const v = await vRes.json();
        setVehicles(v.items || []);
      }
      if (bRes.ok) {
        const b = await bRes.json();
        setBookings(b.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedZone]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/fleet/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId,
          purpose,
          destination,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ส่งคำขอจองไม่สำเร็จ");
        return;
      }
      setToast(
        `ส่งคำขอจองรถสำเร็จ (${data.item.bookingCode}) — รอ Admin ประจำโซนอนุมัติ`,
      );
      setPurpose("");
      setDestination("");
      setNotes("");
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  const upcomingBookings = bookings.filter((b) =>
    ["PENDING", "APPROVED", "IN_PROGRESS"].includes(b.status),
  );

  return (
    <AppShell
      title="จองรถบริษัทล่วงหน้า & ปฏิทินคิวรถ"
      subtitle="เลือกโซนและรถที่ว่าง ส่งคำขอจองเพื่อให้ Admin อนุมัติก่อนเบิกรถ"
      headerAction={
        <Link
          href="/fleet/my-trips"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800"
        >
          <span>เบิก-คืนรถของฉัน</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      }
    >
      <div className="space-y-5">
        {toast && (
          <div className="rounded-xl bg-emerald-700 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-emerald-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Zone Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedZone("ALL")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              selectedZone === "ALL"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            ทุกโซน
          </button>
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setSelectedZone(z.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                selectedZone === z.id
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              {z.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Selectable Vehicles + Booking Form */}
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                1. เลือกรถบริษัทที่ต้องการจอง
              </h2>
              {loading && vehicles.length === 0 ? (
                <p className="text-xs text-slate-400">กำลังโหลดรถบริษัท...</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {vehicles.map((v) => {
                    const locked =
                      v.status === "MAINTENANCE" || v.status === "RETIRED";
                    const selected = vehicleId === v.id;
                    const meta = COMPANY_VEHICLE_STATUS_META[v.status];
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={locked}
                        onClick={() => setVehicleId(v.id)}
                        className={`text-left p-3 rounded-xl border transition ${
                          locked
                            ? "bg-slate-50 border-slate-200 opacity-65 cursor-not-allowed"
                            : selected
                              ? "bg-sky-50 border-sky-600 ring-2 ring-sky-600/20 cursor-pointer"
                              : "bg-white border-slate-200 hover:border-slate-300 cursor-pointer"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              {v.licensePlate}{" "}
                              <span className="text-xs font-normal text-slate-500">
                                {v.province}
                              </span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {v.brandModel}
                              {v.color ? ` (${v.color})` : ""}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {v.zone.name} • ไมล์ {v.currentMileage.toLocaleString()} กม.
                            </p>
                          </div>
                          {meta && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          )}
                        </div>
                        {v.status === "MAINTENANCE" && (
                          <p className="text-[11px] text-amber-800 font-semibold mt-2 flex items-center gap-1">
                            <Wrench className="w-3.5 h-3.5" />
                            ล็อกส่งซ่อม — เบิก/จองไม่ได้จนกว่าจะซ่อมเสร็จ
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4"
            >
              <h2 className="text-sm font-bold text-slate-900">
                2. รายละเอียดการจองรถ
              </h2>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-semibold">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    วัน-เวลาเริ่มใช้รถ *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    วัน-เวลาคืนรถโดยประมาณ *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  จุดหมายปลายทาง *
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="เช่น บริษัทลูกค้า สาขาบางนา / นิคมฯ อมตะ"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  วัตถุประสงค์ / ลักษณะงาน *
                </label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="เช่น พบลูกค้า, ส่งเอกสาร, ตรวจหน้างาน"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  หมายเหตุเพิ่มเติม
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="จำนวนผู้โดยสาร หรือข้อมูลเสริม"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !vehicleId}
                className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <CalendarClock className="w-5 h-5 text-emerald-400" />
                {submitting ? "กำลังส่งคำขอจอง..." : "ส่งคำขอจองรถบริษัท"}
              </button>
            </form>
          </div>

          {/* Right: Upcoming Calendar Schedule */}
          <aside className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              ตารางคิวจองรถที่กำลังจะมาถึง ({upcomingBookings.length})
            </h2>
            {upcomingBookings.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                ยังไม่มีคิวจองรถในช่วงนี้
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[600px] overflow-y-auto">
                {upcomingBookings.map((b) => {
                  const meta = BOOKING_STATUS_META[b.status];
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900">
                          {b.vehicle.licensePlate} ({b.vehicle.brandModel})
                        </strong>
                        {meta && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">
                        ผู้จอง: <strong>{b.requester.fullName}</strong> • {b.destination}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatBangkokDateTime(b.startTime)} →{" "}
                        {formatBangkokDateTime(b.endTime)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
