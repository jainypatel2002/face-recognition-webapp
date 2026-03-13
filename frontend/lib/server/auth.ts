import { cookies } from "next/headers";
import type { User as SupabaseUser } from "@supabase/supabase-js";

import type { User, UserRole } from "@/lib/types";
import { getPostAuthRedirectPath } from "@/lib/auth/signup";
import { RouteError } from "@/lib/server/errors";
import { getE2EAuthUser, getE2EProfile, shouldBypassAuth } from "@/lib/server/e2e-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

type ProfileRow = {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export interface SessionContext {
  authUser: SupabaseUser;
  profile: User;
}

function toUser(profile: ProfileRow): User {
  return {
    id: profile.id,
    email: profile.email,
    role: profile.role,
    full_name: profile.full_name,
    is_active: profile.is_active,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };
}

function getFullNameFromAuthUser(authUser: SupabaseUser) {
  return typeof authUser.user_metadata?.full_name === "string"
    ? authUser.user_metadata.full_name.trim() || null
    : null;
}

export async function ensureProfileFromAuthUser(authUser: SupabaseUser) {
  const admin = getSupabaseAdminClient();
  const fullName = getFullNameFromAuthUser(authUser);
  const email = authUser.email ?? "";
  const { data: existing, error } = await admin
    .from("profiles")
    .select("id, email, role, full_name, is_active, created_at, updated_at")
    .eq("id", authUser.id)
    .maybeSingle();

  if (error) {
    throw new RouteError("Failed to load user profile", 500, error);
  }

  if (existing) {
    const needsEmailSync = existing.email !== email;
    const needsNameSync = Boolean(fullName && existing.full_name !== fullName);

    if (!needsEmailSync && !needsNameSync) {
      return toUser(existing as ProfileRow);
    }

    const { data: synced, error: syncError } = await admin
      .from("profiles")
      .update({
        email,
        ...(needsNameSync ? { full_name: fullName } : {}),
      })
      .eq("id", authUser.id)
      .select("id, email, role, full_name, is_active, created_at, updated_at")
      .single();

    if (syncError || !synced) {
      throw new RouteError("Failed to sync user profile", 500, syncError);
    }

    return toUser(synced as ProfileRow);
  }

  const { data: inserted, error: insertError } = await admin
    .from("profiles")
    .upsert(
      {
        id: authUser.id,
        email,
        role: "operator" satisfies UserRole,
        full_name: fullName,
        is_active: true,
      },
      { onConflict: "id" },
    )
    .select("id, email, role, full_name, is_active, created_at, updated_at")
    .single();

  if (insertError || !inserted) {
    throw new RouteError("Failed to initialize user profile", 500, insertError);
  }

  return toUser(inserted as ProfileRow);
}

export function getDefaultAppRoute(profile: Pick<User, "role"> | UserRole) {
  const role = typeof profile === "string" ? profile : profile.role;
  return getPostAuthRedirectPath(role);
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  if (shouldBypassAuth(cookieStore)) {
    return {
      authUser: getE2EAuthUser(),
      profile: getE2EProfile(),
    } satisfies SessionContext;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const profile = await ensureProfileFromAuthUser(user);
  if (!profile.is_active) {
    throw new RouteError("Your account is inactive.", 403);
  }

  return {
    authUser: user,
    profile,
  } satisfies SessionContext;
}

export async function requireSession(allowedRoles?: UserRole[]) {
  const session = await getCurrentSession();
  if (!session) {
    throw new RouteError("Authentication required", 401);
  }

  if (allowedRoles && !allowedRoles.includes(session.profile.role)) {
    throw new RouteError("You do not have permission to perform this action.", 403);
  }

  return session;
}
