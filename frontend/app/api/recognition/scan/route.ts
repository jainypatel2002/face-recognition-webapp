import { NextResponse } from "next/server";

import { logScan } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { formatRecognitionReason } from "@/lib/recognition-format";
import { getRequestId, handleRouteError, jsonSuccess, RouteError } from "@/lib/server/errors";
import { createRequestContext, logServerEvent } from "@/lib/server/logging";
import { callRecognitionService, decodeNormalizedImage } from "@/lib/server/recognition";
import { assertRateLimit } from "@/lib/server/rate-limit";
import { getAppSettings } from "@/lib/server/settings";
import {
  buildScanCapturePath,
  createSignedPreviewUrl,
  deletePrivateObject,
  uploadPrivateObject,
} from "@/lib/server/storage";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import { aggregateEmbeddingCandidates, type EmbeddingCandidateRow, vectorToSqlLiteral } from "@/lib/server/vector";
import type { RecognitionScanResponse, ScanResultType } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function POST(request: Request) {
  const context = createRequestContext(request, "recognition-scan");
  try {
    const session = await requireSession(["admin", "operator"]);
    assertRateLimit("scan", session.profile.id, {
      limit: 12,
      windowMs: 60_000,
    });

    const settings = await getAppSettings();
    const formData = await request.formData();
    const image = formData.get("image");
    const captureMode = String(formData.get("capture_mode") ?? "live_camera");

    if (!(image instanceof File)) {
      throw new RouteError("Image file is required.", 422, null, "INVALID_IMAGE_PAYLOAD");
    }

    if (image.size > settings.max_image_size_mb * 1024 * 1024) {
      throw new RouteError(
        `Image exceeds the ${settings.max_image_size_mb} MB upload limit.`,
        422,
        {
          image_size_bytes: image.size,
          max_image_size_mb: settings.max_image_size_mb,
        },
        "INVALID_IMAGE_PAYLOAD",
      );
    }

    logServerEvent("info", "Scan request accepted", {
      ...context,
      phase: "capture_validation",
      captureMode,
      imageSizeBytes: image.size,
      livenessFrames: formData.getAll("liveness_frames").length,
    });

    const serviceForm = new FormData();
    serviceForm.append("image", image, image.name || "scan.jpg");
    serviceForm.append("capture_mode", captureMode);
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

    logServerEvent("info", "Forwarding scan to recognition service", {
      ...context,
      phase: "recognition",
      captureMode,
    });
    const analysis = await callRecognitionService("/recognize", serviceForm);
    if (!analysis.normalized_image_base64) {
      throw new RouteError(
        "Recognition service did not return a normalized image.",
        502,
        analysis,
        "RECOGNITION_SERVICE_BAD_RESPONSE",
      );
    }

    const payload = decodeNormalizedImage(analysis.normalized_image_base64);
    let captureBucket: string | null = null;
    let capturePath: string | null = null;

    if (settings.store_scan_captures) {
      captureBucket = "scan-captures";
      capturePath = buildScanCapturePath();
      await uploadPrivateObject({
        bucket: captureBucket,
        path: capturePath,
        payload,
        contentType: "image/jpeg",
      });
      logServerEvent("info", "Stored scan capture", {
        ...context,
        phase: "upload",
        captureBucket,
        capturePath,
      });
    }

    const forceLivenessFailure =
      settings.require_live_capture && captureMode !== "live_camera";

    let resultType: ScanResultType = "capture_invalid";
    let confidenceScore: number | null = null;
    let matchedPerson: RecognitionScanResponse["matched_person"] = null;
    let rejectionReason: string | null = analysis.reason;
    let nextAction: RecognitionScanResponse["next_action"] = "retry_scan";
    let canAddAsPerson = false;

    if (!analysis.valid || !analysis.embedding) {
      resultType = analysis.reason === "liveness_failed" ? "liveness_failed" : "capture_invalid";
    } else if (forceLivenessFailure || analysis.liveness_score < settings.threshold_liveness) {
      resultType = "liveness_failed";
      rejectionReason = forceLivenessFailure ? "capture_not_live" : "liveness_failed";
    } else {
      const admin = getSupabaseAdminClient();
      const { data: matchRows, error: matchError } = await admin.rpc("match_face_embeddings", {
        query_embedding: vectorToSqlLiteral(analysis.embedding),
        limit_count: 24,
      });

      if (matchError) {
        throw createDatabaseRouteError(matchError, {
          message: "Failed to compare the scan against enrolled faces.",
          fallbackCode: "RECOGNITION_MATCH_QUERY_FAILED",
        });
      }

      const candidates = aggregateEmbeddingCandidates((matchRows ?? []) as EmbeddingCandidateRow[]);
      const best = candidates[0];
      confidenceScore = best?.score ?? null;

      if (!best || best.score < settings.threshold_match) {
        resultType = "no_match";
        rejectionReason = "no_match";
        nextAction = "add_person";
        canAddAsPerson = true;
      } else {
        resultType = "match_found";
        rejectionReason = null;
        nextAction = "view_person";
        const { data: matchedPersonRow } = await admin
          .from("people")
          .select("reference_code, status")
          .eq("id", best.person_id)
          .maybeSingle();
        matchedPerson = {
          id: best.person_id,
          full_name: best.full_name,
          nickname: best.nickname,
          custom_id: matchedPersonRow?.reference_code ?? null,
          reference_code: matchedPersonRow?.reference_code ?? null,
          thumbnail_url: await createSignedPreviewUrl(best.thumbnail_bucket, best.thumbnail_path),
          status: matchedPersonRow?.status ?? "active",
        };
      }
    }

    let scanLogId: string;
    try {
      scanLogId = await logScan({
        scannedBy: session.profile.id,
        matchedPersonId: matchedPerson?.id ?? null,
        resultType,
        confidenceScore,
        livenessScore: analysis.liveness_score,
        rejectionReason,
        captureBucket,
        capturePath,
        captureMode: captureMode === "file_upload" ? "file_upload" : "live_camera",
      });
    } catch (error) {
      if (captureBucket && capturePath) {
        await deletePrivateObject(captureBucket, capturePath);
      }
      throw error;
    }

    const capturePreviewUrl = captureBucket && capturePath
      ? await createSignedPreviewUrl(captureBucket, capturePath)
      : null;

    logServerEvent("info", "Scan flow completed", {
      ...context,
      phase: "response_serialization",
      resultType,
      scanLogId,
      captureSaved: Boolean(captureBucket && capturePath),
    });

    return jsonSuccess(
      {
        result_type: resultType,
        next_action: nextAction,
        can_add_as_person: canAddAsPerson,
        confidence_score: confidenceScore,
        liveness_score: analysis.liveness_score,
        reason:
          resultType === "no_match"
            ? "No match found. You can add this person."
            : formatRecognitionReason(rejectionReason),
        matched_person: matchedPerson,
        timestamp: new Date().toISOString(),
        scan_log_id: scanLogId,
        capture_mode: captureMode === "file_upload" ? "file_upload" : "live_camera",
        capture_saved: Boolean(captureBucket && capturePath),
        capture_storage_bucket: captureBucket,
        capture_storage_path: capturePath,
        capture_preview_url: capturePreviewUrl,
        settings_snapshot: {
          store_scan_captures: settings.store_scan_captures,
          require_live_capture: settings.require_live_capture,
          quality_checks_enabled: settings.quality_checks_enabled,
        },
      } satisfies Omit<RecognitionScanResponse, "success" | "error_code" | "message" | "request_id">,
      {
        message:
          resultType === "match_found" && matchedPerson
            ? `Matched with ${matchedPerson.full_name} (${Math.round((confidenceScore ?? 0) * 100)}% confidence).`
            : resultType === "no_match"
              ? "No match found. You can add this person or try again."
              : resultType === "liveness_failed"
                ? "This scan could not be verified as a live capture."
                : "This image was not clear enough to scan.",
        requestId: context.requestId,
      },
    );
  } catch (error) {
    return handleRouteError(error, context);
  }
}
