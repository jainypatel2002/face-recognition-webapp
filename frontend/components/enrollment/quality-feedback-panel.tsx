import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { PrecheckResponse } from "@/lib/types";

export function QualityFeedbackPanel({
  title,
  precheck,
}: {
  title: string;
  precheck: PrecheckResponse | null;
}) {
  if (!precheck) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge tone={precheck.valid ? "success" : "warning"}>
            {precheck.valid ? "Ready" : "Review needed"}
          </Badge>
          <Badge tone={precheck.liveness_score >= 0.58 ? "success" : "warning"}>
            Liveness {precheck.liveness_score.toFixed(3)}
          </Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
            Blur score: <strong>{precheck.quality.blur_score.toFixed(1)}</strong>
          </div>
          <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
            Brightness: <strong>{precheck.quality.brightness.toFixed(1)}</strong>
          </div>
        </div>
        {precheck.quality.reasons.length > 0 ? (
          <div className="rounded-2xl border border-dashed border-border px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
              Review reasons
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {precheck.quality.reasons.map((reason) => (
                <li key={reason}>{reason.replaceAll("_", " ")}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

