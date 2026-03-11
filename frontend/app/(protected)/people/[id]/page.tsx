"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Archive, Camera, Trash2, Upload } from "lucide-react";

import { CameraCapture } from "@/components/camera/camera-capture";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PersonForm } from "@/components/people/person-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient } from "@/lib/api";
import type { PersonDetail, PersonFormValues } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type EnrollmentItem = {
  image_id: string;
  storage_path: string;
  quality_score: number;
  embedding_count: number;
  created_at: string;
};

export default function PersonDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [personResult, enrollmentResult] = await Promise.all([
      apiClient.get<PersonDetail>(`/people/${params.id}`),
      apiClient.get<{ items: EnrollmentItem[] }>(`/people/${params.id}/enrollments`),
    ]);
    setPerson(personResult);
    setEnrollments(enrollmentResult.items);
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
      reference_code: person?.reference_code ?? "",
      notes: person?.notes ?? "",
      status: person?.status ?? "active",
    }),
    [person],
  );

  async function savePerson(next: PersonFormValues) {
    setBusy(true);
    try {
      const updated = await apiClient.patch<PersonDetail>(`/people/${params.id}`, {
        full_name: next.full_name,
        nickname: next.nickname || null,
        reference_code: next.reference_code || null,
        notes: next.notes || null,
        status: next.status,
      });
      setPerson(updated);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to update person");
    } finally {
      setBusy(false);
    }
  }

  async function uploadAdditional(files: Blob[], path: string) {
    if (!person) return;
    const formData = new FormData();
    files.forEach((file, index) => formData.append("files", file, `extra-${index}.jpg`));
    formData.append("override_duplicate", "false");
    await apiClient.post(`/people/${person.id}/enrollments/${path}`, formData);
    await load();
  }

  async function archivePerson() {
    if (!person) return;
    await apiClient.patch(`/people/${person.id}`, { status: "archived" });
    await load();
  }

  async function hardDeletePerson() {
    await apiClient.delete(`/people/${params.id}?hard_delete=true`);
    router.replace("/people");
  }

  async function deleteEnrollment(imageId: string) {
    await apiClient.delete(`/enrollments/${imageId}`);
    await load();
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
          <Badge tone={person.status === "active" ? "success" : person.status === "inactive" ? "warning" : "neutral"}>
            {person.status}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void archivePerson()}>
            <Archive className="mr-2 h-4 w-4" />
            Archive
          </Button>
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <PersonForm
          title="Profile"
          values={formValues}
          submitLabel="Save changes"
          busy={busy}
          onChange={(next) => setPerson({ ...person, ...next, nickname: next.nickname || null, reference_code: next.reference_code || null, notes: next.notes || null })}
          onSubmit={() => void savePerson(formValues)}
        />

        <div className="space-y-6">
          <CameraCapture
            title="Add live enrollment"
            description="Capture an additional face image from the device camera."
            captureLabel="Capture add-on"
            burstCount={1}
            onCapture={async (payload) => {
              await uploadAdditional([payload.primary], "capture");
            }}
          />
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-foreground">Upload additional images</h2>
            </CardHeader>
            <CardContent>
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
                <Upload className="mr-2 h-4 w-4" />
                Select files
                <input
                  type="file"
                  accept="image/*"
                  multiple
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
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Enrollment history</h2>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {enrollments.map((enrollment) => (
            <div
              key={enrollment.image_id}
              className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
            >
              <p className="text-sm font-semibold text-foreground">
                Quality {enrollment.quality_score.toFixed(3)}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Embeddings {enrollment.embedding_count}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {formatDateTime(enrollment.created_at)}
              </p>
              <Button
                variant="ghost"
                className="mt-4 border border-border"
                onClick={() => void deleteEnrollment(enrollment.image_id)}
              >
                Delete enrollment
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

