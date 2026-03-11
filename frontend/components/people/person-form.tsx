"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { PersonFormValues } from "@/lib/types";

export function PersonForm({
  title,
  values,
  submitLabel,
  busy = false,
  onChange,
  onSubmit,
}: {
  title: string;
  values: PersonFormValues;
  submitLabel: string;
  busy?: boolean;
  onChange: (next: PersonFormValues) => void;
  onSubmit: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="full_name">Full name</Label>
          <Input
            id="full_name"
            value={values.full_name}
            onChange={(event) => onChange({ ...values, full_name: event.target.value })}
            placeholder="Taylor Morgan"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="nickname">Nickname</Label>
            <Input
              id="nickname"
              value={values.nickname}
              onChange={(event) => onChange({ ...values, nickname: event.target.value })}
              placeholder="Optional"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="reference_code">Reference code</Label>
            <Input
              id="reference_code"
              value={values.reference_code}
              onChange={(event) => onChange({ ...values, reference_code: event.target.value })}
              placeholder="ID-001"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="status">Status</Label>
          <Select
            id="status"
            value={values.status}
            onChange={(event) =>
              onChange({ ...values, status: event.target.value as PersonFormValues["status"] })
            }
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="notes">Notes</Label>
          <Textarea
            id="notes"
            value={values.notes}
            onChange={(event) => onChange({ ...values, notes: event.target.value })}
            placeholder="Optional enrollment notes"
          />
        </div>
        <div className="flex justify-end">
          <Button disabled={busy || values.full_name.trim().length < 2} onClick={onSubmit}>
            {busy ? "Saving…" : submitLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

