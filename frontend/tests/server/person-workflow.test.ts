const {
  profileMaybeSingleMock,
  peopleMaybeSingleMock,
  peopleInsertMock,
  peopleInsertSingleMock,
} = vi.hoisted(() => ({
  profileMaybeSingleMock: vi.fn(),
  peopleMaybeSingleMock: vi.fn(),
  peopleInsertMock: vi.fn(),
  peopleInsertSingleMock: vi.fn(),
}));

export {};

vi.mock("@/lib/supabase/service", () => ({
  getSupabaseAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === "profiles") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: profileMaybeSingleMock,
            })),
          })),
        };
      }

      if (table === "people") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: peopleMaybeSingleMock,
              neq: vi.fn(() => ({
                maybeSingle: peopleMaybeSingleMock,
              })),
            })),
          })),
          insert: vi.fn((payload: unknown) => {
            peopleInsertMock(payload);
            return {
              select: vi.fn(() => ({
                single: peopleInsertSingleMock,
              })),
            };
          }),
        };
      }

      throw new Error(`Unexpected table lookup: ${table}`);
    }),
  })),
}));

describe("createPersonRecord", () => {
  beforeEach(() => {
    vi.resetModules();
    profileMaybeSingleMock.mockReset();
    peopleMaybeSingleMock.mockReset();
    peopleInsertMock.mockReset();
    peopleInsertSingleMock.mockReset();

    profileMaybeSingleMock.mockResolvedValue({
      data: {
        id: "profile-1",
        is_active: true,
      },
      error: null,
    });
    peopleMaybeSingleMock.mockResolvedValue({
      data: null,
      error: null,
    });
    peopleInsertSingleMock.mockResolvedValue({
      data: {
        id: "person-1",
      },
      error: null,
    });
  });

  it("stores null when the custom ID is blank", async () => {
    const { createPersonRecord, parsePersonInput } = await import("@/lib/server/person-workflow");

    const created = await createPersonRecord({
      input: parsePersonInput({
        full_name: "Jordan Rivera",
        custom_id: "   ",
      }),
      createdBy: "profile-1",
    });

    expect(created).toEqual({
      id: "person-1",
      customId: null,
    });
    expect(peopleMaybeSingleMock).not.toHaveBeenCalled();
    expect(peopleInsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: "Jordan Rivera",
        reference_code: null,
        created_by: "profile-1",
      }),
    );
  });

  it("fails clearly when the profile row is missing", async () => {
    profileMaybeSingleMock.mockResolvedValueOnce({
      data: null,
      error: null,
    });

    const { createPersonRecord, parsePersonInput } = await import("@/lib/server/person-workflow");

    await expect(
      createPersonRecord({
        input: parsePersonInput({
          full_name: "Jordan Rivera",
        }),
        createdBy: "profile-1",
      }),
    ).rejects.toMatchObject({
      errorCode: "PROFILE_NOT_FOUND",
      message: "Your profile record is missing.",
      status: 404,
    });
  });

  it("rejects duplicate custom IDs before insert", async () => {
    peopleMaybeSingleMock.mockResolvedValueOnce({
      data: {
        id: "person-existing",
      },
      error: null,
    });

    const { createPersonRecord, parsePersonInput } = await import("@/lib/server/person-workflow");

    await expect(
      createPersonRecord({
        input: parsePersonInput({
          full_name: "Jordan Rivera",
          custom_id: "STAFF-100",
        }),
        createdBy: "profile-1",
      }),
    ).rejects.toMatchObject({
      errorCode: "CUSTOM_ID_DUPLICATE",
      message: "This custom ID is already in use.",
      status: 409,
    });

    expect(peopleInsertMock).not.toHaveBeenCalled();
  });
});
