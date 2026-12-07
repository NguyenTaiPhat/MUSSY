"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ensureKaraokeLines,
  findActiveLyricIndex,
  parseLrc,
} from "@/lib/lyrics/lrc-parser";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { LyricsPayload, PlayerTrack, SyncedLyricLine } from "@/types/player";

const lyricsPayloadCache = new Map<string, LyricsPayload | null>();

export function clearTrackLyricsCache() {
  lyricsPayloadCache.clear();
}

export interface UseTrackLyricsOptions {
  titleOverride?: string;
  artistOverride?: string;
  enabled?: boolean;
}

export function useTrackLyrics(
  track: PlayerTrack | null,
  options: UseTrackLyricsOptions = {},
) {
  const { titleOverride, artistOverride, enabled = true } = options;
  const customLyrics = useUserLibraryStore((s) =>
    track ? s.customLyricsByTrackId[track.id] ?? null : null,
  );
  const offsetSec = useUserLibraryStore((s) =>
    track ? s.lyricsOffsetByTrackId[track.id] ?? 0 : 0,
  );

  const [lyricsState, setLyricsState] = useState<{
    key: string | null;
    payload: LyricsPayload | null;
  }>({ key: null, payload: null });

  const trackId = track?.id ?? null;
  const trackVideoId = track?.externalVideoId ?? "";
  const queryTitle = titleOverride ?? track?.title ?? "";
  const queryArtist = artistOverride ?? track?.artistName ?? "";
  const trackAlbum = track?.albumTitle ?? "";
  const liveDuration = usePlaybackProgressStore((s) =>
    track && s.trackId === track.id && s.durationSec > 0
      ? Math.round(s.durationSec)
      : 0,
  );
  const trackDuration =
    liveDuration > 0 ? liveDuration : Math.round(track?.durationSec ?? 0);
  const requestKey =
    enabled && trackId
      ? `${trackId}::${queryTitle}::${queryArtist}::${trackDuration}`
      : null;
  const cachedPayload =
    requestKey && lyricsPayloadCache.has(requestKey)
      ? lyricsPayloadCache.get(requestKey) ?? null
      : undefined;

  useEffect(() => {
    if (!trackId || !requestKey || lyricsPayloadCache.has(requestKey)) {
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (queryTitle) params.set("title", queryTitle);
    if (queryArtist) params.set("artist", queryArtist);
    if (trackAlbum) params.set("album", trackAlbum);
    if (trackDuration > 0) params.set("duration", String(trackDuration));
    if (trackVideoId) params.set("videoId", trackVideoId);

    fetch(
      `/api/tracks/${encodeURIComponent(trackId)}/lyrics?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: LyricsPayload | null } | null) => {
        if (controller.signal.aborted) return;
        const resolved = json?.data ?? null;
        lyricsPayloadCache.set(requestKey, resolved);
        setLyricsState({
          key: requestKey,
          payload: resolved,
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLyricsState({
          key: requestKey,
          payload: null,
        });
      });

    return () => {
      controller.abort();
    };
  }, [
    trackId,
    requestKey,
    queryTitle,
    queryArtist,
    trackAlbum,
    trackDuration,
    trackVideoId,
  ]);

  const loading =
    Boolean(requestKey) &&
    cachedPayload === undefined &&
    lyricsState.key !== requestKey &&
    !customLyrics;
  const customSynced = useMemo(
    () => (customLyrics ? parseLrc(customLyrics) : []),
    [customLyrics],
  );
  const payload =
    cachedPayload !== undefined
      ? cachedPayload
      : lyricsState.key === requestKey
        ? lyricsState.payload
        : null;
  const syncedLines = useMemo(
    () =>
      customSynced.length > 0
        ? customSynced
        : payload?.format === "lrc"
          ? payload.syncedLines
          : [],
    [customSynced, payload],
  );
  const karaokeLines = useMemo(
    () =>
      ensureKaraokeLines(syncedLines, trackDuration > 0 ? trackDuration : null),
    [syncedLines, trackDuration],
  );
  const hasExactWordTiming = useMemo(
    () => syncedLines.some((line) => line.wordTimingSource === "exact"),
    [syncedLines],
  );

  return {
    loading,
    payload,
    customLyrics,
    customSynced,
    syncedLines,
    karaokeLines,
    hasExactWordTiming,
    offsetSec,
    hasSyncedLyrics: syncedLines.length > 0,
    queryTitle,
    queryArtist,
  };
}

/**
 * Isolated hook returning the active/next synced lyric lines (including word timings)
 * for floating overlays while limiting outer container work.
 */
export function useActiveSyncedLyricPreview(track: PlayerTrack | null): {
  current: string | null;
  next: string | null;
  currentLine: SyncedLyricLine | null;
  offsetSec: number;
} {
  const { karaokeLines, offsetSec } = useTrackLyrics(track, {
    enabled: Boolean(track),
  });
  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);

  if (!track || karaokeLines.length === 0) {
    return { current: null, next: null, currentLine: null, offsetSec: 0 };
  }

  const isTrackMatched =
    currentTrackId === track.id &&
    (!progressTrackId || progressTrackId === track.id);
  const activeTimeSec = isTrackMatched ? currentTimeSec : 0;
  const activeIndex = findActiveLyricIndex(
    karaokeLines,
    activeTimeSec * 1000 - offsetSec * 1000,
  );

  if (activeIndex < 0) {
    const first = karaokeLines[0] ?? null;
    return {
      current: first?.text ?? null,
      next: karaokeLines[1]?.text ?? null,
      currentLine: first,
      offsetSec,
    };
  }

  const active = karaokeLines[activeIndex] ?? null;
  return {
    current: active?.text ?? null,
    next: karaokeLines[activeIndex + 1]?.text ?? null,
    currentLine: active,
    offsetSec,
  };
}

export function useActiveSyncedLyricLine(track: PlayerTrack | null) {
  return useActiveSyncedLyricPreview(track).current;
}
