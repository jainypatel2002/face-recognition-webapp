"use client";

import { AlertTriangle } from "lucide-react";

import { MatchResultCard } from "@/components/scan/match-result-card";
import { NoMatchCard } from "@/components/scan/no-match-card";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { RecognitionScanResponse } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function ScanResultCard({
  result,
  onAddPerson,
  onTryAgain,
}: {
  result: RecognitionScanResponse | null;
  onAddPerson?: () => void;
  onTryAgain?: () => void;
}) {
  if (!result) {
    return null;
  }

  if (result.result_type === "match_found") {
    return <MatchResultCard result={result} />;
  }

  if (result.result_type === "no_match" && onAddPerson && onTryAgain) {
    return <NoMatchCard result={result} onAddPerson={onAddPerson} onTryAgain={onTryAgain} />;
  }

  return (
    <Card className="border-amber-500/35 bg-amber-500/10">
      <CardHeader className="flex flex-row items-center gap-3">
        <div className="rounded-2xl bg-amber-500/15 p-3 text-amber-700">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">
            Scan result
          </p>
          <h2 className="text-2xl font-semibold text-foreground">{result.message}</h2>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {result.reason ? (
          <p className="rounded-2xl bg-white/70 px-4 py-3 text-slate-600 dark:bg-slate-950/35 dark:text-slate-300">
            {result.reason}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Confidence</p>
            <p className="mt-2 text-xl font-semibold text-foreground">
              {result.confidence_score != null ? `${Math.round(result.confidence_score * 100)}%` : "n/a"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Liveness</p>
            <p className="mt-2 text-xl font-semibold text-foreground">
              {result.liveness_score != null ? result.liveness_score.toFixed(3) : "n/a"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 dark:bg-slate-950/35">
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Scanned</p>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {formatDateTime(result.timestamp)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
