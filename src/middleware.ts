import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getDefaultHomeRoute,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./lib/session-token";

const PUBLIC_PATHS = [
  "/login",
  "/invite",
  "/pass",
  "/api/auth/login",
  "/api/public",
  "/api/health",
  "/manifest.webmanifest",
  "/icon.svg",
];

function isPublicPath(pathname: string): boolean {
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname === "/api/admin/retention/run"
  ) {
    return true;
  }
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isSameOriginApiRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser clients / same-origin requests without Origin header

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = new Set<string>();
  const hostHeader = request.headers.get("host");
  if (hostHeader) allowedHosts.add(hostHeader.trim().toLowerCase());

  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    for (const h of forwardedHost.split(",")) {
      const cleaned = h.trim().toLowerCase();
      if (cleaned) allowedHosts.add(cleaned);
    }
  }

  if (request.nextUrl.host) {
    allowedHosts.add(request.nextUrl.host.toLowerCase());
  }

  return allowedHosts.has(originHost);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // CSRF defense-in-depth: block cross-origin mutating API calls
  if (
    pathname.startsWith("/api/") &&
    pathname !== "/api/admin/retention/run" &&
    MUTATING_METHODS.has(request.method.toUpperCase()) &&
    !isSameOriginApiRequest(request)
  ) {
    return NextResponse.json(
      { error: "คำขอถูกปฏิเสธเนื่องจาก Origin ไม่ตรงกับโดเมนของระบบ" },
      { status: 403 },
    );
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" },
        { status: 401 },
      );
    }
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  const homeUrl = getDefaultHomeRoute(session.role);

  // Admin-only routes (note: /admin/patrol also permits SECURITY_SUPERVISOR)
  const isSupervisorPatrolAdmin =
    pathname.startsWith("/admin/patrol") ||
    pathname.startsWith("/api/guard/config");

  const isAdminOnly =
    !isSupervisorPatrolAdmin &&
    (pathname.startsWith("/admin") ||
      pathname.startsWith("/dashboard") ||
      pathname === "/fleet" ||
      pathname.startsWith("/fleet/bookings") ||
      pathname.startsWith("/fleet/maintenance") ||
      pathname.startsWith("/fleet/reports") ||
      pathname.startsWith("/api/admin") ||
      pathname.startsWith("/api/dashboard") ||
      pathname.startsWith("/api/reports") ||
      pathname.startsWith("/api/fleet/dashboard") ||
      pathname.startsWith("/api/fleet/reports"));

  if (isAdminOnly && session.role !== "ADMIN") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL(homeUrl, request.url));
  }

  if (
    isSupervisorPatrolAdmin &&
    session.role !== "ADMIN" &&
    session.role !== "SECURITY_SUPERVISOR"
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "เฉพาะผู้ดูแลระบบหรือหัวหน้า รปภ. เท่านั้น" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL(homeUrl, request.url));
  }

  // Gate / Guardhouse / Guard Control routes (ADMIN, SECURITY_SUPERVISOR, GUARD)
  const isGateRole =
    session.role === "ADMIN" ||
    session.role === "SECURITY_SUPERVISOR" ||
    session.role === "GUARD";

  const isGateOnly =
    pathname.startsWith("/check-in") ||
    pathname.startsWith("/inside") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/vehicles") ||
    pathname.startsWith("/fleet/gate") ||
    pathname.startsWith("/guard") ||
    pathname.startsWith("/api/guard") ||
    pathname.startsWith("/api/logs") ||
    pathname.startsWith("/api/vehicles") ||
    pathname.startsWith("/api/files");

  if (isGateOnly && !isGateRole) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "เฉพาะเจ้าหน้าที่ รปภ. หัวหน้า รปภ. หรือผู้ดูแลระบบเท่านั้น" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL(homeUrl, request.url));
  }

  // Reception desk routes (ADMIN, SECURITY_SUPERVISOR, RECEPTION, GUARD)
  const isReceptionAllowed =
    session.role === "ADMIN" ||
    session.role === "SECURITY_SUPERVISOR" ||
    session.role === "RECEPTION" ||
    session.role === "GUARD";

  if (pathname.startsWith("/reception") && !isReceptionAllowed) {
    return NextResponse.redirect(new URL(homeUrl, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
