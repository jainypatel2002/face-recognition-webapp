const { signUpMock, ensureProfileFromAuthUserMock, assertRateLimitMock } = vi.hoisted(() => ({
  signUpMock: vi.fn(),
  ensureProfileFromAuthUserMock: vi.fn(),
  assertRateLimitMock: vi.fn(),
}));

export {};

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => ({
    auth: {
      signUp: signUpMock,
    },
  })),
}));

vi.mock("@/lib/server/auth", () => ({
  ensureProfileFromAuthUser: ensureProfileFromAuthUserMock,
}));

vi.mock("@/lib/server/rate-limit", () => ({
  assertRateLimit: assertRateLimitMock,
}));

describe("POST /api/auth/signup", () => {
  beforeEach(() => {
    vi.resetModules();
    signUpMock.mockReset();
    ensureProfileFromAuthUserMock.mockReset();
    assertRateLimitMock.mockReset();
  });

  it("returns field-level validation errors for invalid payloads", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(
      new Request("http://localhost:3000/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          fullName: "",
          email: "not-an-email",
          password: "short",
          confirmPassword: "different",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.error).toBe("Please correct the highlighted fields.");
    expect(body.details.fieldErrors.fullName).toBe("Full name is required.");
    expect(body.details.fieldErrors.email).toBe("Enter a valid email address.");
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("creates a signup with Supabase Auth, ignores client role input, and provisions the profile", async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          email: "jordan@example.com",
          identities: [{ identity_id: "identity-1" }],
        },
        session: { access_token: "session-token" },
      },
      error: null,
    });
    ensureProfileFromAuthUserMock.mockResolvedValue({
      id: "user-1",
      email: "jordan@example.com",
      role: "operator",
      full_name: "Jordan Rivera",
      is_active: true,
      created_at: "2026-03-12T10:00:00.000Z",
      updated_at: "2026-03-12T10:00:00.000Z",
    });

    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(
      new Request("http://localhost:3000/api/auth/signup", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "127.0.0.1",
        },
        body: JSON.stringify({
          fullName: "Jordan Rivera",
          email: "Jordan@example.com",
          password: "SecurePass123",
          confirmPassword: "SecurePass123",
          role: "admin",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(signUpMock).toHaveBeenCalledWith({
      email: "jordan@example.com",
      password: "SecurePass123",
      options: {
        emailRedirectTo: "http://localhost:3000/auth/callback",
        data: {
          full_name: "Jordan Rivera",
        },
      },
    });
    expect(ensureProfileFromAuthUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "user-1",
        email: "jordan@example.com",
      }),
    );
    expect(body.status).toBe("signed_in");
    expect(body.user.role).toBe("operator");
  });

  it("returns a duplicate-account response for obfuscated existing users", async () => {
    signUpMock.mockResolvedValue({
      data: {
        user: {
          id: "existing-user",
          email: "jordan@example.com",
          identities: [],
        },
        session: null,
      },
      error: null,
    });

    const { POST } = await import("@/app/api/auth/signup/route");
    const response = await POST(
      new Request("http://localhost:3000/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          fullName: "Jordan Rivera",
          email: "jordan@example.com",
          password: "SecurePass123",
          confirmPassword: "SecurePass123",
        }),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error).toMatch(/already exist/i);
    expect(ensureProfileFromAuthUserMock).not.toHaveBeenCalled();
  });
});
