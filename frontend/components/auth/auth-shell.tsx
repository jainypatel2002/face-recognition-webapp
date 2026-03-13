import type { ReactNode } from "react";
import { LockKeyhole, ScanFace } from "lucide-react";

interface AuthShellProps {
  badge: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthShell({ badge, title, description, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[32px] border border-border/80 bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.22),transparent_38%),linear-gradient(135deg,rgba(255,255,255,0.72),rgba(255,255,255,0.35))] p-8 shadow-panel dark:bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.28),transparent_38%),linear-gradient(135deg,rgba(15,23,42,0.9),rgba(15,23,42,0.56))]">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-slate-500">{badge}</p>
          <h1 className="mt-5 max-w-md text-4xl font-semibold leading-tight text-foreground">
            {title}
          </h1>
          <p className="mt-5 max-w-lg text-base text-slate-600 dark:text-slate-300">
            {description}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[24px] border border-border/70 bg-white/70 p-5 dark:bg-slate-950/40">
              <ScanFace className="h-6 w-6 text-primary" />
              <p className="mt-4 text-lg font-semibold text-foreground">Server-side recognition</p>
              <p className="mt-2 text-sm text-slate-500">
                Detection, embeddings, and matching stay behind the internal recognition service.
              </p>
            </div>
            <div className="rounded-[24px] border border-border/70 bg-white/70 p-5 dark:bg-slate-950/40">
              <LockKeyhole className="h-6 w-6 text-primary" />
              <p className="mt-4 text-lg font-semibold text-foreground">Supabase Auth</p>
              <p className="mt-2 text-sm text-slate-500">
                Browser sessions are issued by Supabase and enforced again on every server route.
              </p>
            </div>
          </div>
        </div>

        <div className="self-center">{children}</div>
      </div>
    </div>
  );
}
