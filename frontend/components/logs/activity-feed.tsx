import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRecognitionReason } from "@/lib/recognition-format";
import { formatDateTime, statusTone } from "@/lib/utils";
import type { EnrollmentLogItem, PaginatedResponse, ScanLogItem } from "@/lib/types";

export function ActivityFeed({
  tab,
  scans,
  enrollments,
  onLoadMore,
}: {
  tab: "scans" | "enrollments";
  scans: PaginatedResponse<ScanLogItem>;
  enrollments: PaginatedResponse<EnrollmentLogItem>;
  onLoadMore: () => void;
}) {
  const isScans = tab === "scans";
  const items = isScans ? scans.items : enrollments.items;
  const hasMore = isScans ? scans.has_more : enrollments.has_more;

  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-6">
        {isScans
          ? scans.items.map((item) => (
              <div
                key={item.id}
                className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.matched_person_name ?? "No matched person"}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatDateTime(item.created_at)} • {item.scanned_by_email ?? "Unknown operator"}
                    </p>
                  </div>
                  <Badge tone={statusTone(item.result_type) as "success" | "danger" | "warning"}>
                    {item.result_type.replaceAll("_", " ")}
                  </Badge>
                </div>
                {item.capture_preview_url ? (
                  <div className="mt-4">
                    <img
                      src={item.capture_preview_url}
                      alt="Stored scan capture"
                      className="h-40 w-full rounded-2xl object-cover"
                    />
                  </div>
                ) : null}
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Confidence {item.confidence_score?.toFixed(3) ?? "n/a"}
                  </div>
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Liveness {item.liveness_score?.toFixed(3) ?? "n/a"}
                  </div>
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Reason {formatRecognitionReason(item.rejection_reason) ?? "accepted"}
                  </div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Source {item.capture_mode === "live_camera" ? "Live camera" : "Manual upload"}
                  </div>
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Capture stored {item.capture_saved ? "yes" : "no"}
                  </div>
                  <div className="rounded-2xl bg-muted p-3 text-sm">
                    Log ID {item.id}
                  </div>
                </div>
                {item.capture_preview_url ? (
                  <div className="mt-4 flex justify-end">
                    <a href={item.capture_preview_url} target="_blank" rel="noreferrer">
                      <Button variant="secondary">Open saved capture</Button>
                    </a>
                  </div>
                ) : null}
              </div>
            ))
          : enrollments.items.map((item) => (
              <div
                key={item.id}
                className="rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/35"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.person_name ?? "No person linked"}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatDateTime(item.created_at)} • {item.performed_by_email ?? "Unknown operator"}
                    </p>
                  </div>
                  <Badge>{item.action_type.replaceAll("_", " ")}</Badge>
                </div>
              </div>
            ))}

        {items.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-border/80 p-6 text-center text-sm text-slate-500">
            No log entries match the current filters.
          </div>
        ) : null}

        {hasMore ? (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onLoadMore}>
              Load more
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
