import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { runRetentionPurge } from "@/lib/retention";

const INSECURE_CRON_SECRETS = new Set([
  "change-this-cron-secret",
  "CHANGE_ME_CRON_SECRET",
]);

function isValidCronSecret(headerSecret: string | null): boolean {
  const configured = process.env.RETENTION_CRON_SECRET?.trim();
  if (!configured || !headerSecret) return false;
  if (
    process.env.NODE_ENV === "production" &&
    (configured.length < 16 || INSECURE_CRON_SECRETS.has(configured))
  ) {
    return false;
  }
  const a = crypto.createHash("sha256").update(configured).digest();
  const b = crypto.createHash("sha256").update(headerSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  try {
    const headerSecret = request.headers.get("x-cron-secret");

    if (isValidCronSecret(headerSecret)) {
      const summary = await runRetentionPurge({
        userId: null,
        actorName: "Windows Task Scheduler / Auto Retention",
      });
      return NextResponse.json({ ok: true, summary });
    }

    const session = await getCurrentSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "ต้องเป็น Admin หรือแนบ X-Cron-Secret ที่ถูกต้อง" },
        { status: 403 },
      );
    }

    const summary = await runRetentionPurge({
      userId: session.userId,
      actorName: session.fullName,
    });

    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    console.error("[api/admin/retention/run POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถรันการล้างไฟล์ภาพหมดอายุได้" },
      { status: 500 },
    );
  }
}
