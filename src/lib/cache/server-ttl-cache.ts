interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

const MAX_ENTRIES = 240;

interface GlobalCacheBag {
  __mussyServerTtlCache?: Map<string, CacheEntry<unknown>>;
  __mussyServerInflight?: Map<string, Promise<unknown>>;
}

function getStore(): {
  cache: Map<string, CacheEntry<unknown>>;
  inflight: Map<string, Promise<unknown>>;
} {
  const bag = globalThis as unknown as GlobalCacheBag;
  if (!bag.__mussyServerTtlCache) {
    bag.__mussyServerTtlCache = new Map();
  }
  if (!bag.__mussyServerInflight) {
    bag.__mussyServerInflight = new Map();
  }
  return {
    cache: bag.__mussyServerTtlCache,
    inflight: bag.__mussyServerInflight,
  };
}

function setBounded<T>(
  cache: Map<string, CacheEntry<unknown>>,
  key: string,
  entry: CacheEntry<T>,
): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, entry);
  while (cache.size > MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

/**
 * Memory-bounded server TTL cache with in-flight request deduplication and
 * stale-while-revalidate refresh. Automatically bypassed in unit tests.
 */
export async function withServerTtlCache<T>(
  key: string,
  options: {
    ttlMs: number;
    staleMs?: number;
    shouldCache?: (value: T) => boolean;
  },
  loader: () => Promise<T>,
): Promise<T> {
  if (process.env.NODE_ENV === "test") {
    return loader();
  }

  const { cache, inflight } = getStore();
  const now = Date.now();
  const staleWindow = options.staleMs ?? options.ttlMs * 2;
  const existing = cache.get(key) as CacheEntry<T> | undefined;

  if (existing && now < existing.expiresAt) {
    // Refresh recency for LRU ordering
    cache.delete(key);
    cache.set(key, existing);
    return existing.value;
  }

  const runFetch = (): Promise<T> => {
    const active = inflight.get(key) as Promise<T> | undefined;
    if (active) return active;

    const promise = loader()
      .then((value) => {
        const allowCache = options.shouldCache ? options.shouldCache(value) : true;
        if (allowCache) {
          const ts = Date.now();
          setBounded(cache, key, {
            value,
            expiresAt: ts + options.ttlMs,
            staleUntil: ts + options.ttlMs + staleWindow,
          });
        }
        return value;
      })
      .finally(() => {
        inflight.delete(key);
      });

    inflight.set(key, promise);
    return promise;
  };

  if (existing && now < existing.staleUntil) {
    // Serve stale immediately and refresh silently in background
    void runFetch().catch(() => {});
    return existing.value;
  }

  return runFetch();
}
