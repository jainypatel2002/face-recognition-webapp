"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/components/layout/auth-provider";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isAdminOnly =
    pathname === "/enroll" ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
      return;
    }

    if (!loading && user && isAdminOnly && user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [isAdminOnly, loading, router, user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="rounded-full border border-border bg-card px-5 py-3 text-sm text-slate-600 shadow-panel dark:text-slate-300">
          Validating session…
        </div>
      </div>
    );
  }

  if (isAdminOnly && user.role !== "admin") {
    return null;
  }

  return <>{children}</>;
}
