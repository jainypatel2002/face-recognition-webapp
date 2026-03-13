import type { ScanResultType } from "@/lib/types";

const REASON_LABELS: Record<string, string> = {
  no_face_found: "No face was detected in the image.",
  multiple_faces_found: "More than one face was detected. Use a single-person frame.",
  too_blurry: "The image is too blurry. Hold still and retake the photo.",
  too_dark: "The image is too dark. Improve lighting and retake the photo.",
  face_too_small: "Move closer so the face fills more of the frame.",
  extreme_angle: "Face the camera more directly and try again.",
  liveness_failed: "Liveness checks failed for this attempt.",
  capture_not_live: "Live camera capture is required for this scan.",
  capture_too_blurry_for_liveness: "The capture is too blurry for liveness checks.",
  no_match: "No enrolled face passed the configured match threshold.",
  invalid_capture: "The image did not pass the capture checks.",
  duplicate_face_detected: "This face appears to match an existing enrollment.",
};

const RESULT_LABELS: Record<ScanResultType, string> = {
  match_found: "Match found",
  no_match: "No match found",
  capture_invalid: "Capture invalid",
  liveness_failed: "Liveness failed",
};

export function formatRecognitionReason(reason: string | null) {
  if (!reason) {
    return null;
  }

  return REASON_LABELS[reason] ?? reason.replaceAll("_", " ");
}

export function formatScanResultLabel(resultType: ScanResultType) {
  return RESULT_LABELS[resultType];
}
