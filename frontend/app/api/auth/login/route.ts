import { NextResponse } from "next/server";

import { ensureProfileFromAuthUser } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { assertRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };

    if (!email || !password) {
      throw new RouteError("Email and password are required.", 422);
    }

    const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
    assertRateLimit(`auth:${email.toLowerCase()}`, forwardedFor, {
      limit: 10,
      windowMs: 60_000,
    });

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      throw new RouteError("Invalid email or password", 401, error);
    }

    const profile = await ensureProfileFromAuthUser(data.user);
    return NextResponse.json({ user: profile });
  } catch (error) {
    return handleRouteError(error);
  }
}
