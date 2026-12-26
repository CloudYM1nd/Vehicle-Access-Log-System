"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Save,
  ShieldCheck,
  Trash2,
  ClipboardList,
  CheckCircle2,
  X,
  Banknote,
  Stamp,
  Download,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { VEHICLE_TYPE_LABELS } from "@/lib/constants";
import { formatBangkokDateTime } from "@/lib/log-id";

interface SettingsPayload {
  companyName: string;
  overstayHours: number;
  idPhotoRetentionDays: number;
  vehiclePhotoRetentionDays: number;
  guardCanViewOwnIdPhoto: boolean;
  parkingEnabled: boolean;
  parkingPromptPayId: string;
  parkingPromptPayName: string;
  thermalSlipWidth: "58mm" | "80mm";
}

interface ParkingRuleItem {
  id: string;
  vehicleType: string;
  name: string;
  gracePeriodMin: number;
  hourlyRateThb: number;
  roundUpAfterMin: number;
  dailyMaxThb: number | null;
  overnightFeeThb: number;
  isActive: boolean;
}

interface StampPolicyItem {
  id: string;
  code: string;
  label: string;
  freeMinutes: number;
  waiveAllFee: boolean;
  allowedRoles: string;
  isActive: boolean;
}

interface ParkingSummary {
  totalTransactions: number;
  totalNetThb: number;
  totalDiscountThb: number;
  cashThb: number;
  promptPayThb: number;
  waivedCount: number;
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
    parkingEnabled: true,
    parkingPromptPayId: "",
    parkingPromptPayName: "",
    thermalSlipWidth: "80mm",
  });
  const [storageStats, setStorageStats] = useState({
    activePhotos: 0,
    expiredPendingPhotos: 0,
    deletedPhotos: 0,
  });
  const [parkingRules, setParkingRules] = useState<ParkingRuleItem[]>([]);
  const [stampPolicies, setStampPolicies] = useState<StampPolicyItem[]>([]);
  const [parkingSummary, setParkingSummary] = useState<ParkingSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // New Stamp Policy state
  const [newPolicyCode, setNewPolicyCode] = useState("");
  const [newPolicyLabel, setNewPolicyLabel] = useState("");
  const [newPolicyMinutes, setNewPolicyMinutes] = useState(180);
  const [newPolicyWaiveAll, setNewPolicyWaiveAll] = useState(false);

  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [settingsRes, auditRes, rulesRes, policiesRes, payRes] =
      await Promise.all([
        fetch("/api/admin/settings"),
        fetch("/api/admin/audit-logs"),
        fetch("/api/admin/parking/rules"),
        fetch("/api/admin/parking/policies"),
        fetch("/api/parking/payments"),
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
    if (rulesRes.ok) {
      const r = await rulesRes.json();
      setParkingRules(r.items || []);
    }
    if (policiesRes.ok) {
      const p = await policiesRes.json();
      setStampPolicies(p.items || []);
    }
    if (payRes.ok) {
      const pay = await payRes.json();
      setParkingSummary(pay.summary || null);
    }
  }, []);

  useEffect(() => {
    void loadAll();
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
        setToast("บันทึกการตั้งค่าระบบ, PDPA และ Smart Parking เรียบร้อยแล้ว");
        void loadAll();
      } else {
        const d = await res.json();
        setToast(d.error || "บันทึกไม่สำเร็จ");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRule(rule: ParkingRuleItem) {
    const res = await fetch("/api/admin/parking/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
    if (res.ok) {
      setToast(`บันทึกอัตราค่าจอดรถสำหรับ ${rule.name} เรียบร้อยแล้ว`);
      void loadAll();
    } else {
      const d = await res.json();
      setToast(d.error || "บันทึกอัตราค่าจอดไม่สำเร็จ");
    }
  }

  async function handleCreatePolicy(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/parking/policies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newPolicyCode.trim().toUpperCase(),
        label: newPolicyLabel.trim(),
        freeMinutes: newPolicyWaiveAll ? 0 : newPolicyMinutes,
        waiveAllFee: newPolicyWaiveAll,
        allowedRoles: "STAFF,RECEPTION,SECURITY_SUPERVISOR,ADMIN",
        isActive: true,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(`สร้างสิทธิ์ E-Stamp ${data.item.code} เรียบร้อยแล้ว`);
      setNewPolicyCode("");
      setNewPolicyLabel("");
      setNewPolicyMinutes(180);
      setNewPolicyWaiveAll(false);
      void loadAll();
    } else {
      setToast(data.error || "สร้างสิทธิ์ไม่สำเร็จ");
    }
  }

  async function handleTogglePolicy(pol: StampPolicyItem) {
    const res = await fetch("/api/admin/parking/policies", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: pol.id, isActive: !pol.isActive }),
    });
    if (res.ok) {
      setToast(`อัปเดตสิทธิ์ ${pol.code} เรียบร้อยแล้ว`);
      void loadAll();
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
        void loadAll();
      } else {
        setToast(data.error || "ไม่สามารถล้างไฟล์ได้");
      }
    } finally {
      setPurging(false);
    }
  }

  return (
    <AppShell
      title="ตั้งค่าระบบ, PDPA, Smart Parking & E-Stamp"
      subtitle="กำหนดเกณฑ์รถจอดเกินเวลา นโยบาย PDPA อัตราค่าจอดรถ PromptPay QR และสิทธิ์ประทับตรา E-Stamp"
    >
      <div className="space-y-5">
        {toast && (
          <div
            role="status"
            className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* General, PDPA & PromptPay Settings Form */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              การตั้งค่าทั่วไป, PDPA, Smart Parking และสลิปความร้อน
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ชื่อบริษัท / สถานที่ (แสดงบนหัวรายงานและสลิปความร้อน)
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

            {/* Smart Parking & PromptPay Settings */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.parkingEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, parkingEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  เปิดใช้งานระบบคำนวณและเก็บค่าจอดรถ (Smart Parking)
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600 font-semibold">ขนาดกระดาษสลิป:</span>
                  <select
                    value={settings.thermalSlipWidth}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        thermalSlipWidth: e.target.value as "58mm" | "80mm",
                      })
                    }
                    className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="80mm">80mm (มาตรฐาน)</option>
                    <option value="58mm">58mm (ขนาดเล็ก)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลข PromptPay รับชำระค่าจอด (เบอร์โทร 10 หลัก / เลขนิติบุคคล 13 หลัก)
                  </label>
                  <input
                    type="text"
                    value={settings.parkingPromptPayId}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        parkingPromptPayId: e.target.value,
                      })
                    }
                    placeholder="เช่น 0105559999999 หรือ 0812345678"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อบัญชีพร้อมเพย์ที่แสดงบนหน้าจอป้อม
                  </label>
                  <input
                    type="text"
                    value={settings.parkingPromptPayName}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        parkingPromptPayName: e.target.value,
                      })
                    }
                    placeholder="เช่น บริษัท ตัวอย่าง จำกัด"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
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
                หากไม่เลือก (แนะนำตาม PDPA) เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เปิดดูภาพบัตรได้
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่าทั้งหมด"}
            </button>
          </form>

          {/* Right Column: Parking Revenue Summary + PDPA Storage */}
          <div className="space-y-4">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 text-emerald-600" />
                  สรุปรายได้ค่าจอดรถ
                </h2>
                <a
                  href="/api/parking/payments?format=csv"
                  className="text-xs font-bold text-sky-700 hover:underline inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </a>
              </div>
              {parkingSummary ? (
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between p-2.5 rounded-xl bg-emerald-50">
                    <span className="text-emerald-900">ยอดรับชำระสุทธิรวม</span>
                    <strong className="text-emerald-900 text-sm">
                      {parkingSummary.totalNetThb.toLocaleString()} บาท
                    </strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-slate-50">
                    <span className="text-slate-600">เงินสด / PromptPay</span>
                    <strong className="text-slate-900">
                      {parkingSummary.cashThb.toLocaleString()} /{" "}
                      {parkingSummary.promptPayThb.toLocaleString()} บาท
                    </strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-slate-50">
                    <span className="text-slate-600">ส่วนลดจาก E-Stamp</span>
                    <strong className="text-sky-700">
                      {parkingSummary.totalDiscountThb.toLocaleString()} บาท
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">ยังไม่มีรายการชำระค่าจอด</p>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                สถานะไฟล์ภาพ PDPA บน VM
              </h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2 rounded-lg bg-slate-50">
                  <span className="text-slate-600">ไฟล์ภาพที่ยังจัดเก็บอยู่</span>
                  <strong className="text-slate-900">
                    {storageStats.activePhotos} ไฟล์
                  </strong>
                </div>
                <div className="flex justify-between p-2 rounded-lg bg-amber-50">
                  <span className="text-amber-900">ครบกำหนดรอลบ (Expired)</span>
                  <strong className="text-amber-900">
                    {storageStats.expiredPendingPhotos} ไฟล์
                  </strong>
                </div>
                <div className="flex justify-between p-2 rounded-lg bg-emerald-50">
                  <span className="text-emerald-900">ลบตามนโยบายแล้ว</span>
                  <strong className="text-emerald-900">
                    {storageStats.deletedPhotos} ไฟล์
                  </strong>
                </div>
              </div>
              <button
                id="run-pdpa-purge-btn"
                type="button"
                disabled={purging}
                onClick={() => void handleRunPurge()}
                className="w-full h-10 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {purging ? "กำลังล้างไฟล์..." : "ล้างไฟล์ภาพหมดอายุ PDPA ทันที"}
              </button>
            </section>
          </div>
        </div>

        {/* Smart Parking Rate Rules Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Banknote className="w-4 h-4 text-sky-600" />
              ตารางอัตราค่าจอดรถตามประเภทรถ (Smart Parking Rules)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">ประเภทรถ</th>
                  <th className="py-2.5 px-3">จอดฟรี (นาที)</th>
                  <th className="py-2.5 px-3">บาท/ชม.</th>
                  <th className="py-2.5 px-3">ปัดเศษเกิน (นาที)</th>
                  <th className="py-2.5 px-3">เพดาน/วัน (บาท)</th>
                  <th className="py-2.5 px-3">ค้างคืน (บาท)</th>
                  <th className="py-2.5 px-3 text-right">บันทึก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parkingRules.map((rule, idx) => (
                  <tr key={rule.id}>
                    <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                      {VEHICLE_TYPE_LABELS[rule.vehicleType] || rule.name}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={rule.gracePeriodMin}
                        onChange={(e) => {
                          const next = [...parkingRules];
                          next[idx] = {
                            ...rule,
                            gracePeriodMin: Number(e.target.value) || 0,
                          };
                          setParkingRules(next);
                        }}
                        className="w-20 h-9 px-2 rounded-lg border border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={rule.hourlyRateThb}
                        onChange={(e) => {
                          const next = [...parkingRules];
                          next[idx] = {
                            ...rule,
                            hourlyRateThb: Number(e.target.value) || 0,
                          };
                          setParkingRules(next);
                        }}
                        className="w-20 h-9 px-2 rounded-lg border border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        max={59}
                        value={rule.roundUpAfterMin}
                        onChange={(e) => {
                          const next = [...parkingRules];
                          next[idx] = {
                            ...rule,
                            roundUpAfterMin: Number(e.target.value) || 0,
                          };
                          setParkingRules(next);
                        }}
                        className="w-20 h-9 px-2 rounded-lg border border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={rule.dailyMaxThb ?? ""}
                        onChange={(e) => {
                          const next = [...parkingRules];
                          next[idx] = {
                            ...rule,
                            dailyMaxThb: e.target.value
                              ? Number(e.target.value)
                              : null,
                          };
                          setParkingRules(next);
                        }}
                        placeholder="-"
                        className="w-24 h-9 px-2 rounded-lg border border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={rule.overnightFeeThb}
                        onChange={(e) => {
                          const next = [...parkingRules];
                          next[idx] = {
                            ...rule,
                            overnightFeeThb: Number(e.target.value) || 0,
                          };
                          setParkingRules(next);
                        }}
                        className="w-24 h-9 px-2 rounded-lg border border-slate-300"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleSaveRule(rule)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                      >
                        บันทึก
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* E-Stamp Policies Management */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Stamp className="w-4 h-4 text-emerald-600" />
            สิทธิ์ตราประทับออนไลน์ (E-Stamp Policies)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {stampPolicies.map((pol) => (
              <div
                key={pol.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${
                  pol.isActive
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50 opacity-70"
                }`}
              >
                <div>
                  <p className="font-mono text-xs font-bold text-slate-600">
                    {pol.code}
                  </p>
                  <p className="font-bold text-sm text-slate-900 mt-0.5">
                    {pol.label}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {pol.waiveAllFee
                      ? "ยกเว้นค่าจอดทั้งหมด"
                      : `จอดฟรีรวม ${pol.freeMinutes} นาที`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTogglePolicy(pol)}
                  className="self-start px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {pol.isActive ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreatePolicy}
            className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                รหัส (เช่น FREE_3H)
              </label>
              <input
                type="text"
                required
                value={newPolicyCode}
                onChange={(e) => setNewPolicyCode(e.target.value)}
                placeholder="FREE_3H"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ชื่อสิทธิ์ตราประทับ
              </label>
              <input
                type="text"
                required
                value={newPolicyLabel}
                onChange={(e) => setNewPolicyLabel(e.target.value)}
                placeholder="ประทับตราจอดฟรี 3 ชั่วโมง"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                จอดฟรี (นาที)
              </label>
              <input
                type="number"
                min={0}
                disabled={newPolicyWaiveAll}
                value={newPolicyWaiveAll ? 0 : newPolicyMinutes}
                onChange={(e) => setNewPolicyMinutes(Number(e.target.value) || 0)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPolicyWaiveAll}
                  onChange={(e) => setNewPolicyWaiveAll(e.target.checked)}
                />
                ฟรีทั้งหมด
              </label>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มสิทธิ์
              </button>
            </div>
          </form>
        </section>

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
