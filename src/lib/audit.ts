import { prisma } from "./prisma";

export async function recordAuditLog(params: {
  userId?: string | null;
  actorName: string;
  action: string;
  targetId?: string | null;
  details?: string | null;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: params.userId ?? null,
      actorName: params.actorName,
      action: params.action,
      targetId: params.targetId ?? null,
      details: params.details ?? null,
    },
  });
}
