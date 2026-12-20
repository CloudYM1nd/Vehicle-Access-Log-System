"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Shield,
  UserCheck,
  Briefcase,
  Power,
  KeyRound,
  X,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { COMMON_OFFICE_DEPARTMENTS } from "@/lib/constants";

interface FleetZoneOption {
  id: string;
  code: string;
  name: string;
}

interface AdminUserItem {
  id: string;
  username: string;
  fullName: string;
  role: "ADMIN" | "GUARD" | "STAFF";
  department?: string | null;
  zoneId?: string | null;
  zone?: { id: string; code: string; name: string } | null;
  isActive: boolean;
  createdAt: string;
  _count: {
    logsCheckedIn: number;
    logsCheckedOut: number;
    fleetTripsDriven: number;
  };
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [zones, setZones] = useState<FleetZoneOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"GUARD" | "ADMIN" | "STAFF">("STAFF");
  const [department, setDepartment] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    fetchAll();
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
      setZoneId("");
      setRole("STAFF");
      fetchAll();
    } finally {
      setSaving(false);
    }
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
      fetchAll();
    } else {
      setToast(data.error || "อัปเดตไม่สำเร็จ");
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 6) return;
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
      title="จัดการบัญชีผู้ใช้งาน (รปภ. / พนักงาน / Admin ประจำโซน)"
      subtitle="สร้างบัญชีพนักงานสำหรับเบิกรถบริษัท และกำหนดโซนรถที่ Admin แต่ละคนดูแล"
      headerAction={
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
      }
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

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">ชื่อผู้ใช้ / ชื่อ-นามสกุล</th>
                  <th className="py-3 px-4">บทบาท (Role)</th>
                  <th className="py-3 px-4">โซนรถ / แผนก</th>
                  <th className="py-3 px-4">สถิติการใช้งาน</th>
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
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{u.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">
                          @{u.username}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            u.role === "ADMIN"
                              ? "bg-indigo-100 text-indigo-800"
                              : u.role === "STAFF"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {u.role === "ADMIN" ? (
                            <Shield className="w-3.5 h-3.5" />
                          ) : u.role === "STAFF" ? (
                            <Briefcase className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          {u.role === "ADMIN"
                            ? u.zone
                              ? "Admin โซน"
                              : "Super Admin"
                            : u.role === "STAFF"
                              ? "พนักงาน (Staff)"
                              : "เจ้าหน้าที่ รปภ."}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {u.zone ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                            <MapPin className="w-3.5 h-3.5 text-sky-600" />
                            {u.zone.name}
                          </span>
                        ) : u.role === "ADMIN" ? (
                          <span className="text-indigo-700 font-semibold">
                            ทุกโซน (Super Admin)
                          </span>
                        ) : (
                          <span>-</span>
                        )}
                        {u.department && (
                          <p className="text-slate-400 mt-0.5">{u.department}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {u.role === "STAFF"
                          ? `เบิกรถบริษัท ${u._count.fleetTripsDriven} ทริป`
                          : `บันทึกป้อม เข้า ${u._count.logsCheckedIn} • ออก ${u._count.logsCheckedOut}`}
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
                          onClick={() => handleToggleActive(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {u.isActive ? "ระงับ" : "เปิดใช้"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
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
                <p className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-medium">
                  {error}
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ชื่อผู้ใช้ (Username) *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="เช่น staff03, guard03 หรือ admin_plant"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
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
                  รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัวอักษร) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-sky-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    บทบาท (Role)
                  </label>
                  <select
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "GUARD" | "ADMIN" | "STAFF")
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    <option value="STAFF">พนักงานเบิกรถ (STAFF)</option>
                    <option value="GUARD">เจ้าหน้าที่ รปภ. (GUARD)</option>
                    <option value="ADMIN">ผู้ดูแลระบบ (ADMIN)</option>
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
                  รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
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
                  disabled={saving || newPassword.length < 6}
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
