import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { readStoredImage } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "GUARD",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { id } = await context.params;
    const photo = await prisma.fleetPhoto.findUnique({
      where: { id },
      include: {
        trip: { select: { driverId: true, zoneId: true } },
        incident: { select: { reporterId: true, zoneId: true } },
      },
    });

    if (!photo) {
      return NextResponse.json({ error: "ไม่พบไฟล์รูปภาพ" }, { status: 404 });
    }

    // Staff can only view photos of their own trips or incidents
    if (session.role === "STAFF") {
      const ownsTrip = photo.trip?.driverId === session.userId;
      const ownsIncident = photo.incident?.reporterId === session.userId;
      if (!ownsTrip && !ownsIncident) {
        return NextResponse.json(
          { error: "ไม่มีสิทธิ์เปิดดูรูปภาพนี้" },
          { status: 403 },
        );
      }
    }

    const buffer = await readStoredImage(photo.storagePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[api/fleet/photos/[id] GET] Error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอ่านไฟล์ภาพได้" },
      { status: 404 },
    );
  }
}
