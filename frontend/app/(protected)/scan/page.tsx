"use client";

import { useEffect, useState } from "react";

import { CameraCapture } from "@/components/camera/camera-capture";
import { ScanResultCard } from "@/components/scan/scan-result-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient } from "@/lib/api";
import type { RecognitionPublicSettings, RecognitionScanResponse } from "@/lib/types";

export default function ScanPage() {
  const [result, setResult] = useState<RecognitionScanResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);
  const [settings, setSettings] = useState<RecognitionPublicSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .get<RecognitionPublicSettings>("/recognition/settings")
      .then(setSettings)
      .catch(() => setSettings(null));
  }, []);

  async function handleCapture(payload: {
    primary: Blob;
    burst: Blob[];
    source: "live_camera" | "file_upload";
  }) {
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.append("image", payload.primary, "scan.jpg");
    formData.append("capture_mode", payload.source);
    payload.burst.forEach((frame, index) => {
      formData.append("liveness_frames", frame, `burst-${index}.jpg`);
    });
    try {
      const response = await apiClient.post<RecognitionScanResponse>("/recognition/scan", formData);
      setResult(response);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Scan failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          Recognition scan
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">Live face scan</h1>
        <p className="mt-3 max-w-3xl text-base text-slate-600 dark:text-slate-300">
          Capture a live frame, send it to the backend, and wait for a thresholded result. Positive matches are blocked if liveness falls below the configured minimum.
        </p>
      </div>

      <CameraCapture
        key={cameraKey}
        title="Camera scan"
        description="Use the device camera for a live capture. The scan request also sends a short frame burst for baseline liveness checks."
        captureLabel="Tap to scan"
        burstCount={3}
        busy={busy}
        onCapture={(payload) =>
          handleCapture({
            primary: payload.primary,
            burst: payload.burst,
            source: payload.source,
          })
        }
      />

      {settings ? (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">Scan rules</h2>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-muted p-4 text-sm">
              Live capture required: <strong>{settings.require_live_capture ? "yes" : "no"}</strong>
            </div>
            <div className="rounded-2xl bg-muted p-4 text-sm">
              Minimum face size: <strong>{settings.min_face_size}px</strong>
            </div>
            <div className="rounded-2xl bg-muted p-4 text-sm">
              Challenge mode: <strong>{settings.challenge_mode}</strong>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-rose-700 dark:text-rose-200">
            {error}
          </CardContent>
        </Card>
      ) : null}

      <ScanResultCard result={result} />

      {result ? (
        <div className="flex justify-end">
          <Button
            variant="secondary"
            onClick={() => {
              setResult(null);
              setCameraKey((current) => current + 1);
            }}
          >
            Retry scan
          </Button>
        </div>
      ) : null}
    </div>
  );
}
