import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { shouldBypassAuth } from "@/lib/server/e2e-auth";

export default async function HomePage() {
  const cookieStore = await cookies();
  if (shouldBypassAuth(cookieStore)) {
    redirect("/dashboard");
  }
  const hasSupabaseSession = cookieStore
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"));
  redirect(hasSupabaseSession ? "/dashboard" : "/login");
}
