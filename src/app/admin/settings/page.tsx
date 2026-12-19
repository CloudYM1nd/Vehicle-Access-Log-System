"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Save,
  ShieldCheck,
  Trash2,
  ClipboardList,
  CheckCircle2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { formatBangkokDateTime } from "@/lib/log-id";

interface SettingsPayload {
  companyName: string;
  overstayHours: number;
  idPhotoRetentionDays: number;
  vehiclePhotoRetentionDays: number;
  guardCanViewOwnIdPhoto: boolean;
}

interface AuditLogItem {
  id: string;
  actorName: string;
  action: string;
  targetId?: string | null;
  details?: string | null;
  createdAt: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload>({
    companyName: "",
    overstayHours: 4,
    idPhotoRetentionDays: 30,
    vehiclePhotoRetentionDays: 90,
    guardCanViewOwnIdPhoto: false,
  });
  const [storageStats, setStorageStats] = useState({
    activePhotos: 0,
    expiredPendingPhotos: 0,
    deletedPhotos: 0,
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [settingsRes, auditRes] = await Promise.all([
      fetch("/api/admin/settings"),
      fetch("/api/admin/audit-logs"),
    ]);
    if (settingsRes.ok) {
      const s = await settingsRes.json();
      setSettings(s.settings);
      setStorageStats(s.storageStats);
    }
    if (auditRes.ok) {
      const a = await auditRes.json();
      setAuditLogs(a.items || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setToast("บันทึกการตั้งค่าระบบและนโยบาย PDPA เรียบร้อยแล้ว");
        loadAll();
      } else {
        const d = await res.json();
        setToast(d.error || "บันทึกไม่สำเร็จ");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRunPurge() {
    setPurging(true);
    try {
      const res = await fetch("/api/admin/retention/run", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setToast(
          `ล้างไฟล์ภาพหมดอายุเสร็จสิ้น: ตรวจพบ ${data.summary.scanned} รายการ, ลบไฟล์จริง ${data.summary.deletedFiles} ไฟล์`,
        );
        loadAll();
      } else {
        setToast(data.error || "ไม่สามารถล้างไฟล์ได้");
      }
    } finally {
      setPurging(false);
    }
  }

  return (
    <AppShell
      title="ตั้งค่าระบบ, PDPA และ Audit Log"
      subtitle="กำหนดเกณฑ์รถจอดเกินเวลา นโยบายลบภาพอัตโนมัติ และตรวจสอบประวัติการเข้าถึงข้อมูลสำคัญ"
    >
      <div className="space-y-5">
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Settings Form */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              การตั้งค่าทั่วไปและนโยบาย PDPA
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ชื่อบริษัท / สถานที่ (แสดงบนหัวรายงานและเมนู)
              </label>
              <input
                type="text"
                required
                value={settings.companyName}
                onChange={(e) =>
                  setSettings({ ...settings, companyName: e.target.value })
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  แจ้งเตือนจอดเกิน (ชั่วโมง)
                </label>
                <input
                  type="number"
                  min={1}
                  max={72}
                  required
                  value={settings.overstayHours}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      overstayHours: Number(e.target.value),
                    })
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  เก็บภาพบัตรประชาชน (วัน)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={settings.idPhotoRetentionDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      idPhotoRetentionDays: Number(e.target.value),
                    })
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  เก็บภาพรถ/ป้ายทะเบียน (วัน)
                </label>
                <input
                  type="number"
                  min={1}
                  max={730}
                  required
                  value={settings.vehiclePhotoRetentionDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      vehiclePhotoRetentionDays: Number(e.target.value),
                    })
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.guardCanViewOwnIdPhoto}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    guardCanViewOwnIdPhoto: e.target.checked,
                  })
                }
                className="w-4 h-4 mt-0.5 accent-slate-900"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong>อนุญาตให้ รปภ. ดูภาพบัตรที่ตนเองบันทึกได้ภายในกะ (12 ชม.)</strong>
                <br />
                หากไม่เลือก (แนะนำตาม PDPA) เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เปิดดูภาพบัตรได้ และทุกครั้งที่เปิดดูจะถูกบันทึกใน Audit Log
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
            </button>
          </form>

          {/* PDPA Retention Storage Card */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                สถานะไฟล์ภาพ PDPA บน VM
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2.5 rounded-xl bg-slate-50">
                  <span className="text-slate-600">ไฟล์ภาพที่ยังจัดเก็บอยู่</span>
                  <strong className="text-slate-900">
                    {storageStats.activePhotos} ไฟล์
                  </strong>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-amber-50">
                  <span className="text-amber-900">ครบกำหนดรอลบ (Expired)</span>
                  <strong className="text-amber-900">
                    {storageStats.expiredPendingPhotos} ไฟล์
                  </strong>
                </div>
                <div className="flex justify-between p-2.5 rounded-xl bg-emerald-50">
                  <span className="text-emerald-900">ลบตามนโยบายแล้ว</span>
                  <strong className="text-emerald-900">
                    {storageStats.deletedPhotos} ไฟล์
                  </strong>
                </div>
              </div>
            </div>

            <button
              id="run-pdpa-purge-btn"
              type="button"
              disabled={purging}
              onClick={handleRunPurge}
              className="w-full h-11 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {purging
                ? "กำลังล้างไฟล์หมดอายุ..."
                : "ล้างไฟล์ภาพหมดอายุตาม PDPA ทันที"}
            </button>
          </section>
        </div>

        {/* Audit Log Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-sky-600" />
              ประวัติการตรวจสอบ (Audit Log — ล่าสุด 50 รายการ)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4">เวลา</th>
                  <th className="py-2.5 px-4">ผู้ดำเนินการ</th>
                  <th className="py-2.5 px-4">กิจกรรม</th>
                  <th className="py-2.5 px-4">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">
                      {formatBangkokDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {log.actorName}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {log.details || "-"}
                    </td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      ยังไม่มีประวัติ Audit Log
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
