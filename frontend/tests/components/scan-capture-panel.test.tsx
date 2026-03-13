import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ScanCapturePanel } from "@/components/scan/scan-capture-panel";

describe("ScanCapturePanel", () => {
  const stopTrack = vi.fn();

  beforeEach(() => {
    stopTrack.mockReset();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(() => undefined),
    });
    Object.defineProperty(HTMLMediaElement.prototype, "play", {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(HTMLMediaElement.prototype, "srcObject", {
      configurable: true,
      writable: true,
      value: null,
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack, readyState: "live" }],
        }),
      },
    });
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: vi.fn(() => ({
        drawImage: vi.fn(),
      })),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, "toBlob", {
      configurable: true,
      value: vi.fn((callback: (value: Blob | null) => void) =>
        callback(new Blob(["jpeg"], { type: "image/jpeg" })),
      ),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function readyCamera(container: HTMLElement) {
    const video = container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", {
      configurable: true,
      value: 4,
    });
    Object.defineProperty(video, "videoWidth", {
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(video, "videoHeight", {
      configurable: true,
      value: 720,
    });
    fireEvent(video, new Event("loadedmetadata"));
    fireEvent(video, new Event("canplay"));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Capture photo" })).not.toBeDisabled(),
    );
  }

  it("captures a live frame, then allows submit and retake", async () => {
    const onSubmitScan = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <ScanCapturePanel
        busyAction={null}
        allowEnrollmentSave
        canSaveEnrollment
        onSubmitScan={onSubmitScan}
        onSaveEnrollment={vi.fn()}
      />,
    );

    await readyCamera(container);
    await user.click(screen.getByRole("button", { name: "Capture photo" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Submit scan" })).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Submit scan" }));
    expect(onSubmitScan).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "live_camera",
        burst: expect.arrayContaining([expect.any(Blob)]),
      }),
    );

    await user.click(screen.getByRole("button", { name: "Retake" }));
    await readyCamera(container);
    expect(screen.getByRole("button", { name: "Capture photo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit scan" })).not.toBeInTheDocument();
  });

  it("uploads a file and allows saving it as an enrollment image", async () => {
    const onSaveEnrollment = vi.fn();
    const { container } = render(
      <ScanCapturePanel
        busyAction={null}
        allowEnrollmentSave
        canSaveEnrollment
        onSubmitScan={vi.fn()}
        onSaveEnrollment={onSaveEnrollment}
      />,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: {
        files: [new File(["scan"], "scan.jpg", { type: "image/jpeg" })],
      },
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save enrollment image" })).toBeInTheDocument(),
    );

    const saveButton = screen.getByRole("button", { name: "Save enrollment image" });
    expect(saveButton).not.toBeDisabled();
    fireEvent.click(saveButton);
    expect(onSaveEnrollment).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "file_upload",
      }),
    );
  });
});
