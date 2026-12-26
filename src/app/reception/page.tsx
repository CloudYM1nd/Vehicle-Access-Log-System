"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Camera,
  CarFront,
  CheckCircle2,
  Copy,
  LogOut,
  Printer,
  RefreshCw,
  Stamp,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { QrScannerInput } from "@/components/QrScannerInput";
import {
  PhotoCaptureModal,
  type CapturedPhotoResult,
} from "@/components/PhotoCaptureModal";
import {
  COMMON_OFFICE_DEPARTMENTS,
  QUICK_OFFICE_PURPOSES,
  VISITOR_PASS_STATUS_META,
} from "@/lib/constants";
import { formatBangkokDateTime } from "@/lib/log-id";

interface HostOption {
  id: string;
  fullName: string;
  department?: string | null;
  buildingFloor?: string | null;
}

interface StampPolicyOption {
  id: string;
  code: string;
  label: string;
}

interface InsideVehicleOption {
  id: string;
  logCode: string;
  licensePlate: string;
  province: string;
  visitorName?: string | null;
  contactPerson?: string | null;
  destination?: string | null;
  purpose: string;
  entryTime: string;
  visitorPass?: {
    id: string;
    passCode: string;
    lobbyCheckInAt?: string | null;
  } | null;
}

interface VisitorPassRow {
  id: string;
  passCode: string;
  publicToken: string;
  entryMode: string;
  status: string;
  visitorName: string;
  visitorCompany?: string | null;
  visitorPhone?: string | null;
  visitorCount: number;
  purpose: string;
  destination?: string | null;
  hostName?: string | null;
  hostDepartment?: string | null;
  badgeNumber?: string | null;
  gateCheckInAt?: string | null;
  lobbyCheckInAt?: string | null;
  checkOutAt?: string | null;
  createdAt: string;
  appliedStampPolicy?: { id: string; label: string } | null;
  vehicleLog?: {
    id: string;
    logCode: string;
    licensePlate: string;
    province: string;
  } | null;
}

export default function ReceptionPage() {
  const [visitors, setVisitors] = useState<VisitorPassRow[]>([]);
  const [insideVehicles, setInsideVehicles] = useState<InsideVehicleOption[]>([]);
  const [hosts, setHosts] = useState<HostOption[]>([]);
  const [policies, setPolicies] = useState<StampPolicyOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanBusy, setScanBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");

  // Walk-in / Pre-Reg Check-in form
  const [preRegistrationId, setPreRegistrationId] = useState<string | null>(null);
  const [preRegBanner, setPreRegBanner] = useState<string | null>(null);
  const [vehicleLogId, setVehicleLogId] = useState<string | null>(null);
  const [visitorName, setVisitorName] = useState("");
  const [visitorCompany, setVisitorCompany] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorCount, setVisitorCount] = useState(1);
  const [hostUserId, setHostUserId] = useState("");
  const [hostName, setHostName] = useState("");
  const [destination, setDestination] = useState("");
  const [purpose, setPurpose] = useState<string>(QUICK_OFFICE_PURPOSES[0]);
  const [badgeNumber, setBadgeNumber] = useState("");
  const [requireHostApproval, setRequireHostApproval] = useState(false);
  const [notes, setNotes] = useState("");
  const [idCardPhoto, setIdCardPhoto] = useState<CapturedPhotoResult | null>(null);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastPass, setLastPass] = useState<{
    id: string;
    passCode: string;
    publicToken: string;
    visitorName: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [visRes, vehRes, hostRes, polRes] = await Promise.all([
        fetch("/api/visitors"),
        fetch("/api/logs?status=INSIDE&pageSize=50"),
        fetch("/api/users/hosts"),
        fetch("/api/parking/policies?forMyRole=true"),
      ]);
      if (visRes.ok) {
        const d = await visRes.json();
        setVisitors(d.items || []);
      }
      if (vehRes.ok) {
        const d = await vehRes.json();
        setInsideVehicles(d.items || []);
      }
      if (hostRes.ok) {
        const d = await hostRes.json();
        setHosts(d.items || []);
      }
      if (polRes.ok) {
        const d = await polRes.json();
        setPolicies(d.policies || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function resetForm() {
    setPreRegistrationId(null);
    setPreRegBanner(null);
    setVehicleLogId(null);
    setVisitorName("");
    setVisitorCompany("");
    setVisitorPhone("");
    setVisitorCount(1);
    setHostUserId("");
    setHostName("");
    setDestination("");
    setPurpose(QUICK_OFFICE_PURPOSES[0]);
    setBadgeNumber("");
    setRequireHostApproval(false);
    setNotes("");
    setIdCardPhoto(null);
  }

  async function handleQrScan(code: string) {
    setScanBusy(true);
    try {
      const res = await fetch("/api/visitors/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "ไม่พบข้อมูลสำหรับ QR Code นี้");
        return;
      }

      if (data.matchType === "PRE_REG") {
        if (!data.eligible) {
          setToast(`ไม่สามารถใช้ QR นี้ได้: ${data.ineligibleReason}`);
          return;
        }
        const pre = data.preRegistration;
        setPreRegistrationId(pre.id);
        setPreRegBanner(
          `ดึงข้อมูล Pre-Register ${pre.preRegCode} (${pre.visitorName || ""}) สำเร็จ`,
        );
        setVisitorName(pre.visitorName || "");
        setVisitorCompany(pre.visitorCompany || "");
        setVisitorPhone(pre.visitorPhone || "");
        setHostUserId(pre.hostUserId || "");
        setHostName(pre.hostUser?.fullName || "");
        setDestination(pre.destination || pre.hostUser?.department || "");
        setPurpose(pre.purpose || QUICK_OFFICE_PURPOSES[0]);
        setRequireHostApproval(Boolean(pre.requirePreApproval));
        setToast(`โหลดข้อมูล Pre-Register ${pre.preRegCode} ลงฟอร์มแล้ว`);
        return;
      }

      if (data.matchType === "VISITOR_PASS") {
        const pass = data.visitorPass;
        if (pass.status === "CHECKED_OUT") {
          setToast(`บัตร ${pass.passCode} เช็กเอาต์ออกไปแล้ว`);
          return;
        }
        // Automatically perform Lobby Check-in if vehicle pass arrived at reception!
        const patchRes = await fetch(`/api/visitors/${pass.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "LOBBY_CHECK_IN" }),
        });
        if (patchRes.ok) {
          setToast(
            `เช็กอินจุดต้อนรับสำเร็จสำหรับ ${pass.passCode} (${pass.visitorName}) เชื่อมโยงเป็น Pass เดียวกับรถแล้ว`,
          );
          await loadAll();
        } else {
          const errData = await patchRes.json();
          setToast(errData.error || "ไม่สามารถเช็กอินจุดต้อนรับได้");
        }
        return;
      }

      if (data.matchType === "VEHICLE_LOG") {
        const log = data.vehicleLog;
        if (log.visitorPass) {
          await fetch(`/api/visitors/${log.visitorPass.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "LOBBY_CHECK_IN" }),
          });
          setToast(
            `เช็กอินล็อบบี้เชื่อมกับรถทะเบียน ${log.licensePlate} (${log.visitorPass.passCode}) เรียบร้อย`,
          );
          await loadAll();
        } else {
          setVehicleLogId(log.id);
          setVisitorName(log.visitorName || "");
          setHostName(log.contactPerson || "");
          setDestination(log.destination || "");
          setPurpose(log.purpose || QUICK_OFFICE_PURPOSES[0]);
          setPreRegBanner(
            `กำลังสร้าง Visitor Pass เชื่อมกับรถทะเบียน ${log.licensePlate} (${log.logCode})`,
          );
        }
      }
    } finally {
      setScanBusy(false);
    }
  }

  async function handleLobbyLinkVehicle(veh: InsideVehicleOption) {
    if (veh.visitorPass) {
      const res = await fetch(`/api/visitors/${veh.visitorPass.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "LOBBY_CHECK_IN" }),
      });
      if (res.ok) {
        setToast(
          `เช็กอินจุดต้อนรับสำหรับรถ ${veh.licensePlate} (${veh.visitorPass.passCode}) เรียบร้อย`,
        );
        await loadAll();
      }
    } else {
      setVehicleLogId(veh.id);
      setVisitorName(veh.visitorName || "");
      setHostName(veh.contactPerson || "");
      setDestination(veh.destination || "");
      setPurpose(veh.purpose || QUICK_OFFICE_PURPOSES[0]);
      setPreRegBanner(
        `เชื่อมกับรถทะเบียน ${veh.licensePlate} (${veh.logCode}) — กรอกชื่อแขกแล้วกดออกบัตร`,
      );
    }
  }

  async function handleCreateVisitor(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/visitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryMode: vehicleLogId ? "VEHICLE_AND_LOBBY" : "WALK_IN",
          preRegistrationId,
          vehicleLogId,
          hostUserId: hostUserId || null,
          hostName: hostName.trim() || null,
          hostDepartment: destination.trim() || null,
          visitorName: visitorName.trim(),
          visitorCompany: visitorCompany.trim() || null,
          visitorPhone: visitorPhone.trim() || null,
          visitorCount,
          purpose,
          destination: destination.trim() || null,
          badgeNumber: badgeNumber.trim() || null,
          requireHostApproval,
          notes: notes.trim() || null,
          idCardPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "ออกบัตรผู้มาติดต่อไม่สำเร็จ");
        return;
      }
      setLastPass({
        id: data.item.id,
        passCode: data.item.passCode,
        publicToken: data.item.publicToken,
        visitorName: data.item.visitorName,
      });
      setToast(`ออกบัตรผู้มาติดต่อ ${data.item.passCode} เรียบร้อยแล้ว`);
      resetForm();
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckoutPass(pass: VisitorPassRow) {
    const res = await fetch(`/api/visitors/${pass.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CHECK_OUT" }),
    });
    if (res.ok) {
      setToast(`เช็กเอาต์ผู้มาติดต่อ ${pass.passCode} เรียบร้อยแล้ว`);
      await loadAll();
    }
  }

  async function handleQuickStamp(passId: string, policyId: string) {
    const res = await fetch(`/api/visitors/${passId}/estamp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "EXIT_PARKING_STAMP",
        stampPolicyId: policyId,
      }),
    });
    if (res.ok) {
      setToast("ประทับตรา E-Stamp จากจุดต้อนรับเรียบร้อย");
      await loadAll();
    }
  }

  const vehiclesAwaitingLobby = insideVehicles.filter(
    (v) => !v.visitorPass?.lobbyCheckInAt,
  );

  const filteredVisitors =
    statusFilter === "ACTIVE"
      ? visitors.filter((v) => v.status !== "CHECKED_OUT")
      : visitors;

  return (
    <AppShell
      title="จุดต้อนรับ / แลกบัตร (Reception Access)"
      subtitle="รับแขก Walk-in • สแกน QR Pre-Register • เชื่อม Pass รถจากป้อมเข้าล็อบบี้ • พิมพ์สลิปบัตรผู้มาติดต่อ"
      headerAction={
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          รีเฟรช
        </button>
      }
    >
      <div className="space-y-5">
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

        {/* Last Created Pass Banner with Thermal Print & Digital Pass Link */}
        {lastPass && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-emerald-900 text-sm">
                  ออกบัตรผู้มาติดต่อสำเร็จ — {lastPass.passCode} ({lastPass.visitorName})
                </p>
                <p className="text-xs text-emerald-700 mt-0.5">
                  สามารถพิมพ์สลิปความร้อนหรือส่งลิงก์ Digital Pass ให้แขกใช้งานได้ทันที
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/print/pass/${lastPass.id}`}
                target="_blank"
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                พิมพ์สลิปบัตร
              </Link>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/pass/${lastPass.publicToken}`;
                  void navigator.clipboard.writeText(url);
                  setToast("คัดลอกลิงก์ Digital Pass แล้ว");
                }}
                className="px-3 py-2 rounded-xl border border-emerald-300 bg-white text-emerald-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                คัดลอก Pass URL
              </button>
            </div>
          </div>
        )}

        {/* Universal QR Scanner Section */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600" />
            สแกน QR Code (Pre-Register หรือ บัตรรถจากป้อมทางเข้า)
          </h2>
          <QrScannerInput onScan={handleQrScan} loading={scanBusy} />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Walk-in / Linked Pass Form */}
          <form
            onSubmit={handleCreateVisitor}
            className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-600" />
                ลงทะเบียนผู้มาติดต่อ (Walk-in / จุดต้อนรับ)
              </h2>
              {(preRegistrationId || vehicleLogId) && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                >
                  ล้างการเชื่อมโยง
                </button>
              )}
            </div>

            {preRegBanner && (
              <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs font-semibold text-sky-900">
                {preRegBanner}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rec-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ชื่อ-นามสกุลผู้มาติดต่อ *
                </label>
                <input
                  id="rec-name"
                  type="text"
                  required
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="เช่น คุณกิตติชัย ลูกค้า"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label
                  htmlFor="rec-company"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  บริษัท / หน่วยงาน
                </label>
                <input
                  id="rec-company"
                  type="text"
                  value={visitorCompany}
                  onChange={(e) => setVisitorCompany(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label
                  htmlFor="rec-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  เบอร์โทรศัพท์
                </label>
                <input
                  id="rec-phone"
                  type="tel"
                  inputMode="tel"
                  value={visitorPhone}
                  onChange={(e) => setVisitorPhone(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-teal-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="rec-count"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    จำนวนคน
                  </label>
                  <input
                    id="rec-count"
                    type="number"
                    min={1}
                    max={100}
                    value={visitorCount}
                    onChange={(e) => setVisitorCount(Number(e.target.value) || 1)}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-base outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rec-badge"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    เลขบัตรแลก
                  </label>
                  <input
                    id="rec-badge"
                    type="text"
                    value={badgeNumber}
                    onChange={(e) => setBadgeNumber(e.target.value)}
                    placeholder="เช่น V-05"
                    className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 text-base outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rec-host"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  พนักงานผู้รับติดต่อ (เพื่อส่งเข้าหน้า E-Stamp)
                </label>
                <select
                  id="rec-host"
                  value={hostUserId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setHostUserId(id);
                    const found = hosts.find((h) => h.id === id);
                    if (found) {
                      setHostName(found.fullName);
                      if (found.department) setDestination(found.department);
                    }
                  }}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white text-sm outline-none"
                >
                  <option value="">-- เลือกพนักงานในระบบ --</option>
                  {hosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.fullName}
                      {h.department ? ` (${h.department})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="rec-dest"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  แผนก / ชั้นที่ติดต่อ
                </label>
                <input
                  id="rec-dest"
                  type="text"
                  list="rec-dept-list"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none focus:border-teal-600"
                />
                <datalist id="rec-dept-list">
                  {COMMON_OFFICE_DEPARTMENTS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label
                htmlFor="rec-purpose"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                วัตถุประสงค์ *
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_OFFICE_PURPOSES.slice(0, 5).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPurpose(p)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      purpose === p
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <input
                id="rec-purpose"
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-base outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-700">
                    รูปบัตรประชาชน (PDPA Mask)
                  </span>
                  {idCardPhoto && (
                    <button
                      type="button"
                      onClick={() => setIdCardPhoto(null)}
                      className="text-xs text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบ
                    </button>
                  )}
                </div>
                {idCardPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={idCardPhoto.dataUrl}
                    alt="รูปบัตรผู้มาติดต่อ"
                    className="w-full h-24 object-cover rounded-lg border border-slate-200"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhotoModalOpen(true)}
                    className="w-full min-h-[48px] rounded-xl border-2 border-dashed border-slate-300 hover:border-teal-600 bg-white text-slate-600 hover:text-teal-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    ถ่ายรูปบัตร + คาดปิดเลขบัตร
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireHostApproval}
                    onChange={(e) => setRequireHostApproval(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-teal-600"
                  />
                  <span>รอพนักงานกดอนุมัติก่อนอนุญาตขึ้นอาคาร</span>
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="หมายเหตุเพิ่มเติม (ไม่บังคับ)"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold text-base cursor-pointer"
            >
              {submitting ? "กำลังออกบัตร..." : "บันทึกและออก Digital Visitor Pass"}
            </button>
          </form>

          {/* Right: Vehicles from Gate waiting for Lobby link */}
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CarFront className="w-4 h-4 text-sky-600" />
              รถที่เพิ่งเข้าป้อม (เชื่อมเข้าจุดต้อนรับใน 1 คลิก)
            </h2>
            <p className="text-xs text-slate-500">
              เมื่อผู้มาติดต่อขับรถผ่านป้อมแล้วเดินมาที่ล็อบบี้ กดเช็กอินเพื่อรวมเป็น Pass เดียวกัน
            </p>
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {vehiclesAwaitingLobby.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  ไม่มีรถที่รอเช็กอินล็อบบี้ในขณะนี้
                </p>
              ) : (
                vehiclesAwaitingLobby.map((veh) => (
                  <div
                    key={veh.id}
                    className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900">
                        {veh.licensePlate}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({veh.province})
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {veh.visitorName || veh.purpose}
                        {veh.destination ? ` • ${veh.destination}` : ""}
                      </p>
                      {veh.visitorPass && (
                        <p className="text-[11px] font-mono text-sky-700">
                          Pass: {veh.visitorPass.passCode}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLobbyLinkVehicle(veh)}
                      className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      เช็กอินล็อบบี้
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Active / All Visitors Table */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              รายชื่อผู้มาติดต่อ ({filteredVisitors.length} รายการ)
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter("ACTIVE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  statusFilter === "ACTIVE"
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                อยู่ภายในพื้นที่
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  statusFilter === "ALL"
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                ทั้งหมดวันนี้
              </button>
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="ตารางรายชื่อผู้มาติดต่อ"
            className="overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">รหัสบัตร / ผู้มาติดต่อ</th>
                  <th className="py-3 px-4">ประเภท / รถ</th>
                  <th className="py-3 px-4">ติดต่อ / แผนก</th>
                  <th className="py-3 px-4">สถานะ &amp; E-Stamp</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVisitors.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-slate-400 text-sm"
                    >
                      ไม่มีรายการผู้มาติดต่อ
                    </td>
                  </tr>
                ) : (
                  filteredVisitors.map((v) => {
                    const meta = VISITOR_PASS_STATUS_META[v.status] || {
                      label: v.status,
                      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-mono text-xs font-bold text-teal-700">
                            {v.passCode}
                            {v.badgeNumber ? ` • #${v.badgeNumber}` : ""}
                          </p>
                          <p className="font-bold text-slate-900">
                            {v.visitorName}
                          </p>
                          {v.visitorCompany && (
                            <p className="text-xs text-slate-500">
                              {v.visitorCompany}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                            {v.entryMode === "WALK_IN"
                              ? "Walk-in"
                              : v.entryMode === "VEHICLE_AND_LOBBY"
                                ? "รถ + ล็อบบี้"
                                : "รถผ่านป้อม"}
                          </span>
                          {v.vehicleLog && (
                            <p className="font-bold text-slate-900 mt-1">
                              {v.vehicleLog.licensePlate}
                            </p>
                          )}
                          <p className="text-slate-400 mt-0.5">
                            {formatBangkokDateTime(
                              v.lobbyCheckInAt || v.gateCheckInAt || v.createdAt,
                            )}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <p className="font-semibold">
                            {v.hostName || "-"}
                          </p>
                          <p className="text-slate-500">
                            {v.hostDepartment || v.destination || "-"}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs space-y-1">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-bold border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {v.appliedStampPolicy ? (
                            <p className="text-emerald-700 font-semibold">
                              ✓ {v.appliedStampPolicy.label}
                            </p>
                          ) : (
                            v.status !== "CHECKED_OUT" &&
                            policies[0] && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickStamp(v.id, policies[0].id)
                                }
                                className="block text-sky-700 hover:underline font-semibold cursor-pointer"
                              >
                                <Stamp className="w-3 h-3 inline mr-1" />
                                ประทับตรา ({policies[0].code})
                              </button>
                            )
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <Link
                            href={`/print/pass/${v.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            พิมพ์บัตร
                          </Link>
                          {v.status !== "CHECKED_OUT" && !v.vehicleLog && (
                            <button
                              type="button"
                              onClick={() => void handleCheckoutPass(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              เช็กเอาต์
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
        </section>
      </div>

      <PhotoCaptureModal
        open={photoModalOpen}
        kind="ID_CARD_PHOTO"
        onClose={() => setPhotoModalOpen(false)}
        onConfirm={(res) => setIdCardPhoto(res)}
      />
    </AppShell>
  );
}
