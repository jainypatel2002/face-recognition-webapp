"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Archive, ExternalLink, Trash2, Upload } from "lucide-react";

import { CameraCapture } from "@/components/camera/camera-capture";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAuth } from "@/components/layout/auth-provider";
import { PersonForm } from "@/components/people/person-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient } from "@/lib/api";
import type { EnrollmentBatchResponse, PersonDetail, PersonFormValues, PersonImage } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type Notice = {
  tone: "success" | "error";
  message: string;
};

export default function PersonDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [images, setImages] = useState<PersonImage[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function load() {
    const [personResult, imagesResult] = await Promise.all([
      apiClient.get<PersonDetail>(`/people/${params.id}`),
      apiClient.get<{ items: PersonImage[] }>(`/people/${params.id}/images`),
    ]);
    setPerson(personResult);
    setImages(imagesResult.items);
  }

  useEffect(() => {
    void load().catch((requestError) =>
      setError(requestError instanceof Error ? requestError.message : "Failed to load person"),
    );
  }, [params.id]);

  const formValues = useMemo<PersonFormValues>(
    () => ({
      full_name: person?.full_name ?? "",
      nickname: person?.nickname ?? "",
      custom_id: person?.custom_id ?? person?.reference_code ?? "",
      notes: person?.notes ?? "",
      status: person?.status ?? "active",
    }),
    [person],
  );

  async function savePerson(next: PersonFormValues) {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await apiClient.patch<PersonDetail>(`/people/${params.id}`, {
        full_name: next.full_name,
        nickname: next.nickname || null,
        custom_id: next.custom_id || null,
        notes: next.notes || null,
        status: next.status,
      });
      setPerson(updated);
      setNotice({
        tone: "success",
        message: "Person profile updated successfully.",
      });
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : "Failed to update person";
      setError(message);
      setNotice({
        tone: "error",
        message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function uploadAdditional(files: Blob[], path: "capture" | "upload") {
    if (!person || files.length === 0) return;
    setBusy(true);
    setNotice(null);
    const formData = new FormData();
    files.forEach((file, index) => formData.append("files", file, `extra-${index}.jpg`));
    formData.append("override_duplicate", "false");

    try {
      const response = await apiClient.post<EnrollmentBatchResponse>(
        `/people/${person.id}/enrollments/${path}`,
        formData,
      );
      setPerson(response.person);
      await load();
      setNotice({
        tone: "success",
        message: response.message,
      });
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : "Failed to add enrollment image";
      setNotice({
        tone: "error",
        message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function archivePerson() {
    if (!person) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiClient.patch(`/people/${person.id}`, { status: "archived" });
      await load();
      setNotice({
        tone: "success",
        message: "Person archived successfully.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function hardDeletePerson() {
    await apiClient.delete(`/people/${params.id}?hard_delete=true`);
    router.replace("/people");
  }

  async function deleteEnrollment(imageId: string) {
    setBusy(true);
    setNotice(null);
    try {
      await apiClient.delete(`/enrollments/${imageId}`);
      await load();
      setNotice({
        tone: "success",
        message: "Enrollment image deleted successfully.",
      });
    } catch (requestError) {
      setNotice({
        tone: "error",
        message:
          requestError instanceof Error ? requestError.message : "Failed to delete enrollment",
      });
    } finally {
      setBusy(false);
    }
  }

  if (!person) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500">
          {error ?? "Loading person record…"}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={confirmDelete}
        title="Delete person record"
        description="This permanently removes the person profile, enrollment images, and stored embeddings."
        confirmLabel="Delete permanently"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void hardDeletePerson()}
        danger
      />

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
              Person detail
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-foreground">{person.full_name}</h1>
            <p className="mt-2 text-sm text-slate-500">
              Created {formatDateTime(person.created_at)}
            </p>
          </div>
          <Badge
            tone={
              person.status === "active"
                ? "success"
                : person.status === "inactive"
                  ? "warning"
                  : "neutral"
            }
          >
            {person.status}
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-sm text-slate-500">Saved enrollment images</p>
            <p className="mt-2 text-3xl font-semibold text-foreground">{images.length}</p>
          </div>
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-sm text-slate-500">Embeddings available</p>
            <p className="mt-2 text-3xl font-semibold text-foreground">
              {images.filter((image) => image.has_embedding).length}
            </p>
          </div>
          <div className="rounded-2xl bg-muted p-4">
            <p className="text-sm text-slate-500">Most recent save</p>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {images[0] ? formatDateTime(images[0].created_at) : "No images yet"}
            </p>
          </div>
        </CardContent>
        {user?.role === "admin" ? (
          <CardContent className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => void archivePerson()}>
              <Archive className="mr-2 h-4 w-4" />
              Archive
            </Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </Button>
            <Link href="/logs">
              <Button variant="secondary">View logs</Button>
            </Link>
          </CardContent>
        ) : null}
      </Card>

      {notice ? (
        <Card>
          <CardContent
            className={`p-4 text-sm ${
              notice.tone === "success"
                ? "text-emerald-700 dark:text-emerald-200"
                : "text-rose-700 dark:text-rose-200"
            }`}
          >
            {notice.message}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <PersonForm
          title="Profile"
          values={formValues}
          submitLabel="Save changes"
          busy={busy}
          readOnly={user?.role !== "admin"}
          onChange={(next) =>
            setPerson({
              ...person,
              ...next,
              nickname: next.nickname || null,
              custom_id: next.custom_id || null,
              reference_code: next.custom_id || null,
              notes: next.notes || null,
            })
          }
          onSubmit={() => void savePerson(formValues)}
        />

        {user?.role === "admin" ? (
          <div className="space-y-6">
            <CameraCapture
              title="Add live enrollment image"
              description="This captures one live frame and immediately saves it as an enrollment image for this person."
              captureLabel="Capture and save"
              burstCount={1}
              busy={busy}
              allowFileUpload={false}
              onCapture={async (payload) => {
                try {
                  await uploadAdditional([payload.primary], "capture");
                } finally {
                  URL.revokeObjectURL(payload.previewUrl);
                }
              }}
            />
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-foreground">Upload enrollment image</h2>
                <p className="text-sm text-slate-500">
                  Uploaded images are saved as person enrollment images after validation and embedding extraction.
                </p>
              </CardHeader>
              <CardContent>
                <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
                  <Upload className="mr-2 h-4 w-4" />
                  Select file
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      event.target.value = "";
                      void uploadAdditional(files, "upload");
                    }}
                  />
                </label>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-foreground">Enrollment access</h2>
            </CardHeader>
            <CardContent className="text-sm text-slate-500">
              Operators can review saved enrollment images but cannot add or remove biometric templates.
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Saved enrollment images</h2>
          <p className="text-sm text-slate-500">
            Review every enrollment image, when it was saved, how it was added, and whether an embedding exists.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {images.map((image) => (
            <div
              key={image.id}
              className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
            >
              {image.preview_url ? (
                <img
                  src={image.preview_url}
                  alt="Enrollment preview"
                  className="h-52 w-full rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-52 items-center justify-center rounded-2xl bg-muted text-sm text-slate-500">
                  Preview unavailable
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone={image.has_embedding ? "success" : "warning"}>
                  {image.has_embedding ? "Embedding ready" : "Embedding missing"}
                </Badge>
                <Badge>{image.source_type === "capture" ? "Live capture" : "Manual upload"}</Badge>
                {image.is_primary ? <Badge tone="success">Primary</Badge> : null}
              </div>
              <div className="mt-4 space-y-2 text-sm text-slate-500">
                <p>Saved {formatDateTime(image.created_at)}</p>
                <p>Quality {image.quality_score?.toFixed(3) ?? "n/a"}</p>
                <p>Embeddings {image.embedding_count}</p>
                <p className="break-all">Path {image.storage_path}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                {image.preview_url ? (
                  <a href={image.preview_url} target="_blank" rel="noreferrer">
                    <Button variant="secondary">
                      <ExternalLink className="mr-2 h-4 w-4" />
                      Open image
                    </Button>
                  </a>
                ) : null}
                <Button
                  variant="ghost"
                  className="border border-border"
                  disabled={user?.role !== "admin" || busy}
                  onClick={() => void deleteEnrollment(image.id)}
                >
                  Delete enrollment
                </Button>
              </div>
            </div>
          ))}
          {images.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-border/80 p-6 text-sm text-slate-500">
              No enrollment images have been saved for this person yet.
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
