"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  QrCode,
  Stamp,
  Plus,
  Copy,
  CheckCircle2,
  XCircle,
  Ban,
  CarFront,
  ExternalLink,
  X,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import {
  PRE_REG_STATUS_META,
  QUICK_OFFICE_PURPOSES,
  VEHICLE_TYPE_OPTIONS,
  VISITOR_PASS_STATUS_META,
} from "@/lib/constants";
import { formatBangkokDateTime } from "@/lib/log-id";

interface StampPolicyOption {
  id: string;
  code: string;
  label: string;
  freeMinutes: number;
  waiveAllFee: boolean;
}

interface PreRegItem {
  id: string;
  preRegCode: string;
  inviteToken: string;
  type: "SINGLE_VISIT" | "MULTI_DAY";
  status: string;
  visitorName?: string | null;
  visitorCompany?: string | null;
  visitorPhone?: string | null;
  expectedPlate?: string | null;
  expectedProvince?: string | null;
  purpose: string;
  destination?: string | null;
  validFrom: string;
  validUntil: string;
  maxEntries: number;
  usedEntries: number;
  defaultStampPolicy?: { id: string; label: string } | null;
  hostUser?: { fullName: string; department?: string | null };
}

interface VisitorPassItem {
  id: string;
  passCode: string;
  publicToken: string;
  entryMode: string;
  status: string;
  visitorName: string;
  visitorCompany?: string | null;
  visitorPhone?: string | null;
  purpose: string;
  destination?: string | null;
  hostName?: string | null;
  hostDepartment?: string | null;
  gateCheckInAt?: string | null;
  lobbyCheckInAt?: string | null;
  createdAt: string;
  appliedStampPolicy?: StampPolicyOption | null;
  vehicleLog?: {
    logCode: string;
    licensePlate: string;
    province: string;
    status: string;
  } | null;
}

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function StaffPortalPage() {
  const [activeTab, setActiveTab] = useState<"ESTAMP" | "PREREG">("ESTAMP");
  const [passes, setPasses] = useState<VisitorPassItem[]>([]);
  const [preRegs, setPreRegs] = useState<PreRegItem[]>([]);
  const [policies, setPolicies] = useState<StampPolicyOption[]>([]);
  const [selectedPolicyByPass, setSelectedPolicyByPass] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Pre-Register Form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [mode, setMode] = useState<"DIRECT" | "SELF_REGISTER_LINK">("DIRECT");
  const [type, setType] = useState<"SINGLE_VISIT" | "MULTI_DAY">("SINGLE_VISIT");
  const [visitorName, setVisitorName] = useState("");
  const [visitorCompany, setVisitorCompany] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [expectedPlate, setExpectedPlate] = useState("");
  const [expectedProvince, setExpectedProvince] = useState("กรุงเทพมหานคร");
  const [expectedVehicleType, setExpectedVehicleType] = useState("CAR");
  const [purpose, setPurpose] = useState<string>(QUICK_OFFICE_PURPOSES[0]);
  const [destination, setDestination] = useState("");
  const [validFrom, setValidFrom] = useState(() => toLocalDateTimeInput(new Date()));
  const [validUntil, setValidUntil] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 8 * 60 * 60 * 1000)),
  );
  const [maxEntries, setMaxEntries] = useState(1);
  const [requirePreApproval, setRequirePreApproval] = useState(false);
  const [defaultStampPolicyId, setDefaultStampPolicyId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // QR Modal state
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);
  const [qrModal, setQrModal] = useState<{
    code: string;
    visitorName: string;
    qrDataUrl: string;
    inviteUrl: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [passRes, preRes, polRes] = await Promise.all([
        fetch("/api/visitors"),
        fetch("/api/pre-registrations"),
        fetch("/api/parking/policies?forMyRole=true"),
      ]);
      if (passRes.ok) {
        const d = await passRes.json();
        setPasses(d.items || []);
      }
      if (preRes.ok) {
        const d = await preRes.json();
        setPreRegs(d.items || []);
      }
      if (polRes.ok) {
        const d = await polRes.json();
        const list: StampPolicyOption[] = d.policies || [];
        setPolicies(list);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (qrModal && qrDialogRef.current && !qrDialogRef.current.open) {
      qrDialogRef.current.showModal();
    }
  }, [qrModal]);

  function closeQrModal() {
    qrDialogRef.current?.close();
    setQrModal(null);
  }

  async function handleEStamp(
    passId: string,
    action: "PRE_ENTRY_APPROVE" | "PRE_ENTRY_REJECT" | "EXIT_PARKING_STAMP",
  ) {
    setBusyId(passId);
    try {
      const chosenPolicyId =
        selectedPolicyByPass[passId] || policies[0]?.id || undefined;
      const res = await fetch(`/api/visitors/${passId}/estamp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          stampPolicyId:
            action === "EXIT_PARKING_STAMP" ? chosenPolicyId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "ดำเนินการ E-Stamp ไม่สำเร็จ");
        return;
      }
      setToast(
        action === "PRE_ENTRY_APPROVE"
          ? "อนุมัติให้ผู้มาติดต่อเข้าพื้นที่เรียบร้อยแล้ว"
          : action === "PRE_ENTRY_REJECT"
            ? "บันทึกปฏิเสธการเข้าพื้นที่เรียบร้อยแล้ว"
            : `ประทับตรา E-Stamp เรียบร้อย (${data.item?.appliedStampPolicy?.label || ""})`,
      );
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreatePreReg(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/pre-registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          type,
          visitorName: visitorName.trim() || null,
          visitorCompany: visitorCompany.trim() || null,
          visitorPhone: visitorPhone.trim() || null,
          visitorEmail: visitorEmail.trim() || null,
          expectedPlate: expectedPlate.trim() || null,
          expectedProvince: expectedPlate.trim() ? expectedProvince : null,
          expectedVehicleType: expectedPlate.trim() ? expectedVehicleType : null,
          purpose,
          destination: destination.trim() || null,
          validFrom: new Date(validFrom).toISOString(),
          validUntil: new Date(validUntil).toISOString(),
          maxEntries: type === "MULTI_DAY" ? maxEntries : 1,
          requirePreApproval,
          defaultStampPolicyId: defaultStampPolicyId || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "สร้างคำเชิญล่วงหน้าไม่สำเร็จ");
        return;
      }
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const inviteUrl = `${origin}${data.invitePath}`;
      setQrModal({
        code: data.item.preRegCode,
        visitorName: data.item.visitorName || "ลิงก์สำหรับผู้มาติดต่อกรอกเอง",
        qrDataUrl: data.qrDataUrl,
        inviteUrl,
      });
      setToast(`สร้าง Pre-Register ${data.item.preRegCode} เรียบร้อยแล้ว`);
      setShowCreateForm(false);
      setVisitorName("");
      setVisitorCompany("");
      setVisitorPhone("");
      setVisitorEmail("");
      setExpectedPlate("");
      setNotes("");
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function openExistingQr(pre: PreRegItem) {
    const res = await fetch(`/api/pre-registrations/${pre.id}`);
    if (!res.ok) return;
    const data = await res.json();
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    setQrModal({
      code: data.item.preRegCode,
      visitorName: data.item.visitorName || "รอผู้มาติดต่อกรอกข้อมูล",
      qrDataUrl: data.qrDataUrl,
      inviteUrl: `${origin}${data.invitePath}`,
    });
  }

  async function handleCancelPreReg(id: string) {
    const res = await fetch(`/api/pre-registrations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CANCEL" }),
    });
    if (res.ok) {
      setToast("ยกเลิกรายการ Pre-Register เรียบร้อยแล้ว");
      await loadAll();
    }
  }

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast("คัดลอกลิงก์ลงคลิปบอร์ดแล้ว");
    } catch {
      setToast("ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกลิงก์ด้วยตนเอง");
    }
  }

  const pendingCount = passes.filter(
    (p) => p.status === "PENDING_HOST_APPROVAL",
  ).length;
  const activePasses = passes.filter((p) => p.status !== "CHECKED_OUT");

  return (
    <AppShell
      title="พอร์ทัลผู้ติดต่อ — Pre-Register QR & E-Stamp"
      subtitle="ลงทะเบียนผู้มาติดต่อล่วงหน้าเพื่อออก QR Code และกดอนุมัติ / ประทับตรา E-Stamp ลดค่าจอดรถ"
      headerAction={
        <button
          type="button"
          onClick={() => {
            setActiveTab("PREREG");
            setShowCreateForm(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>เชิญผู้มาติดต่อ (QR)</span>
        </button>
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

        {/* Accessible Tabs with non-color underline */}
        <div
          role="tablist"
          aria-label="โหมดพอร์ทัลผู้มาติดต่อ"
          className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ESTAMP"}
            onClick={() => setActiveTab("ESTAMP")}
            className={`relative px-4 py-3 text-sm font-bold whitespace-nowrap inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === "ESTAMP"
                ? "text-sky-700 after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-sky-600"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Stamp className="w-4 h-4" />
            <span>อนุมัติ &amp; ประทับตรา E-Stamp ({activePasses.length})</span>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                รออนุมัติ {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "PREREG"}
            onClick={() => setActiveTab("PREREG")}
            className={`relative px-4 py-3 text-sm font-bold whitespace-nowrap inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === "PREREG"
                ? "text-sky-700 after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-sky-600"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>ลงทะเบียนล่วงหน้า Pre-Register ({preRegs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => void loadAll()}
            title="รีเฟรชข้อมูล"
            className="ml-auto p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* TAB 1: E-STAMP */}
        {activeTab === "ESTAMP" && (
          <div role="tabpanel" className="space-y-3">
            {passes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                <Stamp className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">
                  ยังไม่มีผู้มาติดต่อที่รอการอนุมัติหรือประทับตรา
                </p>
                <p className="text-xs text-slate-500">
                  เมื่อมีผู้มาติดต่อมาพบคุณหรือแผนกของคุณ รายการจะแสดงที่นี่ทันทีเพื่อให้กดอนุมัติหรือประทับตรา E-Stamp
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {passes.map((pass) => {
                  const meta = VISITOR_PASS_STATUS_META[pass.status] || {
                    label: pass.status,
                    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                  };
                  const chosenPolicy =
                    selectedPolicyByPass[pass.id] ||
                    pass.appliedStampPolicy?.id ||
                    policies[0]?.id ||
                    "";

                  return (
                    <article
                      key={pass.id}
                      className={`bg-white rounded-2xl border shadow-xs p-4 space-y-3 ${
                        pass.status === "PENDING_HOST_APPROVAL"
                          ? "border-amber-300 ring-1 ring-amber-100"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-500">
                              {pass.passCode}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <h2 className="font-bold text-base text-slate-900 mt-1">
                            {pass.visitorName}
                            {pass.visitorCompany ? (
                              <span className="text-xs font-normal text-slate-500">
                                {" "}
                                ({pass.visitorCompany})
                              </span>
                            ) : null}
                          </h2>
                        </div>
                        <Link
                          href={`/pass/${pass.publicToken}`}
                          target="_blank"
                          className="text-xs text-sky-700 hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          <span>Digital Pass</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1 text-slate-700">
                        <p>
                          <strong>วัตถุประสงค์:</strong> {pass.purpose}
                          {pass.destination ? ` • ${pass.destination}` : ""}
                        </p>
                        {pass.vehicleLog && (
                          <p className="flex items-center gap-1 font-semibold text-slate-900">
                            <CarFront className="w-3.5 h-3.5 text-sky-600" />
                            ทะเบียนรถ: {pass.vehicleLog.licensePlate} (
                            {pass.vehicleLog.province})
                          </p>
                        )}
                        <p className="text-slate-500">
                          เวลาเข้า:{" "}
                          {formatBangkokDateTime(
                            pass.gateCheckInAt || pass.lobbyCheckInAt || pass.createdAt,
                          )}
                        </p>
                      </div>

                      {/* Pre-entry Approval Buttons */}
                      {pass.status === "PENDING_HOST_APPROVAL" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === pass.id}
                            onClick={() =>
                              void handleEStamp(pass.id, "PRE_ENTRY_APPROVE")
                            }
                            className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            อนุมัติให้เข้าพื้นที่
                          </button>
                          <button
                            type="button"
                            disabled={busyId === pass.id}
                            onClick={() =>
                              void handleEStamp(pass.id, "PRE_ENTRY_REJECT")
                            }
                            className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            ไม่อนุมัติ
                          </button>
                        </div>
                      )}

                      {/* Exit Parking E-Stamp Bar */}
                      {pass.status !== "CHECKED_OUT" &&
                        pass.status !== "REJECTED" &&
                        policies.length > 0 && (
                          <div className="pt-1 border-t border-slate-100 space-y-2">
                            {pass.appliedStampPolicy && (
                              <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4" />
                                ประทับตราแล้ว: {pass.appliedStampPolicy.label}
                              </p>
                            )}
                            <div className="flex flex-col sm:flex-row gap-2">
                              <select
                                aria-label="เลือกสิทธิ์ E-Stamp ค่าจอดรถ"
                                value={chosenPolicy}
                                onChange={(e) =>
                                  setSelectedPolicyByPass((prev) => ({
                                    ...prev,
                                    [pass.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold outline-none"
                              >
                                {policies.map((pol) => (
                                  <option key={pol.id} value={pol.id}>
                                    {pol.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={busyId === pass.id || !chosenPolicy}
                                onClick={() =>
                                  void handleEStamp(pass.id, "EXIT_PARKING_STAMP")
                                }
                                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                              >
                                <Stamp className="w-4 h-4 text-emerald-400" />
                                {pass.appliedStampPolicy
                                  ? "เปลี่ยนตราประทับ"
                                  : "กดประทับตรา E-Stamp"}
                              </button>
                            </div>
                          </div>
                        )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PRE-REGISTER QR */}
        {activeTab === "PREREG" && (
          <div role="tabpanel" className="space-y-4">
            {showCreateForm && (
              <form
                onSubmit={handleCreatePreReg}
                className="bg-white rounded-2xl border border-sky-200 shadow-sm p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-sky-600" />
                    สร้างคำเชิญผู้มาติดต่อล่วงหน้า (Pre-Register QR)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mode Selection */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold text-slate-600">
                    รูปแบบการลงทะเบียน
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label
                      className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 ${
                        mode === "DIRECT"
                          ? "border-sky-600 bg-sky-50"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="prereg-mode"
                        checked={mode === "DIRECT"}
                        onChange={() => setMode("DIRECT")}
                        className="mt-1 accent-sky-600"
                      />
                      <span className="text-xs">
                        <strong className="block text-slate-900">
                          กรอกข้อมูลให้แขกและออก QR ทันที
                        </strong>
                        เหมาะสำหรับแขกที่ทราบชื่อ/ทะเบียนรถแล้ว
                      </span>
                    </label>
                    <label
                      className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 ${
                        mode === "SELF_REGISTER_LINK"
                          ? "border-sky-600 bg-sky-50"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="prereg-mode"
                        checked={mode === "SELF_REGISTER_LINK"}
                        onChange={() => setMode("SELF_REGISTER_LINK")}
                        className="mt-1 accent-sky-600"
                      />
                      <span className="text-xs">
                        <strong className="block text-slate-900">
                          สร้างลิงก์ส่งให้แขกกรอกข้อมูลเอง
                        </strong>
                        เมื่อแขกกรอกครบ ระบบจะออก QR ให้แขกทันที
                      </span>
                    </label>
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pre-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      ชื่อ-นามสกุลผู้มาติดต่อ {mode === "DIRECT" ? "*" : "(ให้แขกกรอกเองได้)"}
                    </label>
                    <input
                      id="pre-name"
                      type="text"
                      required={mode === "DIRECT"}
                      value={visitorName}
                      onChange={(e) => setVisitorName(e.target.value)}
                      placeholder="เช่น คุณสมศักดิ์ ลูกค้า"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-company"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      บริษัท / หน่วยงาน
                    </label>
                    <input
                      id="pre-company"
                      type="text"
                      value={visitorCompany}
                      onChange={(e) => setVisitorCompany(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      เบอร์โทรศัพท์แขก
                    </label>
                    <input
                      id="pre-phone"
                      type="tel"
                      inputMode="tel"
                      value={visitorPhone}
                      onChange={(e) => setVisitorPhone(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      อีเมลแขก (สำหรับส่งลิงก์)
                    </label>
                    <input
                      id="pre-email"
                      type="email"
                      value={visitorEmail}
                      onChange={(e) => setVisitorEmail(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="pre-plate"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      ทะเบียนรถ (ถ้ามี)
                    </label>
                    <input
                      id="pre-plate"
                      type="text"
                      value={expectedPlate}
                      onChange={(e) => setExpectedPlate(e.target.value)}
                      placeholder="เช่น กข 1234"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-prov"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      จังหวัด
                    </label>
                    <ProvinceSelect
                      id="pre-prov"
                      value={expectedProvince}
                      onChange={setExpectedProvince}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-vtype"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      ประเภทรถ
                    </label>
                    <select
                      id="pre-vtype"
                      value={expectedVehicleType}
                      onChange={(e) => setExpectedVehicleType(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-base outline-none"
                    >
                      {VEHICLE_TYPE_OPTIONS.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pre-purpose"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      วัตถุประสงค์ *
                    </label>
                    <input
                      id="pre-purpose"
                      type="text"
                      required
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-dest"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      แผนก / ห้องประชุม / โซน
                    </label>
                    <input
                      id="pre-dest"
                      type="text"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="เช่น ห้องประชุม 2 ชั้น 3"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-sky-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="pre-type"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      ประเภท Pass
                    </label>
                    <select
                      id="pre-type"
                      value={type}
                      onChange={(e) => {
                        const next = e.target.value as "SINGLE_VISIT" | "MULTI_DAY";
                        setType(next);
                        if (next === "MULTI_DAY" && maxEntries < 2) setMaxEntries(5);
                      }}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                    >
                      <option value="SINGLE_VISIT">ใช้ครั้งเดียว (Single)</option>
                      <option value="MULTI_DAY">หลายวัน/ผู้รับเหมา (Multi-Day)</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="pre-from"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      เริ่มใช้ได้ตั้งแต่ *
                    </label>
                    <input
                      id="pre-from"
                      type="datetime-local"
                      required
                      value={validFrom}
                      onChange={(e) => setValidFrom(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-until"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      หมดอายุ *
                    </label>
                    <input
                      id="pre-until"
                      type="datetime-local"
                      required
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pre-max"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      จำนวนครั้งที่เข้าได้
                    </label>
                    <input
                      id="pre-max"
                      type="number"
                      min={1}
                      max={100}
                      disabled={type === "SINGLE_VISIT"}
                      value={type === "SINGLE_VISIT" ? 1 : maxEntries}
                      onChange={(e) => setMaxEntries(Number(e.target.value) || 1)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pre-policy"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      มอบสิทธิ์ E-Stamp ค่าจอดรถล่วงหน้า (ไม่บังคับ)
                    </label>
                    <select
                      id="pre-policy"
                      value={defaultStampPolicyId}
                      onChange={(e) => setDefaultStampPolicyId(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                    >
                      <option value="">ยังไม่มอบสิทธิ์ (ค่อยประทับตราภายหลัง)</option>
                      {policies.map((pol) => (
                        <option key={pol.id} value={pol.id}>
                          {pol.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={requirePreApproval}
                        onChange={(e) => setRequirePreApproval(e.target.checked)}
                        className="w-4 h-4 accent-sky-600"
                      />
                      <span>ต้องรอพนักงานกดอนุมัติอีกครั้งเมื่อแขกมาถึงป้อม</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="min-h-[48px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] px-6 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                  >
                    {submitting ? "กำลังสร้าง..." : "สร้างคำเชิญและออก QR Code"}
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div
                tabIndex={0}
                role="region"
                aria-label="รายการลงทะเบียนผู้มาติดต่อล่วงหน้า"
                className="overflow-x-auto"
              >
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                      <th className="py-3 px-4">รหัส / ผู้มาติดต่อ</th>
                      <th className="py-3 px-4">วัตถุประสงค์ / รถ</th>
                      <th className="py-3 px-4">ช่วงเวลาใช้สิทธิ์</th>
                      <th className="py-3 px-4">สถานะ</th>
                      <th className="py-3 px-4 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preRegs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-10 text-center text-slate-400 text-sm"
                        >
                          ยังไม่มีรายการ Pre-Register — กดปุ่ม &quot;เชิญผู้มาติดต่อ (QR)&quot; ด้านบนเพื่อเริ่มต้น
                        </td>
                      </tr>
                    ) : (
                      preRegs.map((pre) => {
                        const meta = PRE_REG_STATUS_META[pre.status] || {
                          label: pre.status,
                          badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                        };
                        return (
                          <tr key={pre.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <p className="font-mono text-xs font-bold text-sky-700">
                                {pre.preRegCode}
                              </p>
                              <p className="font-bold text-slate-900">
                                {pre.visitorName || "(รอแขกกรอกชื่อเอง)"}
                              </p>
                              {pre.visitorCompany && (
                                <p className="text-xs text-slate-500">
                                  {pre.visitorCompany}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700">
                              <p className="font-semibold">{pre.purpose}</p>
                              {pre.expectedPlate && (
                                <p className="text-slate-500 mt-0.5">
                                  รถ: {pre.expectedPlate} {pre.expectedProvince || ""}
                                </p>
                              )}
                              {pre.defaultStampPolicy && (
                                <p className="text-emerald-700 font-semibold mt-0.5">
                                  E-Stamp: {pre.defaultStampPolicy.label}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                              <p>{formatBangkokDateTime(pre.validFrom)}</p>
                              <p className="text-slate-400">
                                ถึง {formatBangkokDateTime(pre.validUntil)}
                              </p>
                              <p className="font-semibold text-slate-700 mt-0.5">
                                ใช้แล้ว {pre.usedEntries}/{pre.maxEntries} ครั้ง
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => void openExistingQr(pre)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                QR / ลิงก์
                              </button>
                              {(pre.status === "ACTIVE" ||
                                pre.status === "DRAFT_INVITE") && (
                                <button
                                  type="button"
                                  onClick={() => void handleCancelPreReg(pre.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  ยกเลิก
                                </button>
                              )}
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
        )}
      </div>

      {/* Native <dialog> for Pre-Register QR & Invite Link */}
      <dialog
        ref={qrDialogRef}
        aria-labelledby="prereg-qr-dialog-title"
        onClose={() => setQrModal(null)}
        className="w-full max-w-md rounded-2xl p-0 border border-slate-200 shadow-2xl bg-white overflow-hidden"
      >
        {qrModal && (
          <div>
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h1 id="prereg-qr-dialog-title" className="font-bold text-base">
                QR Pass: {qrModal.code}
              </h1>
              <button
                type="button"
                onClick={closeQrModal}
                aria-label="ปิดหน้าต่าง QR"
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 text-center space-y-4">
              <p className="font-bold text-slate-900">{qrModal.visitorName}</p>
              <div className="inline-block p-3 bg-white border-2 border-slate-900 rounded-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrModal.qrDataUrl}
                  alt={`QR ${qrModal.code}`}
                  className="w-52 h-52 mx-auto"
                />
              </div>
              <div className="text-left space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  ลิงก์สำหรับส่งให้ผู้มาติดต่อ (กรอกข้อมูล / เปิด QR Pass):
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={qrModal.inviteUrl}
                    className="flex-1 h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-xs font-mono text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(qrModal.inviteUrl)}
                    className="h-10 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    คัดลอก
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </AppShell>
  );
}
