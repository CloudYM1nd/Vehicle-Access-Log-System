"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Wrench,
  AlertOctagon,
  CheckCircle2,
  X,
  Eye,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  MultiAnglePhotoCapture,
  type AnglePhotoDraft,
} from "@/components/fleet/MultiAnglePhotoCapture";
import {
  INCIDENT_SEVERITY_META,
  INCIDENT_STATUS_META,
  MAINTENANCE_TYPE_LABELS,
} from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface MaintenanceRecord {
  id: string;
  maintenanceCode: string;
  type: string;
  vendorName: string;
  description: string;
  mileageAtService: number;
  sentAt: string;
  expectedReturnAt?: string | null;
  completedAt?: string | null;
  cost?: number | null;
  status: string;
  vehicle: {
    id: string;
    licensePlate: string;
    province: string;
    brandModel: string;
    currentMileage: number;
  };
  zone: { name: string };
  photos: Array<{ id: string; angle: string }>;
}

interface AdminIncidentItem {
  id: string;
  incidentCode: string;
  occurredAt: string;
  location: string;
  severity: string;
  description: string;
  otherPartyInfo?: string | null;
  insuranceClaimNo?: string | null;
  canDrive: boolean;
  status: string;
  vehicle: {
    id: string;
    licensePlate: string;
    province: string;
    brandModel: string;
    status: string;
    currentMileage: number;
  };
  zone: { name: string };
  reporter: { fullName: string };
  photos: Array<{ id: string; angle: string }>;
}

export default function AdminMaintenancePage() {
  const [maintenances, setMaintenances] = useState<MaintenanceRecord[]>([]);
  const [incidents, setIncidents] = useState<AdminIncidentItem[]>([]);
  const [tab, setTab] = useState<"MAINTENANCE" | "INCIDENTS">("MAINTENANCE");
  const [toast, setToast] = useState<string | null>(null);

  // Complete Maintenance Modal
  const [completeTarget, setCompleteTarget] = useState<MaintenanceRecord | null>(
    null,
  );
  const [cost, setCost] = useState("0");
  const [mileageAtReturn, setMileageAtReturn] = useState(0);
  const [completeNotes, setCompleteNotes] = useState("");
  const [receiptPhotos, setReceiptPhotos] = useState<AnglePhotoDraft[]>([]);
  const [saving, setSaving] = useState(false);

  // View Incident Photos Modal
  const [photoViewerIds, setPhotoViewerIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    const [mRes, iRes] = await Promise.all([
      fetch("/api/fleet/maintenance"),
      fetch("/api/fleet/incidents"),
    ]);
    if (mRes.ok) {
      const m = await mRes.json();
      setMaintenances(m.items || []);
    }
    if (iRes.ok) {
      const i = await iRes.json();
      setIncidents(i.items || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCompleteMaintenance(e: React.FormEvent) {
    e.preventDefault();
    if (!completeTarget) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/fleet/maintenance/${completeTarget.id}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cost: Number(cost) || 0,
            mileageAtReturn: Number(mileageAtReturn) || completeTarget.vehicle.currentMileage,
            notes: completeNotes,
            photos: receiptPhotos,
          }),
        },
      );
      const data = await res.json();
      if (res.ok) {
        setToast(
          `รับรถ ${completeTarget.vehicle.licensePlate} กลับจากซ่อมเรียบร้อย — ปลดล็อกเป็น "ว่าง (พร้อมใช้)" แล้ว`,
        );
        setCompleteTarget(null);
        setReceiptPhotos([]);
        loadAll();
      } else {
        setToast(data.error || "ไม่สามารถปิดงานซ่อมได้");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSendIncidentToMaintenance(inc: AdminIncidentItem) {
    const vendor = window.prompt(
      `ระบุชื่อศูนย์/อู่ซ่อมสำหรับรถ ${inc.vehicle.licensePlate}:`,
      "อู่ซ่อมในเครือประกันภัย",
    );
    if (!vendor) return;
    const res = await fetch("/api/fleet/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicleId: inc.vehicle.id,
        incidentId: inc.id,
        type: "ACCIDENT_REPAIR",
        vendorName: vendor,
        description: `ซ่อมจากเคสอุบัติเหตุ ${inc.incidentCode}: ${inc.description}`,
        mileageAtService: inc.vehicle.currentMileage,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(
        `เปิดใบส่งซ่อม ${data.item.maintenanceCode} และล็อกรถ ${inc.vehicle.licensePlate} เรียบร้อย`,
      );
      setTab("MAINTENANCE");
      loadAll();
    } else {
      setToast(data.error || "ไม่สามารถเปิดใบซ่อมได้");
    }
  }

  async function handleResolveIncident(inc: AdminIncidentItem) {
    const note = window.prompt("หมายเหตุการปิดเคสอุบัติเหตุ:", "ตรวจสอบเรียบร้อย") || "";
    if (!note.trim()) return;
    const res = await fetch(`/api/fleet/incidents/${inc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED", resolvedNote: note }),
    });
    if (res.ok) {
      setToast(`ปิดเคสอุบัติเหตุ ${inc.incidentCode} เรียบร้อย`);
      loadAll();
    }
  }

  const inProgressMaint = maintenances.filter((m) => m.status === "IN_PROGRESS");
  const openIncidents = incidents.filter((i) => i.status !== "RESOLVED");

  return (
    <AppShell
      title="ส่งซ่อมบำรุง & เคสแจ้งอุบัติเหตุ"
      subtitle="จัดการรถที่อยู่ระหว่างส่งซ่อม (ปลดล็อกเมื่อซ่อมเสร็จ) และตรวจสอบเหตุอุบัติเหตุจากพนักงาน"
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("MAINTENANCE")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 cursor-pointer ${
              tab === "MAINTENANCE"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200"
            }`}
          >
            <Wrench className="w-4 h-4" />
            รายการส่งซ่อม ({inProgressMaint.length} กำลังซ่อม)
          </button>
          <button
            type="button"
            onClick={() => setTab("INCIDENTS")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border inline-flex items-center gap-2 cursor-pointer ${
              tab === "INCIDENTS"
                ? "bg-rose-700 text-white border-rose-700"
                : "bg-white text-slate-600 border-slate-200"
            }`}
          >
            <AlertOctagon className="w-4 h-4" />
            แจ้งอุบัติเหตุ ({openIncidents.length} รอจัดการ)
          </button>
        </div>

        {tab === "MAINTENANCE" ? (
          <div className="space-y-3">
            {maintenances.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-400">
                ยังไม่มีประวัติการส่งซ่อม
              </div>
            ) : (
              maintenances.map((m) => (
                <article
                  key={m.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    m.status === "IN_PROGRESS"
                      ? "border-amber-300 bg-amber-50/20"
                      : "border-slate-200"
                  }`}
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {m.vehicle.licensePlate} ({m.vehicle.brandModel})
                      </span>
                      <span className="font-mono text-slate-400">
                        {m.maintenanceCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          m.status === "IN_PROGRESS"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {m.status === "IN_PROGRESS"
                          ? "กำลังซ่อม (ล็อกรถ)"
                          : "ซ่อมเสร็จแล้ว"}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      <strong>{MAINTENANCE_TYPE_LABELS[m.type] || m.type}</strong>{" "}
                      — {m.description}
                    </p>
                    <p className="text-slate-500">
                      อู่/ศูนย์: <strong>{m.vendorName}</strong> • ส่งซ่อม{" "}
                      {formatBangkokDateTime(m.sentAt)} • โซน {m.zone.name}
                      {m.cost != null && m.status === "COMPLETED" && (
                        <>
                          {" "}
                          • ค่าใช้จ่าย:{" "}
                          <strong className="text-slate-900">
                            {m.cost.toLocaleString()} บาท
                          </strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {m.photos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPhotoViewerIds(m.photos.map((p) => p.id))}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        ดูใบเสร็จ ({m.photos.length})
                      </button>
                    )}
                    {m.status === "IN_PROGRESS" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompleteTarget(m);
                          setCost("0");
                          setMileageAtReturn(m.vehicle.currentMileage);
                          setCompleteNotes("");
                          setReceiptPhotos([]);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        ซ่อมเสร็จ / รับรถกลับ
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {incidents.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-400">
                ยังไม่มีรายงานอุบัติเหตุ
              </div>
            ) : (
              incidents.map((inc) => {
                const sev = INCIDENT_SEVERITY_META[inc.severity];
                const st = INCIDENT_STATUS_META[inc.status];
                return (
                  <article
                    key={inc.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-slate-900 text-sm">
                          {inc.incidentCode} • {inc.vehicle.licensePlate} (
                          {inc.vehicle.brandModel})
                        </strong>
                        {sev && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold border ${sev.badgeClass}`}
                          >
                            {sev.label}
                          </span>
                        )}
                        {st && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold border ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700">{inc.description}</p>
                      <p className="text-slate-500">
                        ผู้แจ้ง: <strong>{inc.reporter.fullName}</strong> • สถานที่:{" "}
                        {inc.location} • {formatBangkokDateTime(inc.occurredAt)}
                        {inc.insuranceClaimNo
                          ? ` • เคลม #${inc.insuranceClaimNo}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {inc.photos.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPhotoViewerIds(inc.photos.map((p) => p.id))
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          ดูรูป ({inc.photos.length})
                        </button>
                      )}
                      {inc.status !== "SENT_TO_MAINTENANCE" &&
                        inc.status !== "RESOLVED" &&
                        inc.vehicle.status !== "MAINTENANCE" && (
                          <button
                            type="button"
                            onClick={() => handleSendIncidentToMaintenance(inc)}
                            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            ส่งรถซ่อม
                          </button>
                        )}
                      {inc.status !== "RESOLVED" && (
                        <button
                          type="button"
                          onClick={() => handleResolveIncident(inc)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          ปิดเคส
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Complete Maintenance Modal */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                รับรถกลับจากซ่อม — {completeTarget.vehicle.licensePlate}
              </h2>
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleCompleteMaintenance}
              className="p-5 overflow-y-auto space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ค่าซ่อมบำรุงรวม (บาท) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขไมล์ตอนรับรถกลับ (กม.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={mileageAtReturn}
                    onChange={(e) => setMileageAtReturn(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  หมายเหตุการรับรถ
                </label>
                <input
                  type="text"
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="เช่น ตรวจสภาพเรียบร้อย เปลี่ยนอะไหล่ครบ"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>

              <MultiAnglePhotoCapture
                photos={receiptPhotos}
                onChange={setReceiptPhotos}
                mode="RECEIPT"
                title="แนบภาพใบเสร็จซ่อม / สภาพรถหลังซ่อม (ไม่บังคับ)"
              />

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteTarget(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
                >
                  {saving
                    ? "กำลังบันทึก..."
                    : "ยืนยันรับรถกลับ (ปลดล็อกพร้อมใช้งาน)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simple Photo Viewer Modal */}
      {photoViewerIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-sm">
                หลักฐานภาพถ่าย ({photoViewerIds.length} รูป)
              </h2>
              <button
                type="button"
                onClick={() => setPhotoViewerIds([])}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {photoViewerIds.map((pid) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={pid}
                  src={`/api/fleet/photos/${pid}`}
                  alt="หลักฐานภาพ"
                  className="w-full h-56 object-cover rounded-xl border border-slate-200 bg-slate-950"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
