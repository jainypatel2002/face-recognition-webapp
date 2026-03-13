import type { QualityMetrics } from "@/lib/types";
import { getRecognitionServiceEnv } from "@/lib/server/env";
import { RouteError } from "@/lib/server/errors";

const INTERNAL_API_SECRET_HEADER = "x-internal-api-secret";
const RECOGNITION_REQUEST_TIMEOUT_MS = 20_000;
const RECOGNITION_HEALTH_TIMEOUT_MS = 5_000;

export interface RecognitionServiceResponse {
  valid: boolean;
  reason: string | null;
  quality: QualityMetrics;
  liveness_score: number;
  liveness_reasons: string[];
  embedding: number[] | null;
  normalized_image_base64: string;
  mime_type: string;
  width: number;
  height: number;
}

export interface RecognitionServiceHealth {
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

type RecognitionServiceEnvelope = {
  error?: string;
  message?: string;
  details?: unknown;
  request_id?: string | null;
};

export function decodeNormalizedImage(base64Value: string) {
  return Uint8Array.from(Buffer.from(base64Value, "base64"));
}

function buildRecognitionRequestUrl(baseUrl: string, path: string) {
  return new URL(path.replace(/^\//, ""), `${baseUrl.replace(/\/+$/, "")}/`).toString();
}

function serializeFetchFailure(error: unknown) {
  if (!(error instanceof Error)) {
    return { message: String(error) };
  }

  const cause =
    typeof error === "object" && error && "cause" in error
      ? (error as Error & { cause?: { code?: string; message?: string } }).cause
      : undefined;

  return {
    name: error.name,
    message: error.message,
    cause_code: typeof cause?.code === "string" ? cause.code : undefined,
    cause_message: typeof cause?.message === "string" ? cause.message : undefined,
  };
}

function classifyFetchFailure(error: unknown) {
  const serialized = serializeFetchFailure(error);
  const causeCode =
    serialized && typeof serialized === "object" && "cause_code" in serialized
      ? serialized.cause_code
      : undefined;
  const lowerMessage =
    serialized && typeof serialized === "object" && "message" in serialized
      ? String(serialized.message).toLowerCase()
      : "";
  const errorName =
    serialized && typeof serialized === "object" && "name" in serialized
      ? String(serialized.name)
      : "";

  if (errorName === "TimeoutError" || lowerMessage.includes("timed out")) {
    return {
      reasonCategory: "TIMEOUT",
      errorCode: "RECOGNITION_SERVICE_TIMEOUT",
    };
  }

  if (causeCode === "ECONNREFUSED" || lowerMessage.includes("econnrefused")) {
    return {
      reasonCategory: "CONNECTION_REFUSED",
      errorCode: "RECOGNITION_SERVICE_UNAVAILABLE",
    };
  }

  if (
    causeCode === "ENOTFOUND" ||
    causeCode === "EAI_AGAIN" ||
    lowerMessage.includes("enotfound") ||
    lowerMessage.includes("failed to resolve")
  ) {
    return {
      reasonCategory: "DNS_LOOKUP_FAILED",
      errorCode: "RECOGNITION_SERVICE_UNAVAILABLE",
    };
  }

  return {
    reasonCategory: "NETWORK_ERROR",
    errorCode: "RECOGNITION_SERVICE_UNAVAILABLE",
  };
}

function buildNetworkFailureMessage(reasonCategory: string, serviceUrl: string) {
  if (reasonCategory === "TIMEOUT") {
    return (
      "Recognition service timed out. Check whether the backend is still warming up the face " +
      "model, then retry."
    );
  }

  if (reasonCategory === "DNS_LOOKUP_FAILED") {
    return (
      "Recognition service hostname could not be resolved. Verify RECOGNITION_SERVICE_URL and retry."
    );
  }

  return (
    `Recognition service is unavailable. Start the backend on ${serviceUrl}, ` +
    `open ${serviceUrl}/health, then retry.`
  );
}

async function parseRecognitionPayload<T>(
  response: Response,
  {
    path,
    requestUrl,
    recognitionServiceUrl,
  }: {
    path: string;
    requestUrl: string;
    recognitionServiceUrl: string;
  },
) {
  const rawBody = await response.text();
  if (!rawBody) {
    return null as (T & RecognitionServiceEnvelope) | null;
  }

  try {
    return JSON.parse(rawBody) as T & RecognitionServiceEnvelope;
  } catch (error) {
    throw new RouteError(
      "Recognition service returned an invalid JSON payload.",
      502,
      {
        path,
        attempted_url: requestUrl,
        recognition_service_url: recognitionServiceUrl,
        reason_category: "BAD_RESPONSE",
        body_preview: rawBody.slice(0, 400),
        cause: serializeFetchFailure(error),
      },
      "RECOGNITION_SERVICE_BAD_RESPONSE",
    );
  }
}

async function requestRecognitionService<T>({
  path,
  method,
  body,
  timeoutMs,
  includeSecretHeader,
}: {
  path: string;
  method: "GET" | "POST";
  body?: FormData;
  timeoutMs: number;
  includeSecretHeader: boolean;
}) {
  const env = getRecognitionServiceEnv();
  const requestUrl = buildRecognitionRequestUrl(env.recognitionServiceUrl, path);
  const headers = new Headers();
  if (includeSecretHeader) {
    headers.set(INTERNAL_API_SECRET_HEADER, env.internalApiSecret);
  }

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const classification = classifyFetchFailure(error);
    throw new RouteError(
      buildNetworkFailureMessage(classification.reasonCategory, env.recognitionServiceUrl),
      classification.reasonCategory === "TIMEOUT" ? 504 : 503,
      {
        path,
        attempted_url: requestUrl,
        recognition_service_url: env.recognitionServiceUrl,
        reason_category: classification.reasonCategory,
        timeout_ms: timeoutMs,
        cause: serializeFetchFailure(error),
      },
      classification.errorCode,
    );
  }

  const payload = await parseRecognitionPayload<T>(response, {
    path,
    requestUrl,
    recognitionServiceUrl: env.recognitionServiceUrl,
  });

  if (!response.ok) {
    const upstreamDetails = {
      path,
      attempted_url: requestUrl,
      recognition_service_url: env.recognitionServiceUrl,
      recognition_request_id: payload?.request_id ?? null,
      response_status: response.status,
      ...(payload?.details !== undefined ? { upstream_details: payload.details } : {}),
    };

    if (includeSecretHeader && response.status === 401) {
      throw new RouteError(
        "Recognition service authentication failed. Ensure INTERNAL_API_SECRET matches in frontend/.env.local and backend/.env, restart both services, and retry.",
        502,
        {
          ...upstreamDetails,
          reason_category: "SECRET_MISMATCH",
          header_name: INTERNAL_API_SECRET_HEADER,
        },
        "RECOGNITION_SECRET_MISMATCH",
      );
    }

    if (response.status === 404) {
      throw new RouteError(
        "Recognition service route was not found. Check the backend entrypoint and route wiring, then retry.",
        502,
        {
          ...upstreamDetails,
          reason_category: "ROUTE_MISMATCH",
        },
        "RECOGNITION_ROUTE_MISMATCH",
      );
    }

    if (response.status === 503) {
      throw new RouteError(
        payload?.message ??
          "Recognition service is running but not ready yet. Open /health for startup diagnostics, then retry.",
        503,
        {
          ...upstreamDetails,
          reason_category:
            typeof payload?.details === "object" &&
            payload.details &&
            "reason" in (payload.details as Record<string, unknown>)
              ? String((payload.details as Record<string, unknown>).reason)
              : "SERVICE_NOT_READY",
        },
        "RECOGNITION_SERVICE_NOT_READY",
      );
    }

    throw new RouteError(
      payload?.message ?? payload?.error ?? "Recognition service request failed",
      response.status >= 500 ? 502 : response.status,
      payload?.details ?? {
        ...upstreamDetails,
        reason_category: response.status >= 500 ? "UPSTREAM_ERROR" : "REQUEST_REJECTED",
      },
      response.status >= 500
        ? "RECOGNITION_PIPELINE_FAILED"
        : "RECOGNITION_REQUEST_REJECTED",
    );
  }

  if (!payload) {
    throw new RouteError(
      "Recognition service returned an empty response.",
      502,
      {
        path,
        attempted_url: requestUrl,
        recognition_service_url: env.recognitionServiceUrl,
        reason_category: "EMPTY_RESPONSE",
      },
      "RECOGNITION_SERVICE_BAD_RESPONSE",
    );
  }

  return payload;
}

export async function callRecognitionService(path: string, formData: FormData) {
  return requestRecognitionService<RecognitionServiceResponse>({
    path,
    method: "POST",
    body: formData,
    timeoutMs: RECOGNITION_REQUEST_TIMEOUT_MS,
    includeSecretHeader: true,
  });
}

export async function getRecognitionServiceHealth() {
  return requestRecognitionService<RecognitionServiceHealth>({
    path: "/health",
    method: "GET",
    timeoutMs: RECOGNITION_HEALTH_TIMEOUT_MS,
    includeSecretHeader: false,
  });
}
