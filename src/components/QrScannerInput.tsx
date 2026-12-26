"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, QrCode, Search, X } from "lucide-react";

interface QrScannerInputProps {
  onScan: (code: string) => void | Promise<void>;
  placeholder?: string;
  buttonLabel?: string;
  loading?: boolean;
}

/**
 * Dual-mode QR scanner supporting:
 * 1. USB Keyboard-Wedge QR/Barcode scanners (auto-submits on Enter)
 * 2. Device Camera QR scanning via dynamically imported `html5-qrcode` inside a native <dialog>
 */
export function QrScannerInput({
  onScan,
  placeholder = "สแกน QR ด้วยเครื่อง USB หรือพิมพ์รหัส PRE- / VIS- / LOG- แล้วกด Enter...",
  buttonLabel = "ตรวจสอบ QR",
  loading = false,
}: QrScannerInputProps) {
  const inputId = useId();
  const dialogTitleId = useId();
  const scannerRegionId = useId().replace(/:/g, "");
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const html5QrRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(
    null,
  );

  const [value, setValue] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  async function submitCode(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    await onScan(trimmed);
    setValue("");
  }

  async function stopCamera() {
    if (html5QrRef.current) {
      try {
        await html5QrRef.current.stop();
        html5QrRef.current.clear();
      } catch {
        // Ignore cleanup errors if already stopped
      }
      html5QrRef.current = null;
    }
    setCameraOpen(false);
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;
    setCameraError(null);

    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    }

    (async () => {
      try {
        const mod = await import("html5-qrcode");
        if (cancelled) return;
        const qr = new mod.Html5Qrcode(scannerRegionId);
        html5QrRef.current = qr;
        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            void stopCamera().then(() => submitCode(decodedText));
          },
          () => {
            // Ignore frame-level scan misses
          },
        );
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `ไม่สามารถเปิดกล้องได้ (${err.message}) — กรุณาอนุญาตสิทธิ์กล้องหรือใช้ช่องกรอก/เครื่องสแกน USB`
              : "ไม่สามารถเปิดกล้องได้ กรุณาตรวจสอบสิทธิ์การเข้าถึงกล้อง",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (html5QrRef.current) {
        html5QrRef.current.stop().catch(() => {});
        html5QrRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen, scannerRegionId]);

  return (
    <div className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitCode(value);
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <div className="relative flex-1">
          <label htmlFor={inputId} className="sr-only">
            สแกนหรือกรอกรหัส QR Code
          </label>
          <QrCode className="w-5 h-5 text-sky-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-slate-300 bg-white focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 outline-none text-base"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            className="min-h-[48px] px-4 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>เปิดกล้องสแกน</span>
          </button>
          <button
            type="submit"
            disabled={loading || !value.trim()}
            className="min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? "กำลังตรวจ..." : buttonLabel}</span>
          </button>
        </div>
      </form>

      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onCancel={(e) => {
          e.preventDefault();
          void stopCamera();
        }}
        className="w-full max-w-md rounded-2xl p-0 border border-slate-200 shadow-2xl bg-white overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <h1 id={dialogTitleId} className="font-bold text-base flex items-center gap-2">
            <Camera className="w-5 h-5 text-sky-400" />
            สแกน QR Code ผ่านกล้อง
          </h1>
          <button
            type="button"
            onClick={() => void stopCamera()}
            aria-label="ปิดหน้าต่างสแกน QR"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          {cameraError ? (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 p-3 text-sm"
            >
              {cameraError}
            </div>
          ) : (
            <div
              id={scannerRegionId}
              className="w-full min-h-[260px] rounded-xl overflow-hidden bg-slate-950"
            />
          )}
          <p className="text-xs text-slate-500 text-center">
            หันกล้องไปยัง QR Code ของ Pre-Register หรือ Digital Visitor Pass
          </p>
        </div>
      </dialog>
    </div>
  );
}
