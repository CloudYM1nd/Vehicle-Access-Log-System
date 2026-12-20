"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertOctagon, CheckCircle2, X, Camera } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  MultiAnglePhotoCapture,
  type AnglePhotoDraft,
} from "@/components/fleet/MultiAnglePhotoCapture";
import {
  INCIDENT_SEVERITY_META,
  INCIDENT_STATUS_META,
} from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface VehicleSimple {
  id: string;
  licensePlate: string;
  province: string;
  brandModel: string;
  zone: { name: string };
}

interface IncidentItem {
  id: string;
  incidentCode: string;
  occurredAt: string;
  location: string;
  severity: "MINOR" | "MODERATE" | "SEVERE";
  description: string;
  otherPartyInfo?: string | null;
  insuranceClaimNo?: string | null;
  canDrive: boolean;
  status: string;
  vehicle: { licensePlate: string; province: string; brandModel: string };
  photos: Array<{ id: string; angle: string }>;
}

function IncidentsContent() {
  const searchParams = useSearchParams();
  const initialTripId = searchParams.get("tripId") || "";

  const [vehicles, setVehicles] = useState<VehicleSimple[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [location, setLocation] = useState("");
  const [severity, setSeverity] = useState<"MINOR" | "MODERATE" | "SEVERE">(
    "MINOR",
  );
  const [description, setDescription] = useState("");
  const [otherPartyInfo, setOtherPartyInfo] = useState("");
  const [insuranceClaimNo, setInsuranceClaimNo] = useState("");
  const [canDrive, setCanDrive] = useState(true);
  const [photos, setPhotos] = useState<AnglePhotoDraft[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [vRes, iRes] = await Promise.all([
      fetch("/api/fleet/vehicles"),
      fetch("/api/fleet/incidents"),
    ]);
    if (vRes.ok) {
      const v = await vRes.json();
      setVehicles(v.items || []);
    }
    if (iRes.ok) {
      const i = await iRes.json();
      setIncidents(i.items || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/fleet/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId,
          tripId: initialTripId || null,
          location,
          severity,
          description,
          otherPartyInfo,
          insuranceClaimNo,
          canDrive,
          photos,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "บันทึกแจ้งเหตุไม่สำเร็จ");
        return;
      }
      setToast(
        `บันทึกแจ้งอุบัติเหตุสำเร็จ (${data.item.incidentCode}) — แจ้งเตือนไปยัง Admin ประจำโซนแล้ว`,
      );
      setLocation("");
      setDescription("");
      setOtherPartyInfo("");
      setInsuranceClaimNo("");
      setPhotos([]);
      loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="แจ้งอุบัติเหตุ / รถบริษัทมีปัญหา"
      subtitle="รายงานเหตุฉุกเฉิน รอยเฉี่ยวชน หรือรถเสียพร้อมแนบภาพความเสียหายส่งตรงถึง Admin ประจำโซน"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-bold text-rose-800 flex items-center gap-2">
            <AlertOctagon className="w-4 h-4" />
            แบบฟอร์มแจ้งอุบัติเหตุ / แจ้งรถเสีย
          </h2>

          {toast && (
            <div className="rounded-xl bg-emerald-700 text-white px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {toast}
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                เลือกรถบริษัทที่เกิดเหตุ *
              </label>
              <select
                required
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:border-sky-600"
              >
                <option value="">-- เลือกรถบริษัท --</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.licensePlate} ({v.brandModel}) — {v.zone.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ระดับความรุนแรง *
              </label>
              <select
                value={severity}
                onChange={(e) =>
                  setSeverity(e.target.value as "MINOR" | "MODERATE" | "SEVERE")
                }
                className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
              >
                <option value="MINOR">เล็กน้อย (รอยขีดข่วน / เฉี่ยวเล็กน้อย)</option>
                <option value="MODERATE">ปานกลาง (เสียหายบางส่วน)</option>
                <option value="SEVERE">รุนแรง / ขับต่อไม่ได้</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              สถานที่เกิดเหตุ *
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="เช่น ถนนบางนา-ตราด กม.12 ขาเข้า"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              รายละเอียดเหตุการณ์และอาการเสียหาย *
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="อธิบายเหตุการณ์ ตำแหน่งรอยเสียหาย หรืออาการเครื่องยนต์..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ข้อมูลคู่กรณี (ถ้ามี)
              </label>
              <input
                type="text"
                value={otherPartyInfo}
                onChange={(e) => setOtherPartyInfo(e.target.value)}
                placeholder="ทะเบียน/เบอร์โทรคู่กรณี"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                เลขที่ใบเคลมประกัน (ถ้ามี)
              </label>
              <input
                type="text"
                value={insuranceClaimNo}
                onChange={(e) => setInsuranceClaimNo(e.target.value)}
                placeholder="เลขรับแจ้งเคลม"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={canDrive}
              onChange={(e) => setCanDrive(e.target.checked)}
              className="w-4 h-4 accent-slate-900"
            />
            รถยังสามารถขับกลับบริษัทได้อย่างปลอดภัย
          </label>

          <MultiAnglePhotoCapture
            photos={photos}
            onChange={setPhotos}
            mode="INCIDENT"
            title="แนบภาพความเสียหาย / สถานที่เกิดเหตุ"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
          >
            {submitting ? "กำลังส่งรายงาน..." : "ส่งรายงานแจ้งอุบัติเหตุทันที"}
          </button>
        </form>

        <aside className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 h-fit">
          <h2 className="text-sm font-bold text-slate-900">
            ประวัติการแจ้งเหตุของฉัน ({incidents.length})
          </h2>
          {incidents.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              ยังไม่มีรายการแจ้งเหตุ
            </p>
          ) : (
            <div className="space-y-2.5">
              {incidents.map((inc) => {
                const sev = INCIDENT_SEVERITY_META[inc.severity];
                const st = INCIDENT_STATUS_META[inc.status];
                return (
                  <div
                    key={inc.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-slate-900">
                        {inc.incidentCode} • {inc.vehicle.licensePlate}
                      </strong>
                      {st && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700">{inc.description}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {sev && (
                        <span
                          className={`px-2 py-0.5 rounded-full border font-semibold ${sev.badgeClass}`}
                        >
                          {sev.label}
                        </span>
                      )}
                      <span>{inc.location}</span>
                      <span>{formatBangkokDateTime(inc.occurredAt)}</span>
                      {inc.photos.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-sky-700">
                          <Camera className="w-3 h-3" /> {inc.photos.length} รูป
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </AppShell>
  );
}

export default function FleetIncidentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">กำลังโหลด...</div>}>
      <IncidentsContent />
    </Suspense>
  );
}
