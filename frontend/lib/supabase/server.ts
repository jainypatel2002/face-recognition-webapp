import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { getPublicSupabaseEnv } from "@/lib/supabase/env";

export async function createSupabaseServerClient() {
  const env = getPublicSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<any>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(values: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
        for (const { name, value, options } of values) {
          try {
            cookieStore.set(name, value, options as never);
          } catch {
            // Server components can be read-only; route handlers still set cookies correctly.
          }
        }
      },
    },
  });
}
