"use client";

import Link from "next/link";
import { startTransition, useEffect, useRef, useState } from "react";
import { CheckCircle2, Images, ShieldAlert } from "lucide-react";

import { CameraCapture, type CapturePayload } from "@/components/camera/camera-capture";
import { PersonForm } from "@/components/people/person-form";
import { QualityFeedbackPanel } from "@/components/enrollment/quality-feedback-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient, ApiError } from "@/lib/api";
import type {
  EnrollmentBatchResponse,
  PersonDetail,
  PersonFormValues,
  PrecheckResponse,
} from "@/lib/types";

type DraftCapture = {
  id: string;
  file: Blob;
  previewUrl: string;
  source: "live_camera" | "file_upload";
  burst: Blob[];
  precheck: PrecheckResponse | null;
  status: "checking" | "ready" | "rejected";
  error?: string;
};

const initialValues: PersonFormValues = {
  full_name: "",
  nickname: "",
  reference_code: "",
  notes: "",
  status: "active",
};

export function EnrollmentWizard() {
  const [values, setValues] = useState<PersonFormValues>(initialValues);
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [captures, setCaptures] = useState<DraftCapture[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<EnrollmentBatchResponse | null>(null);
  const [overrideDuplicate, setOverrideDuplicate] = useState(false);
  const [duplicateHint, setDuplicateHint] = useState<string | null>(null);
  const capturesRef = useRef<DraftCapture[]>([]);

  useEffect(() => {
    capturesRef.current = captures;
  }, [captures]);

  useEffect(() => {
    return () => {
      capturesRef.current.forEach((capture) => URL.revokeObjectURL(capture.previewUrl));
    };
  }, []);

  async function createProfile() {
    setBusy(true);
    setError(null);
    try {
      const created = await apiClient.post<PersonDetail>("/people", {
        full_name: values.full_name,
        nickname: values.nickname || null,
        reference_code: values.reference_code || null,
        notes: values.notes || null,
        status: values.status,
      });
      setPerson(created);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to create profile");
    } finally {
      setBusy(false);
    }
  }

  async function runPrecheck(item: DraftCapture) {
    const formData = new FormData();
    formData.append("image", item.file, `${item.id}.jpg`);
    formData.append("capture_mode", item.source);
    item.burst.forEach((frame, index) => {
      formData.append("liveness_frames", frame, `${item.id}-burst-${index}.jpg`);
    });
    return apiClient.post<PrecheckResponse>("/recognition/precheck", formData);
  }

  async function addCapture(payload: CapturePayload) {
    if (captures.length >= 5) {
      setError("Enrollment is limited to five images per submission.");
      URL.revokeObjectURL(payload.previewUrl);
      return;
    }

    const nextItem: DraftCapture = {
      id: crypto.randomUUID(),
      file: payload.primary,
      previewUrl: payload.previewUrl,
      source: payload.source,
      burst: payload.burst,
      precheck: null,
      status: "checking",
    };

    setCaptures((current) => [nextItem, ...current].slice(0, 5));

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
                  requestError instanceof Error ? requestError.message : "Precheck failed",
              }
            : capture,
        ),
      );
    }
  }

  async function handleFileInput(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 5 - captures.length);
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
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  }

  async function submitEnrollments(forceOverride = false) {
    if (!person) {
      return;
    }
    const validCaptures = captures.filter((capture) => capture.precheck?.valid);
    if (validCaptures.length < 3) {
      setError("Collect at least three valid enrollment captures before saving.");
      return;
    }

    setBusy(true);
    setError(null);
    setDuplicateHint(null);

    try {
      const captureGroup = validCaptures.filter((item) => item.source === "live_camera");
      const uploadGroup = validCaptures.filter((item) => item.source === "file_upload");
      let latest: EnrollmentBatchResponse | null = null;

      if (captureGroup.length > 0) {
        const formData = new FormData();
        captureGroup.forEach((item, index) => {
          formData.append("files", item.file, `capture-${index}.jpg`);
        });
        formData.append("override_duplicate", String(forceOverride || overrideDuplicate));
        latest = await apiClient.post<EnrollmentBatchResponse>(
          `/people/${person.id}/enrollments/capture`,
          formData,
        );
      }

      if (uploadGroup.length > 0) {
        const formData = new FormData();
        uploadGroup.forEach((item, index) => {
          formData.append("files", item.file, `upload-${index}.jpg`);
        });
        formData.append("override_duplicate", String(forceOverride || overrideDuplicate));
        latest = await apiClient.post<EnrollmentBatchResponse>(
          `/people/${person.id}/enrollments/upload`,
          formData,
        );
      }

      if (latest) {
        setSuccess(latest);
        setPerson(latest.person);
      }
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.details) {
        const items = (requestError.details as { items?: Array<{ reason?: string; duplicate_match?: string }> }).items;
        const duplicate = items?.find((item) => item.reason === "duplicate_face_detected");
        if (duplicate) {
          setDuplicateHint(
            duplicate.duplicate_match
              ? `Possible duplicate detected against ${duplicate.duplicate_match}.`
              : "Possible duplicate detected.",
          );
        }
      }
      setError(requestError instanceof Error ? requestError.message : "Enrollment failed");
    } finally {
      setBusy(false);
    }
  }

  const validCount = captures.filter((capture) => capture.precheck?.valid).length;
  const canSubmit = Boolean(person) && validCount >= 3 && !busy;

  if (success) {
    return (
      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-emerald-500/15 p-3 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
                Enrollment complete
              </p>
              <h1 className="mt-1 text-3xl font-semibold text-foreground">
                {success.person.full_name} is now enrolled.
              </h1>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-muted p-4">
              <p className="text-sm text-slate-500">Accepted captures</p>
              <p className="mt-2 text-3xl font-semibold text-foreground">
                {success.accepted_count}
              </p>
            </div>
            <div className="rounded-2xl bg-muted p-4">
              <p className="text-sm text-slate-500">Rejected captures</p>
              <p className="mt-2 text-3xl font-semibold text-foreground">
                {success.rejected_count}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={`/people/${success.person.id}`}>
              <Button>Open person record</Button>
            </Link>
            <Link href="/scan">
              <Button variant="secondary">Go to scan</Button>
            </Link>
            <Button
              variant="ghost"
              onClick={() =>
                startTransition(() => {
                  setSuccess(null);
                  setValues(initialValues);
                  capturesRef.current.forEach((capture) => URL.revokeObjectURL(capture.previewUrl));
                  setCaptures([]);
                  setPerson(null);
                })
              }
            >
              Enroll another person
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <div className="space-y-6">
        {!person ? (
          <PersonForm
            title="1. Create person profile"
            values={values}
            submitLabel="Save profile"
            busy={busy}
            onChange={setValues}
            onSubmit={() => void createProfile()}
          />
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
                    Profile ready
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-foreground">
                    {person.full_name}
                  </h2>
                </div>
                <Badge tone="success">{person.status}</Badge>
              </div>
            </CardHeader>
          </Card>
        )}

        {person ? (
          <>
            <CameraCapture
              title="2. Capture enrollment images"
              description="Collect three to five clear frames. Camera captures run a server-side quality and liveness precheck before you can submit."
              captureLabel="Add enrollment photo"
              onCapture={addCapture}
            />

            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Images className="h-5 w-5 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">
                    Enrollment set
                  </h2>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
                  Upload files
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => void handleFileInput(event)}
                  />
                </label>
                <p className="text-sm text-slate-500">
                  {validCount} valid capture{validCount === 1 ? "" : "s"} ready. Target: 3 to 5.
                </p>
                <div className="grid gap-4 md:grid-cols-2">
                  {captures.map((capture) => (
                    <div
                      key={capture.id}
                      className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
                    >
                      <img
                        src={capture.previewUrl}
                        alt="Enrollment preview"
                        className="h-48 w-full rounded-2xl object-cover"
                      />
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <Badge
                          tone={
                            capture.status === "ready"
                              ? "success"
                              : capture.status === "checking"
                                ? "neutral"
                                : "warning"
                          }
                        >
                          {capture.status === "ready"
                            ? "Accepted"
                            : capture.status === "checking"
                              ? "Checking"
                              : "Needs retry"}
                        </Badge>
                        <Button variant="ghost" onClick={() => removeCapture(capture.id)}>
                          Remove
                        </Button>
                      </div>
                      {capture.precheck ? (
                        <div className="mt-3">
                          <QualityFeedbackPanel
                            title="Server precheck"
                            precheck={capture.precheck}
                          />
                        </div>
                      ) : null}
                      {capture.error ? (
                        <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">
                          {capture.error}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>

      <div className="space-y-6">
        <Card className="sticky top-6">
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">3. Submit enrollment</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl bg-muted p-4 text-sm text-slate-600 dark:text-slate-300">
              Only captures that pass the backend quality checks are sent into enrollment storage and embedding extraction.
            </div>
            {duplicateHint ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Duplicate warning</p>
                    <p className="mt-1">{duplicateHint}</p>
                  </div>
                </div>
              </div>
            ) : null}
            <label className="flex items-center gap-3 rounded-2xl border border-border/80 px-4 py-3 text-sm">
              <input
                type="checkbox"
                checked={overrideDuplicate}
                onChange={(event) => setOverrideDuplicate(event.target.checked)}
              />
              Allow duplicate override if a likely duplicate is detected
            </label>
            {error ? (
              <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
                {error}
              </p>
            ) : null}
            <Button
              className="w-full"
              disabled={!canSubmit}
              onClick={() => void submitEnrollments()}
            >
              {busy ? "Submitting…" : "Save enrollment set"}
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              disabled={!duplicateHint || busy}
              onClick={() => void submitEnrollments(true)}
            >
              Retry with override
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
