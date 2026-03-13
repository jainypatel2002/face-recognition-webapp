import { describe, expect, it } from "vitest";

import { formatMissingEnvMessage, requireEnv } from "@/lib/env";

describe("env helpers", () => {
  it("formats a developer-friendly Supabase message", () => {
    expect(formatMissingEnvMessage("NEXT_PUBLIC_SUPABASE_URL")).toContain("frontend/.env.local");
    expect(formatMissingEnvMessage("NEXT_PUBLIC_SUPABASE_URL")).toContain(
      "Supabase Dashboard -> Project Settings -> API",
    );
  });

  it("throws a helpful error for blank env values", () => {
    expect(() => requireEnv("NEXT_PUBLIC_SUPABASE_URL", "   ")).toThrowError(
      /Missing NEXT_PUBLIC_SUPABASE_URL\./,
    );
  });
});
