"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { PrecheckResponse } from "@/lib/types";

function reasonsFromPrecheck(precheck: PrecheckResponse | null, error?: string) {
  if (error) {
    return [error];
  }

  if (!precheck) {
    return [];
  }

  if (precheck.reason) {
    return [precheck.reason, ...precheck.quality.reasons];
  }

  return precheck.quality.reasons;
}

export function QualityFeedbackPanel({
  title = "Quality review",
  precheck,
  error,
  compact = false,
}: {
  title?: string;
  precheck: PrecheckResponse | null;
  error?: string;
  compact?: boolean;
}) {
  if (!precheck && !error) {
    return null;
  }

  const reasons = reasonsFromPrecheck(precheck, error);
  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone={precheck?.valid ? "success" : "warning"}>
          {precheck?.valid ? "Ready" : "Review needed"}
        </Badge>
        {precheck ? (
          <Badge tone={precheck.liveness_score >= 0.58 ? "success" : "warning"}>
            Liveness {precheck.liveness_score.toFixed(3)}
          </Badge>
        ) : null}
      </div>
      {precheck ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
            Blur score: <strong>{precheck.quality.blur_score.toFixed(1)}</strong>
          </div>
          <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
            Brightness: <strong>{precheck.quality.brightness.toFixed(1)}</strong>
          </div>
        </div>
      ) : null}
      {reasons.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
            Review reasons
          </p>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {reasons.map((reason) => (
              <li key={reason}>{reason.replaceAll("_", " ")}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );

  if (compact) {
    return content;
  }

  return (
    <Card>
      <CardHeader>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}
