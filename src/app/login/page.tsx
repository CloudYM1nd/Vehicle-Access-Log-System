"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, CarFront, Lock, User, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "เข้าสู่ระบบไม่สำเร็จ");
        return;
      }

      const role = data.user?.role;
      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        router.push(nextParam);
      } else if (role === "ADMIN") {
        router.push("/dashboard");
      } else if (role === "SECURITY_SUPERVISOR") {
        router.push("/inside");
      } else if (role === "RECEPTION") {
        router.push("/reception");
      } else if (role === "STAFF") {
        router.push("/portal");
      } else {
        router.push("/check-in");
      }
      router.refresh();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-slate-100">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-7">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <CarFront className="w-7 h-7 text-sky-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                ระบบบันทึกรถเข้า-ออก
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                Vehicle Access Log System • On-Premise Office Gate
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              ชื่อผู้ใช้งาน (Username)
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="เช่น guard01 หรือ admin"
                className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 outline-none text-base transition"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              รหัสผ่าน (Password)
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 outline-none text-base transition"
              />
            </div>
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-base transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            {loading ? "กำลังตรวจสอบสิทธิ์..." : "เข้าสู่ระบบปฏิบัติงาน"}
          </button>

          <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-600">
              รองรับการบันทึกและตรวจสอบสิทธิ์ตามมาตรฐาน PDPA
            </p>
            <p>
              ข้อมูลและภาพถ่ายทั้งหมดถูกจัดเก็บภายในเซิร์ฟเวอร์ของบริษัทเท่านั้น
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
