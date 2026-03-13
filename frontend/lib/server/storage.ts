import { randomUUID } from "node:crypto";

import { createStorageRouteError } from "@/lib/server/supabase-errors";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

function stamp() {
  return new Date().toISOString().replaceAll(/[-:.]/g, "").slice(0, 15);
}

export function buildPersonEnrollmentPath(personId: string) {
  return `${personId}/${stamp()}-${randomUUID()}.jpg`;
}

export function buildScanCapturePath() {
  return `${new Date().toISOString().slice(0, 10)}/${stamp()}-${randomUUID()}.jpg`;
}

export async function uploadPrivateObject({
  bucket,
  path,
  payload,
  contentType,
}: {
  bucket: string;
  path: string;
  payload: Uint8Array;
  contentType: string;
}) {
  const admin = getSupabaseAdminClient();
  const { error } = await admin.storage.from(bucket).upload(path, payload, {
    cacheControl: "3600",
    contentType,
    upsert: false,
  });

  if (error) {
    throw createStorageRouteError(error, {
      bucket,
      action: "upload the image",
    });
  }
}

export async function deletePrivateObject(bucket: string, path: string) {
  const admin = getSupabaseAdminClient();
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) {
    console.error("Failed to delete storage object", { bucket, path, error });
  }
}

export async function createSignedPreviewUrl(bucket: string | null, path: string | null) {
  if (!bucket || !path) {
    return null;
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, 60 * 5);
  if (error) {
    console.error("Failed to create signed URL", { bucket, path, error });
    return null;
  }

  return data.signedUrl;
}
