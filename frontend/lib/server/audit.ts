import type { CaptureMode, ScanResultType } from "@/lib/types";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function logEnrollment({
  personId,
  actionType,
  performedBy,
  metadata,
}: {
  personId: string | null;
  actionType: string;
  performedBy: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("enrollment_logs")
    .insert({
      person_id: personId,
      action_type: actionType,
      performed_by: performedBy,
      metadata: metadata ?? {},
    })
    .select("id")
    .single();

  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to write the enrollment audit log.",
      fallbackCode: "ENROLLMENT_LOG_INSERT_FAILED",
    });
  }

  return data?.id ?? null;
}

export async function logScan({
  scannedBy,
  matchedPersonId,
  resultType,
  confidenceScore,
  livenessScore,
  rejectionReason,
  captureBucket,
  capturePath,
  captureMode,
}: {
  scannedBy: string;
  matchedPersonId: string | null;
  resultType: ScanResultType;
  confidenceScore: number | null;
  livenessScore: number | null;
  rejectionReason: string | null;
  captureBucket: string | null;
  capturePath: string | null;
  captureMode: CaptureMode;
}) {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("scan_logs")
    .insert({
      scanned_by: scannedBy,
      matched_person_id: matchedPersonId,
      result_type: resultType,
      confidence_score: confidenceScore,
      liveness_score: livenessScore,
      rejection_reason: rejectionReason,
      capture_storage_bucket: captureBucket,
      capture_storage_path: capturePath,
      capture_mode: captureMode,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw createDatabaseRouteError(error, {
      message: "Failed to write the recognition attempt log.",
      fallbackCode: "SCAN_LOG_INSERT_FAILED",
    });
  }

  return data.id;
}
