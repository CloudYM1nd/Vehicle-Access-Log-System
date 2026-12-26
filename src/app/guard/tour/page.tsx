"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  MapPin,
  Play,
  RefreshCw,
  Route,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { QrScannerInput } from "@/components/QrScannerInput";
import {
  PhotoCaptureModal,
  type CapturedPhotoResult,
} from "@/components/PhotoCaptureModal";
import { PATROL_STATUS_META } from "@/lib/guard-control";
import {
  enqueueOfflinePatrolScan,
  listOfflinePatrolScans,
  removeOfflinePatrolScans,
  type QueuedPatrolScan,
} from "@/lib/offline-patrol-queue";
import { formatBangkokDateTime } from "@/lib/log-id";

interface CheckpointSummary {
  id: string;
  code: string;
  name: string;
  zoneLabel?: string | null;
  requirePhoto: boolean;
}

interface PatrolRouteItem {
  id: string;
  name: string;
  description?: string | null;
  intervalMinutes: number;
  maxDurationMinutes: number;
  stops: Array<{ sequenceNo: number; checkpoint: CheckpointSummary }>;
}

interface PatrolSessionItem {
  id: string;
  sessionCode: string;
  routeId: string;
  startedAt: string;
  dueAt: string;
  completedAt?: string | null;
  status: string;
  expectedCount: number;
  scannedCount: number;
  route: PatrolRouteItem;
  guard: { fullName: string };
  scans: Array<{
    id: string;
    checkpointId: string;
    scannedAt: string;
    wasOfflineSync: boolean;
    photoPath?: string | null;
    note?: string | null;
    isAbnormal: boolean;
    checkpoint: { code: string; name: string };
  }>;
}

function createClientUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `scan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function GuardTourPage() {
  const [routes, setRoutes] = useState<PatrolRouteItem[]>([]);
  const [sessions, setSessions] = useState<PatrolSessionItem[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [selectedRouteId, setSelectedRouteId] = useState("");
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [offlineQueue, setOfflineQueue] = useState<QueuedPatrolScan[]>([]);
  const [syncing, setSyncing] = useState(false);

  // Active checkpoint scan state
  const [pendingQr, setPendingQr] = useState("");
  const [scanPhoto, setScanPhoto] = useState<CapturedPhotoResult | null>(null);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [scanNote, setScanNote] = useState("");
  const [isAbnormal, setIsAbnormal] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const refreshOfflineQueue = useCallback(async () => {
    const queued = await listOfflinePatrolScans();
    setOfflineQueue(queued);
    return queued;
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/guard/tour/sessions");
      if (res.ok) {
        const d = await res.json();
        const routeList: PatrolRouteItem[] = d.routes || [];
        const sessList: PatrolSessionItem[] = d.sessions || [];
        setRoutes(routeList);
        setSessions(sessList);
        setOverdueCount(d.summary?.overdueCount || 0);
        if (!selectedRouteId && routeList[0]?.id) {
          setSelectedRouteId(routeList[0].id);
        }
        const currentInProg = sessList.find((s) => s.status === "IN_PROGRESS");
        if (currentInProg && !activeSessionId) {
          setActiveSessionId(currentInProg.id);
        }
      }
    } catch {
      // Offline — keep previously loaded sessions in memory
    } finally {
      setLoading(false);
    }
  }, [selectedRouteId, activeSessionId]);

  const flushOfflineQueue = useCallback(async () => {
    const queued = await listOfflinePatrolScans();
    if (queued.length === 0) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/guard/tour/scans/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scans: queued.map((q) => ({
            clientScanId: q.clientScanId,
            sessionId: q.sessionId,
            checkpointQr: q.checkpointQr,
            scannedAt: q.scannedAt,
            wasOfflineSync: true,
            photoDataUrl: q.photoDataUrl ?? null,
            lat: q.lat ?? null,
            lng: q.lng ?? null,
            note: q.note ?? null,
            isAbnormal: q.isAbnormal,
          })),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const succeededIds = (
        data.results as Array<{ clientScanId: string; status: string }>
      )
        .filter((r) => r.status === "SYNCED" || r.status === "DUPLICATE_OK")
        .map((r) => r.clientScanId);

      if (succeededIds.length > 0) {
        await removeOfflinePatrolScans(succeededIds);
        await refreshOfflineQueue();
        await loadSessions();
        setToast(`ซิงก์ข้อมูลจุดตรวจจาก Offline Queue สำเร็จ ${succeededIds.length} จุด`);
      }
    } catch {
      // Still offline
    } finally {
      setSyncing(false);
    }
  }, [loadSessions, refreshOfflineQueue]);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine);
    }
    void refreshOfflineQueue();
    void loadSessions();

    const handleOnline = () => {
      setIsOnline(true);
      void flushOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [flushOfflineQueue, loadSessions, refreshOfflineQueue]);

  async function handleStartSession() {
    if (!selectedRouteId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/guard/tour/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routeId: selectedRouteId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "ไม่สามารถเริ่มรอบเดินตรวจได้");
        return;
      }
      setActiveSessionId(data.item.id);
      setToast(`เริ่มรอบเดินตรวจ ${data.item.sessionCode} แล้ว — กรุณาสแกนจุดตรวจให้ครบก่อนกำหนด`);
      await loadSessions();
    } finally {
      setSubmitting(false);
    }
  }

  function grabGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }),
      () => {},
      { enableHighAccuracy: true, timeout: 6000 },
    );
  }

  async function submitCheckpointScan(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSessionId || !pendingQr.trim()) return;

    const scanRecord: QueuedPatrolScan = {
      clientScanId: createClientUuid(),
      sessionId: activeSessionId,
      checkpointQr: pendingQr.trim(),
      scannedAt: new Date().toISOString(),
      photoDataUrl: scanPhoto?.dataUrl ?? null,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      note: scanNote.trim() || null,
      isAbnormal,
    };

    setSubmitting(true);
    try {
      if (!navigator.onLine) {
        await enqueueOfflinePatrolScan(scanRecord);
        await refreshOfflineQueue();
        setToast(
          "ไม่มีสัญญาณอินเทอร์เน็ต — บันทึกจุดตรวจลง Offline Queue แล้ว ระบบจะซิงก์อัตโนมัติเมื่อกลับมามีสัญญาณ",
        );
        setPendingQr("");
        setScanPhoto(null);
        setScanNote("");
        setIsAbnormal(false);
        return;
      }

      const res = await fetch("/api/guard/tour/scans/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scans: [{ ...scanRecord, wasOfflineSync: false }],
        }),
      });
      const data = await res.json();
      const firstResult = data.results?.[0];
      if (!res.ok || firstResult?.status === "ERROR") {
        setToast(firstResult?.error || data.error || "บันทึกจุดตรวจไม่สำเร็จ");
        return;
      }
      setToast(
        `บันทึกจุดตรวจ "${firstResult.checkpointName || pendingQr}" สำเร็จ${
          firstResult.sessionStatus === "COMPLETED"
            ? " — ตรวจครบทุกจุดในรอบนี้แล้ว!"
            : ""
        }`,
      );
      setPendingQr("");
      setScanPhoto(null);
      setScanNote("");
      setIsAbnormal(false);
      await loadSessions();
    } catch {
      // Network failure -> automatically save to IndexedDB Offline Queue
      await enqueueOfflinePatrolScan(scanRecord);
      await refreshOfflineQueue();
      setToast(
        "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — เก็บข้อมูลจุดตรวจไว้ในเครื่อง (Offline Queue) เรียบร้อยแล้ว",
      );
      setPendingQr("");
      setScanPhoto(null);
      setScanNote("");
      setIsAbnormal(false);
    } finally {
      setSubmitting(false);
    }
  }

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ||
    sessions.find((s) => s.status === "IN_PROGRESS") ||
    null;

  return (
    <AppShell
      title="ระบบเดินตรวจตรา (Guard Tour & Offline Sync)"
      subtitle="สแกน QR จุดตรวจ + ถ่ายภาพยืนยัน • รองรับจุดอับสัญญาณด้วย Offline Queue อัตโนมัติ"
      headerAction={
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
              isOnline
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-amber-100 text-amber-900 border-amber-300"
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? "ออนไลน์" : "ออฟไลน์"}
          </span>
          <button
            type="button"
            onClick={() => void loadSessions()}
            className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 cursor-pointer"
            title="รีเฟรช"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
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
            <span>{toast}</span>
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

        {/* Offline Queue Pending Banner */}
        {offlineQueue.length > 0 && (
          <div
            role="status"
            className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-amber-900">
              <CloudOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <p className="font-bold">
                  มีข้อมูลจุดตรวจค้างรอซิงก์ในเครื่อง {offlineQueue.length} รายการ (Offline Queue)
                </p>
                <p className="text-amber-800 text-xs mt-0.5">
                  เมื่อกลับเข้าสู่พื้นที่ที่มีสัญญาณ ระบบจะซิงก์ให้อัตโนมัติ หรือกดปุ่มซิงก์ทันที
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncing || !isOnline}
              onClick={() => void flushOfflineQueue()}
              className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <CloudUpload className="w-4 h-4" />
              {syncing ? "กำลังซิงก์..." : "ซิงก์ขึ้นเซิร์ฟเวอร์ทันที"}
            </button>
          </div>
        )}

        {/* Overdue Alert Banner */}
        {overdueCount > 0 && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 flex items-center gap-2.5 text-rose-900 text-xs sm:text-sm font-semibold"
          >
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              พบรอบเดินตรวจที่เลยกำหนดเวลาหรือตรวจไม่ครบ {overdueCount} รอบ (กรุณาตรวจสอบรายการด้านล่าง)
            </span>
          </div>
        )}

        {/* Start New Patrol Route Card */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex-1">
            <label
              htmlFor="route-select"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              เลือกสายตรวจเพื่อเริ่มรอบเดินตรวจใหม่
            </label>
            <select
              id="route-select"
              value={selectedRouteId}
              onChange={(e) => setSelectedRouteId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm outline-none"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.stops.length} จุดตรวจ • กำหนดจบใน {r.maxDurationMinutes} นาที)
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={submitting || !selectedRouteId}
            onClick={() => void handleStartSession()}
            className="min-h-[48px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Play className="w-4 h-4" />
            เริ่มรอบเดินตรวจใหม่
          </button>
        </section>

        {/* Active Patrol Session + Checkpoint Scanner */}
        {activeSession && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Scan Form */}
            <form
              onSubmit={submitCheckpointScan}
              className="lg:col-span-6 bg-white rounded-2xl border-2 border-sky-300 shadow-xs p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-bold text-sky-700">
                    {activeSession.sessionCode}
                  </p>
                  <h2 className="text-base font-bold text-slate-900">
                    {activeSession.route.name}
                  </h2>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-900">
                  {activeSession.scannedCount}/{activeSession.expectedCount} จุด
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  1. สแกน QR Code ที่จุดตรวจ (กล้อง / USB)
                </p>
                <QrScannerInput
                  onScan={(code) => {
                    setPendingQr(code);
                    grabGps();
                  }}
                  placeholder="สแกน QR จุดตรวจ (VAL-CP:...) หรือพิมพ์รหัส CP-01..."
                  buttonLabel="ใช้จุดนี้"
                />
                {pendingQr && (
                  <p className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                    ✓ รหัสที่สแกน: {pendingQr}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  2. ถ่ายภาพยืนยันสภาพพื้นที่หน้างาน *
                </p>
                {scanPhoto ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={scanPhoto.dataUrl}
                      alt="ภาพยืนยันจุดตรวจ"
                      className="w-full h-40 object-cover rounded-xl border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setScanPhoto(null)}
                      className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-semibold cursor-pointer"
                    >
                      ถ่ายใหม่
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhotoModalOpen(true)}
                    className="w-full min-h-[60px] rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-500 bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-5 h-5 text-sky-600" />
                    เปิดกล้องถ่ายภาพยืนยันจุดตรวจ
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={scanNote}
                  onChange={(e) => setScanNote(e.target.value)}
                  placeholder="หมายเหตุจุดตรวจ (เช่น ประตูล็อกปกติ / ไฟดับ 1 ดวง)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAbnormal}
                      onChange={(e) => setIsAbnormal(e.target.checked)}
                      className="w-4 h-4 accent-rose-600"
                    />
                    พบความผิดปกติ ณ จุดตรวจนี้
                  </label>
                  <button
                    type="button"
                    onClick={grabGps}
                    className="text-xs text-sky-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {coords ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : "ดึง GPS"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !pendingQr.trim()}
                className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-base cursor-pointer"
              >
                {submitting ? "กำลังบันทึกจุดตรวจ..." : "ยืนยันบันทึกจุดตรวจนี้"}
              </button>
            </form>

            {/* Route Checklist Progress */}
            <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Route className="w-4 h-4 text-sky-600" />
                  รายการจุดตรวจในรอบนี้
                </h2>
                <span className="text-xs text-slate-500">
                  กำหนดเสร็จก่อน {formatBangkokDateTime(activeSession.dueAt)}
                </span>
              </div>

              <ol className="space-y-2">
                {activeSession.route.stops.map((stop) => {
                  const syncedScan = activeSession.scans.find(
                    (s) => s.checkpointId === stop.checkpoint.id,
                  );
                  const queuedScan = offlineQueue.find(
                    (q) =>
                      q.sessionId === activeSession.id &&
                      q.checkpointQr.toUpperCase().includes(stop.checkpoint.code),
                  );
                  return (
                    <li
                      key={stop.checkpoint.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        syncedScan
                          ? "bg-emerald-50/70 border-emerald-200"
                          : queuedScan
                            ? "bg-amber-50 border-amber-200"
                            : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">
                          {stop.sequenceNo}. [{stop.checkpoint.code}]{" "}
                          {stop.checkpoint.name}
                        </p>
                        {stop.checkpoint.zoneLabel && (
                          <p className="text-[11px] text-slate-500">
                            โซน: {stop.checkpoint.zoneLabel}
                          </p>
                        )}
                        {syncedScan && (
                          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                            ✓ ตรวจเมื่อ {formatBangkokDateTime(syncedScan.scannedAt)}
                            {syncedScan.wasOfflineSync ? " (Offline Sync)" : ""}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        {syncedScan ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : queuedScan ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                            รอซิงก์
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setPendingQr(stop.checkpoint.code);
                              grabGps();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            เลือกตรวจ
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        )}

        {/* Recent Patrol Sessions History */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-900">
              ประวัติรอบเดินตรวจล่าสุด ({sessions.length} รอบ)
            </h2>
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-label="ตารางประวัติรอบเดินตรวจ"
            className="overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-4">รหัสรอบ / สายตรวจ</th>
                  <th className="py-3 px-4">ผู้เดินตรวจ</th>
                  <th className="py-3 px-4">ความคืบหน้า</th>
                  <th className="py-3 px-4">เวลาเริ่ม – กำหนดจบ</th>
                  <th className="py-3 px-4">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      ยังไม่มีประวัติรอบเดินตรวจ
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => {
                    const meta = PATROL_STATUS_META[s.status] || {
                      label: s.status,
                      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setActiveSessionId(s.id)}
                        className="hover:bg-slate-50/80 cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <p className="font-mono font-bold text-sky-700">
                            {s.sessionCode}
                          </p>
                          <p className="font-semibold text-slate-900">
                            {s.route.name}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {s.guard.fullName}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {s.scannedCount} / {s.expectedCount} จุด
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                          <p>เริ่ม: {formatBangkokDateTime(s.startedAt)}</p>
                          <p className="text-slate-400">
                            กำหนด: {formatBangkokDateTime(s.dueAt)}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-bold border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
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
        onConfirm={(res) => setScanPhoto(res)}
      />
    </AppShell>
  );
}
