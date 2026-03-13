import type { SettingsResponse } from "@/lib/types";
import { RouteError } from "@/lib/server/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export const DEFAULT_SETTINGS: SettingsResponse = {
  threshold_match: 0.75,
  threshold_liveness: 0.65,
  duplicate_threshold: 0.82,
  max_image_size_mb: 6,
  min_face_size: 160,
  require_live_capture: true,
  quality_checks_enabled: true,
  store_scan_captures: true,
  updated_at: new Date().toISOString(),
};

type SettingsRow = Omit<SettingsResponse, "updated_at"> & {
  id: number;
  updated_at: string;
};

export async function getAppSettings() {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("app_settings")
    .select(
      "id, threshold_match, threshold_liveness, duplicate_threshold, max_image_size_mb, min_face_size, require_live_capture, quality_checks_enabled, store_scan_captures, updated_at",
    )
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw new RouteError("Failed to load app settings", 500, error);
  }

  if (data) {
    return data as SettingsResponse;
  }

  const { data: inserted, error: insertError } = await admin
    .from("app_settings")
    .insert({
      id: 1,
      threshold_match: DEFAULT_SETTINGS.threshold_match,
      threshold_liveness: DEFAULT_SETTINGS.threshold_liveness,
      duplicate_threshold: DEFAULT_SETTINGS.duplicate_threshold,
      max_image_size_mb: DEFAULT_SETTINGS.max_image_size_mb,
      min_face_size: DEFAULT_SETTINGS.min_face_size,
      require_live_capture: DEFAULT_SETTINGS.require_live_capture,
      quality_checks_enabled: DEFAULT_SETTINGS.quality_checks_enabled,
      store_scan_captures: DEFAULT_SETTINGS.store_scan_captures,
    })
    .select(
      "id, threshold_match, threshold_liveness, duplicate_threshold, max_image_size_mb, min_face_size, require_live_capture, quality_checks_enabled, store_scan_captures, updated_at",
    )
    .single();

  if (insertError || !inserted) {
    throw new RouteError("Failed to initialize app settings", 500, insertError);
  }

  return inserted as SettingsResponse;
}

export function validateSettingsInput(payload: Partial<SettingsResponse>) {
  const next = {
    ...DEFAULT_SETTINGS,
    ...payload,
  };

  if (next.threshold_match < 0.2 || next.threshold_match > 0.99) {
    throw new RouteError("Match threshold must be between 0.20 and 0.99.", 422);
  }
  if (next.threshold_liveness < 0.2 || next.threshold_liveness > 0.99) {
    throw new RouteError("Liveness threshold must be between 0.20 and 0.99.", 422);
  }
  if (next.duplicate_threshold < 0.3 || next.duplicate_threshold > 0.995) {
    throw new RouteError("Duplicate threshold must be between 0.30 and 0.995.", 422);
  }
  if (next.max_image_size_mb < 1 || next.max_image_size_mb > 12) {
    throw new RouteError("Max image size must be between 1 MB and 12 MB.", 422);
  }
  if (next.min_face_size < 80 || next.min_face_size > 400) {
    throw new RouteError("Minimum face size must be between 80 and 400 pixels.", 422);
  }

  return next;
}
