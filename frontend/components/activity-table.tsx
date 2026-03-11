import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export interface ActivityRow {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  tone?: "neutral" | "success" | "danger" | "warning";
}

export function ActivityTable({
  title,
  rows,
}: {
  title: string;
  rows: ActivityRow[];
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-slate-500">
            No recent activity.
          </div>
        ) : (
          rows.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-border/80 px-4 py-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{row.title}</p>
                <p className="mt-1 text-sm text-slate-500">{row.subtitle}</p>
              </div>
              <div className="shrink-0 text-right">
                <Badge tone={row.tone ?? "neutral"}>{row.meta}</Badge>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

