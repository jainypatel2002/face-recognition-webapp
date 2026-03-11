import type { SettingsResponse } from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_PROXY_BASE ?? "/api/proxy";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function getCsrfToken() {
  if (typeof document === "undefined") {
    return null;
  }
  const token = document.cookie
    .split("; ")
    .find((value) => value.startsWith("fr_csrf="))
    ?.split("=")[1];
  return token ?? null;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? ((await response.json()) as T & { error?: string; details?: unknown })
    : (undefined as T);

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "error" in payload && payload.error
        ? String(payload.error)
        : `Request failed with status ${response.status}`;
    const details =
      typeof payload === "object" && payload && "details" in payload
        ? payload.details
        : undefined;
    throw new ApiError(message, response.status, details);
  }

  return payload;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const method = init.method?.toUpperCase() ?? "GET";
  const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (isMutating) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers.set("x-csrf-token", csrfToken);
    }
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
  threshold_match: 0.42,
  threshold_duplicate: 0.52,
  threshold_liveness: 0.58,
  max_image_size_mb: 8,
  min_face_size: 160,
  require_live_capture: true,
  store_scan_captures: true,
  review_debug_enabled: false,
  updated_at: new Date().toISOString(),
} satisfies SettingsResponse;

