import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type AppUserRole,
  type SessionPayload,
} from "./session-token";

export type { SessionPayload, AppUserRole };

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(payload: SessionPayload): Promise<string> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 14,
  });
  return token;
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token);
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      department: true,
      zoneId: true,
      zone: { select: { name: true } },
      isActive: true,
    },
  });

  if (!user || !user.isActive) return null;

  return {
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    department: user.department,
    zoneId: user.zoneId,
    zoneName: user.zone?.name ?? null,
  };
}

export async function requireApiAuth(
  allowedRoles?: Array<AppUserRole>,
): Promise<
  | { session: SessionPayload; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" },
        { status: 401 },
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ในการเข้าถึงหรือดำเนินการส่วนนี้" },
        { status: 403 },
      ),
    };
  }

  return { session, errorResponse: null };
}
