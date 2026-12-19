"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Upload,
  LogIn,
  X,
  CheckCircle2,
  AlertTriangle,
  Power,
  Download,
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import {
  COMMON_OFFICE_DEPARTMENTS,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_TYPE_LABELS,
  VEHICLE_TYPE_OPTIONS,
  type VehicleCategoryKey,
  type VehicleTypeKey,
} from "@/lib/constants";

interface VehicleItem {
  id: string;
  licensePlate: string;
  province: string;
  vehicleType: VehicleTypeKey;
  category: VehicleCategoryKey;
  brandModel?: string | null;
  color?: string | null;
  ownerName: string;
  department?: string | null;
  phone?: string | null;
  notes?: string | null;
  isActive: boolean;
  _count?: { logs: number };
}

const EMPTY_FORM = {
  licensePlate: "",
  province: "กรุงเทพมหานคร",
  vehicleType: "CAR" as VehicleTypeKey,
  category: "EMPLOYEE" as VehicleCategoryKey,
  brandModel: "",
  color: "",
  ownerName: "",
  department: "",
  phone: "",
  notes: "",
  isActive: true,
};

export default function VehiclesPage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [items, setItems] = useState<VehicleItem[]>([]);
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<VehicleItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // CSV Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    skippedDuplicates: number;
    errors: Array<{ rowNumber: number; message: string }>;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const isAdmin = user?.role === "ADMIN";

  const fetchVehicles = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/vehicles?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, categoryFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVehicles();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchVehicles]);

  function openAddModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(v: VehicleItem) {
    setEditingId(v.id);
    setForm({
      licensePlate: v.licensePlate,
      province: v.province,
      vehicleType: v.vehicleType,
      category: v.category,
      brandModel: v.brandModel || "",
      color: v.color || "",
      ownerName: v.ownerName,
      department: v.department || "",
      phone: v.phone || "",
      notes: v.notes || "",
      isActive: v.isActive,
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingId ? `/api/vehicles/${editingId}` : "/api/vehicles";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "บันทึกข้อมูลรถไม่สำเร็จ");
        return;
      }

      setToast(
        editingId
          ? `แก้ไขข้อมูลรถ ${data.item.licensePlate} (${data.item.province}) เรียบร้อย`
          : `เพิ่มรถ ${data.item.licensePlate} (${data.item.province}) เข้าสู่ระบบเรียบร้อย`,
      );
      setFormOpen(false);
      fetchVehicles();
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(v: VehicleItem) {
    const res = await fetch(`/api/vehicles/${v.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !v.isActive }),
    });
    if (res.ok) {
      setToast(
        `${!v.isActive ? "เปิดใช้งาน" : "ปิดใช้งานชั่วคราว"} ทะเบียน ${v.licensePlate} แล้ว`,
      );
      fetchVehicles();
    }
  }

  async function confirmDeleteVehicle() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/vehicles/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        setToast(
          `ลบรถทะเบียน ${deleteTarget.licensePlate} ออกจากระบบเรียบร้อย (ประวัติเข้า-ออกเดิมยังคงถูกเก็บไว้)`,
        );
        setDeleteTarget(null);
        fetchVehicles();
      } else {
        setToast(data.error || "ลบรถไม่สำเร็จ");
      }
    } finally {
      setDeleting(false);
    }
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch("/api/vehicles/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (res.ok) {
        setImportResult(data);
        fetchVehicles();
      }
    } finally {
      setImporting(false);
    }
  }

  function downloadSampleCsv() {
    const sample =
      "\uFEFFlicensePlate,province,vehicleType,category,ownerName,department,brandModel,color,phone,notes\r\n" +
      "5กพ 1122,กรุงเทพมหานคร,CAR,EMPLOYEE,คุณสมหญิง ใจงาม,ฝ่ายขายและการตลาด,Mazda 3,แดง,081-999-8888,จอดอาคาร B\r\n" +
      "ฮน 3344,นนทบุรี,PICKUP_TRUCK,COMPANY,รถตู้ส่วนกลาง #02,ฝ่ายจัดซื้อและธุรการ,Toyota Commuter,ขาว,02-111-2233,รถรับส่งพนักงาน\r\n";
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "registered-vehicles-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title={`ทะเบียนรถในระบบ (${items.length} คัน)`}
      subtitle="เพิ่ม / แก้ไข / ลบ รถพนักงาน รถบริษัท VIP และรถเฝ้าระวัง • กดบันทึกเข้าด่วนได้ใน 1–2 คลิก"
      onUserLoaded={(u) => setUser(u)}
      headerAction={
        isAdmin ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCsvText("");
                setImportResult(null);
                setImportOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              นำเข้า CSV
            </button>
            <button
              id="add-vehicle-btn"
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              <span>เพิ่มรถเข้าสู่ระบบ</span>
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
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

        {/* Filter & Search Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="vehicles-search-input"
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ค้นหาเลขทะเบียน, ชื่อเจ้าของรถ, แผนก หรือรุ่นรถ..."
                className="w-full h-11 pl-11 pr-4 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-600 outline-none text-sm"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-700 outline-none focus:border-sky-600"
            >
              <option value="all">สถานะทั้งหมด</option>
              <option value="active">เปิดใช้งานอยู่</option>
              <option value="inactive">ปิดใช้งานชั่วคราว</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                categoryFilter === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              ทุกหมวดหมู่
            </button>
            {VEHICLE_CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  categoryFilter === cat.value
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Vehicles Grid */}
        {loading && items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
            กำลังโหลดทะเบียนรถในระบบ...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-base font-bold text-slate-700">
              ไม่พบข้อมูลรถที่ค้นหา
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มรถเข้าสู่ระบบคันแรก
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {items.map((v) => {
              const cat = VEHICLE_CATEGORY_OPTIONS.find(
                (c) => c.value === v.category,
              );
              const isBlacklist = v.category === "BLACKLIST";
              return (
                <article
                  key={v.id}
                  className={`bg-white rounded-2xl border shadow-xs p-4 flex flex-col justify-between gap-3 ${
                    !v.isActive
                      ? "opacity-65 border-slate-200"
                      : isBlacklist
                        ? "border-rose-300 bg-rose-50/20"
                        : "border-slate-200"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="thai-plate">
                          <span className="thai-plate-number">
                            {v.licensePlate}
                          </span>
                          <span className="thai-plate-province">
                            {v.province}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {cat && (
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${cat.badgeClass}`}
                              >
                                {cat.shortLabel}
                              </span>
                            )}
                            {!v.isActive && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                ปิดใช้งาน
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-slate-900 text-sm mt-1 truncate">
                            {v.ownerName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {VEHICLE_TYPE_LABELS[v.vehicleType] || v.vehicleType}
                            {v.brandModel ? ` • ${v.brandModel}` : ""}
                            {v.color ? ` (${v.color})` : ""}
                          </p>
                        </div>
                      </div>

                      <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded-lg shrink-0">
                        เข้า {v._count?.logs ?? 0} ครั้ง
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      {v.department && (
                        <p>
                          <span className="text-slate-400">แผนก:</span>{" "}
                          <strong className="text-slate-800">{v.department}</strong>
                        </p>
                      )}
                      {v.phone && (
                        <p>
                          <span className="text-slate-400">โทร:</span> {v.phone}
                        </p>
                      )}
                      {v.notes && (
                        <p className={isBlacklist ? "text-rose-700 font-semibold" : ""}>
                          <span className="text-slate-400 font-normal">หมายเหตุ:</span>{" "}
                          {v.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    {v.isActive && !isBlacklist ? (
                      <Link
                        href={`/check-in?vehicleId=${v.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        บันทึกเข้าด่วน
                      </Link>
                    ) : isBlacklist ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                        <AlertTriangle className="w-4 h-4" />
                        แจ้งเตือนอัตโนมัติที่ป้อม รปภ.
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">
                        ระงับสิทธิ์ชั่วคราว
                      </span>
                    )}

                    {isAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          title="แก้ไขข้อมูลรถ"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(v)}
                          title={v.isActive ? "ปิดใช้งานชั่วคราว" : "เปิดใช้งาน"}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {v.isActive ? "ปิด" : "เปิด"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
                          title="ลบรถออกจากระบบ"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบรถ
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Vehicle Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                {editingId ? "แก้ไขข้อมูลทะเบียนรถในระบบ" : "เพิ่มรถเข้าสู่ระบบ"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveVehicle}
              className="p-5 overflow-y-auto space-y-4"
            >
              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-sm font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขทะเบียนรถ *
                  </label>
                  <input
                    id="vehicle-form-plate"
                    type="text"
                    required
                    value={form.licensePlate}
                    onChange={(e) =>
                      setForm({ ...form, licensePlate: e.target.value })
                    }
                    placeholder="เช่น กข 1234"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    จังหวัด *
                  </label>
                  <ProvinceSelect
                    id="vehicle-form-province"
                    value={form.province}
                    onChange={(val) => setForm({ ...form, province: val })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ประเภทรถ *
                  </label>
                  <select
                    value={form.vehicleType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        vehicleType: e.target.value as VehicleTypeKey,
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:border-sky-600"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    หมวดหมู่รถในระบบ *
                  </label>
                  <select
                    id="vehicle-form-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as VehicleCategoryKey,
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:border-sky-600"
                  >
                    {VEHICLE_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อเจ้าของรถ / ผู้รับผิดชอบ *
                  </label>
                  <input
                    id="vehicle-form-owner"
                    type="text"
                    required
                    value={form.ownerName}
                    onChange={(e) =>
                      setForm({ ...form, ownerName: e.target.value })
                    }
                    placeholder="เช่น คุณสมชาย ใจดี หรือ รถบริษัท #01"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    แผนก / หน่วยงาน
                  </label>
                  <input
                    id="vehicle-form-department"
                    type="text"
                    list="vehicle-dept-list"
                    value={form.department}
                    onChange={(e) =>
                      setForm({ ...form, department: e.target.value })
                    }
                    placeholder="เช่น ฝ่ายไอที (IT)"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                  />
                  <datalist id="vehicle-dept-list">
                    {COMMON_OFFICE_DEPARTMENTS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ยี่ห้อ / รุ่นรถ
                  </label>
                  <input
                    type="text"
                    value={form.brandModel}
                    onChange={(e) =>
                      setForm({ ...form, brandModel: e.target.value })
                    }
                    placeholder="เช่น Honda Civic"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    สีรถ
                  </label>
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) =>
                      setForm({ ...form, color: e.target.value })
                    }
                    placeholder="เช่น ขาว, ดำ"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เบอร์ติดต่อ
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    placeholder="08x-xxx-xxxx"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  หมายเหตุ (กรณี Blacklist ให้ระบุเหตุผลแจ้งเตือน รปภ.)
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="เช่น ช่องจอดประจำ VIP-02 หรือ เหตุผลเฝ้าระวัง"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="w-4 h-4 accent-slate-900"
                />
                เปิดใช้งานรถคันนี้ในระบบทันที
              </label>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  id="vehicle-form-submit"
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                >
                  {saving
                    ? "กำลังบันทึก..."
                    : editingId
                      ? "บันทึกการแก้ไข"
                      : "เพิ่มรถเข้าสู่ระบบ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Vehicle Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-rose-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">ยืนยันการลบรถออกจากระบบ</h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                คุณต้องการลบรถทะเบียน{" "}
                <strong>
                  {deleteTarget.licensePlate} ({deleteTarget.province})
                </strong>{" "}
                ของ <strong>{deleteTarget.ownerName}</strong> ออกจากฐานข้อมูลรถประจำใช่หรือไม่?
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                ประวัติการเข้า-ออกย้อนหลังที่มีอยู่แล้ว ({deleteTarget._count?.logs ?? 0}{" "}
                ครั้ง) จะยังคงถูกเก็บรักษาไว้ในรายงานตามปกติ และการลบจะถูกบันทึกใน
                Audit Log
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  id="confirm-delete-vehicle-btn"
                  type="button"
                  disabled={deleting}
                  onClick={confirmDeleteVehicle}
                  className="flex-1 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                >
                  {deleting ? "กำลังลบ..." : "ยืนยันลบรถออกจากระบบ"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                นำเข้าทะเบียนรถจำนวนมาก (CSV Import)
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleImportCsv} className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  คอลัมน์: ทะเบียน, จังหวัด, ประเภทรถ, หมวดหมู่, ชื่อเจ้าของ, แผนก, รุ่นรถ, สี, โทร, หมายเหตุ
                </span>
                <button
                  type="button"
                  onClick={downloadSampleCsv}
                  className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  โหลดตัวอย่าง CSV
                </button>
              </div>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((t) => setCsvText(t));
                }}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
              />

              <textarea
                rows={6}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="วางข้อความ CSV ที่นี่ หรือเลือกไฟล์ CSV ด้านบน..."
                className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs outline-none focus:border-sky-600"
              />

              {importResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                  <p className="font-bold">
                    นำเข้าเสร็จสิ้น: เพิ่มสำเร็จ {importResult.createdCount} คัน |
                    ข้ามทะเบียนซ้ำ {importResult.skippedDuplicates} คัน | ผิดพลาด{" "}
                    {importResult.errors.length} แถว
                  </p>
                  {importResult.errors.slice(0, 5).map((err) => (
                    <p key={err.rowNumber} className="text-rose-700">
                      แถวที่ {err.rowNumber}: {err.message}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={importing || !csvText.trim()}
                  className="flex-1 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
                >
                  {importing ? "กำลังนำเข้า..." : "เริ่มนำเข้าข้อมูลรถ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
