import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { canUseStampPolicy } from "@/lib/vms";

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
  const forMyRole = searchParams.get("forMyRole") === "true";

  const [policies, rules] = await Promise.all([
    prisma.parkingStampPolicy.findMany({
      where: { isActive: true },
      orderBy: [{ waiveAllFee: "asc" }, { freeMinutes: "asc" }],
    }),
    prisma.parkingRateRule.findMany({
      where: { isActive: true },
      orderBy: { vehicleType: "asc" },
    }),
  ]);

  const filteredPolicies = forMyRole
    ? policies.filter((p) => canUseStampPolicy(session.role, p.allowedRoles))
    : policies;

  return NextResponse.json({
    policies: filteredPolicies,
    rules,
  });
}
