import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const settings = await getAppSettings();
  return NextResponse.json({
    user: session,
    settings: {
      companyName: settings.companyName,
      overstayHours: settings.overstayHours,
      guardCanViewOwnIdPhoto: settings.guardCanViewOwnIdPhoto,
      parkingEnabled: settings.parkingEnabled,
      thermalSlipWidth: settings.thermalSlipWidth,
    },
  });
}
