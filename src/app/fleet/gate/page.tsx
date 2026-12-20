"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DoorOpen,
  LogIn,
  LogOut,
  RefreshCw,
  UserCheck,
  Gauge,
  Camera,
  CheckCircle2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TRIP_STATUS_META } from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface GateTripItem {
  id: string;
  tripCode: string;
  purpose: string;
  destination: string;
  status: "READY_FOR_GATE" | "IN_USE" | "RETURNED_TO_GATE";
  startMileage: number;
  fuelLevelOut: string;
  staffCheckoutAt: string;
  gateOutTime?: string | null;
  gateInTime?: string | null;
  vehicle: {
    licensePlate: string;
    province: string;
    brandModel: string;
    color?: string | null;
  };
  zone: { name: string };
  driver: { fullName: string; department?: string | null };
  guardOut?: { fullName: string } | null;
  guardIn?: { fullName: string } | null;
  photos: Array<{ id: string; stage: string; angle: string }>;
}

export default function FleetGatePage() {
  const [items, setItems] = useState<GateTripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/fleet/trips?gateQueue=true");
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  async function handleGateAction(trip: GateTripItem, action: "gate-out" | "gate-in") {
    setBusyId(trip.id);
    try {
      const res = await fetch(`/api/fleet/trips/${trip.id}/${action}`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setToast(
          action === "gate-out"
            ? `ปล่อยรถบริษัท ${trip.vehicle.licensePlate} ออกป้อมแล้ว (ผู้ขับ: ${trip.driver.fullName})`
            : `รับรถบริษัท ${trip.vehicle.licensePlate} เข้าป้อมเรียบร้อย`,
        );
        loadQueue();
      } else {
        setToast(data.error || "ไม่สามารถบันทึกได้");
      }
    } finally {
      setBusyId(null);
    }
  }

  const waitingOut = items.filter((t) => t.status === "READY_FOR_GATE");
  const outNow = items.filter((t) => t.status === "IN_USE");
  const returnedWaitingStaff = items.filter((t) => t.status === "RETURNED_TO_GATE");

  return (
    <AppShell
      title="รถบริษัทเข้า-ออกป้อม (Guard Gate)"
      subtitle="ตรวจสอบชื่อพนักงานที่เบิกรถผูกไว้ แล้วกดปล่อยรถออกป้อม / รับรถเข้าป้อมได้ทันที"
      headerAction={
        <button
          type="button"
          onClick={loadQueue}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          รีเฟรช
        </button>
      }
    >
      <div className="space-y-6">
        {toast && (
          <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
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

        {/* Section 1: Ready for Gate Out */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <DoorOpen className="w-5 h-5 text-amber-600" />
              รอปล่อยรถออกป้อม ({waitingOut.length} คัน)
            </h2>
            <span className="text-xs text-slate-500">
              พนักงานเบิกรถ + ถ่ายรูปรอบคันแล้ว
            </span>
          </div>

          {waitingOut.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-400">
              ยังไม่มีรถบริษัทที่พนักงานเบิกรอออกป้อมในขณะนี้
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {waitingOut.map((trip) => (
                <article
                  key={trip.id}
                  className="bg-white rounded-2xl border border-amber-300 ring-1 ring-amber-100 p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="thai-plate">
                        <span className="thai-plate-number">
                          {trip.vehicle.licensePlate}
                        </span>
                        <span className="thai-plate-province">
                          {trip.vehicle.province}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          {trip.tripCode} • {trip.zone.name}
                        </p>
                        <p className="font-bold text-sm text-slate-900">
                          {trip.vehicle.brandModel}
                        </p>
                        <p className="text-xs text-emerald-700 font-bold flex items-center gap-1 mt-0.5">
                          <UserCheck className="w-3.5 h-3.5" />
                          ผู้เบิกรถ: {trip.driver.fullName}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                    <p>
                      <strong>จุดหมาย:</strong> {trip.destination} ({trip.purpose})
                    </p>
                    <p className="flex flex-wrap items-center gap-3 text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5" />
                        ไมล์ออก: {trip.startMileage.toLocaleString()} กม.
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5" />
                        รูปรอบคันขาออก: {trip.photos.filter((p) => p.stage === "PRE_TRIP").length} รูป
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === trip.id}
                    onClick={() => handleGateAction(trip, "gate-out")}
                    className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-5 h-5" />
                    {busyId === trip.id
                      ? "กำลังบันทึก..."
                      : "ปล่อยรถบริษัทออกป้อม (Gate Out)"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Currently Out (Waiting for Gate In) */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <LogIn className="w-5 h-5 text-sky-600" />
            รถบริษัทที่กำลังอยู่ข้างนอก — รอรับเข้าป้อม ({outNow.length} คัน)
          </h2>

          {outNow.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-400">
              ขณะนี้ไม่มีรถบริษัทที่ออกไปปฏิบัติงานภายนอก
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {outNow.map((trip) => (
                <article
                  key={trip.id}
                  className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="thai-plate">
                        <span className="thai-plate-number">
                          {trip.vehicle.licensePlate}
                        </span>
                        <span className="thai-plate-province">
                          {trip.vehicle.province}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          {trip.tripCode}
                        </p>
                        <p className="font-bold text-sm text-slate-900">
                          {trip.driver.fullName}
                        </p>
                        <p className="text-xs text-slate-500">
                          ออกป้อม:{" "}
                          {trip.gateOutTime
                            ? formatBangkokDateTime(trip.gateOutTime)
                            : "-"}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      อยู่ข้างนอก
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5">
                    <strong>ไปที่:</strong> {trip.destination} ({trip.purpose})
                  </p>

                  <button
                    type="button"
                    disabled={busyId === trip.id}
                    onClick={() => handleGateAction(trip, "gate-in")}
                    className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-5 h-5 text-emerald-400" />
                    {busyId === trip.id
                      ? "กำลังบันทึก..."
                      : "รับรถบริษัทกลับเข้าป้อม (Gate In)"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Returned to gate, waiting for Staff post-trip close */}
        {returnedWaitingStaff.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-700">
              รับเข้าป้อมแล้ว — รอพนักงานกรอกไมล์ & ถ่ายรูปคืนรถ (
              {returnedWaitingStaff.length} คัน)
            </h2>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {returnedWaitingStaff.map((t) => (
                <div
                  key={t.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <strong className="text-slate-900">
                      {t.vehicle.licensePlate} ({t.vehicle.province})
                    </strong>{" "}
                    — ผู้ขับ: {t.driver.fullName}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">
                      เข้าป้อม {formatBangkokDateTime(t.gateInTime)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold border ${TRIP_STATUS_META[t.status]?.badgeClass}`}
                    >
                      {TRIP_STATUS_META[t.status]?.label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
