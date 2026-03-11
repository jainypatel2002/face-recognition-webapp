export type UserRole = "admin" | "operator";
export type PersonStatus = "active" | "inactive" | "archived";
export type ScanResultType =
  | "match_found"
  | "no_match"
  | "capture_invalid"
  | "liveness_failed";

export interface User {
  id: string;
  email: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface PersonSummary {
  id: string;
  full_name: string;
  nickname: string | null;
  reference_code: string | null;
  status: PersonStatus;
  created_at: string;
  updated_at: string;
  enrollment_count: number;
  embedding_count: number;
}

export interface PersonImage {
  id: string;
  storage_path: string;
  width: number;
  height: number;
  quality_score: number;
  created_at: string;
  is_primary: boolean;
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
  reference_code: string;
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
  thumbnail_path: string | null;
}

export interface RecognitionScanResponse {
  result_type: ScanResultType;
  confidence_score: number | null;
  liveness_score: number | null;
  reason: string | null;
  matched_person: RecognitionMatchedPerson | null;
  timestamp: string;
  scan_log_id: string;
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

export interface AuditLogItem {
  id: string;
  event_type: string;
  actor_email: string | null;
  entity_type: string;
  entity_id: string | null;
  success: boolean;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface DashboardSummary {
  total_enrolled_people: number;
  scan_attempts_today: number;
  matches_today: number;
  failed_today: number;
  recent_scans: ScanLogItem[];
  recent_enrollments: EnrollmentLogItem[];
  recent_admin_events: AuditLogItem[];
}

export interface SettingsResponse {
  threshold_match: number;
  threshold_duplicate: number;
  threshold_liveness: number;
  max_image_size_mb: number;
  min_face_size: number;
  require_live_capture: boolean;
  store_scan_captures: boolean;
  review_debug_enabled: boolean;
  updated_at: string;
}

export interface RecognitionPublicSettings {
  require_live_capture: boolean;
  min_face_size: number;
  max_image_size_mb: number;
  challenge_mode: string;
}

export interface EnrollmentBatchItem {
  filename: string;
  accepted: boolean;
  image_id?: string | null;
  embedding_id?: string | null;
  reason?: string | null;
  quality_score?: number | null;
  duplicate_match?: string | null;
}

export interface EnrollmentBatchResponse {
  person: PersonDetail;
  accepted_count: number;
  rejected_count: number;
  items: EnrollmentBatchItem[];
  duplicate_override_used: boolean;
}

