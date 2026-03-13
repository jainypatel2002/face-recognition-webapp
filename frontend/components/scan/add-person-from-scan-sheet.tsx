"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { PersonForm } from "@/components/people/person-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { PersonFormValues } from "@/lib/types";

const initialValues: PersonFormValues = {
  full_name: "",
  nickname: "",
  custom_id: "",
  notes: "",
  status: "active",
};

export function AddPersonFromScanSheet({
  open,
  previewUrl,
  busy,
  errorMessage,
  errorRequestId,
  errorDetails,
  validationErrors: externalValidationErrors,
  duplicateMatch,
  duplicatePersonId,
  canForceDuplicate,
  onClose,
  onSubmit,
}: {
  open: boolean;
  previewUrl: string;
  busy: boolean;
  errorMessage: string | null;
  errorRequestId: string | null;
  errorDetails: string | null;
  validationErrors: Partial<Record<keyof PersonFormValues, string>>;
  duplicateMatch: string | null;
  duplicatePersonId: string | null;
  canForceDuplicate: boolean;
  onClose: () => void;
  onSubmit: (
    values: PersonFormValues,
    options?: { forceDuplicate?: boolean },
  ) => Promise<void> | void;
}) {
  const [values, setValues] = useState<PersonFormValues>(initialValues);
  const [validationErrors, setValidationErrors] = useState<
    Partial<Record<keyof PersonFormValues, string>>
  >({});

  useEffect(() => {
    if (!open) {
      setValues(initialValues);
      setValidationErrors({});
    }
  }, [open]);

  if (!open) {
    return null;
  }

  function handleSubmit() {
    if (values.full_name.trim().length < 2) {
      setValidationErrors({
        full_name: "Please enter a full name.",
      });
      return;
    }

    setValidationErrors({});
    void onSubmit(values);
  }

  const mergedValidationErrors = {
    ...validationErrors,
    ...externalValidationErrors,
  };

  return (
    <Card className="border-primary/30 bg-white/90 dark:bg-slate-950/70">
      <CardHeader>
        <h2 className="text-xl font-semibold text-foreground">Add this person</h2>
        <p className="text-sm text-slate-500">
          The scanned photo is already attached. Add the person details and save.
        </p>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <img
          src={previewUrl}
          alt="Scanned face preview"
          className="h-56 w-full rounded-[24px] object-cover"
        />
        <div className="space-y-4">
          <PersonForm
            title="Person details"
            description="Only the name is required."
            values={values}
            submitLabel="Save person"
            busy={busy}
            showStatus={false}
            submitDisabled={values.full_name.trim().length < 2}
            submitHint={canForceDuplicate ? null : errorMessage}
            validationErrors={mergedValidationErrors}
            onChange={setValues}
            onSubmit={handleSubmit}
          />
          {canForceDuplicate ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p>
                {duplicateMatch
                  ? `Possible duplicate detected against ${duplicateMatch}.`
                  : "Possible duplicate detected."}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {duplicatePersonId ? (
                  <Link
                    href={`/people/${duplicatePersonId}`}
                    className="text-sm font-medium text-amber-950 underline underline-offset-4"
                  >
                    View possible match
                  </Link>
                ) : null}
                <button
                  type="button"
                  className="text-sm font-medium text-amber-950 underline underline-offset-4"
                  onClick={() => void onSubmit(values, { forceDuplicate: true })}
                >
                  Force save anyway
                </button>
              </div>
            </div>
          ) : null}
          {errorRequestId ? (
            <p className="text-xs text-slate-500">Request ID: {errorRequestId}</p>
          ) : null}
          {errorDetails ? (
            <pre className="overflow-auto rounded-2xl bg-slate-950/90 p-4 text-xs text-white">
              {errorDetails}
            </pre>
          ) : null}
          <button
            type="button"
            className="text-sm font-medium text-slate-500 underline-offset-4 hover:underline"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
