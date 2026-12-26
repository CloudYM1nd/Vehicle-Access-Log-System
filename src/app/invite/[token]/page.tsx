"use client";

import { use, useEffect, useState } from "react";
import {
  CheckCircle2,
  QrCode,
  CalendarClock,
  Building2,
  CarFront,
  AlertCircle,
  UserCheck,
} from "lucide-react";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { PRE_REG_STATUS_META, VEHICLE_TYPE_OPTIONS } from "@/lib/constants";
import { formatBangkokDateTime } from "@/lib/log-id";

interface PublicInviteData {
  preRegCode: string;
  type: "SINGLE_VISIT" | "MULTI_DAY";
  status: string;
  visitorName?: string | null;
  visitorCompany?: string | null;
  visitorPhone?: string | null;
  visitorEmail?: string | null;
  expectedPlate?: string | null;
  expectedProvince?: string | null;
  expectedVehicleType?: string | null;
  purpose: string;
  destination?: string | null;
  validFrom: string;
  validUntil: string;
  maxEntries: number;
  usedEntries: number;
  notes?: string | null;
  hostUser?: { fullName: string; department?: string | null };
  defaultStampPolicy?: { label: string } | null;
}

export default function PublicInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [companyName, setCompanyName] = useState("");
  const [item, setItem] = useState<PublicInviteData | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [visitorName, setVisitorName] = useState("");
  const [visitorCompany, setVisitorCompany] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [expectedPlate, setExpectedPlate] = useState("");
  const [expectedProvince, setExpectedProvince] = useState("กรุงเทพมหานคร");
  const [expectedVehicleType, setExpectedVehicleType] = useState("CAR");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/public/invite/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "ไม่พบคำเชิญลงทะเบียนล่วงหน้า");
          return;
        }
        setCompanyName(data.companyName || "");
        setItem(data.item);
        setQrDataUrl(data.qrDataUrl || null);
        setVisitorName(data.item.visitorName || "");
        setVisitorCompany(data.item.visitorCompany || "");
        setVisitorPhone(data.item.visitorPhone || "");
        setVisitorEmail(data.item.visitorEmail || "");
        setExpectedPlate(data.item.expectedPlate || "");
        setExpectedProvince(data.item.expectedProvince || "กรุงเทพมหานคร");
        setExpectedVehicleType(data.item.expectedVehicleType || "CAR");
        setNotes(data.item.notes || "");
      })
      .catch(() => setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้"))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/invite/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorName,
          visitorCompany: visitorCompany || null,
          visitorPhone,
          visitorEmail: visitorEmail || null,
          expectedPlate: expectedPlate || null,
          expectedProvince: expectedPlate ? expectedProvince : null,
          expectedVehicleType: expectedPlate ? expectedVehicleType : null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "ไม่สามารถบันทึกข้อมูลได้");
        return;
      }
      setItem((prev) => (prev ? { ...prev, ...data.item } : data.item));
      setQrDataUrl(data.qrDataUrl || null);
    } catch {
      setSubmitError("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <p className="text-slate-600 font-medium">กำลังโหลดข้อมูลคำเชิญ...</p>
      </main>
    );
  }

  if (error || !item) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">ไม่พบลิงก์คำเชิญ</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </main>
    );
  }

  const statusMeta = PRE_REG_STATUS_META[item.status] || {
    label: item.status,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  };

  return (
    <main className="min-h-screen bg-slate-100 py-6 px-4">
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        <header className="bg-slate-900 text-white px-5 py-5 space-y-1">
          <p className="text-xs text-sky-300 font-semibold uppercase tracking-wider">
            Visitor Pre-Registration Pass
          </p>
          <h1 className="text-lg font-bold">{companyName || "ระบบผู้มาติดต่อ"}</h1>
          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-xs text-slate-300">
              {item.preRegCode}
            </span>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>
        </header>

        <div className="p-5 space-y-5">
          {/* Host & Visit Summary */}
          <section className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5 text-slate-700">
            <p className="flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                ผู้เชิญ: <strong className="text-slate-900">{item.hostUser?.fullName || "-"}</strong>
                {item.hostUser?.department ? ` (${item.hostUser.department})` : ""}
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                วัตถุประสงค์: <strong className="text-slate-900">{item.purpose}</strong>
                {item.destination ? ` • ${item.destination}` : ""}
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                ใช้ได้ตั้งแต่ {formatBangkokDateTime(item.validFrom)} ถึง{" "}
                {formatBangkokDateTime(item.validUntil)} ({item.usedEntries}/{item.maxEntries} ครั้ง)
              </span>
            </p>
            {item.defaultStampPolicy && (
              <p className="text-emerald-700 font-semibold pt-0.5">
                ✓ สิทธิ์จอดรถล่วงหน้า: {item.defaultStampPolicy.label}
              </p>
            )}
          </section>

          {/* Show QR Code when ACTIVE or USED */}
          {qrDataUrl && (item.status === "ACTIVE" || item.status === "USED") ? (
            <section className="text-center space-y-3 border-t border-slate-100 pt-4">
              <div className="inline-flex items-center gap-1.5 text-emerald-700 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                <span>ลงทะเบียนเรียบร้อย — แสดง QR นี้ที่ป้อม รปภ. หรือจุดต้อนรับ</span>
              </div>
              <div className="inline-block p-4 bg-white rounded-2xl border-2 border-slate-900 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR Code สำหรับ ${item.preRegCode}`}
                  className="w-56 h-56 mx-auto"
                />
                <p className="font-mono font-bold text-sm text-slate-900 mt-2">
                  {item.preRegCode}
                </p>
              </div>
              <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-left text-xs space-y-1 text-slate-700">
                <p>
                  <strong>ชื่อผู้มาติดต่อ:</strong> {item.visitorName || "-"}
                  {item.visitorCompany ? ` (${item.visitorCompany})` : ""}
                </p>
                {item.expectedPlate && (
                  <p className="flex items-center gap-1">
                    <CarFront className="w-3.5 h-3.5 text-sky-700" />
                    <strong>ทะเบียนรถที่แจ้ง:</strong> {item.expectedPlate}{" "}
                    {item.expectedProvince || ""}
                  </p>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                แนะนำให้บันทึกภาพหน้าจอ (Screenshot) เก็บไว้เพื่อความรวดเร็วที่จุดตรวจ
              </p>
            </section>
          ) : item.status === "DRAFT_INVITE" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <QrCode className="w-4 h-4 text-sky-600" />
                <span>กรอกข้อมูลผู้มาติดต่อเพื่อรับ QR Code</span>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-sm"
                >
                  {submitError}
                </div>
              )}

              <div>
                <label
                  htmlFor="guest-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ชื่อ-นามสกุลผู้มาติดต่อ *
                </label>
                <input
                  id="guest-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="guest-company"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    บริษัท / หน่วยงาน
                  </label>
                  <input
                    id="guest-company"
                    type="text"
                    autoComplete="organization"
                    value={visitorCompany}
                    onChange={(e) => setVisitorCompany(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="guest-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    เบอร์โทรศัพท์ *
                  </label>
                  <input
                    id="guest-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="guest-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  อีเมล (ไม่บังคับ)
                </label>
                <input
                  id="guest-email"
                  type="email"
                  autoComplete="email"
                  value={visitorEmail}
                  onChange={(e) => setVisitorEmail(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                />
              </div>

              <fieldset className="rounded-xl border border-slate-200 p-3.5 space-y-3">
                <legend className="text-xs font-bold text-slate-700 px-1">
                  ข้อมูลยานพาหนะ (กรอกเฉพาะกรณีนำรถเข้าพื้นที่)
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="guest-plate"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      เลขทะเบียนรถ
                    </label>
                    <input
                      id="guest-plate"
                      type="text"
                      value={expectedPlate}
                      onChange={(e) => setExpectedPlate(e.target.value)}
                      placeholder="เช่น กข 1234"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="guest-province"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      จังหวัด
                    </label>
                    <ProvinceSelect
                      id="guest-province"
                      value={expectedProvince}
                      onChange={setExpectedProvince}
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="guest-vtype"
                    className="block text-xs font-semibold text-slate-600 mb-1"
                  >
                    ประเภทรถ
                  </label>
                  <select
                    id="guest-vtype"
                    value={expectedVehicleType}
                    onChange={(e) => setExpectedVehicleType(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-base outline-none"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </fieldset>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-base cursor-pointer"
              >
                {submitting ? "กำลังออก QR Code..." : "ยืนยันลงทะเบียนและรับ QR Pass"}
              </button>
            </form>
          ) : (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-center text-sm text-rose-800">
              คำเชิญนี้ไม่สามารถใช้งานได้แล้ว ({statusMeta.label})
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
