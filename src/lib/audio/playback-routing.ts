import type { PlayerTrack } from "@/types/player";

export interface YouTubeRoutingOptions {
  isTauri: boolean;
  canUseDevProxy?: boolean;
  directAudioEnabled: boolean;
  preferVideoPlayback: boolean;
  fallbackTrackIds?: Record<string, true>;
}

const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function getSafeYouTubeVideoId(
  audioSourceType: string | undefined,
  externalVideoId: string | null | undefined,
): string | null {
  if (audioSourceType !== "youtube_embed" || !externalVideoId) {
    return null;
  }
  const trimmed = externalVideoId.trim();
  return SAFE_VIDEO_ID_RE.test(trimmed) ? trimmed : null;
}

export function shouldUseYouTubeIframe(
  track:
    | Pick<PlayerTrack, "id" | "audioSourceType" | "externalVideoId">
    | null
    | undefined,
  options: YouTubeRoutingOptions,
): boolean {
  const videoId = getSafeYouTubeVideoId(
    track?.audioSourceType,
    track?.externalVideoId,
  );
  if (!track || !videoId) return false;
  if (!options.isTauri && !options.canUseDevProxy) return true;
  if (options.preferVideoPlayback) return true;
  if (!options.directAudioEnabled) return true;
  if (options.fallbackTrackIds?.[track.id]) return true;
  return false;
}

export function isCorsEnabledAudioSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return true;
  }
  try {
    const base =
      typeof window !== "undefined" ? window.location.origin : "http://localhost";
    const parsed = new URL(trimmed, base);
    if (
      parsed.protocol === "mussy-local:" ||
      parsed.protocol === "mussy-stream:" ||
      parsed.hostname === "mussy-local.localhost" ||
      parsed.hostname === "mussy-stream.localhost"
    ) {
      return true;
    }
    if (typeof window !== "undefined" && window.location.origin) {
      return parsed.origin === window.location.origin;
    }
    return false;
  } catch {
    return false;
  }
}

export function isProxiedStreamUrl(src: string | null | undefined): boolean {
  if (!src) return false;
  if (src.startsWith("/__mussy_dev/stream")) {
    return true;
  }
  try {
    const parsed = new URL(src);
    return (
      parsed.protocol === "mussy-stream:" ||
      parsed.hostname === "mussy-stream.localhost" ||
      parsed.pathname.startsWith("/__mussy_dev/stream")
    );
  } catch {
    return false;
  }
}
