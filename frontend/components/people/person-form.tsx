"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { PersonFormValues } from "@/lib/types";

type FieldErrors = Partial<Record<keyof PersonFormValues, string>>;

export function PersonForm({
  title,
  description,
  values,
  submitLabel,
  busy = false,
  readOnly = false,
  showStatus = true,
  showNotes = true,
  showSubmit = true,
  submitDisabled = false,
  submitHint,
  validationErrors,
  onChange,
  onSubmit,
}: {
  title: string;
  description?: string;
  values: PersonFormValues;
  submitLabel: string;
  busy?: boolean;
  readOnly?: boolean;
  showStatus?: boolean;
  showNotes?: boolean;
  showSubmit?: boolean;
  submitDisabled?: boolean;
  submitHint?: string | null;
  validationErrors?: FieldErrors;
  onChange: (next: PersonFormValues) => void;
  onSubmit: () => void;
}) {
  return (
    <Card>
      <CardHeader className="space-y-2">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {description ? <p className="text-sm text-slate-500">{description}</p> : null}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-2">
          <Label htmlFor="full_name">
            Full name <span aria-hidden="true" className="text-rose-600">*</span>
          </Label>
          <Input
            id="full_name"
            value={values.full_name}
            disabled={readOnly}
            onChange={(event) => onChange({ ...values, full_name: event.target.value })}
            placeholder="Taylor Morgan"
          />
          {validationErrors?.full_name ? (
            <p className="text-sm text-rose-600">{validationErrors.full_name}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="nickname">Nickname</Label>
            <Input
              id="nickname"
              value={values.nickname}
              disabled={readOnly}
              onChange={(event) => onChange({ ...values, nickname: event.target.value })}
              placeholder="Optional"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="custom_id">Custom ID (optional)</Label>
            <Input
              id="custom_id"
              value={values.custom_id}
              disabled={readOnly}
              onChange={(event) => onChange({ ...values, custom_id: event.target.value })}
              placeholder="Optional"
            />
            <p className="text-sm text-slate-500">
              Optional. Use this only if you want your own custom identifier for this person.
            </p>
            {validationErrors?.custom_id ? (
              <p className="text-sm text-rose-600">{validationErrors.custom_id}</p>
            ) : null}
          </div>
        </div>

        {showStatus ? (
          <div className="grid gap-2">
            <Label htmlFor="status">Status</Label>
            <Select
              id="status"
              value={values.status}
              disabled={readOnly}
              onChange={(event) =>
                onChange({ ...values, status: event.target.value as PersonFormValues["status"] })
              }
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        ) : null}

        {showNotes ? (
          <div className="grid gap-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              value={values.notes}
              disabled={readOnly}
              onChange={(event) => onChange({ ...values, notes: event.target.value })}
              placeholder="Optional notes"
            />
          </div>
        ) : null}

        {!readOnly && showSubmit ? (
          <div className="space-y-2">
            <Button
              className="w-full sm:w-auto"
              disabled={busy || submitDisabled}
              onClick={onSubmit}
            >
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  Saving...
                </span>
              ) : (
                submitLabel
              )}
            </Button>
            {submitHint ? <p className="text-sm text-slate-500">{submitHint}</p> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
