"use client";

import { Camera, CameraOff, RefreshCcw, RotateCcw, Upload, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { FaceGuideOverlay } from "@/components/camera/face-guide-overlay";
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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "denied" | "error">("loading");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [frozenPreview, setFrozenPreview] = useState<string | null>(null);
  const [localBusy, setLocalBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      setStatus("loading");
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (cancelled) {
          nextStream.getTracks().forEach((track) => track.stop());
          return;
        }

        setStream((current) => {
          current?.getTracks().forEach((track) => track.stop());
          return nextStream;
        });
        setStatus("ready");
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          setStatus("denied");
        } else {
          setStatus("error");
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
    };
  }, [facingMode]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  useEffect(
    () => () => {
      stream?.getTracks().forEach((track) => track.stop());
    },
    [stream],
  );

  async function snapshot() {
    const video = videoRef.current;
    if (!video) {
      throw new Error("Camera is not ready");
    }

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas is not available");
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => {
          if (value) {
            resolve(value);
          } else {
            reject(new Error("Failed to encode image"));
          }
        },
        "image/jpeg",
        0.92,
      ),
    );
    return blob;
  }

  async function captureFrames() {
    setLocalBusy(true);
    try {
      const blobs: Blob[] = [];
      for (let index = 0; index < burstCount; index += 1) {
        blobs.push(await snapshot());
        if (index < burstCount - 1) {
          await wait(140);
        }
      }
      const previewUrl = URL.createObjectURL(blobs[0]);
      setFrozenPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return previewUrl;
      });
      await onCapture({
        primary: blobs[0],
        burst: blobs.slice(1),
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
    if (!file) {
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setFrozenPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return previewUrl;
    });
    await onCapture({
      primary: file,
      burst: [],
      previewUrl,
      source: "file_upload",
      facingMode,
    });
    event.target.value = "";
  }

  function resetPreview() {
    setFrozenPreview((current) => {
      if (current) {
        URL.revokeObjectURL(current);
      }
      return null;
    });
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
          {frozenPreview ? (
            <img
              src={frozenPreview}
              alt="Captured preview"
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
          {!frozenPreview && showGuide ? <FaceGuideOverlay /> : null}
          {status === "loading" ? (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55 text-white">
              <Video className="mr-2 h-4 w-4" />
              Preparing camera…
            </div>
          ) : null}
          {status === "denied" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 px-6 text-center text-white">
              <CameraOff className="h-7 w-7" />
              <p className="max-w-xs text-sm">
                Camera access was denied. You can enable it in browser settings or upload an image instead.
              </p>
            </div>
          ) : null}
          {status === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 px-6 text-center text-white">
              <CameraOff className="h-7 w-7" />
              <p className="max-w-xs text-sm">
                The browser could not initialize the camera stream.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            className="flex-1"
            disabled={busy || localBusy || status !== "ready"}
            onClick={() => void captureFrames()}
          >
            <Camera className="mr-2 h-4 w-4" />
            {busy || localBusy ? "Processing…" : captureLabel}
          </Button>
          <Button variant="secondary" disabled={!frozenPreview} onClick={resetPreview}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Retake
          </Button>
          {allowFileUpload ? (
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
              <Upload className="mr-2 h-4 w-4" />
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => void handleFileChange(event)}
              />
            </label>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

