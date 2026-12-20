import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { updateIncidentSchema } from "@/lib/fleet-validators";
import { canManageZone } from "@/lib/fleet";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.fleetIncident.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "ไม่พบรายการแจ้งอุบัติเหตุ" }, { status: 404 });
  }
  if (!canManageZone(session, existing.zoneId)) {
    return NextResponse.json(
      { error: "คุณสามารถจัดการเคสได้เฉพาะรถในโซนของตัวเองเท่านั้น" },
      { status: 403 },
    );
  }

  const body = await request.json();
  const parsed = updateIncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "ข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  const updated = await prisma.fleetIncident.update({
    where: { id },
    data: {
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.insuranceClaimNo !== undefined
        ? { insuranceClaimNo: parsed.data.insuranceClaimNo || null }
        : {}),
      ...(parsed.data.resolvedNote !== undefined
        ? { resolvedNote: parsed.data.resolvedNote || null }
        : {}),
      ...(parsed.data.status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
    },
  });

  await recordAuditLog({
    userId: session.userId,
    actorName: session.fullName,
    action: "UPDATE_FLEET_INCIDENT",
    targetId: updated.incidentCode,
    details: `อัปเดตสถานะอุบัติเหตุ ${updated.incidentCode} เป็น ${updated.status}`,
  });

  return NextResponse.json({ item: updated });
}
