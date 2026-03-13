import { RouteError } from "@/lib/server/errors";

type ErrorShape = {
  code?: string;
  details?: string | null;
  hint?: string | null;
  message?: string;
  statusCode?: string | number;
};

type MissingSchemaReference = {
  column?: string;
  table?: string;
};

function asErrorShape(error: unknown): ErrorShape {
  if (!error || typeof error !== "object") {
    return {};
  }
  return error as ErrorShape;
}

function includesAny(value: string, patterns: string[]) {
  const normalized = value.toLowerCase();
  return patterns.some((pattern) => normalized.includes(pattern));
}

function extractMissingSchemaReference(shape: ErrorShape): MissingSchemaReference | null {
  const values = [shape.message, shape.details, shape.hint].filter(Boolean);

  for (const value of values) {
    const columnMatch = value?.match(/column\s+([a-z0-9_]+)\.([a-z0-9_]+)\s+does not exist/i);
    if (columnMatch) {
      return {
        table: columnMatch[1],
        column: columnMatch[2],
      };
    }

    const schemaCacheMatch = value?.match(
      /could not find the '([a-z0-9_]+)' column of '([a-z0-9_]+)'/i,
    );
    if (schemaCacheMatch) {
      return {
        table: schemaCacheMatch[2],
        column: schemaCacheMatch[1],
      };
    }
  }

  return null;
}

export function createDatabaseRouteError(
  error: unknown,
  {
    message,
    fallbackCode,
  }: {
    message: string;
    fallbackCode: string;
  },
) {
  const shape = asErrorShape(error);
  const code = shape.code ?? "";
  const combined = [shape.message, shape.details, shape.hint].filter(Boolean).join(" ").toLowerCase();
  const missingReference = extractMissingSchemaReference(shape);

  if (
    code === "42703" ||
    code === "42P01" ||
    missingReference ||
    includesAny(combined, ["schema cache", "does not exist"])
  ) {
    const target = missingReference?.table && missingReference.column
      ? `${missingReference.table}.${missingReference.column}`
      : "required database objects";

    return new RouteError(
      `Database schema is missing ${target}. Apply the latest Supabase migrations and retry.`,
      500,
      {
        database_error: error,
        missing_reference: missingReference,
      },
      "SCHEMA_MISMATCH",
    );
  }

  if (code === "42501" || includesAny(combined, ["row-level security", "permission denied"])) {
    return new RouteError("Database access was denied by Supabase policy.", 403, error, "RLS_DENIED");
  }

  if (
    code === "23503" &&
    includesAny(combined, ["person_id", "matched_person_id", "people"])
  ) {
    return new RouteError("The selected person no longer exists.", 404, error, "PERSON_NOT_FOUND");
  }

  if (
    code === "23503" &&
    includesAny(combined, ["scanned_by", "performed_by", "created_by", "profiles"])
  ) {
    return new RouteError("The signed-in user profile could not be found.", 404, error, "PROFILE_NOT_FOUND");
  }

  if (code === "23505") {
    if (includesAny(combined, ["reference_code"])) {
      return new RouteError(
        "This custom ID is already in use.",
        409,
        error,
        "CUSTOM_ID_DUPLICATE",
      );
    }
    return new RouteError("A duplicate record blocked the save operation.", 409, error, "DUPLICATE_RECORD");
  }

  return new RouteError(message, 500, error, fallbackCode);
}

export function createStorageRouteError(
  error: unknown,
  {
    bucket,
    action,
  }: {
    bucket: string;
    action: string;
  },
) {
  const shape = asErrorShape(error);
  const combined = [shape.message, shape.details, shape.hint].filter(Boolean).join(" ").toLowerCase();

  if (includesAny(combined, ["bucket not found", "the resource was not found"])) {
    return new RouteError(
      `Storage bucket "${bucket}" is missing. Create it in Supabase Storage before retrying.`,
      500,
      error,
      "STORAGE_BUCKET_MISSING",
    );
  }

  if (shape.code === "42501" || includesAny(combined, ["row-level security", "permission denied"])) {
    return new RouteError(
      `Storage access was denied for "${bucket}".`,
      403,
      error,
      "RLS_DENIED",
    );
  }

  return new RouteError(
    `Failed to ${action} in secure storage.`,
    500,
    error,
    "STORAGE_UPLOAD_FAILED",
  );
}
