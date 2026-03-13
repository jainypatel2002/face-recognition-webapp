"use client";

import { Camera, RefreshCcw, RotateCcw, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { CameraPermissionState } from "@/components/camera/camera-permission-state";
import { FaceGuideOverlay } from "@/components/camera/face-guide-overlay";
import {
  type CameraPhase,
  useCameraController,
} from "@/components/camera/use-camera-controller";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { CaptureMode } from "@/lib/types";

export type ReviewCaptureDraft = {
  primary: Blob;
  burst: Blob[];
  previewUrl: string;
  source: CaptureMode;
  facingMode: "user" | "environment";
};

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function CaptureReviewPanel({
  busyAction,
  allowEnrollmentSave = false,
  canSaveEnrollment = false,
  enrollmentDisabledReason,
  onSubmitScan,
  onSaveEnrollment,
}: {
  busyAction: null | "scan" | "save_enrollment";
  allowEnrollmentSave?: boolean;
  canSaveEnrollment?: boolean;
  enrollmentDisabledReason?: string | null;
  onSubmitScan: (payload: ReviewCaptureDraft) => Promise<void> | void;
  onSaveEnrollment?: (payload: ReviewCaptureDraft) => Promise<void> | void;
}) {
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [draft, setDraft] = useState<ReviewCaptureDraft | null>(null);
  const [localBusy, setLocalBusy] = useState(false);
  const { videoRef, phase, message, canCapture, captureFrame: captureStill, retry, clearMessage } =
    useCameraController({
      facingMode,
    });

  const cameraPhase: CameraPhase = draft ? "frozen" : localBusy ? "capturing" : phase;

  useEffect(
    () => () => {
      if (draft?.previewUrl) {
        URL.revokeObjectURL(draft.previewUrl);
      }
    },
    [draft],
  );

  function replaceDraft(nextDraft: ReviewCaptureDraft | null) {
    setDraft((current) => {
      if (current?.previewUrl) {
        URL.revokeObjectURL(current.previewUrl);
      }
      return nextDraft;
    });
  }

  async function captureDraft() {
    clearMessage();
    setLocalBusy(true);
    try {
      const primary = await captureStill();
      if (!primary) {
        return;
      }

      await wait(140);
      const burstOne = await captureStill();
      if (!burstOne) {
        return;
      }

      await wait(140);
      const burstTwo = await captureStill();
      if (!burstTwo) {
        return;
      }

      const previewUrl = URL.createObjectURL(primary);
      replaceDraft({
        primary,
        burst: [burstOne, burstTwo],
        previewUrl,
        source: "live_camera",
        facingMode,
      });
    } finally {
      setLocalBusy(false);
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    clearMessage();
    const previewUrl = URL.createObjectURL(file);
    replaceDraft({
      primary: file,
      burst: [],
      previewUrl,
      source: "file_upload",
      facingMode,
    });
  }

  function resetDraft() {
    clearMessage();
    replaceDraft(null);
  }

  const busy = busyAction !== null || localBusy;
  const switchDisabled =
    busy || phase === "requesting_permission" || phase === "starting";
  const primaryLabel =
    busyAction === "scan"
      ? "Submitting scan..."
      : busyAction === "save_enrollment"
        ? "Saving enrollment..."
        : localBusy
          ? "Capturing..."
          : phase === "requesting_permission" || phase === "starting"
            ? "Starting camera..."
            : "Capture photo";
  const helperText =
    draft
      ? "Review mode is active. Retake or replace the image if it does not look right."
      : cameraPhase === "ready"
        ? "Use the large capture button or upload a photo to start."
        : cameraPhase === "requesting_permission"
          ? message ?? "Starting camera..."
          : cameraPhase === "starting" || cameraPhase === "idle"
            ? message ?? "Preparing preview..."
            : cameraPhase === "denied"
              ? "Camera permission denied. Enable access in the browser or upload a photo instead."
              : cameraPhase === "no_camera"
                ? "No camera detected. Upload a photo instead."
                : message ?? "If the camera cannot start, upload a photo instead.";

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
            Scan workspace
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-foreground">Capture and review</h2>
          <p className="mt-2 text-sm text-slate-500">
            Capture one face, review it, then choose the next action.
          </p>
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
          {draft ? (
            <img
              src={draft.previewUrl}
              alt="Frozen scan preview"
              className="h-[60svh] min-h-[320px] w-full object-cover"
            />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-[60svh] min-h-[320px] w-full object-cover"
            />
          )}
          {!draft ? <FaceGuideOverlay label="Center one face, then capture" /> : null}
          <CameraPermissionState phase={cameraPhase} message={message} onRetry={retry} />
        </div>

        <div className="rounded-2xl bg-muted px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
          {helperText}
        </div>

        <div className="flex flex-wrap gap-2">
          {draft ? (
            <Badge tone={draft.source === "live_camera" ? "success" : "warning"}>
              {draft.source === "live_camera" ? "Live camera" : "Uploaded image"}
            </Badge>
          ) : (
            <Badge>Preview only</Badge>
          )}
        </div>

        {!draft ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              className="flex-1"
              disabled={busy || !canCapture}
              onClick={() => void captureDraft()}
            >
              <Camera className="mr-2 h-4 w-4" />
              {primaryLabel}
            </Button>
            <label
              className={`inline-flex min-h-11 items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground ${
                busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              }`}
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload image
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={busy}
                onChange={(event) => void handleFileChange(event)}
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Button disabled={busy} onClick={() => void onSubmitScan(draft)}>
                {busyAction === "scan" ? "Submitting scan..." : "Submit scan"}
              </Button>
              {allowEnrollmentSave ? (
                <Button
                  variant="secondary"
                  disabled={busy || !canSaveEnrollment || !onSaveEnrollment}
                  onClick={() => void onSaveEnrollment?.(draft)}
                >
                  {busyAction === "save_enrollment"
                    ? "Saving enrollment..."
                    : "Save enrollment image"}
                </Button>
              ) : null}
              <Button variant="secondary" disabled={busy} onClick={resetDraft}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Retake
              </Button>
              <label
                className={`inline-flex min-h-11 items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground ${
                  busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                }`}
              >
                <Upload className="mr-2 h-4 w-4" />
                Replace with upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={busy}
                  onChange={(event) => void handleFileChange(event)}
                />
              </label>
            </div>
            {allowEnrollmentSave && !canSaveEnrollment && enrollmentDisabledReason ? (
              <p className="text-sm text-slate-500">{enrollmentDisabledReason}</p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
