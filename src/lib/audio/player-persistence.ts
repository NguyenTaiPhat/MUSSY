import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { playbackSessionSchema } from "@/lib/validators/auth";
import {
  isUuid,
  sanitizeMediaUrl,
  type PlayerTrack,
  type RepeatMode,
} from "@/types/player";
import type { z } from "zod";

export const PLAYER_STORAGE_KEY = "mussy:player-state:v1";
export const MAX_PERSISTED_QUEUE_LENGTH = 200;

export interface PersistedPlayerSnapshot {
  currentTrack: PlayerTrack | null;
  queue: PlayerTrack[];
  queueIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  isMuted: boolean;
  crossfadeSeconds: number;
  gaplessEnabled: boolean;
  updatedAt: number;
}

export type PlaybackSessionPayload = z.infer<typeof playbackSessionSchema>;

const VALID_AUDIO_SOURCE_TYPES = new Set([
  "supabase_storage",
  "external_licensed",
  "youtube_embed",
]);

const VALID_SOURCE_PROVIDERS = new Set([
  "admin_upload",
  "cc0_seed",
  "audius",
  "archive_org",
  "jamendo",
  "youtube_embed",
  "deezer",
  "itunes",
  "direct_url",
  "local",
]);

const VALID_LICENSE_TYPES = new Set([
  "owned",
  "cc0",
  "cc_by",
  "cc_by_sa",
  "public_domain",
  "licensed",
  "youtube_official",
]);

const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampFiniteNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function clampFiniteInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function normalizeRepeatMode(value: unknown): RepeatMode {
  if (value === "all" || value === "one") {
    return value;
  }
  return "off";
}

/**
 * Validates and sanitizes a raw track payload loaded from untrusted storage.
 */
export function sanitizePersistedTrack(raw: unknown): PlayerTrack | null {
  if (!isRecord(raw)) return null;

  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const slug = typeof raw.slug === "string" ? raw.slug.trim() : "";
  const title = typeof raw.title === "string" ? raw.title : "";
  const artistName = typeof raw.artistName === "string" ? raw.artistName : "";
  const audioSourceType = raw.audioSourceType;
  const sourceProvider = raw.sourceProvider;
  const licenseType = raw.licenseType;

  if (
    !id ||
    !slug ||
    !title ||
    !artistName ||
    typeof audioSourceType !== "string" ||
    !VALID_AUDIO_SOURCE_TYPES.has(audioSourceType) ||
    typeof sourceProvider !== "string" ||
    !VALID_SOURCE_PROVIDERS.has(sourceProvider) ||
    typeof licenseType !== "string" ||
    !VALID_LICENSE_TYPES.has(licenseType)
  ) {
    return null;
  }

  const externalVideoId =
    typeof raw.externalVideoId === "string" &&
    SAFE_VIDEO_ID_RE.test(raw.externalVideoId)
      ? raw.externalVideoId
      : null;

  const track: PlayerTrack = {
    id,
    slug,
    title,
    artistId: typeof raw.artistId === "string" ? raw.artistId : null,
    artistName,
    albumId: typeof raw.albumId === "string" ? raw.albumId : null,
    durationSec: clampFiniteNumber(raw.durationSec, 0, 86400, 0),
    coverUrl: upgradeArtworkUrl(
      typeof raw.coverUrl === "string" ? raw.coverUrl : null,
    ),
    audioSourceType: audioSourceType as PlayerTrack["audioSourceType"],
    sourceProvider: sourceProvider as PlayerTrack["sourceProvider"],
    licenseType: licenseType as PlayerTrack["licenseType"],
    isDownloadable:
      typeof raw.isDownloadable === "boolean" ? raw.isDownloadable : false,
  };

  if (raw.artistBio !== undefined) {
    track.artistBio = typeof raw.artistBio === "string" ? raw.artistBio : null;
  }
  if (raw.albumTitle !== undefined) {
    track.albumTitle =
      typeof raw.albumTitle === "string" ? raw.albumTitle : null;
  }
  if (raw.licenseAttribution !== undefined) {
    track.licenseAttribution =
      typeof raw.licenseAttribution === "string"
        ? raw.licenseAttribution
        : null;
  }
  if (raw.audioPath !== undefined) {
    track.audioPath = sanitizeMediaUrl(
      typeof raw.audioPath === "string" ? raw.audioPath : null,
    );
  }
  if (raw.externalStreamUrl !== undefined) {
    track.externalStreamUrl = sanitizeMediaUrl(
      typeof raw.externalStreamUrl === "string" ? raw.externalStreamUrl : null,
    );
  }
  if (raw.externalVideoId !== undefined) {
    track.externalVideoId = externalVideoId;
  }
  if (raw.externalId !== undefined) {
    track.externalId =
      typeof raw.externalId === "string" ? raw.externalId : null;
  }
  if (raw.isDownloadable !== undefined) {
    track.isDownloadable = Boolean(raw.isDownloadable);
  }
  if (typeof raw.isPreview === "boolean") {
    track.isPreview = raw.isPreview;
  }
  if (raw.mood !== undefined) {
    track.mood = typeof raw.mood === "string" ? raw.mood : null;
  }
  if (raw.bpm !== undefined) {
    track.bpm =
      typeof raw.bpm === "number" && Number.isFinite(raw.bpm)
        ? raw.bpm
        : null;
  }

  return track;
}

/**
 * Safely persists the client playback snapshot to `localStorage`.
 * Never throws in SSR, private browsing, or storage quota exhaustion.
 */
export function savePlayerSnapshot(snapshot: PersistedPlayerSnapshot): void {
  if (typeof window === "undefined") return;

  try {
    const truncatedQueue = snapshot.queue.slice(0, MAX_PERSISTED_QUEUE_LENGTH);
    const normalized: PersistedPlayerSnapshot = {
      currentTrack: snapshot.currentTrack,
      queue: truncatedQueue,
      queueIndex:
        truncatedQueue.length === 0
          ? 0
          : clampFiniteInt(snapshot.queueIndex, 0, truncatedQueue.length - 1, 0),
      positionSec: clampFiniteNumber(snapshot.positionSec, 0, 86400, 0),
      shuffle: Boolean(snapshot.shuffle),
      repeatMode: normalizeRepeatMode(snapshot.repeatMode),
      volume: clampFiniteNumber(snapshot.volume, 0, 1, 0.85),
      isMuted: Boolean(snapshot.isMuted),
      crossfadeSeconds: clampFiniteInt(snapshot.crossfadeSeconds, 0, 12, 0),
      gaplessEnabled: Boolean(snapshot.gaplessEnabled),
      updatedAt:
        typeof snapshot.updatedAt === "number" &&
        Number.isFinite(snapshot.updatedAt)
          ? snapshot.updatedAt
          : Date.now(),
    };

    window.localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Loads, validates, and sanitizes the persisted client playback snapshot.
 */
export function loadPlayerSnapshot(): PersistedPlayerSnapshot | null {
  if (typeof window === "undefined") return null;

  let rawJson: string | null = null;
  try {
    rawJson = window.localStorage.getItem(PLAYER_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!rawJson) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;

  const rawQueue = Array.isArray(parsed.queue) ? parsed.queue : [];
  const queue: PlayerTrack[] = [];
  for (const item of rawQueue) {
    if (queue.length >= MAX_PERSISTED_QUEUE_LENGTH) break;
    const sanitized = sanitizePersistedTrack(item);
    if (sanitized) {
      queue.push(sanitized);
    }
  }

  const queueIndex =
    queue.length === 0
      ? 0
      : clampFiniteInt(
          typeof parsed.queueIndex === "number"
            ? Math.trunc(parsed.queueIndex)
            : 0,
          0,
          queue.length - 1,
          0,
        );

  return {
    currentTrack: sanitizePersistedTrack(parsed.currentTrack),
    queue,
    queueIndex,
    positionSec: clampFiniteNumber(parsed.positionSec, 0, 86400, 0),
    shuffle: typeof parsed.shuffle === "boolean" ? parsed.shuffle : false,
    repeatMode: normalizeRepeatMode(parsed.repeatMode),
    volume: clampFiniteNumber(parsed.volume, 0, 1, 0.85),
    isMuted: typeof parsed.isMuted === "boolean" ? parsed.isMuted : false,
    crossfadeSeconds: clampFiniteInt(parsed.crossfadeSeconds, 0, 12, 0),
    gaplessEnabled:
      typeof parsed.gaplessEnabled === "boolean" ? parsed.gaplessEnabled : true,
    updatedAt:
      typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : Date.now(),
  };
}

/**
 * Converts client player state into a server-validated `/api/me/playback-session`
 * payload by filtering non-UUID (`ext:*`) items and keeping `queue_index` valid.
 */
export function toServerPlaybackSessionPayload(params: {
  currentTrack: PlayerTrack | null;
  queue: PlayerTrack[];
  queueIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
}): PlaybackSessionPayload {
  const uuidEntries = params.queue
    .map((track, originalIndex) => ({ track, originalIndex }))
    .filter((entry) => isUuid(entry.track.id))
    .slice(0, MAX_PERSISTED_QUEUE_LENGTH);

  const queue_track_ids = uuidEntries.map((entry) => entry.track.id);

  const currentTrackIsUuid =
    params.currentTrack !== null && isUuid(params.currentTrack.id);
  const current_track_id = currentTrackIsUuid ? params.currentTrack!.id : null;

  let queue_index = 0;
  if (queue_track_ids.length > 0) {
    let resolvedIndex = -1;

    if (current_track_id !== null) {
      resolvedIndex = uuidEntries.findIndex(
        (entry) =>
          entry.originalIndex === params.queueIndex &&
          entry.track.id === current_track_id,
      );
      if (resolvedIndex < 0) {
        resolvedIndex = uuidEntries.findIndex(
          (entry) => entry.track.id === current_track_id,
        );
      }
    }

    if (resolvedIndex < 0) {
      resolvedIndex = uuidEntries.findIndex(
        (entry) => entry.originalIndex >= params.queueIndex,
      );
    }

    queue_index = Math.max(
      0,
      Math.min(queue_track_ids.length - 1, resolvedIndex >= 0 ? resolvedIndex : 0),
    );
  }

  const position_sec =
    current_track_id === null
      ? 0
      : clampFiniteNumber(params.positionSec, 0, 86400, 0);

  return {
    current_track_id,
    queue_track_ids,
    queue_index,
    position_sec,
    shuffle: Boolean(params.shuffle),
    repeat_mode: normalizeRepeatMode(params.repeatMode),
  };
}
