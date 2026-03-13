import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { callRecognitionService } from "@/lib/server/recognition";
import { getAppSettings } from "@/lib/server/settings";

export async function POST(request: Request) {
  try {
    await requireSession(["admin", "operator"]);
    const settings = await getAppSettings();
    const formData = await request.formData();
    const image = formData.get("image");
    if (!(image instanceof File)) {
      throw new RouteError("Image file is required.", 422);
    }

    if (image.size > settings.max_image_size_mb * 1024 * 1024) {
      throw new RouteError(
        `Image exceeds the ${settings.max_image_size_mb} MB upload limit.`,
        422,
      );
    }

    const serviceForm = new FormData();
    serviceForm.append("image", image, image.name || "capture.jpg");
    serviceForm.append("capture_mode", String(formData.get("capture_mode") ?? "live_camera"));
    serviceForm.append("min_face_size", String(settings.min_face_size));
    serviceForm.append("max_image_size_mb", String(settings.max_image_size_mb));
    serviceForm.append(
      "quality_checks_enabled",
      String(settings.quality_checks_enabled),
    );
    for (const frame of formData.getAll("liveness_frames")) {
      if (frame instanceof File) {
        serviceForm.append("liveness_frames", frame, frame.name || "burst.jpg");
      }
    }

    const result = await callRecognitionService("/precheck", serviceForm);
    return NextResponse.json({
      valid: result.valid,
      liveness_score: result.liveness_score,
      quality: result.quality,
      reason: result.reason,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
