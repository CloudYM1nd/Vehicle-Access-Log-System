import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { canUseStampPolicy, eStampActionSchema } from "@/lib/vms";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = eStampActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "ข้อมูล E-Stamp ไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const pass = await prisma.visitorPass.findUnique({
      where: { id },
      include: { vehicleLog: true },
    });
    if (!pass) {
      return NextResponse.json(
        { error: "ไม่พบบัตรผู้มาติดต่อนี้" },
        { status: 404 },
      );
    }

    // STAFF can only E-Stamp visitors assigned to them or their department (or unassigned passes if they confirm)
    if (session.role === "STAFF") {
      const ownsPass =
        pass.hostUserId === session.userId ||
        (Boolean(session.department) &&
          pass.hostDepartment?.toLowerCase() === session.department?.toLowerCase()) ||
        !pass.hostUserId;

      if (!ownsPass) {
        return NextResponse.json(
          { error: "คุณสามารถกด E-Stamp ได้เฉพาะผู้มาติดต่อของตนเองหรือแผนกของตนเองเท่านั้น" },
          { status: 403 },
        );
      }
    }

    const { action, stampPolicyId, note } = parsed.data;
    let resolvedPolicy = null;

    if (action === "EXIT_PARKING_STAMP") {
      if (!stampPolicyId) {
        return NextResponse.json(
          { error: "กรุณาเลือกสิทธิ์ตราประทับ (E-Stamp Policy)" },
          { status: 400 },
        );
      }
      resolvedPolicy = await prisma.parkingStampPolicy.findUnique({
        where: { id: stampPolicyId },
      });
      if (!resolvedPolicy || !resolvedPolicy.isActive) {
        return NextResponse.json(
          { error: "ไม่พบสิทธิ์ตราประทับนี้หรือสิทธิ์ถูกปิดใช้งานแล้ว" },
          { status: 404 },
        );
      }
      if (!canUseStampPolicy(session.role, resolvedPolicy.allowedRoles)) {
        return NextResponse.json(
          { error: "บทบาทของคุณไม่มีสิทธิ์ประทับตราประเภทนี้" },
          { status: 403 },
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.eStampRecord.create({
        data: {
          visitorPassId: pass.id,
          stampedById: session.userId,
          action,
          stampPolicyId: resolvedPolicy?.id ?? null,
          note: note?.trim() || null,
        },
      });

      const nextData: {
        status?: "APPROVED" | "REJECTED" | "CHECKED_IN";
        appliedStampPolicyId?: string;
        hostUserId?: string;
        hostName?: string;
        hostDepartment?: string | null;
      } = {};

      if (action === "PRE_ENTRY_APPROVE") {
        nextData.status = pass.gateCheckInAt || pass.lobbyCheckInAt ? "CHECKED_IN" : "APPROVED";
      } else if (action === "PRE_ENTRY_REJECT") {
        nextData.status = "REJECTED";
      } else if (action === "EXIT_PARKING_STAMP" && resolvedPolicy) {
        nextData.appliedStampPolicyId = resolvedPolicy.id;
      }

      if (!pass.hostUserId && session.role === "STAFF") {
        nextData.hostUserId = session.userId;
        nextData.hostName = session.fullName;
        nextData.hostDepartment = session.department ?? null;
      }

      return tx.visitorPass.update({
        where: { id: pass.id },
        data: nextData,
        include: {
          appliedStampPolicy: true,
          eStamps: {
            orderBy: { createdAt: "desc" },
            include: {
              stampedBy: { select: { fullName: true, role: true } },
              stampPolicy: { select: { code: true, label: true } },
            },
          },
        },
      });
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: `ESTAMP_${action}`,
      targetId: pass.passCode,
      details: `ดำเนินการ E-Stamp (${action}) สำหรับ ${pass.passCode} (${pass.visitorName})${resolvedPolicy ? ` สิทธิ์: ${resolvedPolicy.label}` : ""}${note ? ` | หมายเหตุ: ${note}` : ""}`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("[api/visitors/[id]/estamp POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึก E-Stamp ได้" },
      { status: 500 },
    );
  }
}
