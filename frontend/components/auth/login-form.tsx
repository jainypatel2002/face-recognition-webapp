"use client";

import Link from "next/link";
import { startTransition, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const routeNotice = useMemo(() => {
    const routeError = searchParams.get("error");
    if (routeError) {
      return {
        message: routeError,
        variant: "error" as const,
      };
    }

    const message = searchParams.get("message");
    if (message) {
      return {
        message,
        variant: "success" as const,
      };
    }

    return null;
  }, [searchParams]);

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
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Sign in</p>
        <h2 className="mt-2 text-3xl font-semibold text-foreground">Operator login</h2>
      </CardHeader>
      <CardContent className="space-y-4">
        {routeNotice ? <AuthNotice variant={routeNotice.variant}>{routeNotice.message}</AuthNotice> : null}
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
        {error ? <AuthNotice variant="error">{error}</AuthNotice> : null}
        <Button
          className="w-full"
          disabled={busy || !email.trim() || !password}
          onClick={() => void handleLogin()}
        >
          {busy ? "Signing in..." : "Sign in"}
        </Button>
        <p className="text-center text-sm text-slate-500">
          Need an operator account?{" "}
          <Link href="/signup" className="font-semibold text-primary hover:underline">
            Create account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
