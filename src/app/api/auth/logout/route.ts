import { NextResponse } from "next/server";
import { clearSession, getCurrentSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  const session = await getCurrentSession();
  await clearSession();

  if (session) {
    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "LOGOUT",
      details: "ออกจากระบบ",
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
