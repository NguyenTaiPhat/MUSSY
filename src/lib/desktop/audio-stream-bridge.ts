import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";

export type StreamAudioQuality = "low" | "medium" | "high_opus" | "high_aac";

export interface ResolvedAudioStream {
  streamUrl: string;
  mimeType: string;
  bitrateKbps: number;
  itag: number;
  codec: string;
  durationSec: number;
  expiresAtMs: number | null;
}

export interface SponsorBlockSegment {
  uuid: string;
  category: string;
  startSec: number;
  endSec: number;
}

export interface AutoEqSearchResult {
  name: string;
  source: string;
  path: string;
}

export interface AutoEqProfile {
  name: string;
  preampDb: number;
  bands: number[];
}

export function isDevServerProxyAvailable(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof process !== "undefined" && process.env?.NODE_ENV === "test") {
    return false;
  }
  const env = (
    import.meta as unknown as { env?: { DEV?: boolean; MODE?: string } }
  ).env;
  return Boolean(env?.DEV && env?.MODE !== "test");
}

export function canResolveAudioStream(): boolean {
  return isTauriRuntime() || isDevServerProxyAvailable();
}

async function invokeTauriCommand<T>(
  command: string,
  args: Record<string, unknown>,
): Promise<T | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<T>(command, args);
  } catch (err) {
    console.warn(`[MussyAudio] Tauri command failed (${command}):`, err);
    return null;
  }
}

async function fetchDevProxyJson<T>(url: string): Promise<T | null> {
  if (!isDevServerProxyAvailable()) return null;
  try {
    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

export interface ResolveAudioStreamOptions {
  skipRustResolve?: boolean;
}

const DIRECT_RUST_BLOCKED_TTL_MS = 20 * 60_000;
let preferWebPoUntilMs = 0;

export function markDirectRustBlocked(): void {
  preferWebPoUntilMs = Date.now() + DIRECT_RUST_BLOCKED_TTL_MS;
}

export function resetDirectRustBlock(): void {
  preferWebPoUntilMs = 0;
}

export function isDirectRustBlocked(): boolean {
  return Date.now() < preferWebPoUntilMs;
}

export async function resolveYtmAudioStream(
  videoId: string,
  quality: StreamAudioQuality = "high_opus",
  forceRefresh = false,
  options?: ResolveAudioStreamOptions,
): Promise<ResolvedAudioStream | null> {
  const cleaned = videoId.trim();
  if (!cleaned || !canResolveAudioStream()) return null;

  const shouldTryRust =
    isTauriRuntime() && !options?.skipRustResolve && !isDirectRustBlocked();

  // In Tauri desktop, try direct Rust first unless direct clients recently tripped
  // YouTube's 1.5MB/EOF PoToken cliff (preferWebPoUntilMs circuit breaker).
  if (shouldTryRust) {
    const rustResolved = await invokeTauriCommand<ResolvedAudioStream | null>(
      "ytm_resolve_audio_stream",
      {
        videoId: cleaned,
        quality,
        forceRefresh,
      },
    );
    if (rustResolved?.streamUrl) {
      return rustResolved;
    }
  }

  try {
    const { resolveYtmStreamWithWebPo } = await import(
      "@/lib/audio/ytm-webpo-resolver"
    );
    const webPoResolved = await resolveYtmStreamWithWebPo(
      cleaned,
      quality,
      forceRefresh,
    );
    if (webPoResolved?.streamUrl) {
      if (shouldTryRust) {
        markDirectRustBlocked();
      }
      return webPoResolved;
    }
  } catch (err) {
    console.error("[MussyAudio] WebPO stream resolution failed:", err);
  }

  if (isTauriRuntime()) {
    return null;
  }

  return fetchDevProxyJson<ResolvedAudioStream | null>(
    `/__mussy_dev/resolve?videoId=${encodeURIComponent(cleaned)}&quality=${encodeURIComponent(quality)}&forceRefresh=${forceRefresh ? "1" : "0"}`,
  );
}

export async function fetchSponsorBlockSegments(
  videoId: string,
  categories: string[],
): Promise<SponsorBlockSegment[]> {
  const cleaned = videoId.trim();
  if (!cleaned || categories.length === 0) return [];

  if (isTauriRuntime()) {
    const res = await invokeTauriCommand<SponsorBlockSegment[]>(
      "fetch_sponsorblock_segments",
      {
        videoId: cleaned,
        categories,
      },
    );
    return Array.isArray(res) ? res : [];
  }

  const res = await fetchDevProxyJson<SponsorBlockSegment[]>(
    `/__mussy_dev/sponsorblock?videoId=${encodeURIComponent(cleaned)}&categories=${encodeURIComponent(categories.join(","))}`,
  );
  return Array.isArray(res) ? res : [];
}

export async function searchAutoEqProfiles(
  query: string,
  limit = 20,
): Promise<AutoEqSearchResult[]> {
  const cleaned = query.trim();
  if (!cleaned) return [];

  if (isTauriRuntime()) {
    const res = await invokeTauriCommand<AutoEqSearchResult[]>(
      "search_autoeq_profiles",
      {
        query: cleaned,
        limit,
      },
    );
    return Array.isArray(res) ? res : [];
  }

  const res = await fetchDevProxyJson<AutoEqSearchResult[]>(
    `/__mussy_dev/autoeq/search?q=${encodeURIComponent(cleaned)}&limit=${limit}`,
  );
  return Array.isArray(res) ? res : [];
}

export async function fetchAutoEqProfile(
  path: string,
  name: string,
): Promise<AutoEqProfile | null> {
  const cleanedPath = path.trim();
  if (!cleanedPath) return null;

  if (isTauriRuntime()) {
    return invokeTauriCommand<AutoEqProfile | null>("fetch_autoeq_profile", {
      path: cleanedPath,
      name: name.trim(),
    });
  }

  return fetchDevProxyJson<AutoEqProfile | null>(
    `/__mussy_dev/autoeq/profile?path=${encodeURIComponent(cleanedPath)}&name=${encodeURIComponent(name.trim())}`,
  );
}
