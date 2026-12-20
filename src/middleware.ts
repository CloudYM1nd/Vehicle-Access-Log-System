import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./lib/session-token";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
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

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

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

  // Admin-only routes
  const isAdminOnly =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dashboard") ||
    pathname === "/fleet" ||
    pathname.startsWith("/fleet/bookings") ||
    pathname.startsWith("/fleet/maintenance") ||
    pathname.startsWith("/fleet/reports") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api/dashboard") ||
    pathname.startsWith("/api/reports") ||
    pathname.startsWith("/api/fleet/dashboard") ||
    pathname.startsWith("/api/fleet/reports");

  if (isAdminOnly && session.role !== "ADMIN") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(
      new URL(session.role === "STAFF" ? "/fleet/book" : "/check-in", request.url),
    );
  }

  // Guardhouse visitor-log & fleet gate routes (blocked for STAFF)
  const isGuardOrAdminOnly =
    pathname.startsWith("/check-in") ||
    pathname.startsWith("/inside") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/vehicles") ||
    pathname.startsWith("/fleet/gate") ||
    pathname.startsWith("/api/logs") ||
    pathname.startsWith("/api/vehicles") ||
    pathname.startsWith("/api/files");

  if (isGuardOrAdminOnly && session.role === "STAFF") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "เฉพาะเจ้าหน้าที่ รปภ. หรือผู้ดูแลระบบเท่านั้น" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL("/fleet/book", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
