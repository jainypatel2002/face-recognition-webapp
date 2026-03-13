import Link from "next/link";
import { Camera, ClipboardList, Settings, UserPlus, Users } from "lucide-react";

import type { UserRole } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function DashboardEmptyState({
  fullName,
  role,
}: {
  fullName: string | null;
  role: UserRole;
}) {
  const displayName = fullName?.trim() || "there";
  const isAdmin = role === "admin";

  return (
    <Card className="overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.18),transparent_42%),linear-gradient(135deg,rgba(255,255,255,0.9),rgba(255,255,255,0.62))] dark:bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.18),transparent_42%),linear-gradient(135deg,rgba(15,23,42,0.92),rgba(15,23,42,0.7))]">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          First use
        </p>
        <h2 className="mt-2 text-3xl font-semibold text-foreground">
          Welcome, {displayName}.
        </h2>
        <p className="mt-3 max-w-2xl text-base text-slate-600 dark:text-slate-300">
          {isAdmin
            ? "This workspace is ready, but there is no enrolled person data yet. Seed your first records before expecting live matches."
            : "Your operator account is active. Once people are enrolled, you can run live scans and review your activity without hitting empty or unauthorized states."}
        </p>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {isAdmin ? (
          <>
            <Link href="/enroll">
              <Button className="w-full">
                <UserPlus className="mr-2 h-4 w-4" />
                Enroll first person
              </Button>
            </Link>
            <Link href="/settings">
              <Button className="w-full" variant="secondary">
                <Settings className="mr-2 h-4 w-4" />
                Review settings
              </Button>
            </Link>
            <Link href="/scan">
              <Button className="w-full" variant="secondary">
                <Camera className="mr-2 h-4 w-4" />
                Run a test scan
              </Button>
            </Link>
          </>
        ) : (
          <>
            <Link href="/scan">
              <Button className="w-full">
                <Camera className="mr-2 h-4 w-4" />
                Start scanning
              </Button>
            </Link>
            <Link href="/people">
              <Button className="w-full" variant="secondary">
                <Users className="mr-2 h-4 w-4" />
                Browse people
              </Button>
            </Link>
            <Link href="/logs">
              <Button className="w-full" variant="secondary">
                <ClipboardList className="mr-2 h-4 w-4" />
                View your logs
              </Button>
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
