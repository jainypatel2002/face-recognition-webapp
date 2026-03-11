"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="max-w-md rounded-[32px] border border-border bg-card p-8 shadow-panel">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">
            Application error
          </p>
          <h1 className="mt-4 text-3xl font-semibold text-foreground">
            The page failed to render.
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            The frontend caught the error and kept the rest of the application isolated.
          </p>
          <Button className="mt-6" onClick={reset}>
            Retry
          </Button>
        </div>
      </body>
    </html>
  );
}

