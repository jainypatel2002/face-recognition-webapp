import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { ensureProfileFromAuthUser, getDefaultAppRoute } from "@/lib/server/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function buildRedirect(request: Request, pathname: string, searchParams?: URLSearchParams) {
  const url = new URL(pathname, request.url);
  if (searchParams) {
    url.search = searchParams.toString();
  }
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const errorDescription =
    requestUrl.searchParams.get("error_description") ?? requestUrl.searchParams.get("error");

  if (errorDescription) {
    return buildRedirect(
      request,
      "/login",
      new URLSearchParams({
        error: "The confirmation link is invalid or expired. Please sign in again.",
      }),
    );
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return buildRedirect(
        request,
        "/login",
        new URLSearchParams({
          error: "We could not complete sign-in from that link. Please try again.",
        }),
      );
    }

    const profile = await ensureProfileFromAuthUser(data.user);
    return buildRedirect(request, getDefaultAppRoute(profile));
  }

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });

    if (error || !data.user) {
      return buildRedirect(
        request,
        "/login",
        new URLSearchParams({
          error: "We could not verify that email link. Please request a new one.",
        }),
      );
    }

    const profile = await ensureProfileFromAuthUser(data.user);
    return buildRedirect(request, getDefaultAppRoute(profile));
  }

  return buildRedirect(
    request,
    "/login",
    new URLSearchParams({
      error: "That auth callback was missing required verification data.",
    }),
  );
}
