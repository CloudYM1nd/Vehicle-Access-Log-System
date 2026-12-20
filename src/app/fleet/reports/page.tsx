"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Download,
  Eye,
  Gauge,
  Fuel,
  Wrench,
  CarFront,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  BeforeAfterPhotoModal,
  type ComparisonTripData,
} from "@/components/fleet/BeforeAfterPhotoModal";
import { COMPANY_VEHICLE_STATUS_META, TRIP_STATUS_META } from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

interface FleetDashboardData {
  kpis: {
    totalVehicles: number;
    availableCount: number;
    inUseCount: number;
    maintenanceCount: number;
    pendingBookings: number;
    openIncidents: number;
    totalTrips: number;
    totalDistanceKm: number;
    totalFuelAndToll: number;
    totalMaintenanceCost: number;
  };
  vehicleStats: Array<{
    id: string;
    licensePlate: string;
    province: string;
    zoneName: string;
    brandModel: string;
    status: string;
    currentMileage: number;
    tripCount: number;
    totalDistanceKm: number;
    totalFuelCost: number;
    totalTollCost: number;
    totalMaintenanceCost: number;
  }>;
  recentTrips: Array<ComparisonTripData & { id: string; status: string; fuelCost?: number | null; tollCost?: number | null }>;
}

export default function AdminFleetReportsPage() {
  const [data, setData] = useState<FleetDashboardData | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [compareTrip, setCompareTrip] = useState<ComparisonTripData | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      const res = await fetch(`/api/fleet/dashboard?${params.toString()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function getExportUrl(format: "xlsx" | "csv") {
    const params = new URLSearchParams({ format });
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return `/api/fleet/reports/export?${params.toString()}`;
  }

  return (
    <AppShell
      title="รายงานรถบริษัท & เทียบภาพ Before / After"
      subtitle="สรุประยะทาง ค่าน้ำมัน/ทางด่วน ค่าซ่อมบำรุงรายเดือน พร้อมส่งออก Excel 3 ชีตและ CSV"
    >
      <div className="space-y-5">
        {/* Filter & Export Controls */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ตั้งแต่วันที่
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 text-xs outline-none"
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
                className="h-10 px-3 rounded-xl border border-slate-300 text-xs outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={getExportUrl("csv")}
              className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              CSV
            </a>
            <a
              href={getExportUrl("xlsx")}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ส่งออก Excel (3 ชีต)
            </a>
          </div>
        </section>

        {loading && !data ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400">
            กำลังโหลดรายงาน...
          </div>
        ) : data ? (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="flex justify-between text-xs text-slate-500 font-semibold">
                  <span>รถบริษัท / พร้อมใช้</span>
                  <CarFront className="w-4 h-4 text-sky-600" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                  {data.kpis.availableCount} / {data.kpis.totalVehicles}{" "}
                  <span className="text-xs font-normal text-slate-400">คัน</span>
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="flex justify-between text-xs text-slate-500 font-semibold">
                  <span>ระยะทางรวม</span>
                  <Gauge className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                  {data.kpis.totalDistanceKm.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-slate-400">กม.</span>
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="flex justify-between text-xs text-slate-500 font-semibold">
                  <span>ค่าน้ำมัน & ทางด่วนรวม</span>
                  <Fuel className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                  {data.kpis.totalFuelAndToll.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-slate-400">บาท</span>
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="flex justify-between text-xs text-slate-500 font-semibold">
                  <span>ค่าซ่อมบำรุงรวม</span>
                  <Wrench className="w-4 h-4 text-rose-600" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                  {data.kpis.totalMaintenanceCost.toLocaleString()}{" "}
                  <span className="text-xs font-normal text-slate-400">บาท</span>
                </p>
              </div>
            </div>

            {/* Per-Vehicle Cost & Mileage Summary */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  สรุปการใช้งานและต้นทุนแยกตามคัน
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4">ทะเบียน / รุ่น / โซน</th>
                      <th className="py-2.5 px-4">สถานะ</th>
                      <th className="py-2.5 px-4 text-right">ไมล์ล่าสุด</th>
                      <th className="py-2.5 px-4 text-right">เที่ยว</th>
                      <th className="py-2.5 px-4 text-right">ระยะทาง (กม.)</th>
                      <th className="py-2.5 px-4 text-right">น้ำมัน+ทางด่วน</th>
                      <th className="py-2.5 px-4 text-right">ค่าซ่อมบำรุง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.vehicleStats.map((v) => {
                      const st = COMPANY_VEHICLE_STATUS_META[v.status];
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4">
                            <strong className="text-slate-900">
                              {v.licensePlate}
                            </strong>{" "}
                            <span className="text-slate-500">
                              ({v.brandModel}) • {v.zoneName}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            {st && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${st.badgeClass}`}
                              >
                                {st.label}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {v.currentMileage.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold">
                            {v.tripCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                            {v.totalDistanceKm.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {(v.totalFuelCost + v.totalTollCost).toLocaleString()} ฿
                          </td>
                          <td className="py-2.5 px-4 text-right text-rose-700 font-semibold">
                            {v.totalMaintenanceCost.toLocaleString()} ฿
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Trip Ledger with Before/After Photo Comparison */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  ประวัติการใช้รถ & เปรียบเทียบภาพรอบคัน (Before / After)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4">รหัส / รถบริษัท</th>
                      <th className="py-2.5 px-4">ผู้ขับขี่ / จุดหมาย</th>
                      <th className="py-2.5 px-4">ออกป้อม / เข้าป้อม</th>
                      <th className="py-2.5 px-4">ไมล์ & ระยะทาง</th>
                      <th className="py-2.5 px-4">สถานะ</th>
                      <th className="py-2.5 px-4 text-right">ภาพ Before/After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentTrips.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 text-center text-slate-400"
                        >
                          ยังไม่มีประวัติการใช้รถในช่วงวันที่เลือก
                        </td>
                      </tr>
                    ) : (
                      data.recentTrips.map((t) => {
                        const st = TRIP_STATUS_META[t.status];
                        return (
                          <tr key={t.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4">
                              <strong className="text-slate-900">
                                {t.vehicle.licensePlate}
                              </strong>
                              <p className="font-mono text-[11px] text-slate-400">
                                {t.tripCode}
                              </p>
                            </td>
                            <td className="py-2.5 px-4">
                              <strong className="text-slate-800">
                                {t.driver.fullName}
                              </strong>
                              <p className="text-slate-500">{t.destination}</p>
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                              <p>
                                ออก:{" "}
                                {t.gateOutTime
                                  ? formatBangkokDateTime(t.gateOutTime)
                                  : "-"}
                              </p>
                              <p className="text-slate-400">
                                เข้า:{" "}
                                {t.gateInTime
                                  ? formatBangkokDateTime(t.gateInTime)
                                  : "-"}
                              </p>
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <p>
                                {t.startMileage.toLocaleString()} →{" "}
                                {t.endMileage != null
                                  ? t.endMileage.toLocaleString()
                                  : "-"}
                              </p>
                              {t.distanceKm != null && (
                                <p className="text-emerald-700 font-bold">
                                  +{t.distanceKm.toLocaleString()} กม.
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              {st && (
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${st.badgeClass}`}
                                >
                                  {st.label}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setCompareTrip(t)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-sky-600" />
                                เทียบภาพ ({t.photos.length})
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </div>

      <BeforeAfterPhotoModal
        trip={compareTrip}
        onClose={() => setCompareTrip(null)}
      />
    </AppShell>
  );
}
