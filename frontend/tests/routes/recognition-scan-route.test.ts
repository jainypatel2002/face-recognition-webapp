const {
  requireSessionMock,
  assertRateLimitMock,
  getAppSettingsMock,
  callRecognitionServiceMock,
  uploadPrivateObjectMock,
  deletePrivateObjectMock,
  createSignedPreviewUrlMock,
  logScanMock,
  aggregateEmbeddingCandidatesMock,
  vectorToSqlLiteralMock,
  getSupabaseAdminClientMock,
  decodeNormalizedImageMock,
} = vi.hoisted(() => ({
  requireSessionMock: vi.fn(),
  assertRateLimitMock: vi.fn(),
  getAppSettingsMock: vi.fn(),
  callRecognitionServiceMock: vi.fn(),
  uploadPrivateObjectMock: vi.fn(),
  deletePrivateObjectMock: vi.fn(),
  createSignedPreviewUrlMock: vi.fn(),
  logScanMock: vi.fn(),
  aggregateEmbeddingCandidatesMock: vi.fn(),
  vectorToSqlLiteralMock: vi.fn(),
  getSupabaseAdminClientMock: vi.fn(),
  decodeNormalizedImageMock: vi.fn(),
}));

export {};

vi.mock("@/lib/server/auth", () => ({
  requireSession: requireSessionMock,
}));

vi.mock("@/lib/server/rate-limit", () => ({
  assertRateLimit: assertRateLimitMock,
}));

vi.mock("@/lib/server/settings", () => ({
  getAppSettings: getAppSettingsMock,
}));

vi.mock("@/lib/server/recognition", () => ({
  callRecognitionService: callRecognitionServiceMock,
  decodeNormalizedImage: decodeNormalizedImageMock,
}));

vi.mock("@/lib/server/storage", () => ({
  buildScanCapturePath: vi.fn(() => "2026-03-12/scan.jpg"),
  uploadPrivateObject: uploadPrivateObjectMock,
  deletePrivateObject: deletePrivateObjectMock,
  createSignedPreviewUrl: createSignedPreviewUrlMock,
}));

vi.mock("@/lib/server/audit", () => ({
  logScan: logScanMock,
}));

vi.mock("@/lib/server/vector", () => ({
  aggregateEmbeddingCandidates: aggregateEmbeddingCandidatesMock,
  vectorToSqlLiteral: vectorToSqlLiteralMock,
}));

vi.mock("@/lib/supabase/service", () => ({
  getSupabaseAdminClient: getSupabaseAdminClientMock,
}));

describe("POST /api/recognition/scan", () => {
  function makeRequest(formData: FormData) {
    return {
      formData: vi.fn().mockResolvedValue(formData),
      headers: new Headers(),
      url: "http://localhost:3000/api/recognition/scan",
    } as unknown as Request;
  }

  beforeEach(() => {
    vi.resetModules();
    requireSessionMock.mockReset();
    assertRateLimitMock.mockReset();
    getAppSettingsMock.mockReset();
    callRecognitionServiceMock.mockReset();
    uploadPrivateObjectMock.mockReset();
    deletePrivateObjectMock.mockReset();
    createSignedPreviewUrlMock.mockReset();
    logScanMock.mockReset();
    aggregateEmbeddingCandidatesMock.mockReset();
    vectorToSqlLiteralMock.mockReset();
    getSupabaseAdminClientMock.mockReset();
    decodeNormalizedImageMock.mockReset();

    requireSessionMock.mockResolvedValue({
      profile: {
        id: "profile-1",
        role: "admin",
      },
    });
    getAppSettingsMock.mockResolvedValue({
      threshold_match: 0.75,
      threshold_liveness: 0.65,
      duplicate_threshold: 0.82,
      max_image_size_mb: 6,
      min_face_size: 160,
      require_live_capture: true,
      quality_checks_enabled: true,
      store_scan_captures: true,
      updated_at: "2026-03-12T12:00:00.000Z",
    });
    callRecognitionServiceMock.mockResolvedValue({
      valid: true,
      reason: null,
      quality: {
        blur_score: 120,
        brightness: 90,
        face_size_px: 180,
        pose_score: 0.9,
        reasons: [],
      },
      liveness_score: 0.88,
      liveness_reasons: [],
      embedding: [0.1, 0.2],
      normalized_image_base64: "YWJj",
      mime_type: "image/jpeg",
      width: 640,
      height: 480,
    });
    decodeNormalizedImageMock.mockReturnValue(new Uint8Array([1, 2, 3]));
    uploadPrivateObjectMock.mockResolvedValue(undefined);
    deletePrivateObjectMock.mockResolvedValue(undefined);
    createSignedPreviewUrlMock.mockResolvedValue(null);
    logScanMock.mockResolvedValue("scan-123");
    aggregateEmbeddingCandidatesMock.mockReturnValue([]);
    vectorToSqlLiteralMock.mockReturnValue("[0.1,0.2]");
    getSupabaseAdminClientMock.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: [],
        error: null,
      }),
    });
  });

  it("returns a structured invalid payload error when the image is missing", async () => {
    const { POST } = await import("@/app/api/recognition/scan/route");
    const formData = new FormData();
    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.error_code).toBe("INVALID_IMAGE_PAYLOAD");
    expect(body.message).toBe("Image file is required.");
  });

  it("returns STORAGE_BUCKET_MISSING when secure capture storage is not configured", async () => {
    uploadPrivateObjectMock.mockRejectedValue({
      name: "RouteError",
      message: 'Storage bucket "scan-captures" is missing. Create it in Supabase Storage before retrying.',
      status: 500,
      errorCode: "STORAGE_BUCKET_MISSING",
    });

    const { RouteError } = await import("@/lib/server/errors");
    uploadPrivateObjectMock.mockRejectedValue(
      new RouteError(
        'Storage bucket "scan-captures" is missing. Create it in Supabase Storage before retrying.',
        500,
        { message: "Bucket not found" },
        "STORAGE_BUCKET_MISSING",
      ),
    );

    const { POST } = await import("@/app/api/recognition/scan/route");
    const formData = new FormData();
    formData.append("image", new File(["scan"], "scan.jpg", { type: "image/jpeg" }));
    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error_code).toBe("STORAGE_BUCKET_MISSING");
    expect(body.message).toMatch(/bucket/i);
    expect(logScanMock).not.toHaveBeenCalled();
  });

  it("returns RLS_DENIED when the scan log insert is rejected", async () => {
    getAppSettingsMock.mockResolvedValue({
      threshold_match: 0.75,
      threshold_liveness: 0.65,
      duplicate_threshold: 0.82,
      max_image_size_mb: 6,
      min_face_size: 160,
      require_live_capture: true,
      quality_checks_enabled: true,
      store_scan_captures: false,
      updated_at: "2026-03-12T12:00:00.000Z",
    });

    const { RouteError } = await import("@/lib/server/errors");
    logScanMock.mockRejectedValue(
      new RouteError(
        "Database access was denied by Supabase policy.",
        403,
        null,
        "RLS_DENIED",
      ),
    );

    const { POST } = await import("@/app/api/recognition/scan/route");
    const formData = new FormData();
    formData.append("image", new File(["scan"], "scan.jpg", { type: "image/jpeg" }));
    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error_code).toBe("RLS_DENIED");
  });

  it("returns a structured no-match scan result", async () => {
    getAppSettingsMock.mockResolvedValue({
      threshold_match: 0.75,
      threshold_liveness: 0.65,
      duplicate_threshold: 0.82,
      max_image_size_mb: 6,
      min_face_size: 160,
      require_live_capture: true,
      quality_checks_enabled: true,
      store_scan_captures: false,
      updated_at: "2026-03-12T12:00:00.000Z",
    });

    const { POST } = await import("@/app/api/recognition/scan/route");
    const formData = new FormData();
    formData.append("image", new File(["scan"], "scan.jpg", { type: "image/jpeg" }));
    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.result_type).toBe("no_match");
    expect(body.capture_saved).toBe(false);
    expect(body.next_action).toBe("add_person");
    expect(body.can_add_as_person).toBe(true);
    expect(body.message).toMatch(/no match/i);
  });
});
