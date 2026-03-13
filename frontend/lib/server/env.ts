import { formatMissingEnvMessage } from "@/lib/env";
import { RouteError } from "@/lib/server/errors";

type SupabaseAdminEnv = {
  serviceRoleKey: string;
  url: string;
};

type RecognitionServiceEnv = {
  internalApiSecret: string;
  recognitionServiceUrl: string;
};

let cachedSupabaseAdminEnv: SupabaseAdminEnv | null = null;
let cachedRecognitionServiceEnv: RecognitionServiceEnv | null = null;

const DEFAULT_LOCAL_RECOGNITION_URL = "http://127.0.0.1:8000";

function isDevelopmentLike() {
  return process.env.NODE_ENV !== "production";
}

function requireServerEnv(name: string, value: string | undefined, errorCode: string) {
  const normalized = value?.trim();
  if (!normalized) {
    throw new RouteError(
      formatMissingEnvMessage(name),
      500,
      { missing_env: name },
      errorCode,
    );
  }
  return normalized;
}

function normalizeRecognitionServiceUrl(value: string) {
  let normalized: URL;
  try {
    normalized = new URL(value);
  } catch {
    throw new RouteError(
      "RECOGNITION_SERVICE_URL must be a valid absolute URL, for example http://127.0.0.1:8000.",
      500,
      { invalid_env: "RECOGNITION_SERVICE_URL", value },
      "RECOGNITION_CONFIG_MISSING",
    );
  }

  return normalized.toString().replace(/\/$/, "");
}

export function getSupabaseAdminEnv() {
  if (!cachedSupabaseAdminEnv) {
    cachedSupabaseAdminEnv = {
      url: requireServerEnv(
        "NEXT_PUBLIC_SUPABASE_URL",
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        "SUPABASE_CONFIG_MISSING",
      ),
      serviceRoleKey: requireServerEnv(
        "SUPABASE_SERVICE_ROLE_KEY",
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        "SUPABASE_CONFIG_MISSING",
      ),
    };
  }

  return cachedSupabaseAdminEnv;
}

export function getRecognitionServiceEnv() {
  if (!cachedRecognitionServiceEnv) {
    const recognitionServiceUrl = process.env.RECOGNITION_SERVICE_URL?.trim();

    cachedRecognitionServiceEnv = {
      recognitionServiceUrl: normalizeRecognitionServiceUrl(
        recognitionServiceUrl ||
          (isDevelopmentLike()
            ? DEFAULT_LOCAL_RECOGNITION_URL
            : requireServerEnv(
                "RECOGNITION_SERVICE_URL",
                process.env.RECOGNITION_SERVICE_URL,
                "RECOGNITION_CONFIG_MISSING",
              )),
      ),
      internalApiSecret: requireServerEnv(
        "INTERNAL_API_SECRET",
        process.env.INTERNAL_API_SECRET,
        "RECOGNITION_CONFIG_MISSING",
      ),
    };
  }

  return cachedRecognitionServiceEnv;
}
