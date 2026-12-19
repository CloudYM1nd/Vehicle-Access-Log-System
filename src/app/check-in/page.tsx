"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Car,
  Bike,
  Truck,
  CarTaxiFront,
  CircleHelp,
  Camera,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Trash2,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import {
  PhotoCaptureModal,
  type CapturedPhotoResult,
} from "@/components/PhotoCaptureModal";
import {
  COMMON_OFFICE_DEPARTMENTS,
  QUICK_OFFICE_PURPOSES,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
  type VehicleTypeKey,
} from "@/lib/constants";

interface MatchedVehicle {
  id: string;
  licensePlate: string;
  province: string;
  vehicleType: VehicleTypeKey;
  category: "EMPLOYEE" | "COMPANY" | "VIP" | "BLACKLIST";
  brandModel?: string | null;
  color?: string | null;
  ownerName: string;
  department?: string | null;
  notes?: string | null;
}

const VEHICLE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  CAR: Car,
  MOTORCYCLE: Bike,
  PICKUP_TRUCK: Truck,
  TAXI_RIDER: CarTaxiFront,
  OTHER: CircleHelp,
};

function CheckInFormContent() {
  const searchParams = useSearchParams();
  const prefillVehicleId = searchParams.get("vehicleId");

  const [licensePlate, setLicensePlate] = useState("");
  const [province, setProvince] = useState("กรุงเทพมหานคร");
  const [vehicleType, setVehicleType] = useState<VehicleTypeKey>("CAR");
  const [purpose, setPurpose] = useState<string>(QUICK_OFFICE_PURPOSES[0]);
  const [destination, setDestination] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [visitorName, setVisitorName] = useState("");
  const [notes, setNotes] = useState("");
  const [registeredVehicleId, setRegisteredVehicleId] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchedVehicle | null>(null);

  const [suggestions, setSuggestions] = useState<MatchedVehicle[]>([]);
  const [vehiclePhoto, setVehiclePhoto] = useState<CapturedPhotoResult | null>(null);
  const [idCardPhoto, setIdCardPhoto] = useState<CapturedPhotoResult | null>(null);
  const [photoModalKind, setPhotoModalKind] = useState<
    "VEHICLE_PHOTO" | "ID_CARD_PHOTO" | null
  >(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<{
    logCode: string;
    licensePlate: string;
    province: string;
  } | null>(null);

  // Prefill when launched via "บันทึกเข้าด่วน" from /vehicles
  useEffect(() => {
    if (!prefillVehicleId) return;
    fetch(`/api/vehicles/${prefillVehicleId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.item) {
          applyRegisteredVehicle(data.item);
        }
      })
      .catch(() => {});
  }, [prefillVehicleId]);

  // Live auto-match registered vehicles as guard types license plate
  useEffect(() => {
    const q = licensePlate.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(() => {
      fetch(`/api/vehicles?activeOnly=true&q=${encodeURIComponent(q)}`)
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .then((data) => {
          setSuggestions((data.items || []).slice(0, 5));
        })
        .catch(() => {});
    }, 180);

    return () => clearTimeout(timer);
  }, [licensePlate]);

  function applyRegisteredVehicle(v: MatchedVehicle) {
    setLicensePlate(v.licensePlate);
    setProvince(v.province);
    setVehicleType(v.vehicleType);
    setRegisteredVehicleId(v.id);
    setSelectedMatch(v);
    if (v.category !== "BLACKLIST") {
      setPurpose("พนักงาน / รถประจำ");
      setDestination(v.department || "");
      setVisitorName(v.ownerName);
      setContactPerson(v.ownerName);
    }
    setSuggestions([]);
  }

  function resetForm() {
    setLicensePlate("");
    setProvince("กรุงเทพมหานคร");
    setVehicleType("CAR");
    setPurpose(QUICK_OFFICE_PURPOSES[0]);
    setDestination("");
    setContactPerson("");
    setVisitorName("");
    setNotes("");
    setRegisteredVehicleId(null);
    setSelectedMatch(null);
    setVehiclePhoto(null);
    setIdCardPhoto(null);
    setSuggestions([]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          licensePlate,
          province,
          vehicleType,
          purpose,
          destination,
          contactPerson,
          visitorName,
          notes,
          registeredVehicleId,
          vehiclePhoto,
          idCardPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ไม่สามารถบันทึกข้อมูลได้");
        return;
      }

      setLastCreated({
        logCode: data.item.logCode,
        licensePlate: data.item.licensePlate,
        province: data.item.province,
      });
      resetForm();
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSubmitting(false);
    }
  }

  const blacklistHit =
    selectedMatch?.category === "BLACKLIST"
      ? selectedMatch
      : suggestions.find((s) => s.category === "BLACKLIST");

  return (
    <AppShell
      title="บันทึกรถขาเข้า (Check-in)"
      subtitle="กรอกไว 15–30 วินาที • ดึงข้อมูลรถประจำอัตโนมัติ • รองรับถ่ายภาพ PDPA"
      headerAction={
        <Link
          href="/inside"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition"
        >
          <span>รถอยู่ด้านใน</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      }
    >
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Success banner */}
        {lastCreated && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-emerald-900 text-sm sm:text-base">
                  บันทึกรถขาเข้าสำเร็จ — รหัส {lastCreated.logCode}
                </p>
                <p className="text-xs sm:text-sm text-emerald-700 mt-0.5">
                  ทะเบียน <strong>{lastCreated.licensePlate}</strong> (
                  {lastCreated.province}) เปลี่ยนสถานะเป็น{" "}
                  <strong>อยู่ด้านใน</strong> แล้ว
                </p>
              </div>
            </div>
            <Link
              href="/inside"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shrink-0"
            >
              ดูรายการรถอยู่ด้านใน
            </Link>
          </div>
        )}

        {/* Blacklist Alert Banner */}
        {blacklistHit && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-600 text-white p-4 shadow-md flex items-start gap-3"
          >
            <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-base">
                แจ้งเตือนรถเฝ้าระวัง / ห้ามเข้า (BLACKLIST):{" "}
                {blacklistHit.licensePlate} ({blacklistHit.province})
              </p>
              <p className="text-sm text-rose-100 mt-0.5">
                {blacklistHit.notes ||
                  "กรุณาตรวจสอบกับหัวหน้า รปภ. หรือฝ่ายบริหารก่อนอนุญาตให้เข้าพื้นที่"}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium"
            >
              {error}
            </div>
          )}

          {/* Section 1: License Plate + Province + Whitelist Auto-match */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                1. ข้อมูลทะเบียนรถและจังหวัด
              </h2>
              {selectedMatch && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                  <Sparkles className="w-3.5 h-3.5" />
                  เชื่อมทะเบียนรถในระบบแล้ว
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <label
                  htmlFor="checkin-plate"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  เลขทะเบียนรถ * (พิมพ์บางส่วนเพื่อดึงรถประจำ)
                </label>
                <input
                  id="checkin-plate"
                  type="text"
                  required
                  value={licensePlate}
                  onChange={(e) => {
                    setLicensePlate(e.target.value);
                    setRegisteredVehicleId(null);
                    setSelectedMatch(null);
                  }}
                  placeholder="เช่น กข 1234 หรือ 3กท 8899"
                  className="w-full h-12 px-4 rounded-xl border-2 border-slate-300 focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 outline-none text-lg font-bold tracking-wide text-slate-900"
                />
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="checkin-province"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  จังหวัด *
                </label>
                <ProvinceSelect
                  id="checkin-province"
                  value={province}
                  onChange={setProvince}
                />
              </div>
            </div>

            {/* Registered Vehicle Suggestions */}
            {suggestions.length > 0 && !selectedMatch && (
              <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3 space-y-2">
                <p className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                  พบทะเบียนรถในระบบ — แตะเพื่อกรอกข้อมูลอัตโนมัติ:
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {suggestions.map((v) => {
                    const cat = VEHICLE_CATEGORY_OPTIONS.find(
                      (c) => c.value === v.category,
                    );
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => applyRegisteredVehicle(v)}
                        className={`w-full text-left p-2.5 rounded-xl border bg-white hover:bg-sky-50 transition flex items-center justify-between gap-2 cursor-pointer ${
                          v.category === "BLACKLIST"
                            ? "border-rose-300 bg-rose-50/40"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">
                              {v.licensePlate}
                            </span>
                            <span className="text-xs text-slate-500">
                              {v.province}
                            </span>
                            {cat && (
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cat.badgeClass}`}
                              >
                                {cat.shortLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 truncate mt-0.5">
                            {v.ownerName}
                            {v.department ? ` • ${v.department}` : ""}
                            {v.brandModel ? ` (${v.brandModel})` : ""}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-sky-700 shrink-0">
                          เลือก
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Vehicle Type Tiles */}
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">
                ประเภทรถ *
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {VEHICLE_TYPE_OPTIONS.map((opt) => {
                  const Icon = VEHICLE_ICONS[opt.value] || Car;
                  const active = vehicleType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setVehicleType(opt.value)}
                      className={`min-h-[56px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                        active
                          ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-center leading-tight">
                        {opt.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 2: Purpose & Contact */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              2. วัตถุประสงค์และจุดหมายปลายทาง
            </h2>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">
                เลือกปุ่มกดด่วน *
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_OFFICE_PURPOSES.map((p) => {
                  const active = purpose === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPurpose(p)}
                      className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        active
                          ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
              <input
                id="checkin-purpose"
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="หรือพิมพ์วัตถุประสงค์เพิ่มเติม..."
                className="mt-2.5 w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 outline-none text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="checkin-destination"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  แผนก / ชั้น / ห้องประชุม
                </label>
                <input
                  id="checkin-destination"
                  type="text"
                  list="office-departments-list"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="เช่น ฝ่ายบุคคล (HR) หรือ ชั้น 3"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
                <datalist id="office-departments-list">
                  {COMMON_OFFICE_DEPARTMENTS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="checkin-contact"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  ผู้ติดต่อ (พนักงานที่ไปพบ)
                </label>
                <input
                  id="checkin-contact"
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="ชื่อพนักงานหรือแผนกที่ติดต่อ"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="checkin-visitor"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  ชื่อผู้มาติดต่อ / บริษัทผู้มาเยือน
                </label>
                <input
                  id="checkin-visitor"
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="ไม่บังคับ (กรอกเพื่อค้นหาย้อนหลังง่าย)"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="checkin-notes"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  หมายเหตุหน้างาน
                </label>
                <input
                  id="checkin-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="เช่น แลกบัตร #08, ขนของหนัก"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-sky-600 outline-none text-sm"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Photo & PDPA Evidence */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                3. หลักฐานภาพถ่าย (ไม่บังคับ • ปลอดภัยตาม PDPA)
              </h2>
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />
                เก็บแยกส่วนตัวและลบอัตโนมัติ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Vehicle Photo */}
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    รูปรถ / ป้ายทะเบียน
                  </span>
                  {vehiclePhoto && (
                    <button
                      type="button"
                      onClick={() => setVehiclePhoto(null)}
                      className="text-xs text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบภาพ
                    </button>
                  )}
                </div>

                {vehiclePhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={vehiclePhoto.dataUrl}
                    alt="ตัวอย่างรูปรถ"
                    className="w-full h-36 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhotoModalKind("VEHICLE_PHOTO")}
                    className="w-full h-24 rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-500 bg-white flex flex-col items-center justify-center gap-1.5 text-slate-600 hover:text-sky-700 transition cursor-pointer"
                  >
                    <Camera className="w-6 h-6" />
                    <span className="text-xs font-semibold">
                      ถ่ายรูปรถ / ป้ายทะเบียน
                    </span>
                  </button>
                )}
              </div>

              {/* ID Card Photo with PDPA Masking */}
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    รูปบัตรประชาชน / ใบขับขี่ (คาดปิด PDPA)
                  </span>
                  {idCardPhoto && (
                    <button
                      type="button"
                      onClick={() => setIdCardPhoto(null)}
                      className="text-xs text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบภาพ
                    </button>
                  )}
                </div>

                {idCardPhoto ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={idCardPhoto.dataUrl}
                      alt="ตัวอย่างรูปบัตร"
                      className="w-full h-36 object-cover rounded-lg border border-slate-200"
                    />
                    {idCardPhoto.isMasked && (
                      <span className="absolute bottom-2 left-2 bg-slate-900/85 text-emerald-300 text-[11px] font-semibold px-2 py-0.5 rounded-md">
                        คาดแถบ PDPA แล้ว
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhotoModalKind("ID_CARD_PHOTO")}
                    className="w-full h-24 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-white flex flex-col items-center justify-center gap-1.5 text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                  >
                    <Camera className="w-6 h-6" />
                    <span className="text-xs font-semibold">
                      ถ่ายรูปบัตร + คาดปิดเลขบัตร
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Submit Action Bar */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="h-14 px-5 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm cursor-pointer"
            >
              ล้างฟอร์ม
            </button>
            <button
              id="checkin-submit-btn"
              type="submit"
              disabled={submitting}
              className="flex-1 h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 text-white font-bold text-base sm:text-lg shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-6 h-6" />
              {submitting ? "กำลังบันทึกขาเข้า..." : "บันทึกรถขาเข้าทันที"}
            </button>
          </div>
        </form>
      </div>

      <PhotoCaptureModal
        open={photoModalKind !== null}
        kind={photoModalKind || "VEHICLE_PHOTO"}
        onClose={() => setPhotoModalKind(null)}
        onConfirm={(result) => {
          if (photoModalKind === "VEHICLE_PHOTO") {
            setVehiclePhoto(result);
          } else if (photoModalKind === "ID_CARD_PHOTO") {
            setIdCardPhoto(result);
          }
        }}
      />
    </AppShell>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">กำลังโหลดหน้าบันทึกขาเข้า...</div>}>
      <CheckInFormContent />
    </Suspense>
  );
}
