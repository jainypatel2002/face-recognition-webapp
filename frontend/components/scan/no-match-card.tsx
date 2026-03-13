"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { RecognitionScanResponse } from "@/lib/types";

export function NoMatchCard({
  result,
  onAddPerson,
  onTryAgain,
}: {
  result: RecognitionScanResponse;
  onAddPerson: () => void;
  onTryAgain: () => void;
}) {
  return (
    <Card className="border-amber-500/35 bg-amber-500/10">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-700">
          No match found
        </p>
        <h2 className="text-2xl font-semibold text-amber-950 dark:text-amber-100">
          No matching person found
        </h2>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {result.reason ?? "You can add this person now or try another scan."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={onAddPerson}>Add as new person</Button>
          <Button variant="secondary" onClick={onTryAgain}>
            Try again
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
