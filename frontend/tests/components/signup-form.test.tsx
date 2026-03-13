import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import SignupPage from "@/app/(auth)/signup/page";
import { DUPLICATE_SIGNUP_MESSAGE } from "@/lib/auth/signup";

const { postMock, replaceMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  replaceMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    details?: unknown;

    constructor(message: string, status = 400, details?: unknown) {
      super(message);
      this.status = status;
      this.details = details;
    }
  },
  apiClient: {
    get: vi.fn(),
    post: postMock,
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("SignupPage", () => {
  beforeEach(() => {
    postMock.mockReset();
    replaceMock.mockReset();
  });

  it("renders the signup page", () => {
    render(<SignupPage />);

    expect(screen.getByRole("heading", { name: "Start as an operator" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
  });

  it("shows inline validation errors for invalid input", async () => {
    render(<SignupPage />);

    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Full name is required.")).toBeInTheDocument();
    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(screen.getByText("Please confirm your password.")).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it("prevents submission when passwords do not match", async () => {
    render(<SignupPage />);

    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");
    await userEvent.type(screen.getByLabelText("Email"), "jordan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "SecurePass123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "SecurePass124");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it("redirects to the dashboard after successful signup with a returned session", async () => {
    postMock.mockResolvedValue({
      status: "signed_in",
      redirectTo: "/dashboard",
      user: {
        id: "user-1",
        email: "jordan@example.com",
        role: "operator",
        full_name: "Jordan Rivera",
        is_active: true,
        created_at: "2026-03-12T10:00:00.000Z",
        updated_at: "2026-03-12T10:00:00.000Z",
      },
    });

    render(<SignupPage />);

    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");
    await userEvent.type(screen.getByLabelText("Email"), "jordan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "SecurePass123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "SecurePass123");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/signup", {
        fullName: "Jordan Rivera",
        email: "jordan@example.com",
        password: "SecurePass123",
        confirmPassword: "SecurePass123",
      });
      expect(replaceMock).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("shows a confirmation state when email verification is required", async () => {
    postMock.mockResolvedValue({
      status: "needs_confirmation",
      email: "jordan@example.com",
      message: "Check jordan@example.com for your confirmation link, then sign in to continue.",
      redirectTo: "/login",
    });

    render(<SignupPage />);

    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");
    await userEvent.type(screen.getByLabelText("Email"), "jordan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "SecurePass123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "SecurePass123");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Check your inbox" })).toBeInTheDocument();
    expect(screen.getAllByText(/jordan@example.com/)).toHaveLength(2);
  });

  it("surfaces duplicate email errors clearly", async () => {
    const { ApiError } = await import("@/lib/api");
    postMock.mockRejectedValue(new ApiError(DUPLICATE_SIGNUP_MESSAGE, 409));

    render(<SignupPage />);

    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");
    await userEvent.type(screen.getByLabelText("Email"), "jordan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "SecurePass123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "SecurePass123");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findAllByText(DUPLICATE_SIGNUP_MESSAGE)).not.toHaveLength(0);
  });
});
