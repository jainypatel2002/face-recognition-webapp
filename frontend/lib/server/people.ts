import type { PeopleResponse, PersonDetail, PersonImage, PersonStatus, PersonSummary, User } from "@/lib/types";
import { RouteError } from "@/lib/server/errors";
import { createDatabaseRouteError } from "@/lib/server/supabase-errors";
import { createSignedPreviewUrl } from "@/lib/server/storage";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

type PersonRow = {
  id: string;
  full_name: string;
  nickname: string | null;
  reference_code: string | null;
  notes: string | null;
  status: PersonStatus;
  created_at: string;
  updated_at: string;
};

type PersonImageRow = {
  id: string;
  person_id: string;
  storage_bucket: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  mime_type: string | null;
  quality_score: number | null;
  created_at: string;
  is_primary: boolean | null;
  source_type: "capture" | "upload";
};

type EmbeddingCountRow = {
  person_id: string;
  person_image_id?: string | null;
};

function buildSummary(
  row: PersonRow,
  enrollmentCount: number,
  embeddingCount: number,
): PersonSummary {
  return {
    id: row.id,
    full_name: row.full_name,
    nickname: row.nickname,
    custom_id: row.reference_code,
    reference_code: row.reference_code,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    enrollment_count: enrollmentCount,
    embedding_count: embeddingCount,
  };
}

export async function listPeople({
  viewer,
  query,
  status,
  limit,
  offset,
}: {
  viewer: User;
  query: string | null;
  status: PersonStatus | null;
  limit: number;
  offset: number;
}): Promise<PeopleResponse> {
  const admin = getSupabaseAdminClient();
  let peopleQuery = admin
    .from("people")
    .select("id, full_name, nickname, reference_code, notes, status, created_at, updated_at", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (viewer.role !== "admin") {
    peopleQuery = peopleQuery.neq("status", "archived");
  }

  if (status) {
    peopleQuery = peopleQuery.eq("status", status);
  }

  if (query) {
    const sanitized = query.trim();
    peopleQuery = peopleQuery.or(
      `full_name.ilike.%${sanitized}%,nickname.ilike.%${sanitized}%,reference_code.ilike.%${sanitized}%`,
    );
  }

  const { data, count, error } = await peopleQuery;
  if (error) {
    throw new RouteError("Failed to load people", 500, error);
  }

  const rows = (data ?? []) as PersonRow[];
  if (rows.length === 0) {
    return {
      items: [],
      total: count ?? 0,
    };
  }

  const personIds = rows.map((row) => row.id);
  const [imageResult, embeddingResult] = await Promise.all([
    admin
      .from("person_images")
      .select("person_id")
      .in("person_id", personIds),
    admin
      .from("face_embeddings")
      .select("person_id")
      .in("person_id", personIds),
  ]);

  if (imageResult.error) {
    throw new RouteError("Failed to load enrollment counts", 500, imageResult.error);
  }
  if (embeddingResult.error) {
    throw new RouteError("Failed to load embedding counts", 500, embeddingResult.error);
  }

  const imageCounts = new Map<string, number>();
  const embeddingCounts = new Map<string, number>();

  for (const row of imageResult.data ?? []) {
    imageCounts.set(row.person_id, (imageCounts.get(row.person_id) ?? 0) + 1);
  }
  for (const row of (embeddingResult.data ?? []) as EmbeddingCountRow[]) {
    embeddingCounts.set(row.person_id, (embeddingCounts.get(row.person_id) ?? 0) + 1);
  }

  return {
    items: rows.map((row) =>
      buildSummary(row, imageCounts.get(row.id) ?? 0, embeddingCounts.get(row.id) ?? 0),
    ),
    total: count ?? rows.length,
  };
}

export async function getPersonDetail({
  personId,
  viewer,
}: {
  personId: string;
  viewer: User;
}): Promise<PersonDetail> {
  const admin = getSupabaseAdminClient();
  const { data: person, error } = await admin
    .from("people")
    .select("id, full_name, nickname, reference_code, notes, status, created_at, updated_at")
    .eq("id", personId)
    .maybeSingle();

  if (error) {
    throw new RouteError("Failed to load person", 500, error);
  }
  if (!person || (viewer.role !== "admin" && person.status === "archived")) {
    throw new RouteError("Person not found", 404);
  }

  const [imagesResult, embeddingsResult] = await Promise.all([
    admin
      .from("person_images")
      .select(
        "id, person_id, storage_bucket, storage_path, width, height, mime_type, quality_score, created_at, is_primary, source_type",
      )
      .eq("person_id", personId)
      .order("created_at", { ascending: false }),
    admin.from("face_embeddings").select("person_id, person_image_id").eq("person_id", personId),
  ]);

  if (imagesResult.error) {
    throw createDatabaseRouteError(imagesResult.error, {
      message: "Failed to load enrollment images.",
      fallbackCode: "PERSON_IMAGES_LOAD_FAILED",
    });
  }
  if (embeddingsResult.error) {
    throw createDatabaseRouteError(embeddingsResult.error, {
      message: "Failed to load face embeddings.",
      fallbackCode: "EMBEDDINGS_LOAD_FAILED",
    });
  }

  const embeddingCounts = new Map<string, number>();
  for (const row of (embeddingsResult.data ?? []) as EmbeddingCountRow[]) {
    if (!row.person_image_id) {
      continue;
    }
    embeddingCounts.set(
      row.person_image_id,
      (embeddingCounts.get(row.person_image_id) ?? 0) + 1,
    );
  }

  const imageRows = (imagesResult.data ?? []) as PersonImageRow[];
  const previewUrls = await Promise.all(
    imageRows.map((image) => createSignedPreviewUrl(image.storage_bucket, image.storage_path)),
  );
  const images = imageRows.map<PersonImage>((image, index) => ({
    id: image.id,
    storage_bucket: image.storage_bucket,
    storage_path: image.storage_path,
    width: image.width,
    height: image.height,
    mime_type: image.mime_type,
    quality_score: image.quality_score,
    created_at: image.created_at,
    preview_url: previewUrls[index] ?? null,
    is_primary: image.is_primary ?? index === 0,
    embedding_count: embeddingCounts.get(image.id) ?? 0,
    has_embedding: (embeddingCounts.get(image.id) ?? 0) > 0,
    source_type: image.source_type ?? "upload",
  }));

  return {
    ...buildSummary(person, images.length, embeddingsResult.data?.length ?? 0),
    notes: viewer.role === "admin" ? person.notes : null,
    images,
  };
}

export async function listPersonImages({
  personId,
  viewer,
}: {
  personId: string;
  viewer: User;
}) {
  const detail = await getPersonDetail({
    personId,
    viewer,
  });

  return detail.images;
}
