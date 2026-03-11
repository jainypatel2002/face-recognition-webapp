"use client";

import { startTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ScanFace } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleLogin() {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post("/auth/login", { email, password });
      startTransition(() => router.replace("/dashboard"));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[32px] border border-border/80 bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.22),transparent_38%),linear-gradient(135deg,rgba(255,255,255,0.72),rgba(255,255,255,0.35))] p-8 shadow-panel dark:bg-[radial-gradient(circle_at_top_left,rgba(13,95,74,0.28),transparent_38%),linear-gradient(135deg,rgba(15,23,42,0.9),rgba(15,23,42,0.56))]">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-slate-500">
            Private operator access
          </p>
          <h1 className="mt-5 max-w-md text-4xl font-semibold leading-tight text-foreground">
            Secure face recognition for personal, consented use.
          </h1>
          <p className="mt-5 max-w-lg text-base text-slate-600 dark:text-slate-300">
            Enroll approved people, run live mobile scans, and review each decision with audit logs and liveness gating.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[24px] border border-border/70 bg-white/70 p-5 dark:bg-slate-950/40">
              <ScanFace className="h-6 w-6 text-primary" />
              <p className="mt-4 text-lg font-semibold text-foreground">Server-side recognition</p>
              <p className="mt-2 text-sm text-slate-500">
                Detection, embeddings, and matching stay on the backend.
              </p>
            </div>
            <div className="rounded-[24px] border border-border/70 bg-white/70 p-5 dark:bg-slate-950/40">
              <LockKeyhole className="h-6 w-6 text-primary" />
              <p className="mt-4 text-lg font-semibold text-foreground">Session protected</p>
              <p className="mt-2 text-sm text-slate-500">
                Cookie-backed auth with CSRF protection and audit events.
              </p>
            </div>
          </div>
        </div>

        <Card className="self-center">
          <CardHeader>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
              Sign in
            </p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground">Operator login</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    void handleLogin();
                  }
                }}
              />
            </div>
            {error ? (
              <div className="rounded-2xl bg-rose-500/12 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
                {error}
              </div>
            ) : null}
            <Button className="w-full" disabled={busy || !email || !password} onClick={() => void handleLogin()}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

