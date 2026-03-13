export type UserRole = "admin" | "operator";
export type PersonStatus = "active" | "inactive" | "archived";
export type CaptureMode = "live_camera" | "file_upload";
export type ScanResultType =
  | "match_found"
  | "no_match"
  | "capture_invalid"
  | "liveness_failed";

export interface ActionResponseMeta {
  success: boolean;
  error_code: string | null;
  message: string;
  request_id?: string | null;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PersonSummary {
  id: string;
  full_name: string;
  nickname: string | null;
  custom_id: string | null;
  reference_code: string | null;
  status: PersonStatus;
  created_at: string;
  updated_at: string;
  enrollment_count: number;
  embedding_count: number;
}

export interface PersonImage {
  id: string;
  storage_bucket: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  mime_type: string | null;
  quality_score: number | null;
  created_at: string;
  preview_url: string | null;
  is_primary: boolean;
  embedding_count: number;
  has_embedding: boolean;
  source_type: "capture" | "upload";
}

export interface PersonDetail extends PersonSummary {
  notes: string | null;
  images: PersonImage[];
}

export interface PeopleResponse {
  items: PersonSummary[];
  total: number;
}

export interface PersonFormValues {
  full_name: string;
  nickname: string;
  custom_id: string;
  notes: string;
  status: PersonStatus;
}

export interface QualityMetrics {
  blur_score: number;
  brightness: number;
  face_size_px?: number | null;
  pose_score?: number | null;
  reasons: string[];
}

export interface PrecheckResponse {
  valid: boolean;
  liveness_score: number;
  quality: QualityMetrics;
  reason: string | null;
}

export interface RecognitionMatchedPerson {
  id: string;
  full_name: string;
  nickname: string | null;
  custom_id: string | null;
  reference_code: string | null;
  thumbnail_url: string | null;
  status?: PersonStatus;
}

export type WorkflowNextAction =
  | "view_person"
  | "scan_again"
  | "retry_scan"
  | "add_person"
  | "review_person"
  | "enroll_another"
  | "continue_enrollment";

export interface RecognitionScanResponse {
  success: boolean;
  error_code: string | null;
  message: string;
  request_id?: string | null;
  result_type: ScanResultType;
  next_action: Extract<WorkflowNextAction, "view_person" | "retry_scan" | "add_person">;
  can_add_as_person: boolean;
  confidence_score: number | null;
  liveness_score: number | null;
  reason: string | null;
  matched_person: RecognitionMatchedPerson | null;
  timestamp: string;
  scan_log_id: string;
  capture_mode: CaptureMode;
  capture_saved: boolean;
  capture_storage_bucket: string | null;
  capture_storage_path: string | null;
  capture_preview_url: string | null;
  settings_snapshot: Pick<
    SettingsResponse,
    "store_scan_captures" | "require_live_capture" | "quality_checks_enabled"
  >;
  review?: Record<string, unknown> | null;
}

export interface ScanLogItem {
  id: string;
  result_type: ScanResultType;
  confidence_score: number | null;
  liveness_score: number | null;
  rejection_reason: string | null;
  matched_person_id: string | null;
  matched_person_name: string | null;
  scanned_by_email: string | null;
  capture_mode: CaptureMode;
  capture_saved: boolean;
  capture_storage_bucket: string | null;
  capture_storage_path: string | null;
  capture_preview_url: string | null;
  created_at: string;
}

export interface EnrollmentLogItem {
  id: string;
  person_id: string | null;
  person_name: string | null;
  action_type: string;
  performed_by_email: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface DashboardSummary {
  total_enrolled_people: number;
  scan_attempts_today: number;
  matches_today: number;
  failed_today: number;
  recent_scans: ScanLogItem[];
  recent_enrollments: EnrollmentLogItem[];
}

export interface SettingsResponse {
  threshold_match: number;
  threshold_liveness: number;
  duplicate_threshold: number;
  max_image_size_mb: number;
  min_face_size: number;
  require_live_capture: boolean;
  quality_checks_enabled: boolean;
  store_scan_captures: boolean;
  updated_at: string;
}

export interface RecognitionPublicSettings {
  require_live_capture: boolean;
  min_face_size: number;
  max_image_size_mb: number;
  quality_checks_enabled: boolean;
  store_scan_captures: boolean;
  challenge_mode: string;
}

export interface RecognitionServiceHealthResponse {
  status: "starting" | "ok" | "degraded";
  recognition_ready: boolean;
  environment: string;
  service: string;
  health_url: string;
  docs_url: string;
  startup_error_category: string | null;
  startup_error_message: string | null;
  model_cache_dir: string;
}

export interface EnrollmentBatchItem {
  filename: string;
  accepted: boolean;
  image_id?: string | null;
  embedding_id?: string | null;
  reason?: string | null;
  quality_score?: number | null;
  duplicate_match?: string | null;
  duplicate_person_id?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
  preview_url?: string | null;
  has_embedding?: boolean;
  source_type?: "capture" | "upload";
}

export interface EnrollmentBatchResponse {
  success: boolean;
  error_code: string | null;
  message: string;
  request_id?: string | null;
  result_type: "enrollment_saved";
  next_action: Extract<WorkflowNextAction, "view_person" | "enroll_another" | "continue_enrollment">;
  person: PersonDetail;
  accepted_count: number;
  rejected_count: number;
  items: EnrollmentBatchItem[];
  duplicate_override_used: boolean;
  image_ids: string[];
  enrollment_log_id: string | null;
}

export interface PersonCreateResponse extends ActionResponseMeta {
  result_type: "person_created";
  next_action: Extract<WorkflowNextAction, "continue_enrollment" | "view_person">;
  person: PersonDetail;
}
