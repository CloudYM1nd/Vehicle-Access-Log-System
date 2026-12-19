import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "val_session";

export interface SessionPayload {
  userId: string;
  username: string;
  fullName: string;
  role: "ADMIN" | "GUARD";
}

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "dev-only-fallback-secret-change-in-production-32chars";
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
      (payload.role !== "ADMIN" && payload.role !== "GUARD")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      username: payload.username,
      fullName: payload.fullName,
      role: payload.role,
    };
  } catch {
    return null;
  }
}
