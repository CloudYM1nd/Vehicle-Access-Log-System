"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  KeyRound,
  RotateCcw,
  Camera,
  CheckCircle2,
  X,
  AlertOctagon,
  Eye,
  CalendarClock,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  MultiAnglePhotoCapture,
  type AnglePhotoDraft,
} from "@/components/fleet/MultiAnglePhotoCapture";
import {
  BeforeAfterPhotoModal,
  type ComparisonTripData,
} from "@/components/fleet/BeforeAfterPhotoModal";
import {
  BOOKING_STATUS_META,
  FUEL_LEVEL_OPTIONS,
  TRIP_STATUS_META,
} from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface MyBookingItem {
  id: string;
  bookingCode: string;
  purpose: string;
  destination: string;
  startTime: string;
  endTime: string;
  status: string;
  rejectReason?: string | null;
  vehicle: {
    id: string;
    licensePlate: string;
    province: string;
    brandModel: string;
    status: string;
    currentMileage: number;
  };
}

interface MyTripItem extends ComparisonTripData {
  id: string;
  status: string;
  fuelCost?: number | null;
  tollCost?: number | null;
  otherCost?: number | null;
}

export default function MyTripsPage() {
  const [bookings, setBookings] = useState<MyBookingItem[]>([]);
  const [trips, setTrips] = useState<MyTripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Pickup modal (Pre-Trip 360 photos + start mileage)
  const [pickupBooking, setPickupBooking] = useState<MyBookingItem | null>(null);
  const [startMileage, setStartMileage] = useState(0);
  const [fuelLevelOut, setFuelLevelOut] = useState("3/4");
  const [damageNotesOut, setDamageNotesOut] = useState("");
  const [prePhotos, setPrePhotos] = useState<AnglePhotoDraft[]>([]);

  // Return modal (Post-Trip 360 photos + end mileage + fuel/toll)
  const [returnTrip, setReturnTrip] = useState<MyTripItem | null>(null);
  const [endMileage, setEndMileage] = useState(0);
  const [fuelLevelIn, setFuelLevelIn] = useState("1/2");
  const [fuelCost, setFuelCost] = useState("0");
  const [tollCost, setTollCost] = useState("0");
  const [damageNotesIn, setDamageNotesIn] = useState("");
  const [postPhotos, setPostPhotos] = useState<AnglePhotoDraft[]>([]);

  const [compareTrip, setCompareTrip] = useState<ComparisonTripData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, tRes] = await Promise.all([
        fetch("/api/fleet/bookings?mine=true"),
        fetch("/api/fleet/trips?mine=true"),
      ]);
      if (bRes.ok) {
        const d = await bRes.json();
        setBookings(d.items || []);
      }
      if (tRes.ok) {
        const d = await tRes.json();
        setTrips(d.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openPickupModal(b: MyBookingItem) {
    setPickupBooking(b);
    setStartMileage(b.vehicle.currentMileage);
    setFuelLevelOut("3/4");
    setDamageNotesOut("");
    setPrePhotos([]);
    setModalError(null);
  }

  async function handleConfirmPickup(e: React.FormEvent) {
    e.preventDefault();
    if (!pickupBooking) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/fleet/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: pickupBooking.id,
          vehicleId: pickupBooking.vehicle.id,
          purpose: pickupBooking.purpose,
          destination: pickupBooking.destination,
          startMileage,
          fuelLevelOut,
          damageNotesOut,
          photos: prePhotos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "เบิกรถไม่สำเร็จ");
        return;
      }
      setToast(
        `เบิกรถ ${pickupBooking.vehicle.licensePlate} สำเร็จ (${data.item.tripCode}) — กรุณาขับผ่านป้อม รปภ. เพื่อบันทึกเวลาออก`,
      );
      setPickupBooking(null);
      loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  function openReturnModal(t: MyTripItem) {
    setReturnTrip(t);
    setEndMileage(t.startMileage);
    setFuelLevelIn("1/2");
    setFuelCost("0");
    setTollCost("0");
    setDamageNotesIn("");
    setPostPhotos([]);
    setModalError(null);
  }

  async function handleConfirmReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTrip) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/fleet/trips/${returnTrip.id}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endMileage,
          fuelLevelIn,
          fuelCost: Number(fuelCost) || 0,
          tollCost: Number(tollCost) || 0,
          damageNotesIn,
          photos: postPhotos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "คืนรถไม่สำเร็จ");
        return;
      }
      setToast(
        `คืนรถ ${returnTrip.vehicle.licensePlate} เรียบร้อย (ระยะทางรวม ${data.item.distanceKm?.toLocaleString() ?? 0} กม.)`,
      );
      setReturnTrip(null);
      loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  const approvedBookings = bookings.filter((b) => b.status === "APPROVED");
  const pendingOrOtherBookings = bookings.filter((b) =>
    ["PENDING", "REJECTED"].includes(b.status),
  );
  const activeTrips = trips.filter((t) =>
    ["READY_FOR_GATE", "IN_USE", "RETURNED_TO_GATE"].includes(t.status),
  );
  const pastTrips = trips.filter((t) => t.status === "COMPLETED");

  return (
    <AppShell
      title="เบิก-คืนรถบริษัท & ถ่ายรูปรอบคัน"
      subtitle="ถ่ายรูปรอบคันและกรอกเลขไมล์ตอนรับรถและคืนรถเพื่อผูกชื่อผู้ขับขี่กับรถ"
      headerAction={
        <Link
          href="/fleet/book"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <CalendarClock className="w-4 h-4 text-emerald-400" />
          จองรถเพิ่ม
        </Link>
      }
    >
      <div className="space-y-6">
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

        {/* 1. Active Trips in hand */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            รถที่ฉันกำลังเบิกใช้งานอยู่ ({activeTrips.length})
          </h2>
          {activeTrips.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-400 text-center">
              ยังไม่มีรถที่กำลังใช้งานในขณะนี้
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeTrips.map((t) => {
                const meta = TRIP_STATUS_META[t.status];
                return (
                  <article
                    key={t.id}
                    className="bg-white rounded-2xl border border-sky-300 ring-1 ring-sky-100 p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 text-base">
                          {t.vehicle.licensePlate}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            {t.vehicle.province}
                          </span>
                        </p>
                        <p className="text-xs font-mono text-slate-400">
                          {t.tripCode}
                        </p>
                      </div>
                      {meta && (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                      <p>
                        <strong>จุดหมาย:</strong> {t.destination} ({t.purpose})
                      </p>
                      <p>
                        <strong>ไมล์ขาออก:</strong>{" "}
                        {t.startMileage.toLocaleString()} กม. • น้ำมันออก:{" "}
                        {t.fuelLevelOut}
                      </p>
                      {t.gateOutTime && (
                        <p className="text-slate-500">
                          ออกป้อม: {formatBangkokDateTime(t.gateOutTime)}
                        </p>
                      )}
                      {t.gateInTime && (
                        <p className="text-emerald-700 font-semibold">
                          รปภ. รับเข้าป้อมแล้ว:{" "}
                          {formatBangkokDateTime(t.gateInTime)} (กดคืนรถด้านล่างเพื่อปิดงาน)
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/fleet/incidents?tripId=${t.id}`}
                        className="h-11 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <AlertOctagon className="w-4 h-4" />
                        แจ้งเหตุ
                      </Link>
                      <button
                        type="button"
                        onClick={() => openReturnModal(t)}
                        className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        คืนรถ & ถ่ายรูปรอบคันขาเข้า
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Approved Bookings ready for Pickup */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            คำขอที่อนุมัติแล้ว — พร้อมเบิกรถ ({approvedBookings.length})
          </h2>
          {loading && approvedBookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-400 text-center">
              กำลังโหลด...
            </div>
          ) : approvedBookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-sm text-slate-400 text-center">
              ไม่มีคำขอจองที่อนุมัติรอรับรถ
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {approvedBookings.map((b) => (
                <article
                  key={b.id}
                  className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {b.vehicle.licensePlate} ({b.vehicle.brandModel})
                      </p>
                      <p className="text-xs font-mono text-slate-400">
                        {b.bookingCode}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      อนุมัติแล้ว
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      <strong>ไปที่:</strong> {b.destination} ({b.purpose})
                    </p>
                    <p className="text-slate-500">
                      เวลาจอง: {formatBangkokDateTime(b.startTime)} →{" "}
                      {formatBangkokDateTime(b.endTime)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPickupModal(b)}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-emerald-400" />
                    เบิกรถ & ถ่ายรูปรอบคันขาออก
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 3. Pending / Rejected Bookings */}
        {pendingOrOtherBookings.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-700">
              คำขอรออนุมัติ / ไม่อนุมัติ ({pendingOrOtherBookings.length})
            </h2>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {pendingOrOtherBookings.map((b) => {
                const meta = BOOKING_STATUS_META[b.status];
                return (
                  <div
                    key={b.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <strong>{b.vehicle.licensePlate}</strong> — {b.destination}{" "}
                      ({formatBangkokDateTime(b.startTime)})
                      {b.rejectReason && (
                        <p className="text-rose-600 mt-0.5">
                          เหตุผล: {b.rejectReason}
                        </p>
                      )}
                    </div>
                    {meta && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Past Completed Trips */}
        {pastTrips.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-700">
              ประวัติการใช้รถของฉัน ({pastTrips.length})
            </h2>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {pastTrips.slice(0, 15).map((t) => (
                <div
                  key={t.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {t.vehicle.licensePlate} • {t.destination}
                    </p>
                    <p className="text-slate-500">
                      {t.tripCode} • ระยะทาง{" "}
                      <strong>{t.distanceKm?.toLocaleString() ?? 0} กม.</strong> •{" "}
                      {formatBangkokDateTime(t.staffCheckoutAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareTrip(t)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    เทียบภาพ ({t.photos.length})
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Pickup Pre-Trip Modal */}
      {pickupBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base">
                  เบิกรถ & ตรวจสภาพก่อนออกเดินทาง
                </h2>
                <p className="text-xs text-slate-300">
                  {pickupBooking.vehicle.licensePlate} ({pickupBooking.vehicle.brandModel})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickupBooking(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleConfirmPickup}
              className="p-5 overflow-y-auto space-y-4"
            >
              {modalError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-semibold">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขไมล์ขาออก (กม.) * (ล่าสุด{" "}
                    {pickupBooking.vehicle.currentMileage.toLocaleString()})
                  </label>
                  <input
                    type="number"
                    required
                    min={pickupBooking.vehicle.currentMileage}
                    value={startMileage}
                    onChange={(e) => setStartMileage(Number(e.target.value))}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-bold outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ระดับน้ำมันขาออก
                  </label>
                  <select
                    value={fuelLevelOut}
                    onChange={(e) => setFuelLevelOut(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    {FUEL_LEVEL_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  บันทึกจุดตำหนิ/รอยขีดข่วนเดิมก่อนนำรถออก (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={damageNotesOut}
                  onChange={(e) => setDamageNotesOut(e.target.value)}
                  placeholder="เช่น สภาพปกติ หรือ มีรอยขีดข่วนกันชนหน้าซ้าย"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <MultiAnglePhotoCapture
                photos={prePhotos}
                onChange={setPrePhotos}
                title="ถ่ายรูปรอบคันขาออก + หน้าปัดไมล์ (Before)"
              />

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPickupBooking(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {submitting ? "กำลังบันทึก..." : "ยืนยันเบิกรถ (พร้อมออกป้อม รปภ.)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Post-Trip Modal */}
      {returnTrip && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base">
                  คืนรถ & ถ่ายรูปรอบคันขาเข้า (After)
                </h2>
                <p className="text-xs text-slate-300">
                  {returnTrip.vehicle.licensePlate} • ไมล์ออก{" "}
                  {returnTrip.startMileage.toLocaleString()} กม.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnTrip(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleConfirmReturn}
              className="p-5 overflow-y-auto space-y-4"
            >
              {modalError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-semibold">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขไมล์ขาเข้า (กม.) * (ต้อง ≥{" "}
                    {returnTrip.startMileage.toLocaleString()})
                  </label>
                  <input
                    type="number"
                    required
                    min={returnTrip.startMileage}
                    value={endMileage}
                    onChange={(e) => setEndMileage(Number(e.target.value))}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-bold outline-none focus:border-sky-600"
                  />
                  {endMileage >= returnTrip.startMileage && (
                    <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                      ระยะทางที่วิ่งจริง:{" "}
                      {(endMileage - returnTrip.startMileage).toLocaleString()} กม.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ระดับน้ำมันขาเข้า
                  </label>
                  <select
                    value={fuelLevelIn}
                    onChange={(e) => setFuelLevelIn(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    {FUEL_LEVEL_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ค่าน้ำมันที่เติม (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={fuelCost}
                    onChange={(e) => setFuelCost(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ค่าทางด่วน / ที่จอดรถ (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={tollCost}
                    onChange={(e) => setTollCost(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  บันทึกสภาพรถ / ตำหนิใหม่ขาเข้า (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={damageNotesIn}
                  onChange={(e) => setDamageNotesIn(e.target.value)}
                  placeholder="เช่น ปกติทุกอย่าง หรือ แจ้งอาการผิดปกติ"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <MultiAnglePhotoCapture
                photos={postPhotos}
                onChange={setPostPhotos}
                title="ถ่ายรูปรอบคันขาเข้า + หน้าปัดไมล์ (After)"
              />

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnTrip(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                >
                  {submitting ? "กำลังบันทึกคืนรถ..." : "ยืนยันคืนรถเรียบร้อย"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BeforeAfterPhotoModal
        trip={compareTrip}
        onClose={() => setCompareTrip(null)}
      />
    </AppShell>
  );
}
