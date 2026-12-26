import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  buildCheckpointQrValue,
  buildGuardPostQrValue,
  createCheckpointSchema,
  createGuardPostSchema,
  createRouteSchema,
  createShiftTemplateSchema,
} from "@/lib/guard-control";
import { generateOpaqueToken } from "@/lib/vms";
import { recordAuditLog } from "@/lib/audit";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
  ]);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const includeQr = searchParams.get("includeQr") === "true";

  const [posts, shifts, checkpoints, routes] = await Promise.all([
    prisma.guardPost.findMany({ orderBy: { code: "asc" } }),
    prisma.guardShiftTemplate.findMany({ orderBy: { startTimeHHMM: "asc" } }),
    prisma.patrolCheckpoint.findMany({ orderBy: { code: "asc" } }),
    prisma.patrolRoute.findMany({
      orderBy: { name: "asc" },
      include: {
        stops: {
          orderBy: { sequenceNo: "asc" },
          include: {
            checkpoint: { select: { id: true, code: true, name: true, zoneLabel: true } },
          },
        },
        _count: { select: { sessions: true } },
      },
    }),
  ]);

  if (!includeQr) {
    return NextResponse.json({ posts, shifts, checkpoints, routes });
  }

  const postsWithQr = await Promise.all(
    posts.map(async (p) => {
      const qrValue = buildGuardPostQrValue(p.code, p.qrSecret);
      const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 240, margin: 2 });
      return { ...p, qrValue, qrDataUrl };
    }),
  );

  const checkpointsWithQr = await Promise.all(
    checkpoints.map(async (c) => {
      const qrValue = buildCheckpointQrValue(c.code, c.qrSecret);
      const qrDataUrl = await QRCode.toDataURL(qrValue, { width: 240, margin: 2 });
      return { ...c, qrValue, qrDataUrl };
    }),
  );

  return NextResponse.json({
    posts: postsWithQr,
    shifts,
    checkpoints: checkpointsWithQr,
    routes,
  });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const entity = typeof body?.entity === "string" ? body.entity : "";

    if (entity === "POST") {
      const parsed = createGuardPostSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "ข้อมูลป้อมไม่ถูกต้อง" },
          { status: 400 },
        );
      }
      const code = parsed.data.code.toUpperCase();
      const created = await prisma.guardPost.create({
        data: {
          code,
          qrSecret: `${code}-${generateOpaqueToken(6)}`,
          name: parsed.data.name,
          location: parsed.data.location || null,
        },
      });
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "CREATE_GUARD_POST",
        targetId: created.code,
        details: `สร้างจุดลงเวลา รปภ. ${created.code} (${created.name})`,
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "SHIFT") {
      const parsed = createShiftTemplateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "ข้อมูลกะงานไม่ถูกต้อง" },
          { status: 400 },
        );
      }
      const created = await prisma.guardShiftTemplate.create({
        data: parsed.data,
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "CHECKPOINT") {
      const parsed = createCheckpointSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "ข้อมูลจุดตรวจไม่ถูกต้อง" },
          { status: 400 },
        );
      }
      const code = parsed.data.code.toUpperCase();
      const created = await prisma.patrolCheckpoint.create({
        data: {
          code,
          qrSecret: `${code}-${generateOpaqueToken(6)}`,
          name: parsed.data.name,
          zoneLabel: parsed.data.zoneLabel || null,
          description: parsed.data.description || null,
          requirePhoto: parsed.data.requirePhoto,
        },
      });
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "CREATE_PATROL_CHECKPOINT",
        targetId: created.code,
        details: `สร้างจุดตรวจ Guard Tour ${created.code} (${created.name})`,
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "ROUTE") {
      const parsed = createRouteSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "ข้อมูลสายตรวจไม่ถูกต้อง" },
          { status: 400 },
        );
      }
      const created = await prisma.patrolRoute.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description || null,
          intervalMinutes: parsed.data.intervalMinutes,
          maxDurationMinutes: parsed.data.maxDurationMinutes,
          stops: {
            create: parsed.data.checkpointIds.map((cpId, idx) => ({
              checkpointId: cpId,
              sequenceNo: idx + 1,
            })),
          },
        },
        include: {
          stops: {
            orderBy: { sequenceNo: "asc" },
            include: { checkpoint: true },
          },
        },
      });
      await recordAuditLog({
        userId: session.userId,
        actorName: session.fullName,
        action: "CREATE_PATROL_ROUTE",
        targetId: created.id,
        details: `สร้างสายตรวจ "${created.name}" (${parsed.data.checkpointIds.length} จุดตรวจ)`,
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    return NextResponse.json({ error: "ประเภทข้อมูลไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("[api/guard/config POST] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกข้อมูลได้ (รหัสหรือชื่ออาจซ้ำในระบบ)" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const body = await request.json();
    const entity = typeof body?.entity === "string" ? body.entity : "";
    const id = typeof body?.id === "string" ? body.id : "";
    const isActive = Boolean(body?.isActive);
    if (!id) {
      return NextResponse.json({ error: "กรุณาระบุรหัสรายการ" }, { status: 400 });
    }

    if (entity === "POST") {
      const item = await prisma.guardPost.update({
        where: { id },
        data: { isActive },
      });
      return NextResponse.json({ item });
    }
    if (entity === "SHIFT") {
      const item = await prisma.guardShiftTemplate.update({
        where: { id },
        data: { isActive },
      });
      return NextResponse.json({ item });
    }
    if (entity === "CHECKPOINT") {
      const item = await prisma.patrolCheckpoint.update({
        where: { id },
        data: { isActive },
      });
      return NextResponse.json({ item });
    }
    if (entity === "ROUTE") {
      const item = await prisma.patrolRoute.update({
        where: { id },
        data: { isActive },
      });
      return NextResponse.json({ item });
    }

    return NextResponse.json({ error: "ประเภทข้อมูลไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("[api/guard/config PATCH] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตสถานะได้" },
      { status: 500 },
    );
  }
}
