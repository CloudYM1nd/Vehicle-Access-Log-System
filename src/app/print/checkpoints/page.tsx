"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";

interface QrStickerItem {
  id: string;
  code: string;
  name: string;
  zoneLabel?: string | null;
  location?: string | null;
  qrDataUrl: string;
  isActive: boolean;
}

export default function PrintCheckpointStickersPage() {
  const [posts, setPosts] = useState<QrStickerItem[]>([]);
  const [checkpoints, setCheckpoints] = useState<QrStickerItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/guard/config?includeQr=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setPosts((d.posts || []).filter((p: QrStickerItem) => p.isActive));
          setCheckpoints(
            (d.checkpoints || []).filter((c: QrStickerItem) => c.isActive),
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <main className="p-8 text-center text-slate-500">
        กำลังสร้างสติกเกอร์ QR Code...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6">
      <div className="no-print max-w-4xl mx-auto mb-6 bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-2 shadow-xs">
        <Link
          href="/admin/patrol"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้าตั้งค่าสายตรวจ
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          สั่งพิมพ์สติกเกอร์ QR (A4)
        </button>
      </div>

      <div className="max-w-4xl mx-auto space-y-8">
        {posts.length > 0 && (
          <section className="space-y-3">
            <h1 className="text-base font-bold text-slate-900">
              QR Code ป้อมลงเวลาเข้า–ออกกะ รปภ. (Guard Attendance Posts)
            </h1>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {posts.map((p) => (
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border-2 border-slate-900 p-4 text-center space-y-2 break-inside-avoid"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                    GUARD ATTENDANCE POST
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.qrDataUrl}
                    alt={`QR ${p.code}`}
                    className="w-40 h-40 mx-auto"
                  />
                  <p className="font-mono font-extrabold text-sm text-slate-900">
                    {p.code}
                  </p>
                  <p className="font-bold text-xs text-slate-800">{p.name}</p>
                  {p.location && (
                    <p className="text-[11px] text-slate-500">{p.location}</p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {checkpoints.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              QR Code จุดตรวจตรา (Guard Tour Checkpoints)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {checkpoints.map((c) => (
                <article
                  key={c.id}
                  className="bg-white rounded-2xl border-2 border-slate-900 p-4 text-center space-y-2 break-inside-avoid"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                    GUARD TOUR CHECKPOINT
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.qrDataUrl}
                    alt={`QR ${c.code}`}
                    className="w-40 h-40 mx-auto"
                  />
                  <p className="font-mono font-extrabold text-sm text-slate-900">
                    {c.code}
                  </p>
                  <p className="font-bold text-xs text-slate-800">{c.name}</p>
                  {c.zoneLabel && (
                    <p className="text-[11px] text-slate-500">โซน: {c.zoneLabel}</p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
