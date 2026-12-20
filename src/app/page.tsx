import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";

export default async function HomePage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role === "ADMIN") {
    redirect("/dashboard");
  }
  if (session.role === "STAFF") {
    redirect("/fleet/book");
  }
  redirect("/check-in");
}
