"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { RecognitionScanResponse } from "@/lib/types";

export function MatchResultCard({
  result,
}: {
  result: RecognitionScanResponse;
}) {
  if (!result.matched_person) {
    return null;
  }

  return (
    <Card className="border-emerald-500/35 bg-emerald-500/10">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-700">
          Match found
        </p>
        <h2 className="text-2xl font-semibold text-emerald-900 dark:text-emerald-100">
          {result.matched_person.full_name}
        </h2>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4 rounded-2xl bg-white/80 p-4 dark:bg-slate-950/35">
          {result.matched_person.thumbnail_url ? (
            <img
              src={result.matched_person.thumbnail_url}
              alt={result.matched_person.full_name}
              className="h-16 w-16 rounded-2xl object-cover"
            />
          ) : null}
          <div className="space-y-1">
            <p className="text-sm text-slate-500">
              Confidence {Math.round((result.confidence_score ?? 0) * 100)}%
            </p>
            {result.matched_person.nickname ? (
              <p className="text-sm text-slate-500">{result.matched_person.nickname}</p>
            ) : null}
            {result.matched_person.custom_id ? (
              <p className="text-sm text-slate-500">Custom ID: {result.matched_person.custom_id}</p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={`/people/${result.matched_person.id}`}>
            <Button>View person</Button>
          </Link>
          <Link href="/scan">
            <Button variant="secondary">Scan again</Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
