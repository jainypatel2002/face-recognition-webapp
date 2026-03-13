"use client";

import { CameraOff, RefreshCcw, TriangleAlert, Video } from "lucide-react";

import type { CameraPhase } from "@/components/camera/use-camera-controller";
import { Button } from "@/components/ui/button";

export function CameraPermissionState({
  phase,
  message,
  onRetry,
}: {
  phase: CameraPhase;
  message?: string | null;
  onRetry?: (() => void) | null;
}) {
  if (phase === "ready" || phase === "capturing" || phase === "frozen") {
    return null;
  }

  const content =
    phase === "requesting_permission"
      ? {
          icon: Video,
          title: "Starting camera...",
          description: "Allow camera access when prompted so the live preview can start.",
        }
      : phase === "starting" || phase === "idle"
        ? {
            icon: Video,
            title: "Preparing preview...",
            description: "The live preview will appear as soon as the camera metadata is ready.",
          }
        : phase === "denied"
        ? {
            icon: CameraOff,
            title: "Camera permission denied",
            description:
              "Enable camera access in the browser settings or use the upload fallback if needed.",
          }
        : phase === "no_camera"
          ? {
              icon: CameraOff,
              title: "No camera detected",
              description:
                "Connect a camera to this device or use the upload fallback to continue.",
            }
          : {
              icon: TriangleAlert,
              title: "Camera unavailable",
              description: "The camera could not be started on this device. Retry to try again.",
            };

  const description =
    phase === "denied" || phase === "no_camera" || phase === "error"
      ? message ?? content.description
      : content.description;

  const Icon = content.icon;

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/72 px-6 text-center text-white">
      <Icon className="h-7 w-7" />
      <div className="space-y-1">
        <p className="text-sm font-semibold">{content.title}</p>
        <p className="max-w-xs text-sm text-white/80">{description}</p>
      </div>
      {onRetry && (phase === "denied" || phase === "no_camera" || phase === "error") ? (
        <Button variant="secondary" className="bg-white/10 text-white hover:bg-white/20" onClick={onRetry}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Retry camera
        </Button>
      ) : null}
    </div>
  );
}
