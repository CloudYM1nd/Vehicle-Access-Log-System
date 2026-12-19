import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { runRetentionPurge } from "@/lib/retention";

export async function POST(request: Request) {
  try {
    const cronSecret = process.env.RETENTION_CRON_SECRET;
    const headerSecret = request.headers.get("x-cron-secret");

    if (cronSecret && headerSecret && headerSecret === cronSecret) {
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
