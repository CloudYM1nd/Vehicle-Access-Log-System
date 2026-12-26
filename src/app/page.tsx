import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getDefaultHomeRoute } from "@/lib/session-token";

export default async function HomePage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  redirect(getDefaultHomeRoute(session.role));
}
