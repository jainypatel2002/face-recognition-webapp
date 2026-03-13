const {
  requireSessionMock,
  listPeopleMock,
  getPersonDetailMock,
  createPersonRecordMock,
  parsePersonInputMock,
  logEnrollmentMock,
  getSupabaseAdminClientMock,
} = vi.hoisted(() => ({
  requireSessionMock: vi.fn(),
  listPeopleMock: vi.fn(),
  getPersonDetailMock: vi.fn(),
  createPersonRecordMock: vi.fn(),
  parsePersonInputMock: vi.fn(),
  logEnrollmentMock: vi.fn(),
  getSupabaseAdminClientMock: vi.fn(),
}));

export {};

vi.mock("@/lib/server/auth", () => ({
  requireSession: requireSessionMock,
}));

vi.mock("@/lib/server/people", () => ({
  listPeople: listPeopleMock,
  getPersonDetail: getPersonDetailMock,
}));

vi.mock("@/lib/server/person-workflow", () => ({
  createPersonRecord: createPersonRecordMock,
  parsePersonInput: parsePersonInputMock,
}));

vi.mock("@/lib/server/audit", () => ({
  logEnrollment: logEnrollmentMock,
}));

vi.mock("@/lib/supabase/service", () => ({
  getSupabaseAdminClient: getSupabaseAdminClientMock,
}));

describe("POST /api/people", () => {
  beforeEach(() => {
    vi.resetModules();
    requireSessionMock.mockReset();
    listPeopleMock.mockReset();
    getPersonDetailMock.mockReset();
    createPersonRecordMock.mockReset();
    parsePersonInputMock.mockReset();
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
    getPersonDetailMock.mockResolvedValue({
      id: "person-1",
      full_name: "Jordan Rivera",
      nickname: null,
      custom_id: null,
      reference_code: null,
      status: "active",
      created_at: "2026-03-12T12:00:00.000Z",
      updated_at: "2026-03-12T12:00:00.000Z",
      enrollment_count: 0,
      embedding_count: 0,
      notes: null,
      images: [],
    });
    logEnrollmentMock.mockResolvedValue("log-1");
    getSupabaseAdminClientMock.mockReturnValue({
      from: vi.fn(() => ({
        delete: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      })),
    });
  });

  it("creates a person with only the required field", async () => {
    const { POST } = await import("@/app/api/people/route");
    const request = new Request("http://localhost:3000/api/people", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        full_name: "Jordan Rivera",
      }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.result_type).toBe("person_created");
    expect(body.next_action).toBe("continue_enrollment");
    expect(body.person.full_name).toBe("Jordan Rivera");
    expect(createPersonRecordMock).toHaveBeenCalled();
  });

  it("returns a friendly duplicate custom ID error", async () => {
    const { RouteError } = await import("@/lib/server/errors");
    createPersonRecordMock.mockRejectedValueOnce(
      new RouteError(
        "This custom ID is already in use.",
        409,
        { field: "custom_id" },
        "CUSTOM_ID_DUPLICATE",
      ),
    );

    const { POST } = await import("@/app/api/people/route");
    const request = new Request("http://localhost:3000/api/people", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        full_name: "Jordan Rivera",
        custom_id: "STAFF-100",
      }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error_code).toBe("CUSTOM_ID_DUPLICATE");
    expect(body.message).toBe("This custom ID is already in use.");
  });
});
