"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Download,
  FileWarning,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  PhotoCaptureModal,
  type CapturedPhotoResult,
} from "@/components/PhotoCaptureModal";
import {
  SEC_INCIDENT_CATEGORY_LABELS,
  SEC_INCIDENT_CATEGORY_OPTIONS,
  SEC_INCIDENT_SEVERITY_META,
  SEC_INCIDENT_STATUS_META,
} from "@/lib/guard-control";
import { formatBangkokDateTime } from "@/lib/log-id";

interface IncidentRow {
  id: string;
  incidentCode: string;
  category: string;
  severity: string;
  status: string;
  title: string;
  description: string;
  location: string;
  occurredAt: string;
  resolvedNote?: string | null;
  resolvedAt?: string | null;
  reporter: { id: string; fullName: string; role: string };
  photos: Array<{ id: string; caption?: string | null }>;
}

export default function SecurityIncidentsPage() {
  const [items, setItems] = useState<IncidentRow[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    openCount: 0,
    openUrgentCount: 0,
  });
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState("DAILY_LOG");
  const [severity, setSeverity] = useState("INFO");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<CapturedPhotoResult[]>([]);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Resolve note per card
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categoryFilter) params.set("category", categoryFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/guard/incidents?${params.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
        if (d.summary) setSummary(d.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/guard/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          severity,
          title,
          location,
          description,
          photos: photos.map((p) => ({ dataUrl: p.dataUrl })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "บันทึกเหตุการณ์ไม่สำเร็จ");
        return;
      }
      setToast(`บันทึกเหตุการณ์ ${data.item.incidentCode} เรียบร้อยแล้ว`);
      setShowForm(false);
      setTitle("");
      setLocation("");
      setDescription("");
      setPhotos([]);
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(
    id: string,
    status: "INVESTIGATING" | "RESOLVED" | "CLOSED",
  ) {
    const res = await fetch(`/api/guard/incidents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        resolvedNote: resolveNotes[id]?.trim() || undefined,
      }),
    });
    if (res.ok) {
      setToast("อัปเดตสถานะเหตุการณ์เรียบร้อยแล้ว");
      await loadAll();
    }
  }

  return (
    <AppShell
      title="สมุดบันทึกเหตุการณ์รักษาความปลอดภัย (Security Logbook)"
      subtitle="บันทึกรายงานประจำวัน/ส่งมอบเวร เหตุด่วน ทรัพย์สินสูญหาย อุปกรณ์ชำรุด แยกจากระบบรถบริษัท Fleet"
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              window.location.href = "/api/guard/incidents?format=csv";
            }}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-600" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            บันทึกเหตุการณ์ใหม่
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {toast && (
          <div
            role="status"
            className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="ปิดแจ้งเตือน"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-semibold">บันทึกทั้งหมด</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {summary.total}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200 p-4">
            <p className="text-xs text-amber-800 font-semibold">เคสที่กำลังติดตาม</p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1">
              {summary.openCount}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-rose-200 p-4">
            <p className="text-xs text-rose-800 font-semibold">เหตุด่วน/วิกฤตค้างอยู่</p>
            <p className="text-2xl font-extrabold text-rose-700 mt-1">
              {summary.openUrgentCount}
            </p>
          </div>
        </div>

        {/* Create Form */}
        {showForm && (
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-amber-600" />
                บันทึกรายงานเหตุการณ์ประจำวัน / เหตุด่วน
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inc-cat"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  หมวดหมู่เหตุการณ์ *
                </label>
                <select
                  id="inc-cat"
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategory(next);
                    if (next === "DAILY_LOG") setSeverity("INFO");
                    else if (
                      next === "SECURITY_BREACH" ||
                      next === "SAFETY_HAZARD" ||
                      next === "MEDICAL_ACCIDENT"
                    ) {
                      setSeverity("HIGH");
                    } else {
                      setSeverity("MEDIUM");
                    }
                  }}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  {SEC_INCIDENT_CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="inc-sev"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ระดับความรุนแรง *
                </label>
                <select
                  id="inc-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  {Object.entries(SEC_INCIDENT_SEVERITY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inc-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  หัวข้อเหตุการณ์ *
                </label>
                <input
                  id="inc-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น พบไฟส่องสว่างทางเดินดับ / บันทึกส่งมอบกะเช้า"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label
                  htmlFor="inc-loc"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  สถานที่ / อาคาร / โซน *
                </label>
                <input
                  id="inc-loc"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น ป้อมประตู 1, อาคาร A ชั้น 2, คลังสินค้า"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="inc-desc"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                รายละเอียดเหตุการณ์และการดำเนินการเบื้องต้น *
              </label>
              <textarea
                id="inc-desc"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
              />
            </div>

            {/* Multi-photo attachment strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  ภาพถ่ายประกอบ ({photos.length}/6 ภาพ)
                </p>
                {photos.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setPhotoModalOpen(true)}
                    className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    เพิ่มภาพถ่าย
                  </button>
                )}
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {photos.map((p, idx) => (
                    <div key={idx} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.dataUrl}
                        alt={`ภาพประกอบ ${idx + 1}`}
                        className="w-full h-20 object-cover rounded-lg border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="ลบภาพ"
                        className="absolute top-1 right-1 p-1 rounded-md bg-rose-600 text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
              >
                {submitting ? "กำลังบันทึก..." : "บันทึกเหตุการณ์"}
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="กรองตามหมวดหมู่"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="">ทุกหมวดหมู่</option>
            {SEC_INCIDENT_CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            aria-label="กรองตามสถานะ"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
          >
            <option value="">ทุกสถานะ</option>
            {Object.entries(SEC_INCIDENT_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="ml-auto p-2 rounded-xl border border-slate-200 text-slate-600 cursor-pointer"
            title="รีเฟรช"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Incident Cards */}
        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ยังไม่มีบันทึกเหตุการณ์รักษาความปลอดภัย
            </div>
          ) : (
            items.map((inc) => {
              const sev = SEC_INCIDENT_SEVERITY_META[inc.severity];
              const st = SEC_INCIDENT_STATUS_META[inc.status];
              return (
                <article
                  key={inc.id}
                  className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-3 shadow-xs ${
                    inc.severity === "CRITICAL" || inc.severity === "HIGH"
                      ? "border-rose-300"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          {inc.incidentCode}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {SEC_INCIDENT_CATEGORY_LABELS[inc.category] || inc.category}
                        </span>
                        {sev && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${sev.badgeClass}`}
                          >
                            {sev.label}
                          </span>
                        )}
                        {st && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">
                        {inc.title}
                      </h3>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                      <p>{formatBangkokDateTime(inc.occurredAt)}</p>
                      <p>ผู้บันทึก: {inc.reporter.fullName}</p>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 whitespace-pre-line">
                    {inc.description}
                  </p>
                  <p className="text-xs text-slate-500">
                    สถานที่: <strong className="text-slate-800">{inc.location}</strong>
                  </p>

                  {inc.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {inc.photos.map((p) => (
                        <a
                          key={p.id}
                          href={`/api/guard/photos?kind=incident-photo&id=${p.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/guard/photos?kind=incident-photo&id=${p.id}`}
                            alt={p.caption || "ภาพเหตุการณ์"}
                            className="w-24 h-24 object-cover rounded-xl border border-slate-200 hover:opacity-90"
                          />
                        </a>
                      ))}
                    </div>
                  )}

                  {inc.resolvedNote && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900">
                      <strong>ผลการดำเนินการ:</strong> {inc.resolvedNote}
                    </div>
                  )}

                  {inc.status !== "CLOSED" && (
                    <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={resolveNotes[inc.id] || ""}
                        onChange={(e) =>
                          setResolveNotes((prev) => ({
                            ...prev,
                            [inc.id]: e.target.value,
                          }))
                        }
                        placeholder="บันทึกผลการแก้ไข / ปิดเคส..."
                        className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-xs outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        {inc.status === "OPEN" && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateStatus(inc.id, "INVESTIGATING")
                            }
                            className="h-10 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                          >
                            รับเรื่องตรวจสอบ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleUpdateStatus(inc.id, "RESOLVED")}
                          className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          แก้ไขแล้ว
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateStatus(inc.id, "CLOSED")}
                          className="h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                        >
                          ปิดเคส
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      <PhotoCaptureModal
        open={photoModalOpen}
        kind="VEHICLE_PHOTO"
        onClose={() => setPhotoModalOpen(false)}
        onConfirm={(res) => setPhotos((prev) => [...prev, res].slice(0, 6))}
      />
    </AppShell>
  );
}
