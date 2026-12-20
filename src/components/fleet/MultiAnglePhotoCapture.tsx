"use client";

import { useRef } from "react";
import { Camera, CheckCircle2, Trash2 } from "lucide-react";
import { FLEET_PHOTO_ANGLES } from "@/lib/fleet";

export interface AnglePhotoDraft {
  angle: "FRONT" | "BACK" | "LEFT" | "RIGHT" | "ODOMETER" | "DAMAGE" | "RECEIPT";
  dataUrl: string;
  caption?: string;
}

interface MultiAnglePhotoCaptureProps {
  photos: AnglePhotoDraft[];
  onChange: (next: AnglePhotoDraft[]) => void;
  title?: string;
  mode?: "INSPECTION" | "INCIDENT" | "RECEIPT";
}

const MAX_DIM = 1280;

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์ภาพไม่สำเร็จ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์รูปภาพไม่ถูกต้อง"));
      img.onload = () => {
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas ไม่พร้อมใช้งาน"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function MultiAnglePhotoCapture({
  photos,
  onChange,
  title = "ถ่ายรูปรอบคันและหน้าปัดเลขไมล์",
  mode = "INSPECTION",
}: MultiAnglePhotoCaptureProps) {
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const slots: Array<{
    value: AnglePhotoDraft["angle"];
    label: string;
    requiredForPreTrip?: boolean;
  }> =
    mode === "RECEIPT"
      ? [
          { value: "RECEIPT", label: "รูปใบเสร็จ / ใบแจ้งหนี้" },
          { value: "DAMAGE", label: "รูปสภาพรถหลังซ่อม" },
        ]
      : mode === "INCIDENT"
        ? [
            { value: "DAMAGE", label: "จุดที่เสียหาย (มุมใกล้)" },
            { value: "FRONT", label: "ภาพรวมที่เกิดเหตุ / ด้านหน้า" },
            { value: "BACK", label: "ด้านหลัง / คู่กรณี" },
            { value: "LEFT", label: "ด้านซ้าย" },
            { value: "RIGHT", label: "ด้านขวา" },
            { value: "ODOMETER", label: "หน้าปัดไมล์ขณะเกิดเหตุ" },
          ]
        : [...FLEET_PHOTO_ANGLES];

  async function handleFileSelect(
    angle: AnglePhotoDraft["angle"],
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const dataUrl = await compressImageFile(file);
      const filtered = photos.filter((p) => p.angle !== angle);
      onChange([...filtered, { angle, dataUrl }]);
    } catch {
      // Ignore corrupt file
    }
  }

  function removePhoto(angle: AnglePhotoDraft["angle"]) {
    onChange(photos.filter((p) => p.angle !== angle));
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-slate-800">{title}</p>
        <span className="text-[11px] font-semibold text-slate-500">
          ถ่ายแล้ว {photos.length}/{slots.length} มุม
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {slots.map((slot) => {
          const existing = photos.find((p) => p.angle === slot.value);
          return (
            <div
              key={slot.value}
              className={`rounded-xl border p-2 transition ${
                existing
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="text-[11px] font-bold text-slate-700 truncate">
                  {slot.label}
                </span>
                {existing && (
                  <button
                    type="button"
                    onClick={() => removePhoto(slot.value)}
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    title="ลบรูปนี้"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {existing ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={existing.dataUrl}
                    alt={slot.label}
                    className="w-full h-24 object-cover rounded-lg border border-emerald-200"
                  />
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 bg-white rounded-full absolute bottom-1.5 right-1.5" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => inputRefs.current[slot.value]?.click()}
                  className="w-full h-24 rounded-lg border-2 border-dashed border-slate-300 hover:border-sky-500 bg-white flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-sky-700 transition cursor-pointer"
                >
                  <Camera className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">ถ่าย / เลือกรูป</span>
                </button>
              )}

              <input
                ref={(el) => {
                  inputRefs.current[slot.value] = el;
                }}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFileSelect(slot.value, e)}
                className="hidden"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
