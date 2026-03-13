"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Camera,
  ClipboardList,
  Gauge,
  LogOut,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/layout/auth-provider";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/scan", label: "Scan", icon: Camera },
  { href: "/people", label: "People", icon: Users },
  { href: "/logs", label: "Logs", icon: ClipboardList },
];

export function AppSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const items =
    user?.role === "admin"
      ? [
          navItems[0],
          { href: "/enroll", label: "Enroll", icon: UserPlus },
          navItems[1],
          navItems[2],
          navItems[3],
          { href: "/settings", label: "Settings", icon: Settings },
        ]
      : navItems;

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-r border-border/70 bg-card/70 p-5 backdrop-blur xl:flex">
        <div className="rounded-[24px] bg-[radial-gradient(circle_at_top,rgba(13,95,74,0.22),transparent_60%)] p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
            Private recognition
          </p>
          <h1 className="mt-3 text-2xl font-semibold text-foreground">
            Personal face access
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Secure enrollment, live scan, and reviewable logs.
          </p>
        </div>

        <nav className="mt-6 space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition",
                  active
                    ? "bg-primary text-white shadow-[0_16px_28px_rgba(13,95,74,0.18)]"
                    : "text-slate-600 hover:bg-accent/60 dark:text-slate-300",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-[24px] border border-border/80 bg-white/70 p-4 dark:bg-slate-950/40">
          <p className="text-sm font-semibold text-foreground">{user?.email}</p>
          <p className="mt-1 text-xs uppercase tracking-[0.25em] text-slate-500">
            {user?.role}
          </p>
          <Button
            variant="ghost"
            className="mt-4 w-full justify-start border border-border"
            onClick={() => void logout()}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </Button>
        </div>
      </aside>

      <nav className="fixed inset-x-4 bottom-4 z-30 xl:hidden">
        <div
          className={cn(
            "grid gap-2 rounded-[26px] border border-border/80 bg-card/95 p-2 shadow-panel backdrop-blur",
            items.length >= 6 ? "grid-cols-6" : "grid-cols-4",
          )}
        >
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center rounded-2xl text-[11px] font-medium",
                  active
                    ? "bg-primary text-white"
                    : "text-slate-600 dark:text-slate-300",
                )}
              >
                <Icon className="mb-1 h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
