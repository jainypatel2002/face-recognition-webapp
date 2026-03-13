"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/layout/auth-provider";
import { SaveSuccessPanel } from "@/components/save-success-panel";
import { AddPersonFromScanSheet } from "@/components/scan/add-person-from-scan-sheet";
import { ScanCapturePanel } from "@/components/scan/scan-capture-panel";
import { ScanResultCard } from "@/components/scan/scan-result-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient, ApiError } from "@/lib/api";
import { buildPersonSaveError, type PersonSaveUiError } from "@/lib/person-save-errors";
import type {
  EnrollmentBatchResponse,
  PersonFormValues,
  RecognitionServiceHealthResponse,
  RecognitionScanResponse,
  ScanLogItem,
} from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type BusyAction = null | "scan" | "save_enrollment";

type SubmittedCapture = {
  blob: Blob;
  previewUrl: string;
  source: "live_camera" | "file_upload";
};

const emptyPersonSaveUiError: PersonSaveUiError = {
  message: "",
  fieldErrors: {},
  debugDetails: null,
  requestId: null,
  duplicateMatch: null,
  duplicatePersonId: null,
  canForceDuplicate: false,
};

function buildClientError(error: unknown) {
  if (error instanceof ApiError) {
    const requestIdSuffix = error.requestId ? ` Request ID: ${error.requestId}.` : "";
    return {
      message: `${error.message}${requestIdSuffix}`,
      details:
        process.env.NODE_ENV !== "production" && error.details
          ? JSON.stringify(error.details, null, 2)
          : null,
    };
  }

  return {
    message: error instanceof Error ? error.message : "Request failed",
    details: null,
  };
}

export default function ScanPage() {
  const { user } = useAuth();
  const [result, setResult] = useState<RecognitionScanResponse | null>(null);
  const [addedPersonResult, setAddedPersonResult] = useState<EnrollmentBatchResponse | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [serviceHealth, setServiceHealth] = useState<RecognitionServiceHealthResponse | null>(null);
  const [serviceHealthChecked, setServiceHealthChecked] = useState(false);
  const [serviceHealthDebugDetails, setServiceHealthDebugDetails] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<ScanLogItem[]>([]);
  const [submittedCapture, setSubmittedCapture] = useState<SubmittedCapture | null>(null);
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [addPersonBusy, setAddPersonBusy] = useState(false);
  const [addPersonFeedback, setAddPersonFeedback] = useState<PersonSaveUiError>(emptyPersonSaveUiError);
  const [error, setError] = useState<string | null>(null);
  const [debugDetails, setDebugDetails] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (submittedCapture?.previewUrl) {
        URL.revokeObjectURL(submittedCapture.previewUrl);
      }
    };
  }, [submittedCapture]);

  async function loadRecentScans() {
    const response = await apiClient.get<{ items: ScanLogItem[] }>("/logs/scans?limit=5");
    setRecentScans(response.items);
  }

  async function loadRecognitionHealth() {
    try {
      const response = await apiClient.get<RecognitionServiceHealthResponse>("/recognition/health");
      setServiceHealth(response);
      setServiceHealthDebugDetails(null);
    } catch (requestError) {
      const next = buildClientError(requestError);
      setServiceHealth(null);
      setServiceHealthDebugDetails(next.details);
    } finally {
      setServiceHealthChecked(true);
    }
  }

  useEffect(() => {
    void loadRecognitionHealth();
    void loadRecentScans().catch(() => setRecentScans([]));
  }, []);

  function resetScanResult() {
    if (submittedCapture?.previewUrl) {
      URL.revokeObjectURL(submittedCapture.previewUrl);
    }
    setSubmittedCapture(null);
    setResult(null);
    setAddedPersonResult(null);
    setShowAddPerson(false);
    setAddPersonFeedback(emptyPersonSaveUiError);
    setError(null);
    setDebugDetails(null);
  }

  async function submitScan(payload: {
    primary: Blob;
    burst: Blob[];
    source: "live_camera" | "file_upload";
  }) {
    setBusyAction("scan");
    setError(null);
    setDebugDetails(null);
    setShowAddPerson(false);
    setAddedPersonResult(null);

    if (submittedCapture?.previewUrl) {
      URL.revokeObjectURL(submittedCapture.previewUrl);
    }
    setSubmittedCapture({
      blob: payload.primary,
      previewUrl: URL.createObjectURL(payload.primary),
      source: payload.source,
    });

    const formData = new FormData();
    formData.append("image", payload.primary, "scan.jpg");
    formData.append("capture_mode", payload.source);
    payload.burst.forEach((frame, index) => {
      formData.append("liveness_frames", frame, `burst-${index}.jpg`);
    });

    try {
      const response = await apiClient.post<RecognitionScanResponse>("/recognition/scan", formData);
      setResult(response);
      await loadRecognitionHealth();
      await loadRecentScans();
    } catch (requestError) {
      const next = buildClientError(requestError);
      setError(next.message);
      setDebugDetails(next.details);
      await loadRecognitionHealth();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddPerson(
    values: PersonFormValues,
    options?: { forceDuplicate?: boolean },
  ) {
    if (!submittedCapture || !result) {
      setAddPersonFeedback({
        ...emptyPersonSaveUiError,
        message: "The scanned photo is no longer available. Please scan again.",
      });
      return;
    }

    setAddPersonBusy(true);
    setAddPersonFeedback(emptyPersonSaveUiError);

    const formData = new FormData();
    formData.append("image", submittedCapture.blob, "no-match.jpg");
    formData.append("capture_mode", submittedCapture.source);
    formData.append("scan_log_id", result.scan_log_id);
    formData.append("full_name", values.full_name);
    formData.append("nickname", values.nickname);
    formData.append("custom_id", values.custom_id);
    formData.append("notes", values.notes);
    formData.append("status", values.status);
    formData.append("override_duplicate", String(options?.forceDuplicate ?? false));

    try {
      const response = await apiClient.post<EnrollmentBatchResponse>(
        "/recognition/save-no-match-as-person",
        formData,
      );
      setAddedPersonResult(response);
      setShowAddPerson(false);
      setAddPersonFeedback(emptyPersonSaveUiError);
      await loadRecentScans();
    } catch (requestError) {
      setAddPersonFeedback(buildPersonSaveError(requestError));
    } finally {
      setAddPersonBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          Scan
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">Quick face scan</h1>
        <p className="mt-3 max-w-3xl text-base text-slate-600 dark:text-slate-300">
          Capture or upload one face, run recognition, then either review the match or add the person if no match is found.
        </p>
      </div>

      <ScanCapturePanel
        busyAction={busyAction}
        onSubmitScan={(payload) =>
          submitScan({
            primary: payload.primary,
            burst: payload.burst,
            source: payload.source,
          })
        }
      />

      {serviceHealthChecked && (!serviceHealth?.recognition_ready || serviceHealthDebugDetails) ? (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">Recognition backend status</h2>
            <p className="text-sm text-slate-500">
              Expected local backend: <code>http://127.0.0.1:8000</code>
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-amber-700 dark:text-amber-200">
              {serviceHealth?.startup_error_message ??
                "Recognition service is unavailable. Start the backend on http://127.0.0.1:8000, then retry."}
            </p>
            <div>
              <Button variant="secondary" onClick={() => void loadRecognitionHealth()}>
                Recheck backend
              </Button>
            </div>
            {serviceHealthDebugDetails ? (
              <pre className="overflow-auto rounded-2xl bg-slate-950/90 p-4 text-xs text-white">
                {serviceHealthDebugDetails}
              </pre>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <CardContent className="space-y-3 p-4 text-sm text-rose-700 dark:text-rose-200">
            <p>{error}</p>
            {debugDetails ? (
              <pre className="overflow-auto rounded-2xl bg-slate-950/90 p-4 text-xs text-white">
                {debugDetails}
              </pre>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <ScanResultCard
          result={result}
          onAddPerson={
            result.result_type === "no_match" && user?.role === "admin"
              ? () => {
                setAddPersonFeedback(emptyPersonSaveUiError);
                setShowAddPerson(true);
              }
              : undefined
          }
          onTryAgain={() => resetScanResult()}
        />
      ) : null}

      {result?.result_type === "no_match" && user?.role !== "admin" ? (
        <Card>
          <CardContent className="p-4 text-sm text-slate-500">
            No match found. An admin can add this person from the scan flow.
          </CardContent>
        </Card>
      ) : null}

      {showAddPerson && submittedCapture ? (
        <AddPersonFromScanSheet
          open={showAddPerson}
          previewUrl={submittedCapture.previewUrl}
          busy={addPersonBusy}
          errorMessage={addPersonFeedback.message || null}
          errorRequestId={addPersonFeedback.requestId}
          errorDetails={addPersonFeedback.debugDetails}
          validationErrors={addPersonFeedback.fieldErrors}
          duplicateMatch={addPersonFeedback.duplicateMatch}
          duplicatePersonId={addPersonFeedback.duplicatePersonId}
          canForceDuplicate={addPersonFeedback.canForceDuplicate}
          onClose={() => {
            setAddPersonFeedback(emptyPersonSaveUiError);
            setShowAddPerson(false);
          }}
          onSubmit={handleAddPerson}
        />
      ) : null}

      {addedPersonResult ? (
        <SaveSuccessPanel
          eyebrow="Person added"
          title={`${addedPersonResult.person.full_name} was added successfully`}
          message={addedPersonResult.message}
        >
          <div className="flex flex-wrap gap-3">
            <Link href={`/people/${addedPersonResult.person.id}`}>
              <Button>View person</Button>
            </Link>
            <Link href="/people">
              <Button variant="secondary">Go to People</Button>
            </Link>
            <Button variant="secondary" onClick={resetScanResult}>
              Scan again
            </Button>
          </div>
        </SaveSuccessPanel>
      ) : null}

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Recent recognition history</h2>
          <p className="text-sm text-slate-500">
            Review the latest scan outcomes and confirm the scan log flow is working.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4">
          {recentScans.map((scan) => (
            <div
              key={scan.id}
              className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {scan.matched_person_name ?? "No matched person"}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">{formatDateTime(scan.created_at)}</p>
                </div>
                <p className="text-sm text-slate-500">
                  {scan.capture_mode === "live_camera" ? "Live camera" : "Uploaded image"} •{" "}
                  {scan.capture_saved ? "capture stored" : "log only"}
                </p>
              </div>
            </div>
          ))}
          {recentScans.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-border/80 p-6 text-sm text-slate-500">
              No recent scan attempts yet.
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
