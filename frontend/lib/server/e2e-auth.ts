import type { User as SupabaseUser } from "@supabase/supabase-js";

import type { User } from "@/lib/types";

type CookieStoreLike = {
  get(name: string): { value: string } | undefined;
};

const E2E_USER_ID = "00000000-0000-0000-0000-000000000001";
const E2E_TIMESTAMP = "2026-03-11T19:00:00.000Z";

export function isE2EAuthBypassEnabled() {
  return process.env.E2E_AUTH_BYPASS === "true";
}

export function hasE2ESessionCookie(cookieStore: CookieStoreLike) {
  return cookieStore.get("codex-e2e-session")?.value === "1";
}

export function shouldBypassAuth(cookieStore: CookieStoreLike) {
  return isE2EAuthBypassEnabled() && hasE2ESessionCookie(cookieStore);
}

export function getE2EProfile(): User {
  return {
    id: E2E_USER_ID,
    email: "admin@example.com",
    role: "admin",
    full_name: "Admin User",
    is_active: true,
    created_at: E2E_TIMESTAMP,
    updated_at: E2E_TIMESTAMP,
  };
}

export function getE2EAuthUser(): SupabaseUser {
  return {
    id: E2E_USER_ID,
    app_metadata: {},
    user_metadata: {
      role: "admin",
      full_name: "Admin User",
    },
    aud: "authenticated",
    created_at: E2E_TIMESTAMP,
    email: "admin@example.com",
    factors: [],
    identities: [],
    is_anonymous: false,
    phone: "",
    role: "authenticated",
    updated_at: E2E_TIMESTAMP,
  } as SupabaseUser;
}
