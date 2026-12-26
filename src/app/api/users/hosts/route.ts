import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

/**
 * Returns active internal employees/hosts directory so Guards, Receptionists,
 * and Staff can link visitor passes to a specific internal host user.
 */
export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiAuth([
    "ADMIN",
    "SECURITY_SUPERVISOR",
    "GUARD",
    "RECEPTION",
    "STAFF",
  ]);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  const items = await prisma.user.findMany({
    where: {
      isActive: true,
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { department: { contains: q, mode: "insensitive" } },
              { username: { contains: q, mode: "insensitive" } },
              { employeeCode: { contains: q, mode: "insensitive" } },
              { buildingFloor: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ fullName: "asc" }],
    take: 100,
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      department: true,
      buildingFloor: true,
      phone: true,
      employeeCode: true,
    },
  });

  return NextResponse.json({ items });
}
