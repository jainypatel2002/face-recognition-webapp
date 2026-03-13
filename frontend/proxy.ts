import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { isE2EAuthBypassEnabled, shouldBypassAuth } from "@/lib/server/e2e-auth";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";

const protectedPaths = ["/dashboard", "/people", "/enroll", "/scan", "/logs", "/settings"];
const adminOnlyPaths = ["/enroll", "/settings"];
const authPagePaths = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/favicon.ico" ||
    pathname === "/sw.js"
  ) {
    return NextResponse.next();
  }

  const isProtected = protectedPaths.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthPage = authPagePaths.includes(pathname);

  if (!isProtected && !isAuthPage) {
    return NextResponse.next();
  }

  if (shouldBypassAuth(request.cookies)) {
    if (isAuthPage) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }
  if (isE2EAuthBypassEnabled() && isAuthPage) {
    return NextResponse.next();
  }

  const env = getPublicSupabaseEnv();
  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient<any>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(values: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
        response = NextResponse.next({
          request,
        });
        for (const { name, value, options } of values) {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options as never);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isProtected) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!(profile as { is_active?: boolean } | null)?.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const isAdminOnly = adminOnlyPaths.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isAuthPage) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if ((profile as { role?: "admin" | "operator" } | null)?.role !== "admin" && isAdminOnly) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
