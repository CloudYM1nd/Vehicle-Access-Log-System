"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  X,
  Gauge,
  Calendar,
  UserCheck,
  FolderPlus,
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { VEHICLE_TYPE_OPTIONS, type VehicleTypeKey } from "@/lib/constants";
import {
  COMPANY_VEHICLE_STATUS_META,
  type FleetVehicleAlert,
} from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface FleetZoneItem {
  id: string;
  code: string;
  name: string;
}

interface CompanyVehicleItem {
  id: string;
  zoneId: string;
  licensePlate: string;
  province: string;
  vehicleType: VehicleTypeKey;
  brandModel: string;
  color?: string | null;
  assetCode?: string | null;
  status: "AVAILABLE" | "IN_USE" | "MAINTENANCE" | "RETIRED";
  currentMileage: number;
  serviceIntervalKm: number;
  nextServiceMileage?: number | null;
  taxExpiryDate?: string | null;
  prbExpiryDate?: string | null;
  insuranceExpiryDate?: string | null;
  insuranceCompany?: string | null;
  notes?: string | null;
  zone: { id: string; code: string; name: string };
  activeTrip?: {
    id: string;
    tripCode: string;
    destination: string;
    driver: { fullName: string };
  } | null;
  activeMaintenance?: {
    id: string;
    maintenanceCode: string;
    vendorName: string;
    description: string;
    expectedReturnAt?: string | null;
  } | null;
  alerts: FleetVehicleAlert[];
}

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export default function AdminFleetPage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [zones, setZones] = useState<FleetZoneItem[]>([]);
  const [selectedZone, setSelectedZone] = useState("ALL");
  const [vehicles, setVehicles] = useState<CompanyVehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Add/Edit Vehicle Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    zoneId: "",
    licensePlate: "",
    province: "กรุงเทพมหานคร",
    vehicleType: "CAR" as VehicleTypeKey,
    brandModel: "",
    color: "",
    assetCode: "",
    currentMileage: 0,
    serviceIntervalKm: 10000,
    nextServiceMileage: "",
    taxExpiryDate: "",
    prbExpiryDate: "",
    insuranceExpiryDate: "",
    insuranceCompany: "",
    notes: "",
  });

  // Send to Maintenance Modal
  const [maintTarget, setMaintTarget] = useState<CompanyVehicleItem | null>(null);
  const [maintType, setMaintType] = useState("REPAIR");
  const [maintVendor, setMaintVendor] = useState("");
  const [maintDesc, setMaintDesc] = useState("");
  const [maintExpected, setMaintExpected] = useState("");

  // Add Zone Modal (Super Admin)
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [newZoneCode, setNewZoneCode] = useState("");
  const [newZoneName, setNewZoneName] = useState("");

  const isZoneLocked = Boolean(user?.zoneId);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const zParam =
        selectedZone !== "ALL"
          ? `?manageOnly=true&zoneId=${selectedZone}`
          : "?manageOnly=true";
      const [zRes, vRes] = await Promise.all([
        fetch("/api/fleet/zones"),
        fetch(`/api/fleet/vehicles${zParam}`),
      ]);
      if (zRes.ok) {
        const z = await zRes.json();
        setZones(z.items || []);
      }
      if (vRes.ok) {
        const v = await vRes.json();
        setVehicles(v.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedZone]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openAddModal() {
    setEditingId(null);
    setFormError(null);
    setForm({
      zoneId: user?.zoneId || (selectedZone !== "ALL" ? selectedZone : zones[0]?.id || ""),
      licensePlate: "",
      province: "กรุงเทพมหานคร",
      vehicleType: "CAR",
      brandModel: "",
      color: "",
      assetCode: "",
      currentMileage: 0,
      serviceIntervalKm: 10000,
      nextServiceMileage: "",
      taxExpiryDate: "",
      prbExpiryDate: "",
      insuranceExpiryDate: "",
      insuranceCompany: "",
      notes: "",
    });
    setFormOpen(true);
  }

  function openEditModal(v: CompanyVehicleItem) {
    setEditingId(v.id);
    setFormError(null);
    setForm({
      zoneId: v.zoneId,
      licensePlate: v.licensePlate,
      province: v.province,
      vehicleType: v.vehicleType,
      brandModel: v.brandModel,
      color: v.color || "",
      assetCode: v.assetCode || "",
      currentMileage: v.currentMileage,
      serviceIntervalKm: v.serviceIntervalKm,
      nextServiceMileage: v.nextServiceMileage ? String(v.nextServiceMileage) : "",
      taxExpiryDate: toDateInput(v.taxExpiryDate),
      prbExpiryDate: toDateInput(v.prbExpiryDate),
      insuranceExpiryDate: toDateInput(v.insuranceExpiryDate),
      insuranceCompany: v.insuranceCompany || "",
      notes: v.notes || "",
    });
    setFormOpen(true);
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingId
        ? `/api/fleet/vehicles/${editingId}`
        : "/api/fleet/vehicles";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          currentMileage: Number(form.currentMileage) || 0,
          serviceIntervalKm: Number(form.serviceIntervalKm) || 10000,
          nextServiceMileage: form.nextServiceMileage
            ? Number(form.nextServiceMileage)
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "บันทึกไม่สำเร็จ");
        return;
      }
      setToast(
        editingId
          ? `อัปเดตรถบริษัท ${data.item.licensePlate} เรียบร้อย`
          : `เพิ่มรถบริษัท ${data.item.licensePlate} เข้าสู่ระบบเรียบร้อย`,
      );
      setFormOpen(false);
      loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteVehicle(v: CompanyVehicleItem) {
    if (
      !window.confirm(
        `ต้องการลบ/ปลดระวางรถบริษัท ${v.licensePlate} (${v.brandModel}) ใช่หรือไม่?`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/fleet/vehicles/${v.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) {
      setToast(`ลบ/ปลดระวางรถ ${v.licensePlate} เรียบร้อย`);
      loadData();
    } else {
      setToast(data.error || "ไม่สามารถลบรถได้");
    }
  }

  async function handleSendMaintenance(e: React.FormEvent) {
    e.preventDefault();
    if (!maintTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/fleet/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: maintTarget.id,
          type: maintType,
          vendorName: maintVendor,
          description: maintDesc,
          mileageAtService: maintTarget.currentMileage,
          expectedReturnAt: maintExpected
            ? new Date(`${maintExpected}T17:00:00+07:00`).toISOString()
            : null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(
          `ส่งรถ ${maintTarget.licensePlate} เข้าซ่อมแล้ว (${data.item.maintenanceCode}) — ล็อกห้ามเบิกจนกว่าจะซ่อมเสร็จ`,
        );
        setMaintTarget(null);
        setMaintVendor("");
        setMaintDesc("");
        setMaintExpected("");
        loadData();
      } else {
        setToast(data.error || "ไม่สามารถส่งซ่อมได้");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateZone(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/fleet/zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: newZoneCode, name: newZoneName }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(`สร้างโซน "${data.item.name}" เรียบร้อย`);
        setZoneModalOpen(false);
        setNewZoneCode("");
        setNewZoneName("");
        loadData();
      } else {
        setToast(data.error || "สร้างโซนไม่สำเร็จ");
      }
    } finally {
      setSaving(false);
    }
  }

  const vehiclesWithAlerts = vehicles.filter((v) => v.alerts.length > 0);

  return (
    <AppShell
      title={`บริหารรถบริษัท (${vehicles.length} คัน)`}
      subtitle={
        user?.zoneName
          ? `ขอบเขตการดูแล: ${user.zoneName} • เพิ่ม/ลบรถ, ส่งซ่อม, และติดตาม พ.ร.บ./ภาษี/เช็กระยะ`
          : "Super Admin: ดูแลรถบริษัทได้ทุกโซน • เพิ่ม/ลบรถ, ส่งซ่อม และติดตามเอกสาร"
      }
      onUserLoaded={(u) => setUser(u)}
      headerAction={
        <div className="flex items-center gap-2">
          {!isZoneLocked && (
            <button
              type="button"
              onClick={() => setZoneModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              เพิ่มโซน
            </button>
          )}
          <button
            id="add-fleet-vehicle-btn"
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            เพิ่มรถบริษัท
          </button>
        </div>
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

        {/* Expiry & Service Alert Banner */}
        {vehiclesWithAlerts.length > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2">
            <p className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              แจ้งเตือนเอกสารหมดอายุ / ใกล้ถึงรอบเช็กระยะ (
              {vehiclesWithAlerts.length} คัน)
            </p>
            <div className="flex flex-wrap gap-2">
              {vehiclesWithAlerts.map((v) => (
                <div
                  key={v.id}
                  className="bg-white border border-amber-200 rounded-xl px-3 py-1.5 text-xs"
                >
                  <strong className="text-slate-900">{v.licensePlate}:</strong>{" "}
                  <span className="text-rose-700 font-semibold">
                    {v.alerts.map((a) => a.label).join(" • ")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Zone Filter (Super Admin can switch zones) */}
        {!isZoneLocked && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedZone("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                selectedZone === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              ทุกโซน
            </button>
            {zones.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setSelectedZone(z.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                  selectedZone === z.id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {z.name}
              </button>
            ))}
          </div>
        )}

        {/* Vehicles Grid */}
        {loading && vehicles.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400">
            กำลังโหลดข้อมูลรถบริษัท...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vehicles.map((v) => {
              const st = COMPANY_VEHICLE_STATUS_META[v.status];
              return (
                <article
                  key={v.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col justify-between gap-3 ${
                    v.status === "MAINTENANCE"
                      ? "border-amber-300 bg-amber-50/20"
                      : v.status === "IN_USE"
                        ? "border-sky-200"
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
                          <p className="font-bold text-slate-900 text-sm truncate">
                            {v.brandModel}
                          </p>
                          <p className="text-xs text-slate-500">
                            {v.zone.name}
                            {v.color ? ` • สี${v.color}` : ""}
                            {v.assetCode ? ` • ${v.assetCode}` : ""}
                          </p>
                          {st && (
                            <span
                              className={`inline-block mt-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Live Trip or Maintenance Info */}
                    {v.activeTrip && (
                      <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5 text-xs text-sky-900">
                        <p className="font-bold flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          กำลังใช้งานโดย: {v.activeTrip.driver.fullName}
                        </p>
                        <p className="text-sky-700 mt-0.5">
                          {v.activeTrip.tripCode} • {v.activeTrip.destination}
                        </p>
                      </div>
                    )}

                    {v.activeMaintenance && (
                      <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 text-xs text-amber-950">
                        <p className="font-bold flex items-center gap-1">
                          <Wrench className="w-3.5 h-3.5" />
                          ส่งซ่อมอยู่ ({v.activeMaintenance.maintenanceCode}):{" "}
                          {v.activeMaintenance.vendorName}
                        </p>
                        <p className="text-amber-800 mt-0.5">
                          {v.activeMaintenance.description}
                        </p>
                      </div>
                    )}

                    {/* Mileage & Document Expiry */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Gauge className="w-4 h-4 text-sky-600 shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block">
                            ไมล์ล่าสุด / รอบเช็ก
                          </span>
                          <strong>
                            {v.currentMileage.toLocaleString()} /{" "}
                            {v.nextServiceMileage?.toLocaleString() || "-"} กม.
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="text-[10px] text-slate-400 block">
                            ภาษี / ประกันหมดอายุ
                          </span>
                          <strong>
                            {v.taxExpiryDate
                              ? formatBangkokDateTime(v.taxExpiryDate).slice(0, 10)
                              : "-"}{" "}
                            /{" "}
                            {v.insuranceExpiryDate
                              ? formatBangkokDateTime(v.insuranceExpiryDate).slice(
                                  0,
                                  10,
                                )
                              : "-"}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {v.alerts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {v.alerts.map((a) => (
                          <span
                            key={a.code}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                              a.level === "DANGER"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {a.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Admin Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {v.status === "MAINTENANCE" ? (
                      <Link
                        href="/fleet/maintenance"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        ไปหน้ารับรถกลับจากซ่อม
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMaintTarget(v);
                          setMaintType("REPAIR");
                          setMaintVendor("");
                          setMaintDesc("");
                          setMaintExpected("");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        กดส่งซ่อม (ล็อกรถ)
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVehicle(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบรถ
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Company Vehicle Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                {editingId ? "แก้ไขข้อมูลรถบริษัท" : "เพิ่มรถบริษัทเข้าสู่ระบบ"}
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
              className="p-5 overflow-y-auto space-y-3.5"
            >
              {formError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-semibold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    โซนรถที่สังกัด *
                  </label>
                  <select
                    required
                    disabled={isZoneLocked}
                    value={form.zoneId}
                    onChange={(e) => setForm({ ...form, zoneId: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none disabled:bg-slate-100"
                  >
                    <option value="">-- เลือกโซน --</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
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
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขทะเบียนรถ *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.licensePlate}
                    onChange={(e) =>
                      setForm({ ...form, licensePlate: e.target.value })
                    }
                    placeholder="เช่น กท 5001"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-bold outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    จังหวัด *
                  </label>
                  <ProvinceSelect
                    value={form.province}
                    onChange={(p) => setForm({ ...form, province: p })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ยี่ห้อ / รุ่น *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brandModel}
                    onChange={(e) =>
                      setForm({ ...form, brandModel: e.target.value })
                    }
                    placeholder="เช่น Toyota Corolla Altis"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    สีรถ
                  </label>
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="ขาว / เทา"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เลขไมล์ปัจจุบัน (กม.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.currentMileage}
                    onChange={(e) =>
                      setForm({ ...form, currentMileage: Number(e.target.value) })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    รอบเช็กระยะทุก (กม.)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    value={form.serviceIntervalKm}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        serviceIntervalKm: Number(e.target.value),
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ไมล์เช็กระยะถัดไป
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.nextServiceMileage}
                    onChange={(e) =>
                      setForm({ ...form, nextServiceMileage: e.target.value })
                    }
                    placeholder="คำนวณอัตโนมัติ"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    วันหมดอายุภาษี
                  </label>
                  <input
                    type="date"
                    value={form.taxExpiryDate}
                    onChange={(e) =>
                      setForm({ ...form, taxExpiryDate: e.target.value })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    วันหมดอายุ พ.ร.บ.
                  </label>
                  <input
                    type="date"
                    value={form.prbExpiryDate}
                    onChange={(e) =>
                      setForm({ ...form, prbExpiryDate: e.target.value })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    วันหมดอายุประกันภัย
                  </label>
                  <input
                    type="date"
                    value={form.insuranceExpiryDate}
                    onChange={(e) =>
                      setForm({ ...form, insuranceExpiryDate: e.target.value })
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    บริษัทประกันภัย
                  </label>
                  <input
                    type="text"
                    value={form.insuranceCompany}
                    onChange={(e) =>
                      setForm({ ...form, insuranceCompany: e.target.value })
                    }
                    placeholder="เช่น วิริยะประกันภัย ชั้น 1"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    รหัสทรัพย์สิน (Asset Code)
                  </label>
                  <input
                    type="text"
                    value={form.assetCode}
                    onChange={(e) =>
                      setForm({ ...form, assetCode: e.target.value })
                    }
                    placeholder="เช่น FLEET-HQ-04"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm cursor-pointer"
                >
                  {saving
                    ? "กำลังบันทึก..."
                    : editingId
                      ? "บันทึกการแก้ไข"
                      : "เพิ่มรถบริษัทเข้าสู่ระบบ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send to Maintenance Modal */}
      {maintTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-amber-700 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">
                ส่งรถซ่อม / เข้าศูนย์ ({maintTarget.licensePlate})
              </h2>
              <button
                type="button"
                onClick={() => setMaintTarget(null)}
                className="text-amber-100 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSendMaintenance} className="p-5 space-y-3.5">
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                เมื่อยืนยันส่งซ่อม ระบบจะ<strong>ล็อกรถคันนี้ทันที</strong> ไม่ให้พนักงานจองหรือเบิกใช้ได้ในรอบถัดไปจนกว่า Admin จะกดรับรถกลับจากซ่อม
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ประเภทงานซ่อม
                </label>
                <select
                  value={maintType}
                  onChange={(e) => setMaintType(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  <option value="SCHEDULED_SERVICE">เช็กระยะตามกำหนด</option>
                  <option value="REPAIR">ซ่อมบำรุงทั่วไป</option>
                  <option value="ACCIDENT_REPAIR">ซ่อมจากอุบัติเหตุ / เคลมประกัน</option>
                  <option value="TIRE_BATTERY">เปลี่ยนยาง / แบตเตอรี่</option>
                  <option value="OTHER">อื่นๆ</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ชื่อศูนย์บริการ / อู่ซ่อม *
                </label>
                <input
                  type="text"
                  required
                  value={maintVendor}
                  onChange={(e) => setMaintVendor(e.target.value)}
                  placeholder="เช่น ศูนย์โตโยต้า บางนา"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  อาการ / รายการซ่อม *
                </label>
                <input
                  type="text"
                  required
                  value={maintDesc}
                  onChange={(e) => setMaintDesc(e.target.value)}
                  placeholder="เช่น เช็กระยะ 50,000 กม. + เปลี่ยนน้ำมันเครื่อง"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  กำหนดรับรถกลับ (ถ้ามี)
                </label>
                <input
                  type="date"
                  value={maintExpected}
                  onChange={(e) => setMaintExpected(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMaintTarget(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm cursor-pointer"
                >
                  {saving ? "กำลังบันทึก..." : "ยืนยันส่งซ่อม (ล็อกรถ)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Fleet Zone Modal (Super Admin) */}
      {zoneModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="font-bold text-base">สร้างโซนรถบริษัทใหม่</h2>
              <button
                type="button"
                onClick={() => setZoneModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateZone} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รหัสโซน (ภาษาอังกฤษ/ตัวเลข) *
                </label>
                <input
                  type="text"
                  required
                  value={newZoneCode}
                  onChange={(e) => setNewZoneCode(e.target.value)}
                  placeholder="เช่น BRANCH_NORTH"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ชื่อโซนรถ *
                </label>
                <input
                  type="text"
                  required
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder="เช่น โซนสาขาเชียงใหม่"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoneModalOpen(false)}
                  className="h-11 px-4 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-11 rounded-xl bg-slate-900 text-white font-bold text-sm cursor-pointer"
                >
                  สร้างโซน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
