"use client";

import { Camera, RefreshCcw, Upload } from "lucide-react";
import { useState } from "react";

import { CameraPermissionState } from "@/components/camera/camera-permission-state";
import { FaceGuideOverlay } from "@/components/camera/face-guide-overlay";
import {
  type CameraPhase,
  useCameraController,
} from "@/components/camera/use-camera-controller";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export type CaptureSource = "live_camera" | "file_upload";

export interface CapturePayload {
  primary: Blob;
  burst: Blob[];
  previewUrl: string;
  source: CaptureSource;
  facingMode: "user" | "environment";
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function CameraCapture({
  title,
  description,
  captureLabel = "Capture",
  burstCount = 1,
  busy = false,
  showGuide = true,
  allowFileUpload = true,
  onCapture,
}: {
  title: string;
  description: string;
  captureLabel?: string;
  burstCount?: number;
  busy?: boolean;
  showGuide?: boolean;
  allowFileUpload?: boolean;
  onCapture: (payload: CapturePayload) => Promise<void> | void;
}) {
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [localBusy, setLocalBusy] = useState(false);
  const { videoRef, phase, message, canCapture, captureFrame, retry, clearMessage } =
    useCameraController({
      facingMode,
    });

  const cameraPhase: CameraPhase = localBusy ? "capturing" : phase;
  const captureDisabled = busy || localBusy || !canCapture;
  const switchDisabled =
    busy ||
    localBusy ||
    phase === "requesting_permission" ||
    phase === "starting";

  const helperText =
    cameraPhase === "capturing"
      ? "Capturing photo..."
      : cameraPhase === "ready"
        ? "Center one face inside the guide, hold still, and capture when the frame looks sharp."
        : cameraPhase === "requesting_permission"
          ? message ?? "Starting camera..."
          : cameraPhase === "starting" || cameraPhase === "idle"
            ? message ?? "Preparing preview..."
            : cameraPhase === "denied"
              ? "Camera permission denied. Enable access in the browser or upload a photo instead."
              : cameraPhase === "no_camera"
                ? "No camera detected. Use photo upload to continue."
                : message ?? "Could not capture photo, please try again.";

  async function captureFrames() {
    clearMessage();
    setLocalBusy(true);
    try {
      const blobs: Blob[] = [];
      for (let index = 0; index < burstCount; index += 1) {
        const blob = await captureFrame();
        if (!blob) {
          return;
        }

        blobs.push(blob);
        if (index < burstCount - 1) {
          await wait(140);
        }
      }

      const previewUrl = URL.createObjectURL(blobs[0]);
      try {
        await onCapture({
          primary: blobs[0],
          burst: blobs.slice(1),
          previewUrl,
          source: "live_camera",
          facingMode,
        });
      } catch (error) {
        URL.revokeObjectURL(previewUrl);
        throw error;
      }
    } finally {
      setLocalBusy(false);
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    clearMessage();

    const previewUrl = URL.createObjectURL(file);
    try {
      await onCapture({
        primary: file,
        burst: [],
        previewUrl,
        source: "file_upload",
        facingMode,
      });
    } catch (error) {
      URL.revokeObjectURL(previewUrl);
      throw error;
    }
    event.target.value = "";
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <Button
          variant="secondary"
          className="shrink-0"
          disabled={switchDisabled}
          onClick={() =>
            setFacingMode((current) => (current === "environment" ? "user" : "environment"))
          }
        >
          <RefreshCcw className="mr-2 h-4 w-4" />
          Switch
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative overflow-hidden rounded-[26px] bg-slate-950">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="h-[60svh] min-h-[320px] w-full object-cover"
          />
          {showGuide ? <FaceGuideOverlay /> : null}
          <CameraPermissionState phase={cameraPhase} message={message} onRetry={retry} />
        </div>

        <div className="rounded-2xl bg-muted px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
          {helperText}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            className="flex-1"
            disabled={captureDisabled}
            onClick={() => void captureFrames()}
          >
            <Camera className="mr-2 h-4 w-4" />
            {busy
              ? "Processing..."
              : localBusy
                ? "Capturing..."
                : phase === "requesting_permission" || phase === "starting"
                  ? "Starting camera..."
                  : captureLabel}
          </Button>
          {allowFileUpload ? (
            <label
              className={`inline-flex min-h-11 items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground ${
                busy || localBusy ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              }`}
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={busy || localBusy}
                onChange={(event) => void handleFileChange(event)}
              />
            </label>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
