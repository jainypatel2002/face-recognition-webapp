import type { DashboardSummary, User } from "@/lib/types";
import { RouteError } from "@/lib/server/errors";
import { listEnrollmentLogs, listScanLogs } from "@/lib/server/logs";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

function startOfTodayIso() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.toISOString();
}

export async function getDashboardSummary(viewer: User): Promise<DashboardSummary> {
  const admin = getSupabaseAdminClient();
  const startOfToday = startOfTodayIso();

  const [peopleCount, scansToday, matchesToday, failedToday, recentScans, recentEnrollments] =
    await Promise.all([
      admin
        .from("people")
        .select("id", { count: "exact", head: true })
        .in("status", viewer.role === "admin" ? ["active", "inactive", "archived"] : ["active", "inactive"]),
      admin
        .from("scan_logs")
        .select("id", { count: "exact", head: true })
        .gte("created_at", startOfToday),
      admin
        .from("scan_logs")
        .select("id", { count: "exact", head: true })
        .eq("result_type", "match_found")
        .gte("created_at", startOfToday),
      admin
        .from("scan_logs")
        .select("id", { count: "exact", head: true })
        .neq("result_type", "match_found")
        .gte("created_at", startOfToday),
      listScanLogs({
        viewer,
        resultType: null,
        personId: null,
        fromDate: null,
        operatorQuery: null,
        limit: 6,
        offset: 0,
      }),
      listEnrollmentLogs({
        viewer,
        personId: null,
        fromDate: null,
        operatorQuery: null,
        limit: 6,
        offset: 0,
      }),
    ]);

  if (peopleCount.error || scansToday.error || matchesToday.error || failedToday.error) {
    throw new RouteError("Failed to load dashboard summary", 500, {
      people: peopleCount.error,
      scans: scansToday.error,
      matches: matchesToday.error,
      failed: failedToday.error,
    });
  }

  return {
    total_enrolled_people: peopleCount.count ?? 0,
    scan_attempts_today: scansToday.count ?? 0,
    matches_today: matchesToday.count ?? 0,
    failed_today: failedToday.count ?? 0,
    recent_scans: recentScans.items,
    recent_enrollments: recentEnrollments.items,
  };
}
