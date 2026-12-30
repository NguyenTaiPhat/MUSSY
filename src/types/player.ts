import type {
  AudioSourceTypeDb,
  LicenseTypeDb,
  SourceProviderDb,
} from "@/types/database";

export type RepeatMode = "off" | "all" | "one";

export type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "buffering"
  | "retrying"
  | "error";

export type ExtendedSourceProvider =
  | SourceProviderDb
  | "deezer"
  | "itunes"
  | "direct_url"
  | "local";

export interface PlayerTrack {
  id: string;
  slug: string;
  title: string;
  artistId: string | null;
  artistName: string;
  artistBio?: string | null;
  albumId: string | null;
  albumTitle?: string | null;
  releaseYear?: string | null;
  releaseDate?: string | null;
  playCount?: number | null;
  playCountText?: string | null;
  durationSec: number;
  coverUrl: string | null;
  audioSourceType: AudioSourceTypeDb;
  sourceProvider: ExtendedSourceProvider;
  licenseType: LicenseTypeDb;
  licenseAttribution?: string | null;
  audioPath?: string | null;
  externalStreamUrl?: string | null;
  externalVideoId?: string | null;
  externalId?: string | null;
  isDownloadable: boolean;
  isPreview?: boolean;
  mood?: string | null;
  bpm?: number | null;
}

export interface PlaybackDescriptor {
  trackId: string;
  sourceType: AudioSourceTypeDb;
  streamUrl: string | null;
  videoId: string | null;
  mimeType: string | null;
  sourceProvider: ExtendedSourceProvider;
  licenseType: LicenseTypeDb;
  licenseAttribution: string | null;
  expiresAt: string | null;
}

export interface SyncedLyricWord {
  startMs: number;
  endMs: number;
  text: string;
  suffix?: string;
}

export interface SyncedLyricLine {
  timeMs: number;
  text: string;
  endTimeMs?: number;
  words?: SyncedLyricWord[];
  wordTimingSource?: "exact" | "estimated";
}

export interface LyricsPayload {
  found: boolean;
  trackId: string;
  format: "lrc" | "plain";
  plainText: string | null;
  syncedLines: SyncedLyricLine[];
  language: string;
  isInstrumental: boolean;
  sourceProvider: "manual" | "lrclib" | "ytmusic" | "netease" | "simpmusic" | "lyrics_ovh";
  rightsAttribution: string | null;
}

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const RASTER_IMAGE_DATA_URL_RE =
  /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const STRICT_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Sanitizes a media URL for safe client rendering and audio loading.
 * Allows relative `/...` paths (excluding protocol-relative `//` and backslashes),
 * valid `https:` URLs, Tauri's `mussy-local` audio scheme, and raster base64 cover art.
 */
export function sanitizeMediaUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;

  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed) || trimmed.includes("\\")) {
    return null;
  }

  if (RASTER_IMAGE_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const isLocalScheme =
      parsed.protocol === "mussy-local:" ||
      parsed.protocol === "mussy-stream:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "mussy-local.localhost" ||
          parsed.hostname === "mussy-stream.localhost"));
    if (
      (!isLocalScheme && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Checks whether a string is a valid RFC 4122 UUID.
 */
export function isUuid(value: string): boolean {
  if (typeof value !== "string") return false;
  return STRICT_UUID_RE.test(value);
}
