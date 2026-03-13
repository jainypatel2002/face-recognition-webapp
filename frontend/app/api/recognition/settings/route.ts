import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { getRequestId, handleRouteError, jsonSuccess } from "@/lib/server/errors";
import { getAppSettings } from "@/lib/server/settings";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    await requireSession(["admin", "operator"]);
    const settings = await getAppSettings();

    return jsonSuccess(
      {
        require_live_capture: settings.require_live_capture,
        min_face_size: settings.min_face_size,
        max_image_size_mb: settings.max_image_size_mb,
        quality_checks_enabled: settings.quality_checks_enabled,
        store_scan_captures: settings.store_scan_captures,
        challenge_mode: "burst-baseline",
      },
      {
        message: "Recognition settings loaded successfully.",
        requestId,
      },
    );
  } catch (error) {
    return handleRouteError(error, {
      requestId,
      route: "recognition-settings",
    });
  }
}
