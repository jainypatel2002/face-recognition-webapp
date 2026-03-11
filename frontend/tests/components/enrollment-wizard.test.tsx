import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EnrollmentWizard } from "@/components/enrollment/enrollment-wizard";

const postMock = vi.fn();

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

vi.mock("@/components/camera/camera-capture", () => ({
  CameraCapture: () => <div data-testid="camera-capture" />,
}));

describe("EnrollmentWizard", () => {
  it("creates the person profile before capture", async () => {
    postMock.mockResolvedValueOnce({
      id: "person-1",
      full_name: "Jordan Rivera",
      nickname: null,
      reference_code: null,
      notes: null,
      status: "active",
      created_at: "2026-03-11T19:00:00.000Z",
      updated_at: "2026-03-11T19:00:00.000Z",
      enrollment_count: 0,
      embedding_count: 0,
      images: [],
    });

    render(<EnrollmentWizard />);
    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");
    await userEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/people", expect.any(Object));
      expect(screen.getByText("Profile ready")).toBeInTheDocument();
    });
  });
});
