import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { recordAuditLog } from "@/lib/audit";
import { extractClientIp, loginRateLimiter } from "@/lib/rate-limit";

// Constant-time fallback hash used when username is not found to reduce user-enumeration timing signals
const DUMMY_BCRYPT_HASH =
  "$2a$10$CwTycUXWue0Thq9StjUM0uJ8u3O2xO2W0p8tO/pS5hS5hS5hS5hS5";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const clientIp = extractClientIp(request);
    const username = parsed.data.username;

    const rateCheck = loginRateLimiter.check(clientIp, username);
    if (!rateCheck.allowed) {
      await recordAuditLog({
        userId: null,
        actorName: username,
        action: "LOGIN_RATE_LIMITED",
        targetId: clientIp,
        details: `ล็อกการเข้าสู่ระบบชั่วคราว (${rateCheck.reason}) จาก IP ${clientIp} เหลือเวลา ${rateCheck.retryAfterSec} วินาที`,
      });
      return NextResponse.json(
        {
          error: `พยายามเข้าสู่ระบบผิดพลาดเกินกำหนด กรุณารอ ${Math.ceil(rateCheck.retryAfterSec / 60)} นาทีแล้วลองใหม่`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSec) },
        },
      );
    }

    const user = await prisma.user.findUnique({
      where: { username },
      include: { zone: { select: { name: true } } },
    });

    if (!user || !user.isActive) {
      await verifyPassword(parsed.data.password, DUMMY_BCRYPT_HASH).catch(() => {});
      const afterFail = loginRateLimiter.recordFailure(clientIp, username);
      if (!afterFail.allowed) {
        return NextResponse.json(
          {
            error: `พยายามเข้าสู่ระบบผิดพลาดเกินกำหนด กรุณารอ ${Math.ceil(afterFail.retryAfterSec / 60)} นาทีแล้วลองใหม่`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(afterFail.retryAfterSec) },
          },
        );
      }
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      const afterFail = loginRateLimiter.recordFailure(clientIp, username);
      if (!afterFail.allowed) {
        await recordAuditLog({
          userId: user.id,
          actorName: user.fullName,
          action: "LOGIN_RATE_LIMITED",
          targetId: clientIp,
          details: `บัญชี ${user.username} ถูกจำกัดการล็อกอินชั่วคราวเนื่องจากกรอกรหัสผ่านผิดหลายครั้ง (IP: ${clientIp})`,
        });
        return NextResponse.json(
          {
            error: `พยายามเข้าสู่ระบบผิดพลาดเกินกำหนด กรุณารอ ${Math.ceil(afterFail.retryAfterSec / 60)} นาทีแล้วลองใหม่`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(afterFail.retryAfterSec) },
          },
        );
      }
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 },
      );
    }

    loginRateLimiter.recordSuccess(username);

    const payload = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      department: user.department,
      zoneId: user.zoneId,
      zoneName: user.zone?.name ?? null,
    };

    await createSession(payload);

    await recordAuditLog({
      userId: user.id,
      actorName: user.fullName,
      action: "LOGIN",
      details: `เข้าสู่ระบบด้วยบทบาท ${user.role}${user.zone?.name ? ` (${user.zone.name})` : ""} (IP: ${clientIp})`,
    });

    return NextResponse.json({ user: payload });
  } catch (err) {
    console.error("[auth/login] Error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดในการเข้าสู่ระบบ" },
      { status: 500 },
    );
  }
}
