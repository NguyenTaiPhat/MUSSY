import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import type { PlaybackStatus, PlayerTrack } from "@/types/player";

export interface MediaSessionHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onSeekTo?: (seekTimeSec: number) => void;
  onSeekBackward?: (offsetSec: number) => void;
  onSeekForward?: (offsetSec: number) => void;
}

export interface MediaSessionStateInput {
  status: PlaybackStatus;
  durationSec: number;
  positionSec: number;
  playbackRate?: number;
}

const DEFAULT_SEEK_OFFSET_SEC = 10;

function getMediaSession(): MediaSession | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return null;
  }
  return navigator.mediaSession ?? null;
}

function resolveArtworkUrl(coverUrl: string | null | undefined): string | null {
  const safe = upgradeArtworkUrl(coverUrl);
  if (!safe) return null;

  if (safe.startsWith("/")) {
    if (
      typeof window !== "undefined" &&
      window.location?.origin &&
      window.location.origin !== "null"
    ) {
      return `${window.location.origin}${safe}`;
    }
    return safe;
  }

  return safe;
}

function toMediaSessionPlaybackState(
  status: PlaybackStatus,
): MediaSessionPlaybackState {
  switch (status) {
    case "playing":
    case "loading":
    case "buffering":
    case "retrying":
      return "playing";
    case "paused":
      return "paused";
    case "idle":
    case "error":
      return "none";
  }
}

/**
 * Synchronizes `navigator.mediaSession.metadata` with the active track.
 * Safe no-op in SSR or unsupported browsers.
 */
export function syncMediaSessionMetadata(track: PlayerTrack | null): void {
  const mediaSession = getMediaSession();
  if (!mediaSession) return;

  try {
    if (!track) {
      mediaSession.metadata = null;
      return;
    }

    if (typeof MediaMetadata === "undefined") {
      return;
    }

    const artworkUrl = resolveArtworkUrl(track.coverUrl);
    const artwork: MediaImage[] = artworkUrl ? [{ src: artworkUrl }] : [];

    mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle ?? "",
      artwork,
    });
  } catch {
    // Ignore unsupported MediaMetadata environments
  }
}

/**
 * Synchronizes `navigator.mediaSession.playbackState` and position state safely.
 */
export function syncMediaSessionState({
  status,
  durationSec,
  positionSec,
  playbackRate = 1,
}: MediaSessionStateInput): void {
  const mediaSession = getMediaSession();
  if (!mediaSession) return;

  try {
    mediaSession.playbackState = toMediaSessionPlaybackState(status);
  } catch {
    // Ignore read-only playbackState errors
  }

  if (typeof mediaSession.setPositionState !== "function") {
    return;
  }

  const safeDuration =
    Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  if (safeDuration <= 0) {
    return;
  }

  const clampedPosition = Number.isFinite(positionSec)
    ? Math.min(safeDuration, Math.max(0, positionSec))
    : 0;
  const safeRate =
    Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;

  try {
    mediaSession.setPositionState({
      duration: safeDuration,
      playbackRate: safeRate,
      position: clampedPosition,
    });
  } catch {
    // Ignore invalid MediaPositionState errors
  }
}

/**
 * Binds hardware/OS media control action handlers and returns a cleanup function.
 */
export function bindMediaSessionHandlers(
  handlers: MediaSessionHandlers,
): () => void {
  const mediaSession = getMediaSession();
  if (!mediaSession || typeof mediaSession.setActionHandler !== "function") {
    return () => {};
  }

  const entries: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
    ["play", handlers.onPlay ? () => handlers.onPlay?.() : null],
    ["pause", handlers.onPause ? () => handlers.onPause?.() : null],
    [
      "previoustrack",
      handlers.onPrevious ? () => handlers.onPrevious?.() : null,
    ],
    ["nexttrack", handlers.onNext ? () => handlers.onNext?.() : null],
    [
      "seekto",
      handlers.onSeekTo
        ? (details) => {
            if (
              typeof details?.seekTime === "number" &&
              Number.isFinite(details.seekTime)
            ) {
              handlers.onSeekTo?.(Math.max(0, details.seekTime));
            }
          }
        : null,
    ],
    [
      "seekbackward",
      handlers.onSeekBackward
        ? (details) => {
            const offset =
              typeof details?.seekOffset === "number" &&
              Number.isFinite(details.seekOffset) &&
              details.seekOffset > 0
                ? details.seekOffset
                : DEFAULT_SEEK_OFFSET_SEC;
            handlers.onSeekBackward?.(offset);
          }
        : null,
    ],
    [
      "seekforward",
      handlers.onSeekForward
        ? (details) => {
            const offset =
              typeof details?.seekOffset === "number" &&
              Number.isFinite(details.seekOffset) &&
              details.seekOffset > 0
                ? details.seekOffset
                : DEFAULT_SEEK_OFFSET_SEC;
            handlers.onSeekForward?.(offset);
          }
        : null,
    ],
  ];

  for (const [action, fn] of entries) {
    try {
      mediaSession.setActionHandler(action, fn);
    } catch {
      // Action may be unsupported on current browser/OS
    }
  }

  return () => {
    const activeSession = getMediaSession();
    if (
      !activeSession ||
      typeof activeSession.setActionHandler !== "function"
    ) {
      return;
    }

    for (const [action] of entries) {
      try {
        activeSession.setActionHandler(action, null);
      } catch {
        // Ignore cleanup errors for unsupported actions
      }
    }
  };
}
