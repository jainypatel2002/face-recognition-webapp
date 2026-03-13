"use client";

import { createBrowserClient } from "@supabase/ssr";

import { getPublicSupabaseEnv } from "@/lib/supabase/env";

let browserClient: ReturnType<typeof createBrowserClient<any>> | null = null;

export function getSupabaseBrowserClient() {
  if (!browserClient) {
    const env = getPublicSupabaseEnv();
    browserClient = createBrowserClient<any>(env.url, env.anonKey);
  }

  return browserClient;
}
