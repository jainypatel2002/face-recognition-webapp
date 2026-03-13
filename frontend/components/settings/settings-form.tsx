"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SettingsResponse } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function SettingsForm({
  settings,
  setSettings,
  busy,
  onSave,
}: {
  settings: SettingsResponse;
  setSettings: (next: SettingsResponse) => void;
  busy: boolean;
  onSave: () => void;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-foreground">Thresholds and limits</h2>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="threshold_match">Match threshold</Label>
            <Input
              id="threshold_match"
              type="number"
              step="0.01"
              value={settings.threshold_match}
              onChange={(event) =>
                setSettings({ ...settings, threshold_match: Number(event.target.value) })
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="duplicate_threshold">Duplicate threshold</Label>
            <Input
              id="duplicate_threshold"
              type="number"
              step="0.01"
              value={settings.duplicate_threshold}
              onChange={(event) =>
                setSettings({ ...settings, duplicate_threshold: Number(event.target.value) })
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="threshold_liveness">Liveness threshold</Label>
            <Input
              id="threshold_liveness"
              type="number"
              step="0.01"
              value={settings.threshold_liveness}
              onChange={(event) =>
                setSettings({ ...settings, threshold_liveness: Number(event.target.value) })
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="min_face_size">Minimum face size (px)</Label>
            <Input
              id="min_face_size"
              type="number"
              value={settings.min_face_size}
              onChange={(event) =>
                setSettings({ ...settings, min_face_size: Number(event.target.value) })
              }
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="max_image_size_mb">Max image size (MB)</Label>
            <Input
              id="max_image_size_mb"
              type="number"
              value={settings.max_image_size_mb}
              onChange={(event) =>
                setSettings({ ...settings, max_image_size_mb: Number(event.target.value) })
              }
            />
          </div>
          <label className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3 text-sm">
            <input
              type="checkbox"
              checked={settings.require_live_capture}
              onChange={(event) =>
                setSettings({ ...settings, require_live_capture: event.target.checked })
              }
            />
            Require live camera capture for scans
          </label>
          <label className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3 text-sm">
            <input
              type="checkbox"
              checked={settings.store_scan_captures}
              onChange={(event) =>
                setSettings({ ...settings, store_scan_captures: event.target.checked })
              }
            />
            Store private scan captures
          </label>
          <label className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3 text-sm md:col-span-2">
            <input
              type="checkbox"
              checked={settings.quality_checks_enabled}
              onChange={(event) =>
                setSettings({ ...settings, quality_checks_enabled: event.target.checked })
              }
            />
            Keep quality rejection checks enabled
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Last updated {formatDateTime(settings.updated_at)}
          </p>
          <Button disabled={busy} onClick={onSave}>
            {busy ? "Saving…" : "Save settings"}
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
