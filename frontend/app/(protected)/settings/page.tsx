"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient, defaultSettings } from "@/lib/api";
import type { SettingsResponse } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsResponse>(defaultSettings);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient
      .get<SettingsResponse>("/settings")
      .then(setSettings)
      .catch(() => undefined);
  }, []);

  async function save() {
    setBusy(true);
    try {
      const updated = await apiClient.patch<SettingsResponse>("/settings", settings);
      setSettings(updated);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          Settings
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">Recognition thresholds</h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
          Tune acceptance thresholds and upload rules. These values are only available to admins.
        </p>
      </div>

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
            <Label htmlFor="threshold_duplicate">Duplicate threshold</Label>
            <Input
              id="threshold_duplicate"
              type="number"
              step="0.01"
              value={settings.threshold_duplicate}
              onChange={(event) =>
                setSettings({ ...settings, threshold_duplicate: Number(event.target.value) })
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
            Require live camera capture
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
              checked={settings.review_debug_enabled}
              onChange={(event) =>
                setSettings({ ...settings, review_debug_enabled: event.target.checked })
              }
            />
            Allow admin-only review/debug details in recognition responses
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Last updated {formatDateTime(settings.updated_at)}
          </p>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save settings"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
