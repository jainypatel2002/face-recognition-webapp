"use client";

import { Images, Trash2 } from "lucide-react";

import { QualityFeedbackPanel } from "@/components/enrollment/quality-feedback-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { PrecheckResponse } from "@/lib/types";

export type EnrollmentDraftCapture = {
  id: string;
  file: Blob;
  previewUrl: string;
  source: "live_camera" | "file_upload";
  precheck: PrecheckResponse | null;
  status: "checking" | "ready" | "rejected";
  error?: string;
};

export function EnrollmentCaptureGallery({
  captures,
  validCount,
  recommendedRange = "Minimum required: 1. Recommended: 3 to 5 photos",
  onRemove,
}: {
  captures: EnrollmentDraftCapture[];
  validCount: number;
  recommendedRange?: string;
  onRemove: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <Images className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold text-foreground">Capture photos</h2>
            <p className="text-sm text-slate-500">
              {recommendedRange}. Good photos collected: {validCount}.
            </p>
            <p className="text-sm text-slate-500">
              Remove any thumbnail you want to retake, then add another photo.
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {captures.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-border/80 p-6 text-sm text-slate-500">
            No photos added yet. Capture or upload a clear face photo to continue.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {captures.map((capture) => (
              <div
                key={capture.id}
                className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
              >
                <img
                  src={capture.previewUrl}
                  alt="Enrollment capture preview"
                  className="h-52 w-full rounded-2xl object-cover"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone={capture.status === "ready" ? "success" : capture.status === "rejected" ? "warning" : "neutral"}>
                    {capture.status === "ready"
                      ? "Ready"
                      : capture.status === "rejected"
                        ? "Needs retake"
                        : "Checking"}
                  </Badge>
                  <Badge>{capture.source === "live_camera" ? "Live capture" : "Upload"}</Badge>
                </div>
                <div className="mt-4">
                  <QualityFeedbackPanel precheck={capture.precheck} error={capture.error} compact />
                </div>
                <div className="mt-4">
                  <Button variant="ghost" onClick={() => onRemove(capture.id)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
