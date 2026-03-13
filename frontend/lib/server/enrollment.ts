import { createHash } from "node:crypto";

import { logEnrollment } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { formatRecognitionReason } from "@/lib/recognition-format";
import { jsonSuccess, RouteError } from "@/lib/server/errors";
import { createRequestContext, logServerEvent } from "@/lib/server/logging";
import { getPersonDetail } from "@/lib/server/people";
import { callRecognitionService, decodeNormalizedImage } from "@/lib/server/recognition";
import { getAppSettings } from "@/lib/server/settings";
import {
  buildPersonEnrollmentPath,
  createSignedPreviewUrl,
  deletePrivateObject,
  uploadPrivateObject,
} from "@/lib/server/storage";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import {
  aggregateEmbeddingCandidates,
  type EmbeddingCandidateRow,
  vectorToSqlLiteral,
} from "@/lib/server/vector";
import type {
  EnrollmentBatchItem,
  EnrollmentBatchResponse,
  PersonDetail,
  User,
} from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

type PersonLookupRow = {
  id: string;
  full_name: string;
  nickname: string | null;
  reference_code: string | null;
  notes: string | null;
  status: "active" | "inactive" | "archived";
  created_at: string;
  updated_at: string;
};

type AcceptedEnrollmentRecord = {
  imageId: string;
  storagePath: string;
  previewUrl: string | null;
  qualityScore: number;
  sourceType: "capture" | "upload";
};

function buildDuplicateConflict(items: EnrollmentBatchItem[]) {
  const duplicate = items.find((item) => item.duplicate_person_id || item.duplicate_match);
  if (!duplicate) {
    return null;
  }

  return new RouteError(
    duplicate.duplicate_match
      ? `Possible duplicate detected against ${duplicate.duplicate_match}.`
      : "Possible duplicate detected.",
    409,
    {
      items,
      duplicate_match: duplicate.duplicate_match ?? null,
      duplicate_person_id: duplicate.duplicate_person_id ?? null,
    },
    "DUPLICATE_FACE_DETECTED",
  );
}

export type EnrollmentCandidate = {
  file: File;
  source: "capture" | "upload";
};

async function rollbackAcceptedEnrollments(records: AcceptedEnrollmentRecord[]) {
  if (records.length === 0) {
    return;
  }

  const admin = getSupabaseAdminClient();
  const imageIds = records.map((record) => record.imageId);
  const { error } = await admin.from("person_images").delete().in("id", imageIds);
  if (error) {
    console.error("Failed to rollback accepted enrollment image rows", {
      imageIds,
      error,
    });
  }

  await Promise.all(
    records.map((record) => deletePrivateObject("person-enrollments", record.storagePath)),
  );
}

function buildFallbackPersonDetail({
  person,
  existingImagesCount,
  existingEmbeddingsCount,
  acceptedRecords,
}: {
  person: PersonLookupRow;
  existingImagesCount: number;
  existingEmbeddingsCount: number;
  acceptedRecords: AcceptedEnrollmentRecord[];
}): PersonDetail {
  return {
    id: person.id,
    full_name: person.full_name,
    nickname: person.nickname,
    custom_id: person.reference_code,
    reference_code: person.reference_code,
    status: person.status,
    created_at: person.created_at,
    updated_at: person.updated_at,
    enrollment_count: existingImagesCount + acceptedRecords.length,
    embedding_count: existingEmbeddingsCount + acceptedRecords.length,
    notes: person.notes,
    images: acceptedRecords.map((record, index) => ({
      id: record.imageId,
      storage_bucket: "person-enrollments",
      storage_path: record.storagePath,
      width: null,
      height: null,
      mime_type: "image/jpeg",
      quality_score: record.qualityScore,
      created_at: new Date().toISOString(),
      preview_url: record.previewUrl,
      is_primary: existingImagesCount === 0 && index === 0,
      embedding_count: 1,
      has_embedding: true,
      source_type: record.sourceType,
    })),
  };
}

async function loadPerson(personId: string) {
  const admin = getSupabaseAdminClient();
  const { data: person, error } = await admin
    .from("people")
    .select("id, full_name, nickname, reference_code, notes, status, created_at, updated_at")
    .eq("id", personId)
    .maybeSingle();

  if (error) {
    throw createDatabaseRouteError(error, {
      message: "Failed to load the selected person.",
      fallbackCode: "PERSON_LOAD_FAILED",
    });
  }

  if (!person) {
    throw new RouteError("Person not found.", 404, { person_id: personId }, "PERSON_NOT_FOUND");
  }

  if (person.status === "archived") {
    throw new RouteError(
      "Archived people cannot receive new enrollments.",
      409,
      { person_id: personId },
      "PERSON_ARCHIVED",
    );
  }

  return person as PersonLookupRow;
}

export async function saveEnrollmentCandidates({
  personId,
  candidates,
  overrideDuplicate,
  viewer,
  context,
  logMetadata,
}: {
  personId: string;
  candidates: EnrollmentCandidate[];
  overrideDuplicate: boolean;
  viewer: User;
  context: ReturnType<typeof createRequestContext>;
  logMetadata?: Record<string, unknown>;
}): Promise<Omit<EnrollmentBatchResponse, "success" | "error_code" | "message" | "request_id">> {
  if (candidates.length === 0) {
    throw new RouteError(
      "Add at least 1 photo before saving.",
      422,
      { field: "captures" },
      "INVALID_IMAGE_PAYLOAD",
    );
  }

  const admin = getSupabaseAdminClient();
  const settings = await getAppSettings();
  const person = await loadPerson(personId);

  const [
    { count: existingImagesCount, error: countError },
    { count: existingEmbeddingsCount, error: embeddingsCountError },
  ] = await Promise.all([
    admin
      .from("person_images")
      .select("id", { count: "exact", head: true })
      .eq("person_id", personId),
    admin
      .from("face_embeddings")
      .select("id", { count: "exact", head: true })
      .eq("person_id", personId),
  ]);

  if (countError) {
    throw createDatabaseRouteError(countError, {
      message: "Failed to load existing enrollment images.",
      fallbackCode: "PERSON_IMAGES_LOAD_FAILED",
    });
  }
  if (embeddingsCountError) {
    throw createDatabaseRouteError(embeddingsCountError, {
      message: "Failed to load existing embeddings.",
      fallbackCode: "EMBEDDINGS_LOAD_FAILED",
    });
  }

  let nextPrimary = (existingImagesCount ?? 0) === 0;
  const items: EnrollmentBatchItem[] = [];
  const acceptedRecords: AcceptedEnrollmentRecord[] = [];
  let acceptedCount = 0;

  try {
    for (const candidate of candidates) {
      const { file, source } = candidate;

      if (file.size > settings.max_image_size_mb * 1024 * 1024) {
        items.push({
          filename: file.name || "enrollment.jpg",
          accepted: false,
          reason: `Image exceeds the ${settings.max_image_size_mb} MB upload limit.`,
        });
        continue;
      }

      const recognitionForm = new FormData();
      recognitionForm.append("image", file, file.name || "enrollment.jpg");
      recognitionForm.append("capture_mode", source === "capture" ? "live_camera" : "file_upload");
      recognitionForm.append("min_face_size", String(settings.min_face_size));
      recognitionForm.append("max_image_size_mb", String(settings.max_image_size_mb));
      recognitionForm.append("quality_checks_enabled", String(settings.quality_checks_enabled));

      logServerEvent("info", "Forwarding enrollment candidate to recognition service", {
        ...context,
        personId,
        source,
        filename: file.name,
        phase: "recognition",
      });

      const analysis = await callRecognitionService("/enroll", recognitionForm);
      if (!analysis.valid || !analysis.embedding) {
        items.push({
          filename: file.name || "enrollment.jpg",
          accepted: false,
          reason: formatRecognitionReason(
            analysis.reason ?? analysis.quality.reasons[0] ?? "invalid_capture",
          ),
          quality_score: null,
        });
        continue;
      }

      const { data: duplicateRows, error: duplicateError } = await admin.rpc(
        "find_duplicate_face_embeddings",
        {
          query_embedding: vectorToSqlLiteral(analysis.embedding),
          limit_count: 8,
          exclude_person: personId,
        },
      );

      if (duplicateError) {
        throw createDatabaseRouteError(duplicateError, {
          message: "Failed to run duplicate detection.",
          fallbackCode: "DUPLICATE_CHECK_FAILED",
        });
      }

      const duplicateCandidates = aggregateEmbeddingCandidates(
        ((duplicateRows ?? []) as EmbeddingCandidateRow[]).filter(Boolean),
      );
      const duplicate = duplicateCandidates[0];
      if (duplicate && duplicate.score >= settings.duplicate_threshold && !overrideDuplicate) {
        items.push({
          filename: file.name || "enrollment.jpg",
          accepted: false,
          reason: "This face already appears to belong to an existing person.",
          quality_score: null,
          duplicate_match: duplicate.full_name,
          duplicate_person_id: duplicate.person_id,
        });
        continue;
      }

      const payload = decodeNormalizedImage(analysis.normalized_image_base64);
      const storagePath = buildPersonEnrollmentPath(personId);
      const checksum = createHash("sha256").update(payload).digest("hex");
      const qualityScore = Number(
        Math.min(
          1,
          ((analysis.quality.face_size_px ?? 0) / Math.max(settings.min_face_size, 1)) * 0.55 +
            Math.min(analysis.quality.blur_score / 180, 1) * 0.25 +
            Math.min(analysis.quality.brightness / 130, 1) * 0.2,
        ).toFixed(6),
      );

      await uploadPrivateObject({
        bucket: "person-enrollments",
        path: storagePath,
        payload,
        contentType: "image/jpeg",
      });

      const { data: imageRow, error: imageError } = await admin
        .from("person_images")
        .insert({
          person_id: personId,
          storage_bucket: "person-enrollments",
          storage_path: storagePath,
          checksum,
          width: analysis.width,
          height: analysis.height,
          mime_type: analysis.mime_type,
          face_detected: true,
          quality_score: qualityScore,
          created_by: viewer.id,
          is_primary: nextPrimary,
          source_type: source,
        })
        .select("id")
        .single();

      if (imageError || !imageRow) {
        await deletePrivateObject("person-enrollments", storagePath);
        throw createDatabaseRouteError(imageError, {
          message: "Could not save photo, please retry.",
          fallbackCode: "PERSON_IMAGE_INSERT_FAILED",
        });
      }

      const { data: embeddingRow, error: embeddingError } = await admin
        .from("face_embeddings")
        .insert({
          person_id: personId,
          person_image_id: imageRow.id,
          embedding_vector: vectorToSqlLiteral(analysis.embedding),
          model_name: "insightface",
          model_version: "buffalo_l",
          quality_score: qualityScore,
        })
        .select("id")
        .single();

      if (embeddingError || !embeddingRow) {
        await deletePrivateObject("person-enrollments", storagePath);
        await admin.from("person_images").delete().eq("id", imageRow.id);
        throw createDatabaseRouteError(embeddingError, {
          message: "Failed to save the face embedding.",
          fallbackCode: "EMBEDDING_SAVE_FAILED",
        });
      }

      const previewUrl = await createSignedPreviewUrl("person-enrollments", storagePath);
      acceptedRecords.push({
        imageId: imageRow.id,
        storagePath,
        previewUrl,
        qualityScore,
        sourceType: source,
      });
      nextPrimary = false;
      acceptedCount += 1;
      items.push({
        filename: file.name || "enrollment.jpg",
        accepted: true,
        image_id: imageRow.id,
        embedding_id: embeddingRow.id,
        quality_score: qualityScore,
        duplicate_match: duplicate?.full_name ?? null,
        storage_bucket: "person-enrollments",
        storage_path: storagePath,
        preview_url: previewUrl,
        has_embedding: true,
        source_type: source,
      });
    }

    if (acceptedCount === 0) {
      const duplicateConflict = buildDuplicateConflict(items);
      if (duplicateConflict) {
        throw duplicateConflict;
      }

      throw new RouteError(
        "No photos were ready to save. Add at least 1 clear face photo before saving.",
        422,
        { items },
        "NO_VALID_ENROLLMENT_IMAGES",
      );
    }

    const enrollmentLogId = await logEnrollment({
      personId,
      actionType: "enrollment_added",
      performedBy: viewer.id,
      metadata: {
        accepted_count: acceptedCount,
        rejected_count: items.length - acceptedCount,
        duplicate_override_used: overrideDuplicate,
        capture_count: items.filter((item) => item.source_type === "capture" && item.accepted)
          .length,
        upload_count: items.filter((item) => item.source_type === "upload" && item.accepted)
          .length,
        ...logMetadata,
      },
    });

    let detail: PersonDetail;
    try {
      detail = await getPersonDetail({
        personId,
        viewer,
      });
    } catch (error) {
      logServerEvent("warn", "Falling back after enrollment save response build failed", {
        ...context,
        personId,
        phase: "response_serialization",
        error,
      });
      detail = buildFallbackPersonDetail({
        person,
        existingImagesCount: existingImagesCount ?? 0,
        existingEmbeddingsCount: existingEmbeddingsCount ?? 0,
        acceptedRecords,
      });
    }

    return {
      result_type: "enrollment_saved",
      next_action: "view_person",
      person: detail,
      accepted_count: acceptedCount,
      rejected_count: items.length - acceptedCount,
      items,
      duplicate_override_used: overrideDuplicate,
      image_ids: items
        .filter((item) => item.accepted && item.image_id)
        .map((item) => item.image_id as string),
      enrollment_log_id: enrollmentLogId,
    };
  } catch (error) {
    await rollbackAcceptedEnrollments(acceptedRecords);
    throw error;
  }
}

export async function handleEnrollmentRequest(
  request: Request,
  params: { id: string },
  source: "capture" | "upload",
  context = createRequestContext(request, `enrollment-${source}`),
) {
  const session = await requireSession(["admin"]);
  const formData = await request.formData();
  const files = formData.getAll("files").filter((item): item is File => item instanceof File);
  const overrideDuplicate = String(formData.get("override_duplicate") ?? "false") === "true";

  const response = await saveEnrollmentCandidates({
    personId: params.id,
    candidates: files.map((file) => ({
      file,
      source,
    })),
    overrideDuplicate,
    viewer: session.profile,
    context,
  });

  return jsonSuccess(response, {
    message:
      response.accepted_count === 1
        ? "Face enrollment saved."
        : "Face enrollments saved.",
    requestId: context.requestId,
  });
}
