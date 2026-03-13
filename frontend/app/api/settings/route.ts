import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { getAppSettings, validateSettingsInput } from "@/lib/server/settings";
import type { SettingsResponse } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function GET() {
  try {
    await requireSession(["admin"]);
    const settings = await getAppSettings();
    return NextResponse.json(settings);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireSession(["admin"]);
    const payload = validateSettingsInput((await request.json()) as Partial<SettingsResponse>);
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin
      .from("app_settings")
      .update({
        threshold_match: payload.threshold_match,
        threshold_liveness: payload.threshold_liveness,
        duplicate_threshold: payload.duplicate_threshold,
        max_image_size_mb: payload.max_image_size_mb,
        min_face_size: payload.min_face_size,
        require_live_capture: payload.require_live_capture,
        quality_checks_enabled: payload.quality_checks_enabled,
        store_scan_captures: payload.store_scan_captures,
      })
      .eq("id", 1)
      .select(
        "threshold_match, threshold_liveness, duplicate_threshold, max_image_size_mb, min_face_size, require_live_capture, quality_checks_enabled, store_scan_captures, updated_at",
      )
      .maybeSingle();

    if (error || !data) {
      throw new RouteError("Failed to update settings", 500, error);
    }

    return NextResponse.json(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
