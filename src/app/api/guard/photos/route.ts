import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { readStoredImage } from "@/lib/storage";

/**
 * Authenticated private media viewer for Guard Attendance selfies,
 * Patrol Scan proof photos, and Security Incident evidence photos.
 */
export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
  ]);
  if (errorResponse || !session) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    const id = searchParams.get("id");
    if (!kind || !id) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    let storagePath: string | null = null;
    let mimeType = "image/jpeg";

    if (kind === "attendance-in" || kind === "attendance-out") {
      const att = await prisma.guardAttendance.findUnique({ where: { id } });
      if (!att) return NextResponse.json({ error: "Not found" }, { status: 404 });
      if (session.role === "GUARD" && att.guardId !== session.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      storagePath =
        kind === "attendance-in" ? att.checkInPhotoPath : att.checkOutPhotoPath;
    } else if (kind === "patrol-scan") {
      const scan = await prisma.patrolScan.findUnique({ where: { id } });
      if (!scan) return NextResponse.json({ error: "Not found" }, { status: 404 });
      storagePath = scan.photoPath;
    } else if (kind === "incident-photo") {
      const photo = await prisma.securityIncidentPhoto.findUnique({
        where: { id },
      });
      if (!photo || photo.deletedAt) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      storagePath = photo.storagePath;
      mimeType = photo.mimeType;
    } else {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }

    if (!storagePath) {
      return NextResponse.json({ error: "No image stored" }, { status: 404 });
    }

    const buf = await readStoredImage(storagePath);
    if (storagePath.endsWith(".png")) mimeType = "image/png";
    if (storagePath.endsWith(".webp")) mimeType = "image/webp";

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    console.error("[api/guard/photos GET] Error:", err);
    return NextResponse.json({ error: "Image unavailable" }, { status: 404 });
  }
}
