const {
  requireSessionMock,
  createPersonRecordMock,
  parsePersonInputMock,
  saveEnrollmentCandidatesMock,
  logEnrollmentMock,
  getSupabaseAdminClientMock,
} = vi.hoisted(() => ({
  requireSessionMock: vi.fn(),
  createPersonRecordMock: vi.fn(),
  parsePersonInputMock: vi.fn(),
  saveEnrollmentCandidatesMock: vi.fn(),
  logEnrollmentMock: vi.fn(),
  getSupabaseAdminClientMock: vi.fn(),
}));

export {};

vi.mock("@/lib/server/auth", () => ({
  requireSession: requireSessionMock,
}));

vi.mock("@/lib/server/person-workflow", () => ({
  createPersonRecord: createPersonRecordMock,
  parsePersonInput: parsePersonInputMock,
}));

vi.mock("@/lib/server/enrollment", () => ({
  saveEnrollmentCandidates: saveEnrollmentCandidatesMock,
}));

vi.mock("@/lib/server/audit", () => ({
  logEnrollment: logEnrollmentMock,
}));

vi.mock("@/lib/supabase/service", () => ({
  getSupabaseAdminClient: getSupabaseAdminClientMock,
}));

describe("POST /api/recognition/save-no-match-as-person", () => {
  function makeRequest(formData: FormData) {
    return {
      formData: vi.fn().mockResolvedValue(formData),
      headers: new Headers(),
      url: "http://localhost:3000/api/recognition/save-no-match-as-person",
    } as unknown as Request;
  }

  beforeEach(() => {
    vi.resetModules();
    requireSessionMock.mockReset();
    createPersonRecordMock.mockReset();
    parsePersonInputMock.mockReset();
    saveEnrollmentCandidatesMock.mockReset();
    logEnrollmentMock.mockReset();
    getSupabaseAdminClientMock.mockReset();

    requireSessionMock.mockResolvedValue({
      profile: {
        id: "profile-1",
        role: "admin",
      },
    });
    parsePersonInputMock.mockReturnValue({
      fullName: "Jordan Rivera",
      nickname: null,
      customId: null,
      notes: null,
      status: "active",
    });
    createPersonRecordMock.mockResolvedValue({
      id: "person-1",
      customId: null,
    });
    saveEnrollmentCandidatesMock.mockResolvedValue({
      result_type: "enrollment_saved",
      next_action: "view_person",
      person: {
        id: "person-1",
        full_name: "Jordan Rivera",
        nickname: null,
        custom_id: null,
        reference_code: null,
        status: "active",
        created_at: "2026-03-12T12:00:00.000Z",
        updated_at: "2026-03-12T12:00:00.000Z",
        enrollment_count: 1,
        embedding_count: 1,
        notes: null,
        images: [],
      },
      accepted_count: 1,
      rejected_count: 0,
      items: [],
      duplicate_override_used: false,
      image_ids: ["image-1"],
      enrollment_log_id: "log-1",
    });
    logEnrollmentMock.mockResolvedValue("created-log-1");
    getSupabaseAdminClientMock.mockReturnValue({
      from: vi.fn(() => ({
        delete: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      })),
    });
  });

  it("saves a no-match capture as a new person", async () => {
    const { POST } = await import("@/app/api/recognition/save-no-match-as-person/route");
    const formData = new FormData();
    formData.append("image", new File(["scan"], "scan.jpg", { type: "image/jpeg" }));
    formData.append("capture_mode", "file_upload");
    formData.append("scan_log_id", "scan-1");
    formData.append("full_name", "Jordan Rivera");

    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.message).toBe("New person added successfully.");
    expect(saveEnrollmentCandidatesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        personId: "person-1",
        logMetadata: expect.objectContaining({
          source: "save_no_match_as_person",
          scan_log_id: "scan-1",
        }),
        candidates: [
          expect.objectContaining({
            source: "upload",
          }),
        ],
      }),
    );
    expect(logEnrollmentMock.mock.invocationCallOrder[0]).toBeLessThan(
      saveEnrollmentCandidatesMock.mock.invocationCallOrder[0],
    );
  });

  it("returns a structured duplicate response with details for the scan sheet", async () => {
    const { RouteError } = await import("@/lib/server/errors");
    saveEnrollmentCandidatesMock.mockRejectedValueOnce(
      new RouteError(
        "Possible duplicate detected against Jordan Rivera.",
        409,
        {
          duplicate_match: "Jordan Rivera",
          duplicate_person_id: "person-7",
          items: [
            {
              duplicate_match: "Jordan Rivera",
              duplicate_person_id: "person-7",
            },
          ],
        },
        "DUPLICATE_FACE_DETECTED",
      ),
    );

    const { POST } = await import("@/app/api/recognition/save-no-match-as-person/route");
    const formData = new FormData();
    formData.append("image", new File(["scan"], "scan.jpg", { type: "image/jpeg" }));
    formData.append("full_name", "Jordan Rivera");

    const response = await POST(makeRequest(formData));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error_code).toBe("DUPLICATE_FACE_DETECTED");
    expect(body.message).toBe("Possible duplicate detected against Jordan Rivera.");
    expect(body.request_id).toBeTruthy();
    expect(body.details).toEqual(
      expect.objectContaining({
        duplicate_match: "Jordan Rivera",
        duplicate_person_id: "person-7",
      }),
    );
  });
});
