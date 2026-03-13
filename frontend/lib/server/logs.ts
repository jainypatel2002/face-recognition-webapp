import type {
  EnrollmentLogItem,
  PaginatedResponse,
  ScanLogItem,
  ScanResultType,
  User,
} from "@/lib/types";
import { RouteError } from "@/lib/server/errors";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import { createSignedPreviewUrl } from "@/lib/server/storage";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

type ScanLogRow = {
  id: string;
  scanned_by: string | null;
  matched_person_id: string | null;
  result_type: ScanResultType;
  confidence_score: number | null;
  liveness_score: number | null;
  rejection_reason: string | null;
  capture_storage_bucket: string | null;
  capture_storage_path: string | null;
  capture_mode: "live_camera" | "file_upload";
  created_at: string;
};

type EnrollmentLogRow = {
  id: string;
  person_id: string | null;
  action_type: string;
  performed_by: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type ProfileLookupRow = {
  id: string;
  email: string;
};

type PersonLookupRow = {
  id: string;
  full_name: string;
};

async function loadProfileEmails(ids: string[]) {
  if (ids.length === 0) {
    return new Map<string, string>();
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.from("profiles").select("id, email").in("id", ids);
  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to load operator lookups.",
      fallbackCode: "PROFILE_LOOKUP_FAILED",
    });
  }

  return new Map((data as ProfileLookupRow[]).map((row) => [row.id, row.email]));
}

async function findProfileIdsByEmailQuery(query: string) {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", `%${query}%`);

  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to filter operators.",
      fallbackCode: "PROFILE_FILTER_FAILED",
    });
  }

  return (data ?? []).map((row) => row.id);
}

async function loadPersonNames(ids: string[]) {
  if (ids.length === 0) {
    return new Map<string, string>();
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.from("people").select("id, full_name").in("id", ids);
  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to load person lookups.",
      fallbackCode: "PERSON_LOOKUP_FAILED",
    });
  }

  return new Map((data as PersonLookupRow[]).map((row) => [row.id, row.full_name]));
}

export async function listScanLogs({
  viewer,
  resultType,
  personId,
  fromDate,
  operatorQuery,
  limit,
  offset,
}: {
  viewer: User;
  resultType: ScanResultType | null;
  personId: string | null;
  fromDate: string | null;
  operatorQuery: string | null;
  limit: number;
  offset: number;
}): Promise<PaginatedResponse<ScanLogItem>> {
  const admin = getSupabaseAdminClient();
  let query = admin
    .from("scan_logs")
    .select(
      "id, scanned_by, matched_person_id, result_type, confidence_score, liveness_score, rejection_reason, capture_storage_bucket, capture_storage_path, capture_mode, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (viewer.role !== "admin") {
    query = query.eq("scanned_by", viewer.id);
  }
  if (resultType) {
    query = query.eq("result_type", resultType);
  }
  if (personId) {
    query = query.eq("matched_person_id", personId);
  }
  if (fromDate) {
    query = query.gte("created_at", fromDate);
  }
  if (operatorQuery?.trim()) {
    const profileIds = await findProfileIdsByEmailQuery(operatorQuery.trim());
    if (profileIds.length === 0) {
      return {
        items: [],
        total: 0,
        limit,
        offset,
        has_more: false,
      };
    }
    query = query.in("scanned_by", profileIds);
  }

  const { data, count, error } = await query;
  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to load scan logs.",
      fallbackCode: "SCAN_LOGS_LOAD_FAILED",
    });
  }

  const rows = (data ?? []) as ScanLogRow[];
  const scannedByIds = [...new Set(rows.map((row) => row.scanned_by).filter(Boolean) as string[])];
  const personIds = [...new Set(rows.map((row) => row.matched_person_id).filter(Boolean) as string[])];
  const [emails, names] = await Promise.all([
    loadProfileEmails(scannedByIds),
    loadPersonNames(personIds),
  ]);
  const capturePreviews = await Promise.all(
    rows.map((row) =>
      createSignedPreviewUrl(row.capture_storage_bucket, row.capture_storage_path),
    ),
  );

  const items = rows.map<ScanLogItem>((row, index) => ({
    id: row.id,
    result_type: row.result_type,
    confidence_score: row.confidence_score,
    liveness_score: row.liveness_score,
    rejection_reason: row.rejection_reason,
    matched_person_id: row.matched_person_id,
    matched_person_name: row.matched_person_id ? names.get(row.matched_person_id) ?? null : null,
    scanned_by_email: row.scanned_by ? emails.get(row.scanned_by) ?? null : null,
    capture_mode: row.capture_mode ?? "live_camera",
    capture_saved: Boolean(row.capture_storage_bucket && row.capture_storage_path),
    capture_storage_bucket: row.capture_storage_bucket,
    capture_storage_path: row.capture_storage_path,
    capture_preview_url: capturePreviews[index] ?? null,
    created_at: row.created_at,
  }));

  return {
    items,
    total: count ?? items.length,
    limit,
    offset,
    has_more: offset + items.length < (count ?? items.length),
  };
}

export async function listEnrollmentLogs({
  viewer,
  personId,
  fromDate,
  operatorQuery,
  limit,
  offset,
}: {
  viewer: User;
  personId: string | null;
  fromDate: string | null;
  operatorQuery: string | null;
  limit: number;
  offset: number;
}): Promise<PaginatedResponse<EnrollmentLogItem>> {
  const admin = getSupabaseAdminClient();
  let query = admin
    .from("enrollment_logs")
    .select("id, person_id, action_type, performed_by, metadata, created_at", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (viewer.role !== "admin") {
    query = query.eq("performed_by", viewer.id);
  }
  if (personId) {
    query = query.eq("person_id", personId);
  }
  if (fromDate) {
    query = query.gte("created_at", fromDate);
  }
  if (operatorQuery?.trim()) {
    const profileIds = await findProfileIdsByEmailQuery(operatorQuery.trim());
    if (profileIds.length === 0) {
      return {
        items: [],
        total: 0,
        limit,
        offset,
        has_more: false,
      };
    }
    query = query.in("performed_by", profileIds);
  }

  const { data, count, error } = await query;
  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to load enrollment logs.",
      fallbackCode: "ENROLLMENT_LOGS_LOAD_FAILED",
    });
  }

  const rows = (data ?? []) as EnrollmentLogRow[];
  const performerIds = [...new Set(rows.map((row) => row.performed_by).filter(Boolean) as string[])];
  const personIds = [...new Set(rows.map((row) => row.person_id).filter(Boolean) as string[])];
  const [emails, names] = await Promise.all([
    loadProfileEmails(performerIds),
    loadPersonNames(personIds),
  ]);

  const items = rows.map<EnrollmentLogItem>((row) => ({
    id: row.id,
    person_id: row.person_id,
    person_name: row.person_id ? names.get(row.person_id) ?? null : null,
    action_type: row.action_type,
    performed_by_email: row.performed_by ? emails.get(row.performed_by) ?? null : null,
    metadata_json: row.metadata ?? {},
    created_at: row.created_at,
  }));

  return {
    items,
    total: count ?? items.length,
    limit,
    offset,
    has_more: offset + items.length < (count ?? items.length),
  };
}
