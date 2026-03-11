import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const session = (await cookies()).get("fr_session");
  redirect(session ? "/dashboard" : "/login");
}

