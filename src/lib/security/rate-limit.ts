interface RateLimitBucket {
  timestamps: number[];
  expiresAt: number;
}

const buckets = new Map<string, RateLimitBucket>();
const MAX_BUCKETS = 1000;

function pruneExpiredBuckets(now: number): void {
  for (const [bucketKey, bucket] of buckets) {
    if (bucket.expiresAt <= now) {
      buckets.delete(bucketKey);
    }
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const timestamps = (existing?.timestamps ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length === 0 && existing) {
    buckets.delete(key);
  }

  if (buckets.size > MAX_BUCKETS) {
    pruneExpiredBuckets(now);
  }

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const newest = timestamps[timestamps.length - 1] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps, expiresAt: newest + windowMs });
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  timestamps.push(now);
  buckets.set(key, { timestamps, expiresAt: now + windowMs });
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSec: 0,
  };
}
