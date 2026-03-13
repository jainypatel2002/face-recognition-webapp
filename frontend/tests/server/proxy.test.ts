const {
  createServerClientMock,
  getUserMock,
  maybeSingleMock,
  signOutMock,
  shouldBypassAuthMock,
  isE2EAuthBypassEnabledMock,
} = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
  getUserMock: vi.fn(),
  maybeSingleMock: vi.fn(),
  signOutMock: vi.fn(),
  shouldBypassAuthMock: vi.fn(() => false),
  isE2EAuthBypassEnabledMock: vi.fn(() => false),
}));

export {};

vi.mock("@supabase/ssr", () => ({
  createServerClient: createServerClientMock,
}));

vi.mock("next/server", () => {
  class MockNextResponse extends Response {
    static next() {
      return new MockNextResponse(null, { status: 200 });
    }

    static redirect(url: string | URL) {
      return new MockNextResponse(null, {
        status: 307,
        headers: {
          location: String(url),
        },
      });
    }
  }

  return {
    NextResponse: MockNextResponse,
  };
});

vi.mock("@/lib/server/e2e-auth", () => ({
  shouldBypassAuth: shouldBypassAuthMock,
  isE2EAuthBypassEnabled: isE2EAuthBypassEnabledMock,
}));

vi.mock("@/lib/supabase/env", () => ({
  getPublicSupabaseEnv: vi.fn(() => ({
    url: "https://example.supabase.co",
    anonKey: "anon-key",
  })),
}));

function buildRequest(pathname: string) {
  return {
    url: `http://localhost:3000${pathname}`,
    nextUrl: {
      pathname,
    },
    cookies: {
      getAll: vi.fn(() => []),
      get: vi.fn(),
      set: vi.fn(),
    },
  } as never;
}

describe("proxy", () => {
  beforeEach(() => {
    vi.resetModules();
    createServerClientMock.mockReset();
    getUserMock.mockReset();
    maybeSingleMock.mockReset();
    signOutMock.mockReset();
    shouldBypassAuthMock.mockReturnValue(false);
    isE2EAuthBypassEnabledMock.mockReturnValue(false);
    createServerClientMock.mockReturnValue({
      auth: {
        getUser: getUserMock,
        signOut: signOutMock,
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: maybeSingleMock,
          })),
        })),
      })),
    });
  });

  it("keeps /signup public for unauthenticated visitors", async () => {
    getUserMock.mockResolvedValue({
      data: {
        user: null,
      },
    });

    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/signup"));

    expect(response.headers.get("location")).toBeNull();
    expect(createServerClientMock).toHaveBeenCalledTimes(1);
  });

  it("redirects unauthenticated access to protected routes back to /login", async () => {
    getUserMock.mockResolvedValue({
      data: {
        user: null,
      },
    });

    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/dashboard"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("redirects authenticated users away from auth pages", async () => {
    getUserMock.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
        },
      },
    });
    maybeSingleMock.mockResolvedValue({
      data: {
        role: "operator",
        is_active: true,
      },
    });

    const { proxy } = await import("@/proxy");
    const response = await proxy(buildRequest("/signup"));

    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });
});
