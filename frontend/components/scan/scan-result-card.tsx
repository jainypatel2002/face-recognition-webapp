import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { RecognitionScanResponse } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function ScanResultCard({
  result,
}: {
  result: RecognitionScanResponse | null;
}) {
  if (!result) {
    return null;
  }

  const tone =
    result.result_type === "match_found"
      ? {
          icon: CheckCircle2,
          border: "border-emerald-500/35",
          bg: "bg-emerald-500/12",
          title: "Match found",
          text: "text-emerald-800 dark:text-emerald-200",
        }
      : result.result_type === "no_match"
        ? {
            icon: XCircle,
            border: "border-rose-500/35",
            bg: "bg-rose-500/12",
            title: "No valid match",
            text: "text-rose-800 dark:text-rose-200",
          }
        : {
            icon: AlertTriangle,
            border: "border-amber-500/35",
            bg: "bg-amber-500/12",
            title:
              result.result_type === "liveness_failed"
                ? "Liveness check failed"
                : "Capture invalid",
            text: "text-amber-800 dark:text-amber-200",
          };

  const Icon = tone.icon;

  return (
    <Card className={`${tone.border} ${tone.bg}`}>
      <CardHeader className="flex flex-row items-center gap-3 pb-3">
        <div className={`rounded-2xl p-3 ${tone.bg}`}>
          <Icon className={`h-6 w-6 ${tone.text}`} />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            Scan result
          </p>
          <h2 className={`text-2xl font-semibold ${tone.text}`}>{tone.title}</h2>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {result.matched_person ? (
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Matched person</p>
            <p className="mt-2 text-xl font-semibold text-foreground">
              {result.matched_person.full_name}
            </p>
            {result.matched_person.nickname ? (
              <p className="mt-1 text-slate-500">{result.matched_person.nickname}</p>
            ) : null}
          </div>
        ) : null}
        {result.reason ? (
          <p className="rounded-2xl bg-white/70 px-4 py-3 text-slate-600 dark:bg-slate-950/35 dark:text-slate-300">
            {result.reason}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Score</p>
            <p className="mt-2 text-xl font-semibold text-foreground">
              {result.confidence_score ? result.confidence_score.toFixed(3) : "n/a"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Liveness</p>
            <p className="mt-2 text-xl font-semibold text-foreground">
              {result.liveness_score ? result.liveness_score.toFixed(3) : "n/a"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Timestamp</p>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {formatDateTime(result.timestamp)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

