import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { updateSecurityIncidentSchema } from "@/lib/guard-control";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateSecurityIncidentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูลอัปเดตไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const existing = await prisma.securityIncident.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "ไม่พบรายการเหตุการณ์นี้" }, { status: 404 });
    }

    const nextStatus = parsed.data.status ?? existing.status;
    const isClosing = nextStatus === "RESOLVED" || nextStatus === "CLOSED";

    const updated = await prisma.securityIncident.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(parsed.data.severity ? { severity: parsed.data.severity } : {}),
        ...(parsed.data.assignedToId !== undefined
          ? { assignedToId: parsed.data.assignedToId || null }
          : {}),
        ...(parsed.data.resolvedNote !== undefined
          ? { resolvedNote: parsed.data.resolvedNote?.trim() || null }
          : {}),
        resolvedAt: isClosing ? existing.resolvedAt ?? new Date() : null,
      },
      include: {
        reporter: { select: { id: true, fullName: true } },
        assignedTo: { select: { id: true, fullName: true } },
        photos: { where: { deletedAt: null }, select: { id: true, caption: true } },
      },
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "UPDATE_SECURITY_INCIDENT",
      targetId: updated.incidentCode,
      details: `อัปเดตเหตุการณ์ ${updated.incidentCode} เป็นสถานะ ${updated.status}${updated.resolvedNote ? ` | ${updated.resolvedNote}` : ""}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/guard/incidents/[id] PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตเหตุการณ์ได้" },
      { status: 500 },
    );
  }
}
