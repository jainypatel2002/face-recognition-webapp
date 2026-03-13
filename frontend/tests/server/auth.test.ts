const {
  maybeSingleMock,
  insertSingleMock,
  updateSingleMock,
  upsertMock,
  updateMock,
} = vi.hoisted(() => ({
  maybeSingleMock: vi.fn(),
  insertSingleMock: vi.fn(),
  updateSingleMock: vi.fn(),
  upsertMock: vi.fn(),
  updateMock: vi.fn(),
}));

export {};

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock("@/lib/supabase/service", () => ({
  getSupabaseAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: maybeSingleMock,
        })),
      })),
      upsert: upsertMock.mockImplementation(() => ({
        select: vi.fn(() => ({
          single: insertSingleMock,
        })),
      })),
      update: updateMock.mockImplementation(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            single: updateSingleMock,
          })),
        })),
      })),
    })),
  })),
}));

describe("ensureProfileFromAuthUser", () => {
  beforeEach(() => {
    vi.resetModules();
    maybeSingleMock.mockClear();
    insertSingleMock.mockClear();
    updateSingleMock.mockClear();
    upsertMock.mockClear();
    updateMock.mockClear();
    upsertMock.mockImplementation(() => ({
      select: vi.fn(() => ({
        single: insertSingleMock,
      })),
    }));
    updateMock.mockImplementation(() => ({
      eq: vi.fn(() => ({
        select: vi.fn(() => ({
          single: updateSingleMock,
        })),
      })),
    }));
  });

  it("creates a missing profile with the safe operator default even if auth metadata claims admin", async () => {
    maybeSingleMock.mockResolvedValue({
      data: null,
      error: null,
    });
    insertSingleMock.mockResolvedValue({
      data: {
        id: "user-1",
        email: "jordan@example.com",
        role: "operator",
        full_name: "Jordan Rivera",
        is_active: true,
        created_at: "2026-03-12T10:00:00.000Z",
        updated_at: "2026-03-12T10:00:00.000Z",
      },
      error: null,
    });

    const { ensureProfileFromAuthUser } = await import("@/lib/server/auth");
    const profile = await ensureProfileFromAuthUser({
      id: "user-1",
      email: "jordan@example.com",
      user_metadata: {
        full_name: "Jordan Rivera",
        role: "admin",
      },
    } as never);

    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "user-1",
        email: "jordan@example.com",
        role: "operator",
        full_name: "Jordan Rivera",
        is_active: true,
      }),
      { onConflict: "id" },
    );
    expect(profile.role).toBe("operator");
  });

  it("syncs email and full name on an existing profile without changing its role", async () => {
    maybeSingleMock.mockResolvedValue({
      data: {
        id: "user-1",
        email: "old@example.com",
        role: "admin",
        full_name: null,
        is_active: true,
        created_at: "2026-03-12T10:00:00.000Z",
        updated_at: "2026-03-12T10:00:00.000Z",
      },
      error: null,
    });
    updateSingleMock.mockResolvedValue({
      data: {
        id: "user-1",
        email: "new@example.com",
        role: "admin",
        full_name: "Primary Admin",
        is_active: true,
        created_at: "2026-03-12T10:00:00.000Z",
        updated_at: "2026-03-12T10:05:00.000Z",
      },
      error: null,
    });

    const { ensureProfileFromAuthUser } = await import("@/lib/server/auth");
    const profile = await ensureProfileFromAuthUser({
      id: "user-1",
      email: "new@example.com",
      user_metadata: {
        full_name: "Primary Admin",
      },
    } as never);

    expect(updateMock).toHaveBeenCalledWith({
      email: "new@example.com",
      full_name: "Primary Admin",
    });
    expect(profile.role).toBe("admin");
    expect(profile.email).toBe("new@example.com");
  });
});
