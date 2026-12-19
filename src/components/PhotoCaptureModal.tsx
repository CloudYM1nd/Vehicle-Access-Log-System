"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  EyeOff,
  RotateCcw,
  Upload,
  X,
  ShieldAlert,
} from "lucide-react";

export interface CapturedPhotoResult {
  dataUrl: string;
  isMasked: boolean;
}

interface PhotoCaptureModalProps {
  open: boolean;
  kind: "VEHICLE_PHOTO" | "ID_CARD_PHOTO";
  onClose: () => void;
  onConfirm: (result: CapturedPhotoResult) => void;
}

const MAX_DIMENSION = 1280;

export function PhotoCaptureModal({
  open,
  kind,
  onClose,
  onConfirm,
}: PhotoCaptureModalProps) {
  const isIdCard = kind === "ID_CARD_PHOTO";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);

  // PDPA redaction bar controls (percentage coordinates on image)
  const [maskEnabled, setMaskEnabled] = useState(isIdCard);
  const [maskTopPct, setMaskTopPct] = useState(14);
  const [maskHeightPct, setMaskHeightPct] = useState(14);
  const [maskLeftPct, setMaskLeftPct] = useState(26);
  const [maskWidthPct, setMaskWidthPct] = useState(58);

  useEffect(() => {
    setMaskEnabled(isIdCard);
  }, [isIdCard, open]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setSourceImage(null);
      setCameraError(null);
    }
    return () => stopCamera();
  }, [open]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "เบราว์เซอร์ไม่รองรับการเปิดกล้องสด (อาจไม่ได้เปิดผ่าน HTTPS) กรุณาใช้ปุ่ม 'ถ่ายรูป / เลือกไฟล์' ด้านล่างแทน",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "ไม่สามารถเข้าถึงกล้องได้ กรุณาอนุญาตสิทธิ์กล้อง หรือใช้ปุ่ม 'ถ่ายรูป / เลือกไฟล์' ด้านล่างแทน",
      );
    }
  }

  function loadImageFromDataUrl(dataUrl: string) {
    const img = new Image();
    img.onload = () => {
      setSourceImage(img);
      stopCamera();
    };
    img.src = dataUrl;
  }

  function captureFromVideo() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(video.videoWidth, video.videoHeight),
    );
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    loadImageFromDataUrl(canvas.toDataURL("image/jpeg", 0.85));
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        loadImageFromDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  // Render preview canvas whenever image or PDPA mask parameters change
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceImage) return;

    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(sourceImage.width, sourceImage.height),
    );
    const width = Math.round(sourceImage.width * scale);
    const height = Math.round(sourceImage.height * scale);
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(sourceImage, 0, 0, width, height);

    if (maskEnabled) {
      const rx = Math.round((maskLeftPct / 100) * width);
      const ry = Math.round((maskTopPct / 100) * height);
      const rw = Math.round((maskWidthPct / 100) * width);
      const rh = Math.round((maskHeightPct / 100) * height);

      ctx.fillStyle = "#0f172a";
      ctx.fillRect(rx, ry, rw, rh);

      ctx.fillStyle = "#f8fafc";
      ctx.font = `bold ${Math.max(14, Math.round(rh * 0.42))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PDPA MASKED", rx + rw / 2, ry + rh / 2);
    }
  }, [sourceImage, maskEnabled, maskTopPct, maskHeightPct, maskLeftPct, maskWidthPct]);

  function handleConfirm() {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.78);
    onConfirm({
      dataUrl: compressedDataUrl,
      isMasked: maskEnabled,
    });
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">
              {isIdCard
                ? "ถ่ายรูปบัตรประชาชน / ใบขับขี่ (PDPA)"
                : "ถ่ายรูปรถ / ป้ายทะเบียน"}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {isIdCard
                ? "ระบบจะย่อภาพและคาดแถบปกปิดเลขบัตรก่อนส่งเข้าเซิร์ฟเวอร์"
                : "ย่อขนาดอัตโนมัติเพื่ออัปโหลดไวและประหยัดพื้นที่ VM"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {!sourceImage ? (
            <div className="space-y-3">
              {cameraActive ? (
                <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {isIdCard && (
                    <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-emerald-400/80 rounded-xl flex items-end justify-center pb-2">
                      <span className="bg-slate-900/75 text-white text-xs px-2.5 py-1 rounded-full">
                        วางบัตรให้อยู่ในกรอบ
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-3">
                  <Camera className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-700">
                    เลือกเปิดกล้องสด หรือถ่ายผ่านกล้องของมือถือ/แท็บเล็ต
                  </p>
                  {cameraError && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                      {cameraError}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={captureFromVideo}
                    className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer sm:col-span-2"
                  >
                    <Camera className="w-5 h-5" />
                    กดถ่ายภาพ
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                    เปิดกล้องสด (Web Camera)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`h-12 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                    cameraActive ? "sm:col-span-2" : ""
                  }`}
                >
                  <Upload className="w-5 h-5 text-sky-600" />
                  ถ่ายรูปผ่านกล้องเครื่อง / เลือกไฟล์
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center">
                <canvas
                  ref={previewCanvasRef}
                  className="max-h-72 w-auto max-w-full object-contain"
                />
              </div>

              {/* PDPA Mask Controls */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-slate-700" />
                    <span className="text-sm font-bold text-slate-800">
                      แถบคาดปกปิดข้อมูลส่วนตัว (PDPA Mask)
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={maskEnabled}
                      onChange={(e) => setMaskEnabled(e.target.checked)}
                      className="w-4 h-4 accent-slate-900"
                    />
                    <span>{maskEnabled ? "เปิดคาดแถบ" : "ไม่คาดแถบ"}</span>
                  </label>
                </div>

                {maskEnabled && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium">
                        ตำแหน่งแนวตั้ง ({maskTopPct}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={maskTopPct}
                        onChange={(e) => setMaskTopPct(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium">
                        ความสูงแถบ ({maskHeightPct}%)
                      </span>
                      <input
                        type="range"
                        min={6}
                        max={40}
                        value={maskHeightPct}
                        onChange={(e) => setMaskHeightPct(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium">
                        ตำแหน่งแนวนอน ({maskLeftPct}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={70}
                        value={maskLeftPct}
                        onChange={(e) => setMaskLeftPct(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-600 font-medium">
                        ความกว้างแถบ ({maskWidthPct}%)
                      </span>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        value={maskWidthPct}
                        onChange={(e) => setMaskWidthPct(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                    </label>
                  </div>
                )}

                {isIdCard && !maskEnabled && (
                  <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      แนะนำให้เปิดแถบคาดปกปิดเลขบัตรประชาชน 13 หลักตามแนวทาง PDPA
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setSourceImage(null)}
                  className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  ถ่ายใหม่
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  ยืนยันใช้ภาพนี้
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
