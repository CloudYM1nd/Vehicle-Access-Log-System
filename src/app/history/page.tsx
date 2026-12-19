"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Download,
  FileSpreadsheet,
  Eye,
  Lock,
  Trash2,
  X,
  PlusCircle,
  CheckCircle2,
  Camera,
} from "lucide-react";
import { AppShell, type ClientUser } from "@/components/AppShell";
import { VEHICLE_TYPE_LABELS, VEHICLE_TYPE_OPTIONS } from "@/lib/constants";
import { formatBangkokDateTime, formatDurationThai } from "@/lib/log-id";

interface HistoryAttachment {
  id: string;
  kind: "VEHICLE_PHOTO" | "ID_CARD_PHOTO";
  isMasked: boolean;
  deletedAt?: string | null;
  canView: boolean;
}

interface HistoryLogItem {
  id: string;
  logCode: string;
  licensePlate: string;
  province: string;
  vehicleType: string;
  purpose: string;
  destination?: string | null;
  contactPerson?: string | null;
  visitorName?: string | null;
  notes?: string | null;
  status: "INSIDE" | "EXITED";
  entryTime: string;
  exitTime?: string | null;
  durationMinutes?: number | null;
  guardIn: { fullName: string };
  guardOut?: { fullName: string } | null;
  registeredVehicle?: { id: string; category: string; ownerName: string } | null;
  attachments: HistoryAttachment[];
}

export default function HistoryPage() {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [items, setItems] = useState<HistoryLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<HistoryLogItem | null>(null);
  const [viewingAttachmentId, setViewingAttachmentId] = useState<string | null>(
    null,
  );
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const isAdmin = user?.role === "ADMIN";

  const buildFilterParams = useCallback(
    (overridePage?: number) => {
      const params = new URLSearchParams();
      params.set("page", String(overridePage ?? page));
      params.set("pageSize", "25");
      if (q.trim()) params.set("q", q.trim());
      if (status) params.set("status", status);
      if (vehicleType) params.set("vehicleType", vehicleType);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      return params;
    },
    [page, q, status, vehicleType, dateFrom, dateTo],
  );

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildFilterParams();
      const res = await fetch(`/api/logs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchHistory();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchHistory]);

  function getExportUrl(format: "xlsx" | "csv") {
    const params = buildFilterParams(1);
    params.set("format", format);
    return `/api/reports/export?${params.toString()}`;
  }

  async function handleQuickRegisterVehicle(log: HistoryLogItem) {
    setActionBusy(true);
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          licensePlate: log.licensePlate,
          province: log.province,
          vehicleType: log.vehicleType,
          category: "EMPLOYEE",
          ownerName: log.visitorName || log.contactPerson || log.licensePlate,
          department: log.destination || "",
          notes: `ลงทะเบียนจากประวัติ ${log.logCode}`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(`เพิ่มทะเบียน ${log.licensePlate} เข้าทะเบียนรถประจำแล้ว`);
        fetchHistory();
      } else {
        setToast(data.error || "ไม่สามารถเพิ่มเข้าทะเบียนรถได้");
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDeleteLog() {
    if (!selected || deleteReason.trim().length < 2) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/logs/${selected.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setToast(`ลบรายการ ${selected.logCode} เรียบร้อย (บันทึกใน Audit Log แล้ว)`);
        setDeleteConfirmOpen(false);
        setSelected(null);
        setDeleteReason("");
        fetchHistory();
      } else {
        setToast(data.error || "ไม่สามารถลบรายการได้");
      }
    } finally {
      setActionBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <AppShell
      title="ประวัติการเข้า-ออกรถ"
      subtitle={`พบทั้งหมด ${total.toLocaleString()} รายการ • ค้นหาย้อนหลังได้ทันทีตามทะเบียน รหัส LOG หรือช่วงวันที่`}
      onUserLoaded={(u) => setUser(u)}
      headerAction={
        isAdmin ? (
          <div className="flex items-center gap-2">
            <a
              href={getExportUrl("csv")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              CSV
            </a>
            <a
              href={getExportUrl("xlsx")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ส่งออก Excel
            </a>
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

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 shadow-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหาทะเบียน, LOG-..., ผู้ติดต่อ..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-600 outline-none text-sm"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-sky-600"
          >
            <option value="">ทุกสถานะ</option>
            <option value="INSIDE">อยู่ด้านใน</option>
            <option value="EXITED">ออกแล้ว</option>
          </select>

          <select
            value={vehicleType}
            onChange={(e) => {
              setVehicleType(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-sky-600"
          >
            <option value="">ทุกประเภทรถ</option>
            {VEHICLE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.shortLabel}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="ตั้งแต่วันที่"
            className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-sky-600"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="ถึงวันที่"
            className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-sky-600"
          />
        </div>

        {/* Table (Desktop) & Cards (Mobile) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">รหัส / ทะเบียน</th>
                  <th className="py-3 px-4">วัตถุประสงค์ / จุดหมาย</th>
                  <th className="py-3 px-4">เวลาเข้า - ออก</th>
                  <th className="py-3 px-4">ระยะเวลา</th>
                  <th className="py-3 px-4">สถานะ</th>
                  <th className="py-3 px-4 text-right">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      กำลังโหลดประวัติ...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      ไม่พบประวัติตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition"
                    >
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">
                          {item.licensePlate}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            {item.province}
                          </span>
                        </p>
                        <p className="text-xs font-mono text-slate-400">
                          {item.logCode} •{" "}
                          {VEHICLE_TYPE_LABELS[item.vehicleType] ||
                            item.vehicleType}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">
                          {item.purpose}
                        </p>
                        <p className="text-xs text-slate-500">
                          {[item.destination, item.contactPerson]
                            .filter(Boolean)
                            .join(" • ") || "-"}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <p>เข้า: {formatBangkokDateTime(item.entryTime)}</p>
                        <p className="text-slate-400">
                          ออก:{" "}
                          {item.exitTime
                            ? formatBangkokDateTime(item.exitTime)
                            : "-"}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {formatDurationThai(item.durationMinutes)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.status === "INSIDE"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {item.status === "INSIDE" ? "อยู่ด้านใน" : "ออกแล้ว"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(item);
                            setViewingAttachmentId(null);
                            setDeleteConfirmOpen(false);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          ดูข้อมูล
                          {item.attachments.length > 0 && (
                            <Camera className="w-3 h-3 text-sky-600 ml-0.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                หน้า {page} จาก {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  ก่อนหน้า
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  ถัดไป
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Log Detail & PDPA Photo Viewer Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base">
                  รายละเอียดบันทึก {selected.logCode}
                </h2>
                <p className="text-xs text-slate-300">
                  {selected.licensePlate} ({selected.province})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 block">ประเภทรถ</span>
                  <strong>
                    {VEHICLE_TYPE_LABELS[selected.vehicleType] ||
                      selected.vehicleType}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">สถานะ</span>
                  <strong>
                    {selected.status === "INSIDE" ? "อยู่ด้านใน" : "ออกแล้ว"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">เวลาเข้า</span>
                  <strong>{formatBangkokDateTime(selected.entryTime)}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">เวลาออก</span>
                  <strong>
                    {selected.exitTime
                      ? formatBangkokDateTime(selected.exitTime)
                      : "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">รปภ. ผู้บันทึกเข้า</span>
                  <strong>{selected.guardIn.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">รปภ. ผู้บันทึกออก</span>
                  <strong>{selected.guardOut?.fullName || "-"}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">วัตถุประสงค์ / จุดหมาย</span>
                  <strong>
                    {selected.purpose}
                    {selected.destination ? ` • ${selected.destination}` : ""}
                    {selected.contactPerson ? ` (พบ ${selected.contactPerson})` : ""}
                  </strong>
                </div>
                {selected.visitorName && (
                  <div className="col-span-2">
                    <span className="text-slate-400 block">ชื่อผู้มาติดต่อ</span>
                    <strong>{selected.visitorName}</strong>
                  </div>
                )}
                {selected.notes && (
                  <div className="col-span-2">
                    <span className="text-slate-400 block">หมายเหตุ</span>
                    <p className="text-slate-800">{selected.notes}</p>
                  </div>
                )}
              </div>

              {/* PDPA Attachments */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  หลักฐานภาพถ่าย (PDPA Controlled)
                </p>
                {selected.attachments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    ไม่มีไฟล์ภาพแนบในรายการนี้
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selected.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-800">
                            {att.kind === "ID_CARD_PHOTO"
                              ? "ภาพบัตรยืนยันตัวตน (PDPA)"
                              : "ภาพรถ / ป้ายทะเบียน"}
                          </p>
                          <p className="text-slate-500">
                            {att.deletedAt
                              ? "ถูกลบอัตโนมัติตามกำหนดเวลา PDPA แล้ว"
                              : att.isMasked
                                ? "คาดแถบปกปิดข้อมูลส่วนตัวแล้ว"
                                : "ภาพปกติ"}
                          </p>
                        </div>

                        {att.deletedAt ? (
                          <span className="text-slate-400 font-semibold">
                            ลบแล้ว
                          </span>
                        ) : att.canView ? (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingAttachmentId(
                                viewingAttachmentId === att.id ? null : att.id,
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {viewingAttachmentId === att.id
                              ? "ซ่อนภาพ"
                              : "เปิดดูภาพ"}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Lock className="w-3.5 h-3.5" />
                            สงวนสิทธิ์เฉพาะ Admin
                          </span>
                        )}
                      </div>
                    ))}

                    {viewingAttachmentId && (
                      <div className="rounded-xl border border-slate-200 bg-slate-950 p-2 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/files/${viewingAttachmentId}`}
                          alt="หลักฐานภาพถ่าย"
                          className="max-h-72 mx-auto rounded-lg object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Admin Actions */}
              {isAdmin && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  {!deleteConfirmOpen ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {!selected.registeredVehicle && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleQuickRegisterVehicle(selected)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold cursor-pointer"
                        >
                          <PlusCircle className="w-4 h-4" />
                          เพิ่มเข้าทะเบียนรถประจำ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteReason("");
                          setDeleteConfirmOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-4 h-4" />
                        ลบรายการนี้ (กรอกผิด/ซ้ำ)
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2.5">
                      <p className="text-xs font-bold text-rose-800">
                        ยืนยันการลบรายการ {selected.logCode} (จะลบภาพแนบและเก็บใน
                        Audit Log)
                      </p>
                      <input
                        type="text"
                        value={deleteReason}
                        onChange={(e) => setDeleteReason(e.target.value)}
                        placeholder="ระบุเหตุผลการลบ เช่น คีย์ทะเบียนซ้ำ..."
                        className="w-full h-10 px-3 rounded-lg border border-rose-300 bg-white text-xs outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmOpen(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy || deleteReason.trim().length < 2}
                          onClick={handleDeleteLog}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {actionBusy ? "กำลังลบ..." : "ยืนยันลบรายการ"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
