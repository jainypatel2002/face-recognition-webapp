import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CameraCapture } from "@/components/camera/camera-capture";

describe("CameraCapture", () => {
  const stopTrack = vi.fn();
  const getUserMediaMock = vi.fn();

  beforeEach(() => {
    stopTrack.mockReset();
    getUserMediaMock.mockReset();
    vi.spyOn(console, "debug").mockImplementation(() => undefined);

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
        getUserMedia: getUserMediaMock.mockResolvedValue({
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

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add photo" })).not.toBeDisabled();
    });
  }

  function getCaptureButton() {
    return screen.getByRole("button", {
      name: /Add photo|Starting camera\.\.\./i,
    });
  }

  it("keeps capture disabled until the video preview is ready", async () => {
    const { container } = render(
      <CameraCapture
        title="Capture"
        description="Camera test"
        captureLabel="Add photo"
        onCapture={vi.fn()}
      />,
    );

    expect(getCaptureButton()).toBeDisabled();

    await readyCamera(container);
  });

  it("captures after the preview becomes ready", async () => {
    const onCapture = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <CameraCapture
        title="Capture"
        description="Camera test"
        captureLabel="Add photo"
        onCapture={onCapture}
      />,
    );

    await readyCamera(container);
    await user.click(screen.getByRole("button", { name: "Add photo" }));

    await waitFor(() => {
      expect(onCapture).toHaveBeenCalledWith(
        expect.objectContaining({
          source: "live_camera",
          previewUrl: "blob:preview",
          primary: expect.any(Blob),
        }),
      );
    });
  });

  it("does not crash if capture is triggered before the preview is ready", async () => {
    const onCapture = vi.fn();
    render(
      <CameraCapture
        title="Capture"
        description="Camera test"
        captureLabel="Add photo"
        onCapture={onCapture}
      />,
    );

    const captureButton = getCaptureButton();
    Object.defineProperty(captureButton, "disabled", {
      configurable: true,
      value: false,
    });

    await act(async () => {
      fireEvent.click(captureButton);
    });

    expect(onCapture).not.toHaveBeenCalled();
    expect(screen.getAllByText("Starting camera...").length).toBeGreaterThan(0);
    expect(screen.getByText("Capture")).toBeInTheDocument();
  });

  it("shows a controlled permission error when camera access is denied", async () => {
    getUserMediaMock.mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"));

    render(
      <CameraCapture
        title="Capture"
        description="Camera test"
        captureLabel="Add photo"
        onCapture={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Camera permission denied")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Retry camera" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photo" })).toBeDisabled();
  });
});
