"use client";

import { useEffect, useRef, useState } from "react";

export type CameraPhase =
  | "idle"
  | "requesting_permission"
  | "starting"
  | "ready"
  | "capturing"
  | "frozen"
  | "denied"
  | "no_camera"
  | "error";

type CameraOperationalPhase = Exclude<CameraPhase, "capturing" | "frozen">;

const VIDEO_METADATA_READY_STATE = 1;
const STREAM_ATTACH_TIMEOUT_MS = 5000;

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function hasLiveTracks(stream: MediaStream | null) {
  return stream?.getTracks().some((track) => track.readyState !== "ended") ?? false;
}

function hasReadyFrame(video: HTMLVideoElement | null) {
  return Boolean(
    video &&
      video.readyState >= VIDEO_METADATA_READY_STATE &&
      video.videoWidth > 0 &&
      video.videoHeight > 0,
  );
}

function debugCamera(message: string, details?: Record<string, unknown>) {
  if (process.env.NODE_ENV !== "production") {
    console.debug("[camera]", message, details ?? {});
  }
}

function getCameraFailure(error: unknown): {
  phase: Extract<CameraOperationalPhase, "denied" | "no_camera" | "error">;
  message: string;
} {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return {
        phase: "denied",
        message: "Camera permission denied.",
      };
    }

    if (error.name === "NotFoundError" || error.name === "OverconstrainedError") {
      return {
        phase: "no_camera",
        message: "No camera detected.",
      };
    }
  }

  return {
    phase: "error",
    message: "Could not start the camera. Please retry.",
  };
}

async function waitForReadyFrame(video: HTMLVideoElement) {
  if (hasReadyFrame(video)) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for camera metadata."));
    }, STREAM_ATTACH_TIMEOUT_MS);

    function cleanup() {
      window.clearTimeout(timeoutId);
      video.removeEventListener("loadedmetadata", handleReady);
      video.removeEventListener("loadeddata", handleReady);
      video.removeEventListener("canplay", handleReady);
      video.removeEventListener("playing", handleReady);
      video.removeEventListener("resize", handleReady);
      video.removeEventListener("error", handleError);
    }

    function handleReady() {
      if (!hasReadyFrame(video)) {
        return;
      }

      cleanup();
      resolve();
    }

    function handleError() {
      cleanup();
      reject(new Error("Video element reported an error while preparing the preview."));
    }

    video.addEventListener("loadedmetadata", handleReady);
    video.addEventListener("loadeddata", handleReady);
    video.addEventListener("canplay", handleReady);
    video.addEventListener("playing", handleReady);
    video.addEventListener("resize", handleReady);
    video.addEventListener("error", handleError);

    void video.play().catch((error) => {
      debugCamera("Video play() was rejected while preparing preview", {
        error,
      });
    });

    handleReady();
  });
}

export function useCameraController({
  facingMode,
}: {
  facingMode: "user" | "environment";
}) {
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [phase, setPhase] = useState<CameraOperationalPhase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const attemptRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const nextAttempt = attemptRef.current + 1;
    attemptRef.current = nextAttempt;

    async function startCamera() {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setStream((current) => {
          stopStream(current);
          return null;
        });
        streamRef.current = null;
        setPhase("no_camera");
        setMessage("No camera detected.");
        return;
      }

      setMessage(null);
      setPhase("requesting_permission");

      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (cancelled || attemptRef.current !== nextAttempt) {
          stopStream(nextStream);
          return;
        }

        streamRef.current = nextStream;
        setStream((current) => {
          stopStream(current);
          return nextStream;
        });
      } catch (error) {
        if (cancelled || attemptRef.current !== nextAttempt) {
          return;
        }

        const failure = getCameraFailure(error);
        debugCamera("Failed to start camera", {
          error,
          facingMode,
        });
        setStream((current) => {
          stopStream(current);
          return null;
        });
        streamRef.current = null;
        setPhase(failure.phase);
        setMessage(failure.message);
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
    };
  }, [facingMode, retryToken]);

  useEffect(() => {
    if (!videoElement) {
      return;
    }

    const currentVideo = videoElement;

    if (!stream) {
      currentVideo.srcObject = null;
      return;
    }

    let cancelled = false;
    const attachAttempt = attemptRef.current;

    async function attachStream() {
      setMessage(null);
      setPhase("starting");

      try {
        currentVideo.srcObject = stream;
        await waitForReadyFrame(currentVideo);

        if (cancelled || attemptRef.current !== attachAttempt) {
          return;
        }

        if (!hasReadyFrame(currentVideo) || !hasLiveTracks(stream)) {
          setPhase("starting");
          setMessage("Camera is starting, please wait.");
          return;
        }

        setPhase("ready");
      } catch (error) {
        if (cancelled || attemptRef.current !== attachAttempt) {
          return;
        }

        debugCamera("Failed to attach camera stream", {
          error,
          facingMode,
        });
        setPhase("error");
        setMessage("Could not start the camera. Please retry.");
      }
    }

    void attachStream();

    return () => {
      cancelled = true;
      if (currentVideo.srcObject === stream) {
        currentVideo.srcObject = null;
      }
    };
  }, [facingMode, stream, videoElement]);

  useEffect(
    () => () => {
      stopStream(streamRef.current);
      streamRef.current = null;
    },
    [],
  );

  async function captureFrame() {
    const currentStream = streamRef.current;

    if (!videoElement || !currentStream || phase !== "ready" || !hasReadyFrame(videoElement)) {
      debugCamera("Capture requested before camera was ready", {
        phase,
        hasVideoElement: Boolean(videoElement),
        hasStream: Boolean(currentStream),
      });
      setMessage("Camera is starting, please wait.");
      return null;
    }

    if (!hasLiveTracks(currentStream)) {
      debugCamera("Capture requested after stream stopped", {
        phase,
      });
      setPhase("error");
      setMessage("Could not capture photo, please try again.");
      return null;
    }

    const width = videoElement.videoWidth;
    const height = videoElement.videoHeight;
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");

    if (!context) {
      debugCamera("Canvas context was unavailable during capture");
      setPhase("error");
      setMessage("Could not capture photo, please try again.");
      return null;
    }

    context.drawImage(videoElement, 0, 0, canvas.width, canvas.height);

    try {
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => {
            if (value) {
              resolve(value);
            } else {
              reject(new Error("Canvas did not return a blob."));
            }
          },
          "image/jpeg",
          0.92,
        ),
      );
    } catch (error) {
      debugCamera("Failed to encode a captured frame", {
        error,
      });
      setPhase("error");
      setMessage("Could not capture photo, please try again.");
      return null;
    }
  }

  return {
    videoRef: setVideoElement,
    phase,
    message,
    canCapture:
      phase === "ready" && Boolean(videoElement) && hasReadyFrame(videoElement) && hasLiveTracks(stream),
    captureFrame,
    clearMessage: () => setMessage(null),
    retry: () => {
      setMessage(null);
      setRetryToken((current) => current + 1);
    },
  };
}
