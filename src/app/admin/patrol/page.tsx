"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MapPin,
  Plus,
  Printer,
  Route,
  Clock,
  Shield,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";

interface GuardPostItem {
  id: string;
  code: string;
  name: string;
  location?: string | null;
  isActive: boolean;
}

interface ShiftItem {
  id: string;
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
  graceLateMin: number;
  isActive: boolean;
}

interface CheckpointItem {
  id: string;
  code: string;
  name: string;
  zoneLabel?: string | null;
  requirePhoto: boolean;
  isActive: boolean;
}

interface RouteItem {
  id: string;
  name: string;
  intervalMinutes: number;
  maxDurationMinutes: number;
  isActive: boolean;
  stops: Array<{ sequenceNo: number; checkpoint: { code: string; name: string } }>;
}

export default function AdminPatrolConfigPage() {
  const [posts, setPosts] = useState<GuardPostItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointItem[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Forms
  const [cpCode, setCpCode] = useState("");
  const [cpName, setCpName] = useState("");
  const [cpZone, setCpZone] = useState("");
  const [cpReqPhoto, setCpReqPhoto] = useState(true);

  const [routeName, setRouteName] = useState("");
  const [routeInterval, setRouteInterval] = useState(60);
  const [routeMaxDur, setRouteMaxDur] = useState(45);
  const [selectedCpIds, setSelectedCpIds] = useState<string[]>([]);

  const [postCode, setPostCode] = useState("");
  const [postName, setPostName] = useState("");
  const [postLoc, setPostLoc] = useState("");

  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("08:00");
  const [shiftEnd, setShiftEnd] = useState("17:00");
  const [shiftGrace, setShiftGrace] = useState(15);

  const loadAll = useCallback(async () => {
    const res = await fetch("/api/guard/config");
    if (res.ok) {
      const d = await res.json();
      setPosts(d.posts || []);
      setShifts(d.shifts || []);
      setCheckpoints(d.checkpoints || []);
      setRoutes(d.routes || []);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function postConfig(payload: Record<string, unknown>, successMsg: string) {
    const res = await fetch("/api/guard/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(successMsg);
      await loadAll();
      return true;
    }
    setToast(data.error || "บันทึกไม่สำเร็จ");
    return false;
  }

  async function toggleEntity(
    entity: "POST" | "SHIFT" | "CHECKPOINT" | "ROUTE",
    id: string,
    isActive: boolean,
  ) {
    const res = await fetch("/api/guard/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, id, isActive }),
    });
    if (res.ok) {
      setToast("อัปเดตสถานะเรียบร้อย");
      await loadAll();
    }
  }

  return (
    <AppShell
      title="ตั้งค่าป้อม รปภ., กะงาน, จุดตรวจและสายตรวจ (Guard Control Setup)"
      subtitle="จัดการจุดตรวจ QR Code, กำหนดสายตรวจ/รอบเวลา และพิมพ์สติกเกอร์ QR สำหรับนำไปติดหน้างาน"
      headerAction={
        <Link
          href="/print/checkpoints"
          target="_blank"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold"
        >
          <Printer className="w-4 h-4 text-emerald-400" />
          พิมพ์สติกเกอร์ QR ทั้งหมด
        </Link>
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
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section 1: Patrol Checkpoints */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-600" />
            จุดตรวจตรา (Patrol Checkpoints — {checkpoints.length} จุด)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {checkpoints.map((cp) => (
              <div
                key={cp.id}
                className={`rounded-xl border p-3 flex items-start justify-between gap-2 ${
                  cp.isActive ? "border-slate-200 bg-slate-50/70" : "opacity-60 border-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-sky-700">
                    {cp.code}
                  </p>
                  <p className="font-bold text-sm text-slate-900 truncate">
                    {cp.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {cp.zoneLabel || "ทั่วไป"} •{" "}
                    {cp.requirePhoto ? "บังคับถ่ายภาพ" : "ไม่บังคับภาพ"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleEntity("CHECKPOINT", cp.id, !cp.isActive)}
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  {cp.isActive ? "ปิด" : "เปิด"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await postConfig(
                {
                  entity: "CHECKPOINT",
                  code: cpCode,
                  name: cpName,
                  zoneLabel: cpZone || null,
                  requirePhoto: cpReqPhoto,
                },
                `เพิ่มจุดตรวจ ${cpCode.toUpperCase()} เรียบร้อย`,
              );
              if (ok) {
                setCpCode("");
                setCpName("");
                setCpZone("");
              }
            }}
            className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                รหัสจุดตรวจ *
              </label>
              <input
                type="text"
                required
                value={cpCode}
                onChange={(e) => setCpCode(e.target.value)}
                placeholder="CP-06"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ชื่อจุดตรวจ *
              </label>
              <input
                type="text"
                required
                value={cpName}
                onChange={(e) => setCpName(e.target.value)}
                placeholder="เช่น ดาดฟ้าอาคาร A"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                โซน / อาคาร
              </label>
              <input
                type="text"
                value={cpZone}
                onChange={(e) => setCpZone(e.target.value)}
                placeholder="อาคาร A"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cpReqPhoto}
                  onChange={(e) => setCpReqPhoto(e.target.checked)}
                />
                บังคับถ่ายภาพ
              </label>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มจุดตรวจ
              </button>
            </div>
          </form>
        </section>

        {/* Section 2: Patrol Routes */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Route className="w-4 h-4 text-emerald-600" />
            สายตรวจและกำหนดเวลา (Patrol Routes)
          </h2>

          <div className="space-y-2.5">
            {routes.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70"
              >
                <div>
                  <p className="font-bold text-sm text-slate-900">{r.name}</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ตรวจทุก {r.intervalMinutes} นาที • กำหนดจบใน {r.maxDurationMinutes} นาที •{" "}
                    {r.stops.map((s) => s.checkpoint.code).join(" → ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleEntity("ROUTE", r.id, !r.isActive)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer self-start"
                >
                  {r.isActive ? "ปิดสายตรวจ" : "เปิดสายตรวจ"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (selectedCpIds.length === 0) {
                setToast("กรุณาเลือกจุดตรวจอย่างน้อย 1 จุด");
                return;
              }
              const ok = await postConfig(
                {
                  entity: "ROUTE",
                  name: routeName,
                  intervalMinutes: routeInterval,
                  maxDurationMinutes: routeMaxDur,
                  checkpointIds: selectedCpIds,
                },
                `สร้างสายตรวจ "${routeName}" เรียบร้อย`,
              );
              if (ok) {
                setRouteName("");
                setSelectedCpIds([]);
              }
            }}
            className="pt-3 border-t border-slate-100 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ชื่อสายตรวจใหม่ *
                </label>
                <input
                  type="text"
                  required
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="เช่น สายตรวจกะดึก รอบโรงงาน"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  รอบตรวจทุก (นาที)
                </label>
                <input
                  type="number"
                  min={10}
                  value={routeInterval}
                  onChange={(e) => setRouteInterval(Number(e.target.value) || 60)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ต้องตรวจจบใน (นาที)
                </label>
                <input
                  type="number"
                  min={5}
                  value={routeMaxDur}
                  onChange={(e) => setRouteMaxDur(Number(e.target.value) || 45)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-600">
                เลือกจุดตรวจในสายนี้ ({selectedCpIds.length} จุด):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {checkpoints
                  .filter((c) => c.isActive)
                  .map((cp) => {
                    const checked = selectedCpIds.includes(cp.id);
                    return (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() =>
                          setSelectedCpIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== cp.id)
                              : [...prev, cp.id],
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          checked
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        {cp.code} — {cp.name}
                      </button>
                    );
                  })}
              </div>
            </div>
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              สร้างสายตรวจใหม่
            </button>
          </form>
        </section>

        {/* Section 3: Guard Posts & Shift Templates */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-600" />
              จุดลงเวลาประจำป้อม (Guard Posts QR)
            </h2>
            <div className="space-y-2">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-purple-700">{p.code}</p>
                    <p className="font-bold text-slate-900">{p.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleEntity("POST", p.id, !p.isActive)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    {p.isActive ? "ปิด" : "เปิด"}
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postConfig(
                  { entity: "POST", code: postCode, name: postName, location: postLoc },
                  "เพิ่มป้อมลงเวลาเรียบร้อย",
                );
                if (ok) {
                  setPostCode("");
                  setPostName("");
                  setPostLoc("");
                }
              }}
              className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <input
                type="text"
                required
                value={postCode}
                onChange={(e) => setPostCode(e.target.value)}
                placeholder="POST-GATE-2"
                className="h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono uppercase"
              />
              <input
                type="text"
                required
                value={postName}
                onChange={(e) => setPostName(e.target.value)}
                placeholder="ชื่อป้อม"
                className="h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                + เพิ่มป้อม
              </button>
            </form>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              ตารางกะงาน รปภ. (Shift Templates)
            </h2>
            <div className="space-y-2">
              {shifts.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{s.name}</p>
                    <p className="text-slate-500">
                      {s.startTimeHHMM} – {s.endTimeHHMM} (สายได้ {s.graceLateMin} นาที)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleEntity("SHIFT", s.id, !s.isActive)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    {s.isActive ? "ปิด" : "เปิด"}
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await postConfig(
                  {
                    entity: "SHIFT",
                    name: shiftName,
                    startTimeHHMM: shiftStart,
                    endTimeHHMM: shiftEnd,
                    graceLateMin: shiftGrace,
                  },
                  "เพิ่มตารางกะงานเรียบร้อย",
                );
                if (ok) setShiftName("");
              }}
              className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              <input
                type="text"
                required
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                placeholder="ชื่อกะ"
                className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs col-span-2"
              />
              <input
                type="text"
                required
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                placeholder="08:00"
                className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                placeholder="17:00"
                className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
              />
              <input
                type="number"
                min={0}
                value={shiftGrace}
                onChange={(e) => setShiftGrace(Number(e.target.value) || 0)}
                placeholder="สายได้(นาที)"
                className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold col-span-3 cursor-pointer"
              >
                + เพิ่มกะงาน
              </button>
            </form>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
