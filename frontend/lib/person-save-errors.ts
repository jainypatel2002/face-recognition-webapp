import { ApiError } from "@/lib/api";
import type { PersonFormValues } from "@/lib/types";

type PersonFieldErrors = Partial<Record<keyof PersonFormValues, string>>;

type DuplicateItem = {
  duplicate_match?: string | null;
  duplicate_person_id?: string | null;
};

export type PersonSaveUiError = {
  message: string;
  fieldErrors: PersonFieldErrors;
  debugDetails: string | null;
  requestId: string | null;
  duplicateMatch: string | null;
  duplicatePersonId: string | null;
  canForceDuplicate: boolean;
};

function stringifyDetails(details: unknown) {
  if (process.env.NODE_ENV === "production" || details == null) {
    return null;
  }

  try {
    return JSON.stringify(details, null, 2);
  } catch {
    return String(details);
  }
}

function extractDuplicateItem(details: unknown): DuplicateItem | null {
  if (!details || typeof details !== "object") {
    return null;
  }

  const payload = details as {
    duplicate_match?: string | null;
    duplicate_person_id?: string | null;
    items?: DuplicateItem[];
  };

  if (payload.duplicate_match || payload.duplicate_person_id) {
    return {
      duplicate_match: payload.duplicate_match ?? null,
      duplicate_person_id: payload.duplicate_person_id ?? null,
    };
  }

  return payload.items?.find((item) => item.duplicate_match || item.duplicate_person_id) ?? null;
}

export function buildPersonSaveError(error: unknown): PersonSaveUiError {
  if (!(error instanceof ApiError)) {
    return {
      message: error instanceof Error ? error.message : "Could not save this person.",
      fieldErrors: {},
      debugDetails: null,
      requestId: null,
      duplicateMatch: null,
      duplicatePersonId: null,
      canForceDuplicate: false,
    };
  }

  const duplicate = extractDuplicateItem(error.details);
  const fieldErrors: PersonFieldErrors = {};
  let message = error.message || "Could not save this person.";

  switch (error.errorCode) {
    case "FULL_NAME_REQUIRED":
      fieldErrors.full_name = "Full name is required.";
      message = "Could not create person because the name is missing.";
      break;
    case "CUSTOM_ID_DUPLICATE":
      fieldErrors.custom_id = "Custom ID is already in use.";
      message = "Custom ID is already in use.";
      break;
    case "PROFILE_NOT_FOUND":
      message = "Your profile record is missing.";
      break;
    case "RLS_DENIED":
      message = "You do not have permission to create people.";
      break;
    case "PERSON_IMAGE_INSERT_FAILED":
    case "STORAGE_UPLOAD_FAILED":
    case "STORAGE_BUCKET_MISSING":
      message = "Could not link the captured image.";
      break;
    case "EMBEDDING_SAVE_FAILED":
      message = "Could not create the face embedding.";
      break;
    case "INVALID_IMAGE_PAYLOAD":
      message = "Could not save this person because the captured photo is missing.";
      break;
    case "SCHEMA_MISMATCH":
      message = "The database schema is out of date. Apply the latest Supabase migrations.";
      break;
    case "DUPLICATE_FACE_DETECTED":
      message = duplicate?.duplicate_match
        ? `Possible duplicate detected against ${duplicate.duplicate_match}.`
        : "Possible duplicate detected.";
      break;
    default:
      break;
  }

  return {
    message,
    fieldErrors,
    debugDetails: stringifyDetails(error.details),
    requestId: error.requestId ?? null,
    duplicateMatch: duplicate?.duplicate_match ?? null,
    duplicatePersonId: duplicate?.duplicate_person_id ?? null,
    canForceDuplicate: error.errorCode === "DUPLICATE_FACE_DETECTED",
  };
}
