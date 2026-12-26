"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CarFront,
  LogIn,
  ParkingSquare,
  History,
  LayoutDashboard,
  ShieldCheck,
  Users,
  Settings,
  LogOut,
  BookUser,
  CalendarClock,
  KeyRound,
  Wrench,
  AlertOctagon,
  FileBarChart2,
  DoorOpen,
  Lock,
  X,
  QrCode,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  Route,
  FileWarning,
  SlidersHorizontal,
} from "lucide-react";
import type { AppUserRole } from "@/lib/session-token";

export interface ClientUser {
  userId: string;
  username: string;
  fullName: string;
  role: AppUserRole;
  department?: string | null;
  zoneId?: string | null;
  zoneName?: string | null;
}

export interface ClientRuntimeSettings {
  companyName: string;
  overstayHours: number;
  guardCanViewOwnIdPhoto: boolean;
  parkingEnabled?: boolean;
  thermalSlipWidth?: "58mm" | "80mm";
}

interface AppShellProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  onUserLoaded?: (user: ClientUser, settings: ClientRuntimeSettings) => void;
}

export function AppShell({
  children,
  title,
  subtitle,
  headerAction,
  onUserLoaded,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [settings, setSettings] = useState<ClientRuntimeSettings>({
    companyName: "ระบบรักษาความปลอดภัยและผู้มาติดต่อ",
    overstayHours: 4,
    guardCanViewOwnIdPhoto: false,
    parkingEnabled: true,
    thermalSlipWidth: "80mm",
  });
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!active || !data?.user) return;
        setUser(data.user);
        if (data.settings) setSettings(data.settings);
        onUserLoaded?.(data.user, data.settings);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function openPasswordModal() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwError(null);
    setPwSuccess(null);
    setPwOpen(true);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword !== confirmPassword) {
      setPwError("รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || "ไม่สามารถเปลี่ยนรหัสผ่านได้");
        return;
      }
      setPwSuccess("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setPwOpen(false), 1200);
    } catch {
      setPwError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setPwSaving(false);
    }
  }

  const isAdmin = user?.role === "ADMIN";
  const isSupervisor = user?.role === "SECURITY_SUPERVISOR";
  const isGuard = user?.role === "GUARD";
  const isReception = user?.role === "RECEPTION";
  const isStaff = user?.role === "STAFF";

  const canUseGate = isAdmin || isSupervisor || isGuard;
  const canUseReception = isAdmin || isSupervisor || isReception || isGuard;
  const canUsePortal = isAdmin || isSupervisor || isReception || isStaff;

  const guardhouseNav = [
    { href: "/check-in", label: "บันทึกเข้า / สแกน QR", shortLabel: "ขาเข้า", icon: LogIn },
    {
      href: "/inside",
      label: "รถอยู่ด้านใน & ค่าจอด",
      shortLabel: "อยู่ด้านใน",
      icon: ParkingSquare,
    },
    {
      href: "/fleet/gate",
      label: "รถบริษัทเข้า-ออกป้อม",
      shortLabel: "รถบริษัท",
      icon: DoorOpen,
    },
    {
      href: "/vehicles",
      label: "ทะเบียนรถประจำ",
      shortLabel: "ทะเบียนรถ",
      icon: BookUser,
    },
    { href: "/history", label: "ประวัติเข้า-ออก", shortLabel: "ประวัติ", icon: History },
  ];

  const guardControlNav = [
    {
      href: "/guard/attendance",
      label: "ลงเวลาเข้า-ออกกะ รปภ.",
      shortLabel: "ลงเวลา",
      icon: ClipboardCheck,
    },
    {
      href: "/guard/tour",
      label: "เดินตรวจตรา (Guard Tour)",
      shortLabel: "เดินตรวจ",
      icon: Route,
    },
    {
      href: "/guard/incidents",
      label: "สมุดบันทึกเหตุการณ์ รปภ.",
      shortLabel: "เหตุการณ์",
      icon: FileWarning,
    },
  ];

  const patrolConfigNav = [
    {
      href: "/admin/patrol",
      label: "ตั้งค่าป้อม / จุดตรวจ / สายตรวจ",
      shortLabel: "สายตรวจ",
      icon: SlidersHorizontal,
    },
  ];

  const receptionNav = [
    {
      href: "/reception",
      label: "จุดต้อนรับ / แลกบัตร (Access)",
      shortLabel: "จุดต้อนรับ",
      icon: Building2,
    },
  ];

  const portalNav = [
    {
      href: "/portal",
      label: "เชิญแขก QR & E-Stamp",
      shortLabel: "เชิญ/ประทับ",
      icon: QrCode,
    },
  ];

  const staffFleetNav = [
    {
      href: "/fleet/book",
      label: "จองรถบริษัท / ปฏิทิน",
      shortLabel: "จองรถ",
      icon: CalendarClock,
    },
    {
      href: "/fleet/my-trips",
      label: "เบิก-คืนรถ & ถ่ายรูป",
      shortLabel: "เบิก-คืนรถ",
      icon: KeyRound,
    },
    {
      href: "/fleet/incidents",
      label: "แจ้งอุบัติเหตุ / รถเสีย",
      shortLabel: "แจ้งเหตุ",
      icon: AlertOctagon,
    },
  ];

  const adminFleetNav = [
    {
      href: "/fleet",
      label: "บริหารรถบริษัท (โซน)",
      shortLabel: "รถบริษัท",
      icon: CarFront,
    },
    {
      href: "/fleet/bookings",
      label: "ปฏิทิน & อนุมัติจองรถ",
      shortLabel: "อนุมัติจอง",
      icon: CalendarClock,
    },
    {
      href: "/fleet/maintenance",
      label: "ส่งซ่อม & อุบัติเหตุ",
      shortLabel: "ส่งซ่อม",
      icon: Wrench,
    },
    {
      href: "/fleet/reports",
      label: "รายงานรถบริษัท & ภาพ",
      shortLabel: "รายงานรถ",
      icon: FileBarChart2,
    },
  ];

  const adminSystemNav = [
    {
      href: "/dashboard",
      label: "แดชบอร์ดเข้า-ออก",
      shortLabel: "แดชบอร์ด",
      icon: LayoutDashboard,
    },
    {
      href: "/admin/users",
      label: "จัดการผู้ใช้ (5 บทบาท & CSV)",
      shortLabel: "ผู้ใช้งาน",
      icon: Users,
    },
    {
      href: "/admin/settings",
      label: "ตั้งค่า PDPA & ค่าจอดรถ",
      shortLabel: "ตั้งค่า",
      icon: Settings,
    },
  ];

  const mobileNav = isStaff
    ? [portalNav[0], staffFleetNav[0], staffFleetNav[1], staffFleetNav[2]]
    : isReception
      ? [receptionNav[0], portalNav[0]]
      : isGuard || isSupervisor
        ? [
            guardhouseNav[0],
            guardhouseNav[1],
            guardControlNav[0],
            guardControlNav[1],
            guardControlNav[2],
          ]
        : [
            adminSystemNav[0],
            guardhouseNav[0],
            guardControlNav[1],
            guardControlNav[2],
            receptionNav[0],
          ];

  const roleLabel =
    user?.role === "ADMIN"
      ? user.zoneName
        ? `Admin (${user.zoneName})`
        : "Super Admin (ทุกโซน)"
      : user?.role === "SECURITY_SUPERVISOR"
        ? "หัวหน้า รปภ. / ฝ่ายความปลอดภัย"
        : user?.role === "RECEPTION"
          ? "จุดต้อนรับ / ล็อบบี้"
          : user?.role === "STAFF"
            ? "พนักงาน / ผู้เช่าพื้นที่"
            : "เจ้าหน้าที่ รปภ.";

  return (
    <div className="min-h-screen flex bg-[#f3f5f9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-slate-900 text-slate-100 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <BadgeCheck className="w-6 h-6 text-sky-400" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm leading-tight truncate">
                Smart Gate &amp; Visitor Suite
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {settings.companyName}
              </p>
            </div>
          </div>
        </div>

        <nav
          aria-label="เมนูหลัก"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {canUsePortal && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                พอร์ทัลผู้ติดต่อ &amp; E-Stamp
              </p>
              <ul className="space-y-1">
                {portalNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                          active
                            ? "bg-sky-600 text-white shadow-sm"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {canUseReception && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                จุดต้อนรับล็อบบี้ (Access)
              </p>
              <ul className="space-y-1">
                {receptionNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                          active
                            ? "bg-teal-600 text-white shadow-sm"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {canUseGate && (
            <>
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  หน้างานป้อม รปภ. (Base)
                </p>
                <ul className="space-y-1">
                  {guardhouseNav.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                            active
                              ? "bg-sky-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  ควบคุมงาน รปภ. (Guard Control)
                </p>
                <ul className="space-y-1">
                  {guardControlNav.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                            active
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                  {(isAdmin || isSupervisor) &&
                    patrolConfigNav.map((item) => {
                      const Icon = item.icon;
                      const active = pathname === item.href;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                              active
                                ? "bg-purple-600 text-white shadow-sm"
                                : "text-slate-300 hover:bg-slate-800 hover:text-white"
                            }`}
                          >
                            <Icon className="w-5 h-5 shrink-0" />
                            <span>{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </div>
            </>
          )}

          {isStaff && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                เบิกใช้รถบริษัท (Fleet)
              </p>
              <ul className="space-y-1">
                {staffFleetNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                          active
                            ? "bg-sky-600 text-white shadow-sm"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {isAdmin && (
            <>
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  ระบบรถบริษัท (Company Fleet)
                </p>
                <ul className="space-y-1">
                  {adminFleetNav.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                            active
                              ? "bg-sky-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  ผู้ดูแลระบบ (Admin)
                </p>
                <ul className="space-y-1">
                  {adminSystemNav.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                            active
                              ? "bg-sky-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/40">
          {user && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {user.fullName}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-xs text-slate-400 truncate">
                    {roleLabel}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={openPasswordModal}
                  title="เปลี่ยนรหัสผ่าน"
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="ออกจากระบบ"
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-6">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 py-3.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg lg:text-2xl font-bold text-slate-900 truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs lg:text-sm text-slate-500 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerAction}
              {user && (
                <div className="flex lg:hidden items-center gap-1">
                  {isAdmin && (
                    <Link
                      href="/admin/settings"
                      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                      title="ตั้งค่า & PDPA"
                    >
                      <Settings className="w-5 h-5" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={openPasswordModal}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                    title="เปลี่ยนรหัสผ่าน"
                  >
                    <Lock className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                    title="ออกจากระบบ"
                  >
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 lg:px-8 py-5 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav
        aria-label="เมนูลัดด้านล่าง"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] pb-safe"
      >
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))`,
          }}
        >
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-2.5 px-1 text-[11px] font-semibold transition ${
                  active ? "text-sky-700" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mb-0.5 ${
                    active ? "text-sky-600" : "text-slate-400"
                  }`}
                />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Self-service Change Password Modal */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    เปลี่ยนรหัสผ่าน
                  </h2>
                  <p className="text-xs text-slate-500">
                    บัญชี: {user?.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPwOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="p-5 space-y-4">
              {pwError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm"
                >
                  {pwError}
                </div>
              )}
              {pwSuccess && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm"
                >
                  {pwSuccess}
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  รหัสผ่านเดิม
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  รหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="อย่างน้อย 8 ตัวอักษร (ตัวอักษร + ตัวเลข)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {pwSaving ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
