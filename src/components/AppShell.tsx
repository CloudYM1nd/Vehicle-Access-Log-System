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
} from "lucide-react";

export interface ClientUser {
  userId: string;
  username: string;
  fullName: string;
  role: "ADMIN" | "GUARD" | "STAFF";
  department?: string | null;
  zoneId?: string | null;
  zoneName?: string | null;
}

export interface ClientRuntimeSettings {
  companyName: string;
  overstayHours: number;
  guardCanViewOwnIdPhoto: boolean;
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
    companyName: "ระบบบันทึกรถเข้า-ออก",
    overstayHours: 4,
    guardCanViewOwnIdPhoto: false,
  });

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

  const isAdmin = user?.role === "ADMIN";
  const isStaff = user?.role === "STAFF";
  const isGuard = user?.role === "GUARD";

  const guardhouseNav = [
    { href: "/check-in", label: "บันทึกเข้า", shortLabel: "บันทึกเข้า", icon: LogIn },
    {
      href: "/inside",
      label: "รถอยู่ด้านใน",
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

  const staffNav = [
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
      label: "จัดการผู้ใช้งาน & โซน",
      shortLabel: "ผู้ใช้งาน",
      icon: Users,
    },
    {
      href: "/admin/settings",
      label: "ตั้งค่า & PDPA",
      shortLabel: "ตั้งค่า",
      icon: Settings,
    },
  ];

  const mobileNav = isStaff
    ? staffNav
    : isGuard
      ? [guardhouseNav[0], guardhouseNav[1], guardhouseNav[2], guardhouseNav[4]]
      : [
          adminSystemNav[0],
          adminFleetNav[0],
          adminFleetNav[1],
          guardhouseNav[2],
          guardhouseNav[1],
        ];

  const roleLabel =
    user?.role === "ADMIN"
      ? user.zoneName
        ? `Admin (${user.zoneName})`
        : "Super Admin (ทุกโซน)"
      : user?.role === "STAFF"
        ? "พนักงาน (Staff)"
        : "เจ้าหน้าที่ รปภ.";

  return (
    <div className="min-h-screen flex bg-[#f3f5f9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-slate-900 text-slate-100 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <CarFront className="w-6 h-6 text-sky-400" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm leading-tight truncate">
                Vehicle Access & Fleet
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {settings.companyName}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {isStaff && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                เบิกใช้รถบริษัท (Staff)
              </p>
              <ul className="space-y-1">
                {staffNav.map((item) => {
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

          {!isStaff && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                หน้างานป้อม รปภ.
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
              <button
                type="button"
                onClick={handleLogout}
                title="ออกจากระบบ"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
              </button>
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
                <div className="flex lg:hidden items-center gap-1.5">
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
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] pb-safe">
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
    </div>
  );
}
