import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  generateNextGuardCode,
  startPatrolSessionSchema,
} from "@/lib/guard-control";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const now = new Date();
    // Auto-flag any overdue in-progress sessions
    await prisma.patrolSession.updateMany({
      where: {
        status: "IN_PROGRESS",
        dueAt: { lt: now },
      },
      data: {
        status: "INCOMPLETE_OVERDUE",
      },
    });

    const { searchParams } = new URL(request.url);
    const mineOnly =
      session.role === "GUARD" && searchParams.get("all") !== "true";

    const [routes, sessions] = await Promise.all([
      prisma.patrolRoute.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: {
          stops: {
            orderBy: { sequenceNo: "asc" },
            include: {
              checkpoint: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  zoneLabel: true,
                  description: true,
                  requirePhoto: true,
                  isActive: true,
                },
              },
            },
          },
        },
      }),
      prisma.patrolSession.findMany({
        where: mineOnly ? { guardId: session.userId } : undefined,
        orderBy: { startedAt: "desc" },
        take: 60,
        include: {
          route: {
            include: {
              stops: {
                orderBy: { sequenceNo: "asc" },
                include: {
                  checkpoint: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      zoneLabel: true,
                      requirePhoto: true,
                    },
                  },
                },
              },
            },
          },
          guard: { select: { id: true, fullName: true, username: true } },
          scans: {
            orderBy: { scannedAt: "asc" },
            include: {
              checkpoint: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
    ]);

    const overdueCount = sessions.filter(
      (s) => s.status === "INCOMPLETE_OVERDUE",
    ).length;
    const inProgressCount = sessions.filter(
      (s) => s.status === "IN_PROGRESS",
    ).length;
    const completedCount = sessions.filter((s) => s.status === "COMPLETED").length;

    return NextResponse.json({
      routes,
      sessions,
      summary: {
        overdueCount,
        inProgressCount,
        completedCount,
      },
    });
  } catch (err) {
    console.error("[api/guard/tour/sessions GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลรอบเดินตรวจได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const parsed = startPatrolSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "กรุณาเลือกสายตรวจ" },
        { status: 400 },
      );
    }

    const route = await prisma.patrolRoute.findUnique({
      where: { id: parsed.data.routeId },
      include: {
        stops: {
          orderBy: { sequenceNo: "asc" },
          include: { checkpoint: true },
        },
      },
    });
    if (!route || !route.isActive) {
      return NextResponse.json(
        { error: "ไม่พบสายตรวจที่เลือกหรือสายตรวจถูกปิดใช้งาน" },
        { status: 404 },
      );
    }
    if (route.stops.length === 0) {
      return NextResponse.json(
        { error: "สายตรวจนี้ยังไม่ได้กำหนดจุดตรวจ" },
        { status: 400 },
      );
    }

    const now = new Date();
    const dueAt = new Date(now.getTime() + route.maxDurationMinutes * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const sessionCode = await generateNextGuardCode(tx, "PAT", now);
      return tx.patrolSession.create({
        data: {
          sessionCode,
          routeId: route.id,
          guardId: session.userId,
          startedAt: now,
          dueAt,
          status: "IN_PROGRESS",
          expectedCount: route.stops.length,
          scannedCount: 0,
          notes: parsed.data.notes?.trim() || null,
        },
        include: {
          route: {
            include: {
              stops: {
                orderBy: { sequenceNo: "asc" },
                include: {
                  checkpoint: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      zoneLabel: true,
                      requirePhoto: true,
                    },
                  },
                },
              },
            },
          },
          guard: { select: { id: true, fullName: true } },
          scans: true,
        },
      });
    });

    await recordAuditLog({
      userId: session.userId,
      actorName: session.fullName,
      action: "PATROL_START",
      targetId: created.sessionCode,
      details: `เริ่มรอบเดินตรวจ ${created.sessionCode} (${route.name} • ${route.stops.length} จุดตรวจ)`,
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    console.error("[api/guard/tour/sessions POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเริ่มรอบเดินตรวจได้" },
      { status: 500 },
    );
  }
}
