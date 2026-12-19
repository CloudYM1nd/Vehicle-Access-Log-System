"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  ParkingSquare,
  LogIn,
  LogOut,
  AlertTriangle,
  Clock,
  FileSpreadsheet,
  Download,
  BookUser,
  ArrowRight,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { formatBangkokTime, formatDurationThai } from "@/lib/log-id";

interface DashboardResponse {
  kpis: {
    currentlyInside: number;
    todayEntries: number;
    todayExits: number;
    overstayCount: number;
    avgDurationMinutes: number;
    registeredVehicleCount: number;
    activeAttachments: number;
    overstayHours: number;
  };
  dailyTrend: Array<{
    dateKey: string;
    label: string;
    entries: number;
    exits: number;
  }>;
  byVehicleType: Array<{ key: string; name: string; count: number }>;
  byPurpose: Array<{ name: string; count: number }>;
  overstayItems: Array<{
    id: string;
    logCode: string;
    licensePlate: string;
    province: string;
    purpose: string;
    destination?: string | null;
    entryTime: string;
    elapsedMinutes: number;
    isOvernight: boolean;
  }>;
}

export default function DashboardPage() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard/stats?days=${days}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  function getExportUrl(format: "xlsx" | "csv") {
    const params = new URLSearchParams({ format });
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return `/api/reports/export?${params.toString()}`;
  }

  return (
    <AppShell
      title="แดชบอร์ดสรุปสถิติและรายงาน"
      subtitle="ภาพรวมรถเข้า-ออกสำนักงาน สถานะรถเกินเวลา และส่งออกรายงาน Excel / CSV"
      headerAction={
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 outline-none"
        >
          <option value={7}>ย้อนหลัง 7 วัน</option>
          <option value={14}>ย้อนหลัง 14 วัน</option>
          <option value={30}>ย้อนหลัง 30 วัน</option>
        </select>
      }
    >
      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          กำลังโหลดข้อมูลสถิติ...
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">รถอยู่ด้านในตอนนี้</span>
                <ParkingSquare className="w-5 h-5 text-sky-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpis.currentlyInside}
              </p>
              <Link
                href="/inside"
                className="text-xs text-sky-700 font-semibold inline-flex items-center gap-1 mt-1 hover:underline"
              >
                ดูรายการ <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">รถเข้าวันนี้</span>
                <LogIn className="w-5 h-5 text-emerald-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpis.todayEntries}
              </p>
              <p className="text-xs text-slate-400 mt-1">คัน (วันนี้)</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">รถออกวันนี้</span>
                <LogOut className="w-5 h-5 text-slate-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {data.kpis.todayExits}
              </p>
              <p className="text-xs text-slate-400 mt-1">คัน (วันนี้)</p>
            </div>

            <div
              className={`rounded-2xl border p-4 shadow-xs ${
                data.kpis.overstayCount > 0
                  ? "bg-amber-50 border-amber-300"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-xs font-semibold">
                  จอดเกิน {data.kpis.overstayHours} ชม.
                </span>
                <AlertTriangle
                  className={`w-5 h-5 ${
                    data.kpis.overstayCount > 0
                      ? "text-rose-600"
                      : "text-slate-400"
                  }`}
                />
              </div>
              <p
                className={`text-3xl font-extrabold mt-2 ${
                  data.kpis.overstayCount > 0
                    ? "text-rose-700"
                    : "text-slate-900"
                }`}
              >
                {data.kpis.overstayCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">ต้องตรวจสอบ</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">เฉลี่ยเวลาจอด</span>
                <Clock className="w-5 h-5 text-indigo-600" />
              </div>
              <p className="text-xl font-extrabold text-slate-900 mt-2">
                {formatDurationThai(data.kpis.avgDurationMinutes)}
              </p>
              <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                <BookUser className="w-3.5 h-3.5" />
                รถประจำ {data.kpis.registeredVehicleCount} คัน
              </p>
            </div>
          </div>

          {/* Export Reports Panel */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900">
                ส่งออกรายงานสรุป (Excel / CSV)
              </h2>
              <p className="text-xs text-slate-500">
                เลือกช่วงวันที่เพื่อดาวน์โหลดไฟล์สำหรับผู้บริหารหรือฝ่ายอาคาร (รองรับภาษาไทยครบถ้วน)
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  ตั้งแต่วันที่
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-300 text-xs outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  ถึงวันที่
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-300 text-xs outline-none focus:border-sky-600"
                />
              </div>
              <a
                id="export-excel-btn"
                href={getExportUrl("xlsx")}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" />
                ดาวน์โหลด Excel (.xlsx)
              </a>
              <a
                id="export-csv-btn"
                href={getExportUrl("csv")}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                ดาวน์โหลด CSV
              </a>
            </div>
          </section>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-4">
                ปริมาณรถเข้า-ออกรายวัน ({days} วันล่าสุด)
              </h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="entries"
                      name="ขาเข้า"
                      fill="#0284c7"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="exits"
                      name="ขาออก"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  แยกตามประเภทรถ ({days} วัน)
                </h2>
                <div className="space-y-2.5">
                  {data.byVehicleType.length === 0 ? (
                    <p className="text-xs text-slate-400">ยังไม่มีข้อมูล</p>
                  ) : (
                    data.byVehicleType.map((item) => {
                      const max = data.byVehicleType[0]?.count || 1;
                      const pct = Math.round((item.count / max) * 100);
                      return (
                        <div key={item.key} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-700 truncate">
                              {item.name}
                            </span>
                            <span className="font-bold text-slate-900">
                              {item.count} คัน
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-sky-600 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  วัตถุประสงค์ยอดนิยม
                </h3>
                <div className="space-y-2">
                  {data.byPurpose.slice(0, 5).map((p) => (
                    <div
                      key={p.name}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-slate-600 truncate">{p.name}</span>
                      <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                        {p.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Overstay Vehicles Alert Table */}
          {data.overstayItems.length > 0 && (
            <section className="bg-white rounded-2xl border border-amber-300 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  รายการรถอยู่ด้านในเกินกำหนด ({data.overstayItems.length} คัน)
                </h2>
                <Link
                  href="/inside"
                  className="text-xs font-bold text-amber-900 hover:underline"
                >
                  ไปที่หน้าบันทึกออก
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.overstayItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 text-sm">
                        {item.licensePlate}
                      </span>{" "}
                      <span className="text-slate-500">({item.province})</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="text-slate-700">{item.purpose}</span>
                      {item.destination && (
                        <span className="text-slate-500">
                          {" "}
                          • {item.destination}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">
                        เข้า {formatBangkokTime(item.entryTime)} น.
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold ${
                          item.isOvernight
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.isOvernight ? "ค้างคืน • " : ""}
                        {formatDurationThai(item.elapsedMinutes)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </AppShell>
  );
}
