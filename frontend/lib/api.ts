import type { SettingsResponse } from "@/lib/types";

const API_BASE = "/api";

export class ApiError extends Error {
  status: number;
  details?: unknown;
  errorCode?: string | null;
  requestId?: string | null;

  constructor(
    message: string,
    status: number,
    details?: unknown,
    errorCode?: string | null,
    requestId?: string | null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.errorCode = errorCode;
    this.requestId = requestId;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? ((await response.json()) as T & {
        error?: string;
        message?: string;
        error_code?: string | null;
        request_id?: string | null;
        details?: unknown;
      })
    : (undefined as T);

  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload &&
      (("message" in payload && payload.message) || ("error" in payload && payload.error))
        ? String(
            ("message" in payload && payload.message
              ? payload.message
              : "error" in payload
                ? payload.error
                : undefined) ?? `Request failed with status ${response.status}`,
          )
        : `Request failed with status ${response.status}`;
    const details =
      typeof payload === "object" && payload && "details" in payload
        ? payload.details
        : undefined;
    const errorCode =
      typeof payload === "object" && payload && "error_code" in payload
        ? typeof payload.error_code === "string" || payload.error_code == null
          ? payload.error_code
          : String(payload.error_code)
        : undefined;
    const requestId =
      typeof payload === "object" && payload && "request_id" in payload
        ? typeof payload.request_id === "string" || payload.request_id == null
          ? payload.request_id
          : String(payload.request_id)
        : undefined;
    throw new ApiError(message, response.status, details, errorCode, requestId);
  }

  return payload;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);

  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  return parseResponse<T>(response);
}

export const apiClient = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, {
      method: "POST",
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  delete: <T>(path: string) =>
    apiFetch<T>(path, {
      method: "DELETE",
    }),
};

export const defaultSettings = {
  threshold_match: 0.75,
  threshold_liveness: 0.65,
  duplicate_threshold: 0.82,
  max_image_size_mb: 6,
  min_face_size: 160,
  require_live_capture: true,
  store_scan_captures: true,
  quality_checks_enabled: true,
  updated_at: new Date().toISOString(),
} satisfies SettingsResponse;
