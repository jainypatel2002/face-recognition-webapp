"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { CameraCapture, type CapturePayload } from "@/components/camera/camera-capture";
import {
  EnrollmentCaptureGallery,
  type EnrollmentDraftCapture,
} from "@/components/enrollment/enrollment-capture-gallery";
import { PersonForm } from "@/components/people/person-form";
import { SaveSuccessPanel } from "@/components/save-success-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient, ApiError } from "@/lib/api";
import type {
  EnrollmentBatchResponse,
  PersonFormValues,
  PrecheckResponse,
} from "@/lib/types";

const initialValues: PersonFormValues = {
  full_name: "",
  nickname: "",
  custom_id: "",
  notes: "",
  status: "active",
};

const minimumRequiredCaptures = 1;
const minimumRecommendedCaptures = 3;
const maximumCaptures = 5;

export function EnrollmentWizard() {
  const [values, setValues] = useState<PersonFormValues>(initialValues);
  const [captures, setCaptures] = useState<EnrollmentDraftCapture[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<EnrollmentBatchResponse | null>(null);
  const [overrideDuplicate, setOverrideDuplicate] = useState(false);
  const [duplicateHint, setDuplicateHint] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof PersonFormValues | "captures", string>>
  >({});
  const capturesRef = useRef<EnrollmentDraftCapture[]>([]);

  useEffect(() => {
    capturesRef.current = captures;
  }, [captures]);

  useEffect(() => {
    return () => {
      capturesRef.current.forEach((capture) => URL.revokeObjectURL(capture.previewUrl));
    };
  }, []);

  const validCount = useMemo(
    () => captures.filter((capture) => capture.precheck?.valid).length,
    [captures],
  );
  const canSubmit = !busy && validCount >= minimumRequiredCaptures && values.full_name.trim().length >= 2;
  const saveLabel =
    busy
      ? "Saving enrollment..."
      : validCount === 1
        ? "Save with 1 photo"
        : validCount > 1
          ? `Save with ${validCount} photos`
          : "Save enrollment";

  async function runPrecheck(item: EnrollmentDraftCapture) {
    const formData = new FormData();
    formData.append("image", item.file, `${item.id}.jpg`);
    formData.append("capture_mode", item.source);
    return apiClient.post<PrecheckResponse>("/recognition/precheck", formData);
  }

  async function addCapture(payload: CapturePayload) {
    if (captures.length >= maximumCaptures) {
      setError("You can save up to 5 photos in one enrollment.");
      URL.revokeObjectURL(payload.previewUrl);
      return;
    }

    setError(null);
    setFieldErrors((current) => ({ ...current, captures: undefined }));

    const nextItem: EnrollmentDraftCapture = {
      id: crypto.randomUUID(),
      file: payload.primary,
      previewUrl: payload.previewUrl,
      source: payload.source,
      precheck: null,
      status: "checking",
    };

    setCaptures((current) => [nextItem, ...current].slice(0, maximumCaptures));

    try {
      const precheck = await runPrecheck(nextItem);
      setCaptures((current) =>
        current.map((capture) =>
          capture.id === nextItem.id
            ? {
                ...capture,
                precheck,
                status: precheck.valid ? "ready" : "rejected",
                error: precheck.reason ?? undefined,
              }
            : capture,
        ),
      );
    } catch (requestError) {
      setCaptures((current) =>
        current.map((capture) =>
          capture.id === nextItem.id
            ? {
                ...capture,
                status: "rejected",
                error:
                  requestError instanceof Error ? requestError.message : "Precheck failed.",
              }
            : capture,
        ),
      );
    }
  }

  async function handleFileInput(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, maximumCaptures - captures.length);
    event.target.value = "";
    for (const file of files) {
      const previewUrl = URL.createObjectURL(file);
      await addCapture({
        primary: file,
        burst: [],
        previewUrl,
        source: "file_upload",
        facingMode: "environment",
      });
    }
  }

  function removeCapture(id: string) {
    setCaptures((current) => {
      const target = current.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  }

  function validateBeforeSubmit() {
    const nextErrors: Partial<Record<keyof PersonFormValues | "captures", string>> = {};

    if (values.full_name.trim().length < 2) {
      nextErrors.full_name = "Please enter a full name.";
    }

    if (validCount < minimumRequiredCaptures) {
      nextErrors.captures = "At least one photo is required.";
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function submitEnrollments(forceOverride = false) {
    if (!validateBeforeSubmit()) {
      return;
    }

    setBusy(true);
    setError(null);
    setDuplicateHint(null);

    try {
      const formData = new FormData();
      formData.append("full_name", values.full_name);
      formData.append("nickname", values.nickname);
      formData.append("custom_id", values.custom_id);
      formData.append("notes", values.notes);
      formData.append("status", values.status);
      formData.append("override_duplicate", String(forceOverride || overrideDuplicate));

      captures
        .filter((capture) => capture.precheck?.valid && capture.source === "live_camera")
        .forEach((capture, index) => {
          formData.append("capture_files", capture.file, `capture-${index}.jpg`);
        });
      captures
        .filter((capture) => capture.precheck?.valid && capture.source === "file_upload")
        .forEach((capture, index) => {
          formData.append("upload_files", capture.file, `upload-${index}.jpg`);
        });

      const response = await apiClient.post<EnrollmentBatchResponse>("/enrollments", formData);
      setSuccess(response);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details) {
        const items = (requestError.details as { items?: Array<{ reason?: string; duplicate_match?: string }> }).items;
        const duplicate = items?.find((item) =>
          item.reason?.toLowerCase().includes("already appears to belong"),
        );
        if (duplicate) {
          setDuplicateHint(
            duplicate.duplicate_match
              ? `Possible duplicate detected against ${duplicate.duplicate_match}.`
              : "Possible duplicate detected.",
          );
        }
      }

      setError(requestError instanceof Error ? requestError.message : "Enrollment failed.");
    } finally {
      setBusy(false);
    }
  }

  function resetEnrollment() {
    setSuccess(null);
    setValues(initialValues);
    capturesRef.current.forEach((capture) => URL.revokeObjectURL(capture.previewUrl));
    setCaptures([]);
    setError(null);
    setDuplicateHint(null);
    setFieldErrors({});
    setOverrideDuplicate(false);
  }

  if (success) {
    return (
      <SaveSuccessPanel
        eyebrow="Enrollment complete"
        title={`${success.person.full_name} is now enrolled`}
        message={success.message}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-sm text-slate-500">Accepted photos</p>
            <p className="mt-2 text-3xl font-semibold text-foreground">{success.accepted_count}</p>
          </div>
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-sm text-slate-500">Rejected photos</p>
            <p className="mt-2 text-3xl font-semibold text-foreground">{success.rejected_count}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={`/people/${success.person.id}`}>
            <Button>View person</Button>
          </Link>
          <Link href="/scan">
            <Button variant="secondary">Go to scan</Button>
          </Link>
          <Button variant="secondary" onClick={resetEnrollment}>
            Enroll another person
          </Button>
        </div>
      </SaveSuccessPanel>
    );
  }

  return (
    <div className="space-y-6">
      <PersonForm
        title="1. Person details"
        description="Create the person profile with only the essential details."
        values={values}
        submitLabel="Save enrollment"
        busy={busy}
        showSubmit={false}
        validationErrors={{
          full_name: fieldErrors.full_name,
          custom_id: fieldErrors.custom_id,
        }}
        onChange={setValues}
        onSubmit={() => undefined}
      />

      <CameraCapture
        title="2. Capture photos"
        description="Capture at least 1 clear face photo. 3 to 5 photos are recommended for better accuracy."
        captureLabel="Add photo"
        onCapture={addCapture}
      />

      <Card>
        <CardContent className="p-6">
          <div className="space-y-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
              Upload photos
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(event) => void handleFileInput(event)}
              />
            </label>
            <p className="text-sm text-slate-500">1 photo required, 3 to 5 recommended.</p>
          </div>
        </CardContent>
      </Card>

      <EnrollmentCaptureGallery
        captures={captures}
        validCount={validCount}
        recommendedRange="Minimum required: 1. Recommended: 3 to 5 photos"
        onRemove={removeCapture}
      />

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">3. Save enrollment</h2>
          <p className="text-sm text-slate-500">
            Minimum required: 1. Recommended: 3 to 5 for better accuracy.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {fieldErrors.captures ? (
            <p className="text-sm text-rose-600">{fieldErrors.captures}</p>
          ) : null}
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          {duplicateHint ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p>{duplicateHint}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setOverrideDuplicate(true);
                    void submitEnrollments(true);
                  }}
                >
                  Save anyway
                </Button>
              </div>
            </div>
          ) : null}
          <Button
            className="w-full sm:w-auto"
            disabled={!canSubmit}
            onClick={() => void submitEnrollments()}
          >
            {saveLabel}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
