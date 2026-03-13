import { requireEnv } from "@/lib/env";

type PublicSupabaseEnv = {
  anonKey: string;
  url: string;
};

let cachedPublicSupabaseEnv: PublicSupabaseEnv | null = null;

export function getPublicSupabaseEnv() {
  if (!cachedPublicSupabaseEnv) {
    cachedPublicSupabaseEnv = {
      url: requireEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
      anonKey: requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    };
  }

  return cachedPublicSupabaseEnv;
}
