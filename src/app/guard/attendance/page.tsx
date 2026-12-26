"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
import { QrScannerInput } from "@/components/QrScannerInput";
import {
  PhotoCaptureModal,
  type CapturedPhotoResult,
} from "@/components/PhotoCaptureModal";
import { ATTENDANCE_STATUS_META } from "@/lib/guard-control";
import { formatBangkokDateTime, formatDurationThai } from "@/lib/log-id";

interface ShiftOption {
  id: string;
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
  graceLateMin: number;
}

interface PostOption {
  id: string;
  code: string;
  name: string;
  location?: string | null;
}

interface AttendanceRecord {
  id: string;
  postName: string;
  postQrCode?: string | null;
  checkInAt: string;
  checkOutAt?: string | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  handoverNote?: string | null;
  isLate: boolean;
  lateMinutes: number;
  status: string;
  guard?: { id: string; fullName: string; username: string };
  shiftTemplate?: { name: string } | null;
}

export default function GuardAttendancePage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [activeShift, setActiveShift] = useState<AttendanceRecord | null>(null);
  const [items, setItems] = useState<AttendanceRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftOption[]>([]);
  const [posts, setPosts] = useState<PostOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Clock-in state
  const [shiftTemplateId, setShiftTemplateId] = useState("");
  const [postQrCode, setPostQrCode] = useState("");
  const [selfie, setSelfie] = useState<CapturedPhotoResult | null>(null);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Clock-out state
  const [handoverNote, setHandoverNote] = useState("");
  const [outSelfie, setOutSelfie] = useState<CapturedPhotoResult | null>(null);
  const [outPhotoModalOpen, setOutPhotoModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/guard/attendance");
      if (res.ok) {
        const d = await res.json();
        setActiveShift(d.activeShift || null);
        setItems(d.items || []);
        setShifts(d.shifts || []);
        setPosts(d.posts || []);
        if (!shiftTemplateId && d.shifts?.[0]?.id) {
          setShiftTemplateId(d.shifts[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [shiftTemplateId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function captureGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("อุปกรณ์ไม่รองรับ GPS (ยังสามารถลงเวลาได้ตามปกติ)");
      return;
    }
    setGpsStatus("กำลังอ่านพิกัด GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus(
          `บันทึกพิกัดแล้ว (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)})`,
        );
      },
      () => {
        setGpsStatus("ไม่สามารถอ่าน GPS ได้ในขณะนี้ (ระบบอนุญาตให้ลงเวลาต่อได้)");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function handleClockIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!postQrCode.trim()) {
      setError("กรุณาสแกน QR ประจำป้อมหรือเลือกจุดปฏิบัติงาน");
      return;
    }
    if (!selfie) {
      setError("กรุณาถ่ายภาพ Selfie ยืนยันการเข้ากะ");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/guard/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shiftTemplateId: shiftTemplateId || null,
          postQrCode: postQrCode.trim(),
          selfieDataUrl: selfie.dataUrl,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ลงเวลาเข้ากะไม่สำเร็จ");
        return;
      }
      setToast(
        `ลงเวลาเข้ากะที่ ${data.item.postName} เรียบร้อยแล้ว${data.item.isLate ? ` (สาย ${data.item.lateMinutes} นาที)` : ""}`,
      );
      setSelfie(null);
      setPostQrCode("");
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClockOut(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShift) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/guard/attendance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId: activeShift.id,
          selfieDataUrl: outSelfie?.dataUrl ?? null,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          handoverNote: handoverNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ลงเวลาออกกะไม่สำเร็จ");
        return;
      }
      setToast("ลงเวลาออกกะและบันทึกส่งมอบเวรเรียบร้อยแล้ว");
      setHandoverNote("");
      setOutSelfie(null);
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  const canExport =
    user?.role === "ADMIN" || user?.role === "SECURITY_SUPERVISOR";

  return (
    <AppShell
      title="ลงเวลาเข้า–ออกกะ รปภ. (Guard Attendance)"
      subtitle="สแกน QR ประจำป้อม + Selfie + พิกัด GPS + ตารางกะเช้า/กะดึก และบันทึกส่งมอบเวร"
      onUserLoaded={(u) => setUser(u)}
      headerAction={
        <div className="flex items-center gap-2">
          {canExport && (
            <a
              href="/api/guard/attendance?format=csv"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
            >
              <Download className="w-4 h-4 text-sky-600" />
              ส่งออก CSV
            </a>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            title="รีเฟรช"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      }
    >
      <div className="space-y-5">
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
              aria-label="ปิดการแจ้งเตือน"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {/* Active Shift OR Clock-In Form */}
        {activeShift ? (
          <form
            onSubmit={handleClockOut}
            className="bg-white rounded-2xl border-2 border-emerald-400 shadow-sm p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-emerald-700 uppercase">
                    กำลังปฏิบัติหน้าที่ (On Duty)
                  </p>
                  <h2 className="text-base font-bold text-slate-900">
                    {activeShift.postName}
                    {activeShift.shiftTemplate
                      ? ` • ${activeShift.shiftTemplate.name}`
                      : ""}
                  </h2>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                <Clock className="w-3.5 h-3.5" />
                เข้ากะเวลา {formatBangkokDateTime(activeShift.checkInAt)}
              </span>
            </div>

            <div>
              <label
                htmlFor="handover-note"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                บันทึกการส่งมอบเวรให้ผลัดถัดไป (Handover Note)
              </label>
              <textarea
                id="handover-note"
                rows={3}
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder="เช่น ส่งมอบกุญแจ วิทยุสื่อสาร 2 เครื่อง เหตุการณ์ทั่วไปปกติ รถค้างคืน 1 คัน..."
                className="w-full p-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <p className="text-xs font-bold text-slate-700 mb-1.5">
                  ภาพ Selfie ตอนออกกะ (ไม่บังคับ)
                </p>
                {outSelfie ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={outSelfie.dataUrl}
                    alt="ภาพออกกะ"
                    className="w-full h-28 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setOutPhotoModalOpen(true)}
                    className="w-full min-h-[44px] rounded-xl border-2 border-dashed border-slate-300 bg-white text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    ถ่ายภาพ Selfie ออกกะ
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={captureGps}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-sky-600" />
                  อ่านพิกัด GPS ตอนออกกะ
                </button>
                {gpsStatus && (
                  <p className="text-[11px] text-slate-500 text-center">
                    {gpsStatus}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-5 h-5 text-amber-400" />
              {submitting ? "กำลังบันทึกออกกะ..." : "ลงเวลาออกกะ & ส่งมอบเวร"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleClockIn}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <LogIn className="w-5 h-5 text-emerald-600" />
              ลงเวลาเข้าปฏิบัติหน้าที่ (Clock-In)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="shift-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ตารางกะงาน (Shift)
                </label>
                <select
                  id="shift-select"
                  value={shiftTemplateId}
                  onChange={(e) => setShiftTemplateId(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (สายได้ {s.graceLateMin} นาที)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="post-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ป้อมประจำจุด (หรือสแกน QR ป้อมด้านล่าง) *
                </label>
                <select
                  id="post-select"
                  value={postQrCode}
                  onChange={(e) => setPostQrCode(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  <option value="">-- เลือกหรือสแกน QR ป้อม --</option>
                  {posts.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-700">
                สแกน QR Code ประจำป้อม (แนะนำเพื่อยืนยันตัวตน ณ จุดปฏิบัติงาน)
              </p>
              <QrScannerInput
                onScan={(code) => {
                  setPostQrCode(code);
                  setToast(`อ่าน QR ป้อมสำเร็จ: ${code}`);
                }}
                placeholder="สแกน QR ประจำป้อม เช่น VAL-POST:POST-GATE-1:..."
                buttonLabel="ใช้รหัสป้อมนี้"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <p className="text-xs font-bold text-slate-700 mb-1.5">
                  ภาพถ่าย Selfie ยืนยันตัวตน *
                </p>
                {selfie ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selfie.dataUrl}
                    alt="ภาพ Selfie เข้ากะ"
                    className="w-full h-32 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhotoModalOpen(true)}
                    className="w-full min-h-[56px] rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-600 bg-white text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-5 h-5 text-emerald-600" />
                    ถ่ายภาพ Selfie เข้ากะ
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={captureGps}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-sky-600" />
                  แนบพิกัด GPS ปัจจุบัน (ถ้ามี)
                </button>
                {gpsStatus && (
                  <p className="text-xs text-slate-600 text-center">{gpsStatus}</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" />
              {submitting ? "กำลังบันทึกเวลาเข้ากะ..." : "ยืนยันลงเวลาเข้ากะทันที"}
            </button>
          </form>
        )}

        {/* Attendance History Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-900">
              ประวัติการลงเวลาเข้า–ออกกะ ({items.length} รายการล่าสุด)
            </h2>
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-label="ตารางประวัติลงเวลา รปภ."
            className="overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4">เจ้าหน้าที่ / ภาพ</th>
                  <th className="py-3 px-4">ป้อม / กะงาน</th>
                  <th className="py-3 px-4">เข้ากะ – ออกกะ</th>
                  <th className="py-3 px-4">สถานะ</th>
                  <th className="py-3 px-4">บันทึกส่งมอบเวร</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      ยังไม่มีประวัติลงเวลาเข้า–ออกกะ
                    </td>
                  </tr>
                ) : (
                  items.map((a) => {
                    const meta = ATTENDANCE_STATUS_META[a.status] || {
                      label: a.status,
                      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    const durMin = a.checkOutAt
                      ? Math.max(
                          0,
                          Math.round(
                            (new Date(a.checkOutAt).getTime() -
                              new Date(a.checkInAt).getTime()) /
                              60000,
                          ),
                        )
                      : null;
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/guard/photos?kind=attendance-in&id=${a.id}`}
                              alt={`Selfie ${a.guard?.fullName || ""}`}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                            />
                            <div>
                              <p className="font-bold text-slate-900">
                                {a.guard?.fullName || "-"}
                              </p>
                              {a.checkInLat && a.checkInLng && (
                                <p className="text-[11px] text-slate-400">
                                  GPS: {a.checkInLat.toFixed(4)}, {a.checkInLng.toFixed(4)}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{a.postName}</p>
                          <p className="text-slate-500">
                            {a.shiftTemplate?.name || "-"}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="text-slate-800">
                            เข้า: {formatBangkokDateTime(a.checkInAt)}
                          </p>
                          <p className="text-slate-500">
                            ออก: {formatBangkokDateTime(a.checkOutAt)}
                            {durMin != null ? ` (${formatDurationThai(durMin)})` : ""}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-bold border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {a.isLate && (
                            <p className="text-amber-700 font-semibold mt-0.5">
                              สาย {a.lateMinutes} นาที
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-xs">
                          {a.handoverNote || "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <PhotoCaptureModal
        open={photoModalOpen}
        kind="VEHICLE_PHOTO"
        onClose={() => setPhotoModalOpen(false)}
        onConfirm={(res) => setSelfie(res)}
      />
      <PhotoCaptureModal
        open={outPhotoModalOpen}
        kind="VEHICLE_PHOTO"
        onClose={() => setOutPhotoModalOpen(false)}
        onConfirm={(res) => setOutSelfie(res)}
      />
    </AppShell>
  );
}
