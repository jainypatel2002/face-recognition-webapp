import { NextResponse } from "next/server";

import {
  DUPLICATE_SIGNUP_MESSAGE,
  getPostAuthRedirectPath,
  isExistingAccountSignupResult,
  type SignupFormValues,
  validateSignupInput,
  hasSignupValidationErrors,
  normalizeSignupInput,
} from "@/lib/auth/signup";
import { ensureProfileFromAuthUser } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { assertRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function toSignupError(error: unknown) {
  const status =
    typeof error === "object" && error && "status" in error && typeof error.status === "number"
      ? error.status
      : 400;
  const code =
    typeof error === "object" && error && "code" in error && typeof error.code === "string"
      ? error.code.toLowerCase()
      : "";
  const message =
    typeof error === "object" && error && "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : "";

  if (
    code.includes("user_already_exists") ||
    message.includes("already registered") ||
    message.includes("already been registered") ||
    message.includes("already exists")
  ) {
    return new RouteError(DUPLICATE_SIGNUP_MESSAGE, 409);
  }

  return new RouteError("Unable to create your account.", status, error);
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Partial<SignupFormValues>;
    const values = normalizeSignupInput({
      fullName: payload.fullName ?? "",
      email: payload.email ?? "",
      password: payload.password ?? "",
      confirmPassword: payload.confirmPassword ?? "",
    });
    const fieldErrors = validateSignupInput(values);

    if (hasSignupValidationErrors(fieldErrors)) {
      throw new RouteError("Please correct the highlighted fields.", 422, {
        fieldErrors,
      });
    }

    const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
    assertRateLimit(`signup:${values.email}`, forwardedFor, {
      limit: 5,
      windowMs: 60_000,
    });

    const supabase = await createSupabaseServerClient();
    const emailRedirectTo = new URL("/auth/callback", request.url).toString();
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo,
        data: {
          full_name: values.fullName,
        },
      },
    });

    if (error) {
      throw toSignupError(error);
    }

    if (!data.user || isExistingAccountSignupResult(data.user)) {
      throw new RouteError(DUPLICATE_SIGNUP_MESSAGE, 409);
    }

    const profile = await ensureProfileFromAuthUser(data.user);

    if (data.session) {
      return NextResponse.json({
        status: "signed_in",
        redirectTo: getPostAuthRedirectPath(profile.role),
        user: profile,
      });
    }

    return NextResponse.json({
      status: "needs_confirmation",
      email: values.email,
      message: `Check ${values.email} for your confirmation link, then sign in to continue.`,
      redirectTo: "/login",
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
