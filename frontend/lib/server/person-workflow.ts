import { randomUUID } from "node:crypto";

import { RouteError } from "@/lib/server/errors";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import type { PersonStatus } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

type PersonWriteInput = {
  full_name?: string;
  nickname?: string | null;
  custom_id?: string | null;
  reference_code?: string | null;
  notes?: string | null;
  status?: PersonStatus;
};

export type NormalizedPersonInput = {
  fullName: string;
  nickname: string | null;
  customId: string | null;
  notes: string | null;
  status: PersonStatus;
};

type ProfileWriteRow = {
  id: string;
  is_active: boolean;
};

function normalizeOptionalString(value?: string | null) {
  const next = value?.trim() ?? "";
  return next.length > 0 ? next : null;
}

export function parsePersonInput(
  payload: PersonWriteInput,
  { requireFullName = true }: { requireFullName?: boolean } = {},
): NormalizedPersonInput {
  const fullName = payload.full_name?.trim() ?? "";

  if (requireFullName && fullName.length < 2) {
    throw new RouteError("Please enter a full name.", 422, { field: "full_name" }, "FULL_NAME_REQUIRED");
  }

  return {
    fullName,
    nickname: normalizeOptionalString(payload.nickname),
    customId: normalizeOptionalString(payload.custom_id ?? payload.reference_code),
    notes: normalizeOptionalString(payload.notes),
    status: payload.status ?? "active",
  };
}

function buildGeneratedCustomId() {
  const stamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14);
  return `P-${stamp}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function ensureWritableProfile(profileId: string) {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, is_active")
    .eq("id", profileId)
    .maybeSingle();

  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to verify the signed-in profile.",
      fallbackCode: "PROFILE_LOOKUP_FAILED",
    });
  }

  if (!data) {
    throw new RouteError(
      "Your profile record is missing.",
      404,
      { profile_id: profileId },
      "PROFILE_NOT_FOUND",
    );
  }

  if (!(data as ProfileWriteRow).is_active) {
    throw new RouteError(
      "Your account is inactive.",
      403,
      { profile_id: profileId },
      "PROFILE_INACTIVE",
    );
  }
}

async function findPersonByCustomId({
  customId,
  excludePersonId,
}: {
  customId: string;
  excludePersonId?: string;
}) {
  const admin = getSupabaseAdminClient();
  let query = admin.from("people").select("id").eq("reference_code", customId);
  if (excludePersonId) {
    query = query.neq("id", excludePersonId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to validate the custom ID.",
      fallbackCode: "CUSTOM_ID_VALIDATION_FAILED",
    });
  }

  return data;
}

export async function resolveCustomId({
  customId,
  excludePersonId,
  generateIfMissing = false,
}: {
  customId?: string | null;
  excludePersonId?: string;
  generateIfMissing?: boolean;
}) {
  const normalized = normalizeOptionalString(customId);
  if (normalized) {
    const existing = await findPersonByCustomId({
      customId: normalized,
      excludePersonId,
    });
    if (existing) {
      throw new RouteError(
        "This custom ID is already in use.",
        409,
        { field: "custom_id", custom_id: normalized },
        "CUSTOM_ID_DUPLICATE",
      );
    }
    return normalized;
  }

  if (!generateIfMissing) {
    return null;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = buildGeneratedCustomId();
    const existing = await findPersonByCustomId({
      customId: candidate,
      excludePersonId,
    });
    if (!existing) {
      return candidate;
    }
  }

  throw new RouteError(
    "Could not generate a unique internal ID. Please retry.",
    500,
    null,
    "CUSTOM_ID_GENERATION_FAILED",
  );
}

export async function createPersonRecord({
  input,
  createdBy,
  generateCustomId = false,
}: {
  input: NormalizedPersonInput;
  createdBy: string;
  generateCustomId?: boolean;
}) {
  const admin = getSupabaseAdminClient();
  await ensureWritableProfile(createdBy);
  const customId = await resolveCustomId({
    customId: input.customId,
    generateIfMissing: generateCustomId,
  });

  const { data, error } = await admin
    .from("people")
    .insert({
      full_name: input.fullName,
      nickname: input.nickname,
      reference_code: customId,
      notes: input.notes,
      status: input.status,
      created_by: createdBy,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw createDatabaseRouteError(error, {
      message: "Failed to create the person profile.",
      fallbackCode: "PERSON_CREATE_FAILED",
    });
  }

  return {
    id: data.id,
    customId,
  };
}

export async function buildPersonUpdates({
  payload,
  personId,
}: {
  payload: PersonWriteInput;
  personId: string;
}) {
  const updates: Record<string, unknown> = {};

  if (typeof payload.full_name === "string") {
    const fullName = payload.full_name.trim();
    if (fullName.length < 2) {
      throw new RouteError("Please enter a full name.", 422, { field: "full_name" }, "FULL_NAME_REQUIRED");
    }
    updates.full_name = fullName;
  }

  if ("nickname" in payload) {
    updates.nickname = normalizeOptionalString(payload.nickname);
  }

  if ("custom_id" in payload || "reference_code" in payload) {
    updates.reference_code = await resolveCustomId({
      customId: payload.custom_id ?? payload.reference_code,
      excludePersonId: personId,
    });
  }

  if ("notes" in payload) {
    updates.notes = normalizeOptionalString(payload.notes);
  }

  if (payload.status) {
    updates.status = payload.status;
  }

  return updates;
}
