import { RouteError } from "@/lib/server/errors";

type BucketState = {
  hits: number[];
};

const buckets = new Map<string, BucketState>();

export function assertRateLimit(
  bucket: string,
  subject: string,
  {
    limit,
    windowMs,
  }: {
    limit: number;
    windowMs: number;
  },
) {
  const key = `${bucket}:${subject}`;
  const now = Date.now();
  const state = buckets.get(key) ?? { hits: [] };
  state.hits = state.hits.filter((value) => now - value < windowMs);

  if (state.hits.length >= limit) {
    throw new RouteError("Too many requests. Please try again shortly.", 429);
  }

  state.hits.push(now);
  buckets.set(key, state);
}
