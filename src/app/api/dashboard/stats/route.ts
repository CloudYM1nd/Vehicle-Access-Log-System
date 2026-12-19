import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import {
  getBangkokDateKey,
  getOverstayStatus,
} from "@/lib/log-id";
import { VEHICLE_TYPE_LABELS } from "@/lib/constants";

function formatShortDateLabel(dateKey: string): string {
  // YYYYMMDD -> DD/MM
  return `${dateKey.slice(6, 8)}/${dateKey.slice(4, 6)}`;
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth(["ADMIN"]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const days = Math.min(
      30,
      Math.max(7, Number.parseInt(searchParams.get("days") || "14", 10) || 14),
    );

    const settings = await getAppSettings();
    const now = new Date();
    const todayKey = getBangkokDateKey(now);
    const todayIso = `${todayKey.slice(0, 4)}-${todayKey.slice(4, 6)}-${todayKey.slice(6, 8)}`;
    const todayStart = new Date(`${todayIso}T00:00:00+07:00`);
    const rangeStart = new Date(
      todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000,
    );

    const [insideLogs, rangeLogs, registeredVehicleCount, activeAttachments] =
      await Promise.all([
        prisma.vehicleLog.findMany({
          where: { status: "INSIDE" },
          orderBy: { entryTime: "asc" },
          include: {
            guardIn: { select: { fullName: true } },
            registeredVehicle: { select: { category: true, ownerName: true } },
          },
        }),
        prisma.vehicleLog.findMany({
          where: { entryTime: { gte: rangeStart } },
          select: {
            id: true,
            vehicleType: true,
            purpose: true,
            status: true,
            entryTime: true,
            exitTime: true,
            durationMinutes: true,
          },
        }),
        prisma.registeredVehicle.count({ where: { isActive: true } }),
        prisma.logAttachment.count({ where: { deletedAt: null } }),
      ]);

    const overstayItems = insideLogs
      .map((log) => ({
        ...log,
        ...getOverstayStatus(log.entryTime, settings.overstayHours, now),
      }))
      .filter((log) => log.isOverstay);

    const todayLogs = rangeLogs.filter((l) => l.entryTime >= todayStart);
    const todayEntries = todayLogs.length;
    const todayExits = rangeLogs.filter(
      (l) => l.exitTime && l.exitTime >= todayStart,
    ).length;

    const completedWithDuration = rangeLogs.filter(
      (l) => l.durationMinutes != null,
    );
    const avgDurationMinutes =
      completedWithDuration.length > 0
        ? Math.round(
            completedWithDuration.reduce(
              (acc, cur) => acc + (cur.durationMinutes || 0),
              0,
            ) / completedWithDuration.length,
          )
        : 0;

    // Daily trend buckets
    const dailyMap = new Map<
      string,
      { dateKey: string; label: string; entries: number; exits: number }
    >();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000);
      const key = getBangkokDateKey(d);
      dailyMap.set(key, {
        dateKey: key,
        label: formatShortDateLabel(key),
        entries: 0,
        exits: 0,
      });
    }

    const typeCounts = new Map<string, number>();
    const purposeCounts = new Map<string, number>();

    for (const log of rangeLogs) {
      const entryKey = getBangkokDateKey(log.entryTime);
      const bucket = dailyMap.get(entryKey);
      if (bucket) bucket.entries += 1;

      if (log.exitTime) {
        const exitKey = getBangkokDateKey(log.exitTime);
        const exitBucket = dailyMap.get(exitKey);
        if (exitBucket) exitBucket.exits += 1;
      }

      typeCounts.set(log.vehicleType, (typeCounts.get(log.vehicleType) || 0) + 1);
      purposeCounts.set(log.purpose, (purposeCounts.get(log.purpose) || 0) + 1);
    }

    const byVehicleType = Array.from(typeCounts.entries())
      .map(([key, count]) => ({
        key,
        name: VEHICLE_TYPE_LABELS[key] || key,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const byPurpose = Array.from(purposeCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return NextResponse.json({
      kpis: {
        currentlyInside: insideLogs.length,
        todayEntries,
        todayExits,
        overstayCount: overstayItems.length,
        avgDurationMinutes,
        registeredVehicleCount,
        activeAttachments,
        overstayHours: settings.overstayHours,
      },
      dailyTrend: Array.from(dailyMap.values()),
      byVehicleType,
      byPurpose,
      overstayItems: overstayItems.slice(0, 20),
    });
  } catch (err) {
    console.error("[api/dashboard/stats GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดสถิติแดชบอร์ดได้" },
      { status: 500 },
    );
  }
}
