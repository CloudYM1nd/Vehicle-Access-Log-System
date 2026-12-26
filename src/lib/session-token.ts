import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "val_session";

export type AppUserRole =
  | "ADMIN"
  | "SECURITY_SUPERVISOR"
  | "GUARD"
  | "RECEPTION"
  | "STAFF";

export const VALID_APP_ROLES = new Set<AppUserRole>([
  "ADMIN",
  "SECURITY_SUPERVISOR",
  "GUARD",
  "RECEPTION",
  "STAFF",
]);

export function getDefaultHomeRoute(role: AppUserRole): string {
  switch (role) {
    case "ADMIN":
      return "/dashboard";
    case "SECURITY_SUPERVISOR":
      return "/inside";
    case "GUARD":
      return "/check-in";
    case "RECEPTION":
      return "/reception";
    case "STAFF":
      return "/portal";
  }
}

export interface SessionPayload {
  userId: string;
  username: string;
  fullName: string;
  role: AppUserRole;
  department?: string | null;
  zoneId?: string | null;
  zoneName?: string | null;
}

const INSECURE_PLACEHOLDER_SECRETS = new Set([
  "dev-only-fallback-secret-change-in-production-32chars",
  "change-this-to-a-long-random-secret-key-min-32-chars",
  "CHANGE_ME_GENERATE_RANDOM_32_CHARS",
]);

function getSecretKey(): Uint8Array {
  const configured = process.env.AUTH_SECRET?.trim();
  const isProdRuntime =
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build";

  if (isProdRuntime) {
    if (
      !configured ||
      configured.length < 32 ||
      INSECURE_PLACEHOLDER_SECRETS.has(configured)
    ) {
      throw new Error(
        "AUTH_SECRET must be configured with at least 32 random characters in production.",
      );
    }
    return new TextEncoder().encode(configured);
  }

  const secret =
    configured || "dev-only-fallback-secret-change-in-production-32chars";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(
  payload: SessionPayload,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14h")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.username !== "string" ||
      typeof payload.fullName !== "string" ||
      typeof payload.role !== "string" ||
      !VALID_APP_ROLES.has(payload.role as AppUserRole)
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      username: payload.username,
      fullName: payload.fullName,
      role: payload.role as AppUserRole,
      department:
        typeof payload.department === "string" ? payload.department : null,
      zoneId: typeof payload.zoneId === "string" ? payload.zoneId : null,
      zoneName: typeof payload.zoneName === "string" ? payload.zoneName : null,
    };
  } catch {
    return null;
  }
}
