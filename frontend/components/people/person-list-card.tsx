import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { PersonSummary } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function PersonListCard({ person }: { person: PersonSummary }) {
  return (
    <Link href={`/people/${person.id}`}>
      <Card className="h-full transition hover:-translate-y-0.5 hover:border-primary/40">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-foreground">{person.full_name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {person.nickname || person.custom_id || "No secondary label"}
            </p>
          </div>
          <Badge
            tone={
              person.status === "active"
                ? "success"
                : person.status === "inactive"
                  ? "warning"
                  : "neutral"
            }
          >
            {person.status}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-muted px-4 py-3">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Images</p>
              <p className="mt-2 text-xl font-semibold text-foreground">
                {person.enrollment_count}
              </p>
            </div>
            <div className="rounded-2xl bg-muted px-4 py-3">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Embeddings</p>
              <p className="mt-2 text-xl font-semibold text-foreground">
                {person.embedding_count}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-500">Created {formatDateTime(person.created_at)}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
