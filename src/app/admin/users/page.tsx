"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  Power,
  KeyRound,
  X,
  CheckCircle2,
  MapPin,
  Upload,
  Download,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  COMMON_OFFICE_DEPARTMENTS,
  USER_ROLE_OPTIONS,
} from "@/lib/constants";
import type { AppUserRole } from "@/lib/session-token";

interface FleetZoneOption {
  id: string;
  code: string;
  name: string;
}

interface AdminUserItem {
  id: string;
  username: string;
  fullName: string;
  role: AppUserRole;
  department?: string | null;
  email?: string | null;
  phone?: string | null;
  employeeCode?: string | null;
  buildingFloor?: string | null;
  zoneId?: string | null;
  zone?: { id: string; code: string; name: string } | null;
  isActive: boolean;
  createdAt: string;
  _count: {
    logsCheckedIn: number;
    logsCheckedOut: number;
    fleetTripsDriven: number;
    preRegistrationsHosted?: number;
  };
}

const SAMPLE_USERS_CSV = `username,fullName,password,role,department,email,phone,employeeCode,buildingFloor
staff10,คุณณัฐวุฒิ ฝ่ายบุคคล,Staff2026,STAFF,ฝ่ายบุคคล (HR),nattawut@company.co.th,081-222-3344,EMP-010,อาคาร A ชั้น 2
reception02,คุณกัลยา จุดต้อนรับ,Recep2026,RECEPTION,ประชาสัมพันธ์ / ต้อนรับ,kanlaya@company.co.th,02-111-0002,REC-002,อาคาร A ชั้น 1
guard03,รปภ. สุชาติ แสงทอง,Guard2026,GUARD,ฝ่ายรักษาความปลอดภัย,,089-111-2233,GRD-003,ป้อมประตู 2`;

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [zones, setZones] = useState<FleetZoneOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppUserRole>("STAFF");
  const [department, setDepartment] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [buildingFloor, setBuildingFloor] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const importDialogRef = useRef<HTMLDialogElement | null>(null);
  const [csvText, setCsvText] = useState("");
  const [importResult, setImportResult] = useState<{
    summary?: { created: number; skipped: number; errorCount: number };
    errors?: Array<{ rowNumber: number; message: string }>;
  } | null>(null);

  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, zRes] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/fleet/zones"),
      ]);
      if (uRes.ok) {
        const d = await uRes.json();
        setUsers(d.items || []);
      }
      if (zRes.ok) {
        const z = await zRes.json();
        setZones(z.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          fullName,
          password,
          role,
          department: department.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() || null,
          employeeCode: employeeCode.trim() || null,
          buildingFloor: buildingFloor.trim() || null,
          zoneId: zoneId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "สร้างผู้ใช้ไม่สำเร็จ");
        return;
      }
      setToast(`สร้างบัญชี ${data.item.username} (${data.item.fullName}) เรียบร้อย`);
      setCreateOpen(false);
      setUsername("");
      setFullName("");
      setPassword("");
      setDepartment("");
      setEmail("");
      setPhone("");
      setEmployeeCode("");
      setBuildingFloor("");
      setZoneId("");
      setRole("STAFF");
      void fetchAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setImportResult(null);
    try {
      const res = await fetch("/api/admin/users/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportResult({
          errors: data.errors || [{ rowNumber: 0, message: data.error || "นำเข้าไม่สำเร็จ" }],
        });
        return;
      }
      setImportResult(data);
      setToast(
        `นำเข้าบัญชีจาก CSV สำเร็จ ${data.summary.created} บัญชี (ข้าม/ผิดพลาด ${data.summary.skipped + data.summary.errorCount})`,
      );
      void fetchAll();
    } finally {
      setSaving(false);
    }
  }

  function downloadSampleCsv() {
    const blob = new Blob([`\uFEFF${SAMPLE_USERS_CSV}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample-users-import.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleToggleActive(u: AdminUserItem) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(
        `${!u.isActive ? "เปิดใช้งาน" : "ระงับการใช้งาน"} บัญชี ${u.username} แล้ว`,
      );
      void fetchAll();
    } else {
      setToast(data.error || "อัปเดตไม่สำเร็จ");
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 8) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(`รีเซ็ตรหัสผ่านให้บัญชี ${resetTarget.username} เรียบร้อย`);
        setResetTarget(null);
        setNewPassword("");
      } else {
        setToast(data.error || "รีเซ็ตรหัสผ่านไม่สำเร็จ");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="จัดการบัญชีผู้ใช้งาน (5 บทบาท & นำเข้า CSV)"
      subtitle="สร้างบัญชีภายใน (Local Auth) สำหรับพนักงาน, จุดต้อนรับ, รปภ., หัวหน้า รปภ. และ Admin พร้อมรองรับนำเข้าพนักงานแบบ CSV"
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportResult(null);
              importDialogRef.current?.showModal();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4 text-sky-600" />
            นำเข้า CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            เพิ่มผู้ใช้งาน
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

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label="ตารางรายชื่อผู้ใช้งาน"
            className="overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">ชื่อผู้ใช้ / ชื่อ-นามสกุล</th>
                  <th className="py-3 px-4">บทบาท (Role)</th>
                  <th className="py-3 px-4">แผนก / อาคาร / โซน</th>
                  <th className="py-3 px-4">ข้อมูลติดต่อ</th>
                  <th className="py-3 px-4">สถานะ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      กำลังโหลดรายชื่อผู้ใช้...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const roleMeta = USER_ROLE_OPTIONS.find(
                      (r) => r.value === u.role,
                    );
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">
                            {u.fullName}
                            {u.employeeCode ? (
                              <span className="ml-1.5 text-[11px] font-mono text-slate-500">
                                [{u.employeeCode}]
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs font-mono text-slate-500">
                            @{u.username}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              roleMeta?.badgeClass ||
                              "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {u.role === "ADMIN"
                              ? u.zone
                                ? "Admin โซน"
                                : "Super Admin"
                              : roleMeta?.shortLabel || u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {u.department && (
                            <p className="font-semibold text-slate-800">
                              {u.department}
                            </p>
                          )}
                          {u.buildingFloor && (
                            <p className="text-slate-500">{u.buildingFloor}</p>
                          )}
                          {u.zone && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-sky-700 mt-0.5">
                              <MapPin className="w-3 h-3" />
                              {u.zone.name}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <p>{u.email || "-"}</p>
                          <p className="text-slate-400">{u.phone || "-"}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              u.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {u.isActive ? "ใช้งานอยู่" : "ระงับสิทธิ์"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setNewPassword("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            รีเซ็ตรหัส
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            {u.isActive ? "ระงับ" : "เปิดใช้"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">สร้างบัญชีผู้ใช้งานใหม่</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-5 space-y-3.5">
              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-medium"
                >
                  {error}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อผู้ใช้ (Username) *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="เช่น staff03, reception02"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    รหัสพนักงาน (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="เช่น EMP-015"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="เช่น คุณสมหญิง ฝ่ายขาย"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัวอักษร ตัวอักษร+ตัวเลข) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    บทบาท (Role)
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as AppUserRole)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    {USER_ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    โซนรถที่สังกัด/ดูแล
                  </label>
                  <select
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    <option value="">
                      {role === "ADMIN" ? "ทุกโซน (Super Admin)" : "ไม่ระบุโซน"}
                    </option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    แผนก / หน่วยงาน
                  </label>
                  <input
                    type="text"
                    list="user-dept-list"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="เช่น ฝ่ายขายและการตลาด"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                  <datalist id="user-dept-list">
                    {COMMON_OFFICE_DEPARTMENTS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    อาคาร / ชั้น
                  </label>
                  <input
                    type="text"
                    value={buildingFloor}
                    onChange={(e) => setBuildingFloor(e.target.value)}
                    placeholder="เช่น อาคาร A ชั้น 3"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    อีเมลองค์กร (เผื่อเชื่อมแจ้งเตือน/SSO)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.co.th"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081-xxx-xxxx"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-slate-900 text-white font-bold text-sm cursor-pointer"
                >
                  {saving ? "กำลังสร้าง..." : "สร้างผู้ใช้งาน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Native <dialog> Bulk CSV User Import */}
      <dialog
        ref={importDialogRef}
        aria-labelledby="import-users-title"
        className="w-full max-w-xl rounded-2xl p-0 border border-slate-200 shadow-2xl bg-white overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <h1 id="import-users-title" className="font-bold text-base flex items-center gap-2">
            <Upload className="w-4 h-4 text-sky-400" />
            นำเข้าบัญชีผู้ใช้งานจำนวนมาก (CSV)
          </h1>
          <button
            type="button"
            onClick={() => importDialogRef.current?.close()}
            aria-label="ปิดหน้าต่างนำเข้า CSV"
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleImportCsv} className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-slate-600">
              คอลัมน์: <code className="font-mono">username,fullName,password,role,department,email,phone,employeeCode,buildingFloor</code>
            </p>
            <button
              type="button"
              onClick={downloadSampleCsv}
              className="inline-flex items-center gap-1 text-sky-700 font-bold hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ดาวน์โหลดไฟล์ตัวอย่าง CSV
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              เลือกไฟล์ .csv หรือวางเนื้อหา CSV ด้านล่าง
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((t) => setCsvText(t));
              }}
              className="block w-full text-xs text-slate-600 mb-2"
            />
            <textarea
              rows={7}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={SAMPLE_USERS_CSV}
              className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs outline-none focus:border-sky-600"
            />
          </div>

          {importResult && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 max-h-36 overflow-y-auto">
              {importResult.summary && (
                <p className="font-bold text-emerald-800">
                  สร้างบัญชีสำเร็จ {importResult.summary.created} บัญชี • ข้าม {importResult.summary.skipped} รายการ
                </p>
              )}
              {importResult.errors?.map((err, idx) => (
                <p key={idx} className="text-rose-700">
                  • {err.message}
                </p>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => importDialogRef.current?.close()}
              className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={saving || !csvText.trim()}
              className="flex-1 h-11 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
            >
              {saving ? "กำลังนำเข้า..." : "เริ่มนำเข้าบัญชีผู้ใช้งาน"}
            </button>
          </div>
        </form>
      </dialog>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                รีเซ็ตรหัสผ่าน @{resetTarget.username}
              </h2>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร ตัวอักษร+ตัวเลข)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving || newPassword.length < 8}
                  className="flex-1 h-11 rounded-xl bg-slate-900 text-white font-bold text-sm cursor-pointer"
                >
                  บันทึกรหัสผ่านใหม่
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
