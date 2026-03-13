import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EnrollmentWizard } from "@/components/enrollment/enrollment-wizard";

const { postMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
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

vi.mock("@/components/camera/camera-capture", () => ({
  CameraCapture: () => <div data-testid="camera-capture" />,
}));

describe("EnrollmentWizard", () => {
  beforeEach(() => {
    postMock.mockReset();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(() => undefined),
    });
  });

  it("blocks submit until at least one valid photo is ready", async () => {
    render(<EnrollmentWizard />);
    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");

    const saveButton = screen.getByRole("button", { name: "Save enrollment" });
    expect(saveButton).toBeDisabled();

    await userEvent.click(saveButton);

    expect(postMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/At least one photo is required/i)).not.toBeInTheDocument();
  });

  it("submits a combined enrollment once one valid photo is ready", async () => {
    postMock
      .mockResolvedValueOnce({
        valid: true,
        liveness_score: 0.8,
        reason: null,
        quality: {
          blur_score: 120,
          brightness: 90,
          face_size_px: 180,
          pose_score: 0.9,
          reasons: [],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        error_code: null,
        message: "Face enrollment saved successfully.",
        result_type: "enrollment_saved",
        next_action: "view_person",
        person: {
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          custom_id: null,
          reference_code: null,
          status: "active",
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
          enrollment_count: 1,
          embedding_count: 1,
          notes: null,
          images: [],
        },
        accepted_count: 1,
        rejected_count: 0,
        items: [],
        duplicate_override_used: false,
        image_ids: ["img-1"],
        enrollment_log_id: "log-1",
      });

    render(<EnrollmentWizard />);
    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");

    const uploadInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    fireEvent.change(uploadInput, {
      target: {
        files: [new File(["a"], "face-1.jpg", { type: "image/jpeg" })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Good photos collected: 1/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Save with 1 photo" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenLastCalledWith("/enrollments", expect.any(FormData));
      expect(screen.getByText(/Enrollment complete/i)).toBeInTheDocument();
    });
  });

  it("still supports submitting multiple valid photos", async () => {
    postMock
      .mockResolvedValueOnce({
        valid: true,
        liveness_score: 0.8,
        reason: null,
        quality: {
          blur_score: 120,
          brightness: 90,
          face_size_px: 180,
          pose_score: 0.9,
          reasons: [],
        },
      })
      .mockResolvedValueOnce({
        valid: true,
        liveness_score: 0.82,
        reason: null,
        quality: {
          blur_score: 122,
          brightness: 92,
          face_size_px: 182,
          pose_score: 0.9,
          reasons: [],
        },
      })
      .mockResolvedValueOnce({
        valid: true,
        liveness_score: 0.81,
        reason: null,
        quality: {
          blur_score: 124,
          brightness: 95,
          face_size_px: 185,
          pose_score: 0.91,
          reasons: [],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        error_code: null,
        message: "Face enrollment saved successfully.",
        result_type: "enrollment_saved",
        next_action: "view_person",
        person: {
          id: "person-1",
          full_name: "Jordan Rivera",
          nickname: null,
          custom_id: null,
          reference_code: null,
          status: "active",
          created_at: "2026-03-11T19:00:00.000Z",
          updated_at: "2026-03-11T19:00:00.000Z",
          enrollment_count: 3,
          embedding_count: 3,
          notes: null,
          images: [],
        },
        accepted_count: 3,
        rejected_count: 0,
        items: [],
        duplicate_override_used: false,
        image_ids: ["img-1", "img-2", "img-3"],
        enrollment_log_id: "log-1",
      });

    render(<EnrollmentWizard />);
    await userEvent.type(screen.getByLabelText("Full name"), "Jordan Rivera");

    const uploadInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    fireEvent.change(uploadInput, {
      target: {
        files: [
          new File(["a"], "face-1.jpg", { type: "image/jpeg" }),
          new File(["b"], "face-2.jpg", { type: "image/jpeg" }),
          new File(["c"], "face-3.jpg", { type: "image/jpeg" }),
        ],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Good photos collected: 3/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Save with 3 photos" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenLastCalledWith("/enrollments", expect.any(FormData));
      expect(screen.getByText(/Enrollment complete/i)).toBeInTheDocument();
    });
  });
});
