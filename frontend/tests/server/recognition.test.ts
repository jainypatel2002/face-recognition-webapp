import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/env", () => ({
  getRecognitionServiceEnv: vi.fn(() => ({
    recognitionServiceUrl: "http://127.0.0.1:8000",
    internalApiSecret: "test-secret",
  })),
}));

describe("recognition service client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns an actionable unavailable error when the backend is down", async () => {
    const { callRecognitionService } = await import("@/lib/server/recognition");

    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      Object.assign(new TypeError("fetch failed"), {
        cause: {
          code: "ECONNREFUSED",
          message: "connect ECONNREFUSED 127.0.0.1:8000",
        },
      }),
    );

    await expect(callRecognitionService("/recognize", new FormData())).rejects.toMatchObject({
      status: 503,
      errorCode: "RECOGNITION_SERVICE_UNAVAILABLE",
      message: expect.stringContaining("Start the backend on http://127.0.0.1:8000"),
    });
  });

  it("maps a shared-secret failure to a clear server-side misconfiguration error", async () => {
    const { callRecognitionService } = await import("@/lib/server/recognition");

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Unauthorized internal caller",
          error: "Unauthorized internal caller",
          details: { reason: "SECRET_MISMATCH" },
          request_id: "backend-request-1",
        }),
        {
          status: 401,
          headers: {
            "content-type": "application/json",
          },
        },
      ),
    );

    await expect(callRecognitionService("/recognize", new FormData())).rejects.toMatchObject({
      status: 502,
      errorCode: "RECOGNITION_SECRET_MISMATCH",
      message: expect.stringContaining("INTERNAL_API_SECRET matches"),
    });
  });
});
