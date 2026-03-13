"use client";

import { useEffect, useState } from "react";

import { SettingsForm } from "@/components/settings/settings-form";
import { apiClient, defaultSettings } from "@/lib/api";
import type { SettingsResponse } from "@/lib/types";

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
      <SettingsForm
        settings={settings}
        setSettings={setSettings}
        busy={busy}
        onSave={() => void save()}
      />
    </div>
  );
}
