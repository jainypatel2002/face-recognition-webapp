import { createClient } from "@supabase/supabase-js";

import { getSupabaseAdminEnv } from "@/lib/server/env";

let adminClient: ReturnType<typeof createClient<any>> | null = null;

export function getSupabaseAdminClient() {
  if (!adminClient) {
    const env = getSupabaseAdminEnv();
    adminClient = createClient<any>(env.url, env.serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return adminClient;
}
