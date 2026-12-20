"use client";

import { X, Gauge, Fuel, AlertCircle } from "lucide-react";
import { FLEET_PHOTO_ANGLES } from "@/lib/fleet";
import { formatBangkokDateTime } from "@/lib/log-id";

export interface ComparisonTripData {
  tripCode: string;
  purpose: string;
  destination: string;
  startMileage: number;
  endMileage?: number | null;
  distanceKm?: number | null;
  fuelLevelOut: string;
  fuelLevelIn?: string | null;
  damageNotesOut?: string | null;
  damageNotesIn?: string | null;
  staffCheckoutAt: string;
  gateOutTime?: string | null;
  gateInTime?: string | null;
  staffReturnAt?: string | null;
  vehicle: { licensePlate: string; province: string };
  driver: { fullName: string };
  guardOut?: { fullName: string } | null;
  guardIn?: { fullName: string } | null;
  photos: Array<{
    id: string;
    stage: "PRE_TRIP" | "POST_TRIP" | "INCIDENT" | "MAINTENANCE";
    angle: string;
    caption?: string | null;
  }>;
}

interface BeforeAfterPhotoModalProps {
  trip: ComparisonTripData | null;
  onClose: () => void;
}

export function BeforeAfterPhotoModal({
  trip,
  onClose,
}: BeforeAfterPhotoModalProps) {
  if (!trip) return null;

  const prePhotos = trip.photos.filter((p) => p.stage === "PRE_TRIP");
  const postPhotos = trip.photos.filter((p) => p.stage === "POST_TRIP");

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">
              เทียบภาพรอบคัน ขาออก vs ขาเข้า (Before / After) — {trip.tripCode}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              ทะเบียน {trip.vehicle.licensePlate} ({trip.vehicle.province}) •
              ผู้ขับขี่: {trip.driver.fullName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Summary Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <p className="font-bold text-slate-700 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-sky-600" />
                เลขไมล์ & ระยะทาง
              </p>
              <p>
                ขาออก: <strong>{trip.startMileage.toLocaleString()} กม.</strong>
              </p>
              <p>
                ขาเข้า:{" "}
                <strong>
                  {trip.endMileage != null
                    ? `${trip.endMileage.toLocaleString()} กม.`
                    : "ยังไม่คืนรถ"}
                </strong>
              </p>
              {trip.distanceKm != null && (
                <p className="text-emerald-700 font-bold">
                  ระยะทางรวม: {trip.distanceKm.toLocaleString()} กม.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <p className="font-bold text-slate-700 flex items-center gap-1.5">
                <Fuel className="w-4 h-4 text-amber-600" />
                ระดับน้ำมัน & เวลาป้อม รปภ.
              </p>
              <p>
                น้ำมันออก/เข้า: <strong>{trip.fuelLevelOut}</strong> →{" "}
                <strong>{trip.fuelLevelIn || "-"}</strong>
              </p>
              <p>
                ออกป้อม:{" "}
                {trip.gateOutTime ? formatBangkokDateTime(trip.gateOutTime) : "-"}{" "}
                {trip.guardOut ? `(${trip.guardOut.fullName})` : ""}
              </p>
              <p>
                เข้าป้อม:{" "}
                {trip.gateInTime ? formatBangkokDateTime(trip.gateInTime) : "-"}{" "}
                {trip.guardIn ? `(${trip.guardIn.fullName})` : ""}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <p className="font-bold text-slate-700 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                บันทึกตำหนิ / รอยขีดข่วน
              </p>
              <p>
                ขาออก: <span className="text-slate-700">{trip.damageNotesOut || "ปกติ"}</span>
              </p>
              <p>
                ขาเข้า:{" "}
                <span className="text-rose-700 font-medium">
                  {trip.damageNotesIn || "ปกติ / ไม่มีตำหนิเพิ่ม"}
                </span>
              </p>
            </div>
          </div>

          {/* Side-by-side Angle Grid */}
          <div className="space-y-3">
            {FLEET_PHOTO_ANGLES.map((slot) => {
              const before = prePhotos.find((p) => p.angle === slot.value);
              const after = postPhotos.find((p) => p.angle === slot.value);
              if (!before && !after && slot.value === "DAMAGE") return null;

              return (
                <div
                  key={slot.value}
                  className="rounded-xl border border-slate-200 overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-800">
                    มุมภาพ: {slot.label}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3 space-y-1.5">
                      <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                        ขาออก (Before)
                      </span>
                      {before ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/fleet/photos/${before.id}`}
                          alt={`ขาออก ${slot.label}`}
                          className="w-full h-48 object-cover rounded-lg border border-slate-200 bg-slate-950"
                        />
                      ) : (
                        <div className="h-32 rounded-lg bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                          ไม่มีภาพขาออกในมุมนี้
                        </div>
                      )}
                    </div>

                    <div className="p-3 space-y-1.5">
                      <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        ขาเข้า (After)
                      </span>
                      {after ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/fleet/photos/${after.id}`}
                          alt={`ขาเข้า ${slot.label}`}
                          className="w-full h-48 object-cover rounded-lg border border-slate-200 bg-slate-950"
                        />
                      ) : (
                        <div className="h-32 rounded-lg bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                          ไม่มีภาพขาเข้าในมุมนี้
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
