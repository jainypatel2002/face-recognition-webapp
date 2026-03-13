"use client";

import Link from "next/link";
import { Activity, Camera, ClipboardList, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { ActivityTable } from "@/components/activity-table";
import { DashboardEmptyState } from "@/components/dashboard/dashboard-empty-state";
import { DashboardStatCard } from "@/components/dashboard-stat-card";
import { useAuth } from "@/components/layout/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { apiClient } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";
import { formatDateTime, statusTone } from "@/lib/utils";

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isFirstUse =
    summary &&
    summary.total_enrolled_people === 0 &&
    summary.recent_scans.length === 0 &&
    summary.recent_enrollments.length === 0;

  useEffect(() => {
    apiClient
      .get<DashboardSummary>("/dashboard/summary")
      .then(setSummary)
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : "Failed to load dashboard"),
      );
  }, []);

  return (
    <div className="space-y-6">
      <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card className="overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.22),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.88),rgba(255,255,255,0.55))] dark:bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.25),transparent_35%),linear-gradient(135deg,rgba(15,23,42,0.9),rgba(15,23,42,0.62))]">
          <CardHeader>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">
              Dashboard
            </p>
            <h1 className="mt-2 text-4xl font-semibold text-foreground">
              Daily recognition overview
            </h1>
            <p className="mt-3 max-w-2xl text-base text-slate-600 dark:text-slate-300">
              Watch today’s scan volume, enrollment activity, and authentication events from one mobile-friendly control surface.
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {user?.role === "admin" ? (
              <Link href="/enroll">
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Enroll person
                </Button>
              </Link>
            ) : null}
            <Link href="/scan">
              <Button variant="secondary">
                <Camera className="mr-2 h-4 w-4" />
                Scan face
              </Button>
            </Link>
            <Link href="/people">
              <Button variant="secondary">
                <Users className="mr-2 h-4 w-4" />
                Manage people
              </Button>
            </Link>
            <Link href="/logs">
              <Button variant="secondary">
                <ClipboardList className="mr-2 h-4 w-4" />
                View logs
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-foreground">System status</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl bg-muted p-4">
              <div className="flex items-center gap-3 text-primary">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-sm font-semibold">Protected operator session</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Enrollment and settings updates are authenticated and audit logged.
              </p>
            </div>
            {error ? (
              <div className="rounded-2xl bg-rose-500/12 p-4 text-sm text-rose-700 dark:text-rose-200">
                {error}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>

      {user && isFirstUse ? <DashboardEmptyState fullName={user.full_name} role={user.role} /> : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard
          label="Enrolled people"
          value={summary?.total_enrolled_people ?? "—"}
          icon={<Users className="h-5 w-5" />}
        />
        <DashboardStatCard
          label="Scan attempts today"
          value={summary?.scan_attempts_today ?? "—"}
          icon={<Activity className="h-5 w-5" />}
        />
        <DashboardStatCard
          label="Matches today"
          value={summary?.matches_today ?? "—"}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <DashboardStatCard
          label="Failed today"
          value={summary?.failed_today ?? "—"}
          icon={<ClipboardList className="h-5 w-5" />}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <ActivityTable
          title="Recent scans"
          rows={(summary?.recent_scans ?? []).map((scan) => ({
            id: scan.id,
            title: scan.matched_person_name ?? "No matched person",
            subtitle: `${scan.rejection_reason ?? scan.result_type.replaceAll("_", " ")} • ${formatDateTime(scan.created_at)}`,
            meta: scan.result_type.replaceAll("_", " "),
            tone: statusTone(scan.result_type) as "success" | "danger" | "warning" | "neutral",
          }))}
        />
        <ActivityTable
          title="Recent enrollments"
          rows={(summary?.recent_enrollments ?? []).map((record) => ({
            id: record.id,
            title: record.person_name ?? "Unknown person",
            subtitle: `${record.performed_by_email ?? "Unknown operator"} • ${formatDateTime(record.created_at)}`,
            meta: record.action_type.replaceAll("_", " "),
          }))}
        />
      </section>
    </div>
  );
}
