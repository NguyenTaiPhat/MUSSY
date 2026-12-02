import { parseLrc } from "@/lib/lyrics/lrc-parser";
import { isArtistMatch, isTitleMatch } from "@/lib/lyrics/normalize-query";
import type { LyricsPayload } from "@/types/player";

export interface FetchLrclibParams {
  trackName: string;
  artistName: string;
  albumName?: string | null;
  durationSec?: number | null;
}

interface LrclibRecord {
  id?: unknown;
  trackName?: unknown;
  artistName?: unknown;
  duration?: unknown;
  instrumental?: unknown;
  plainLyrics?: unknown;
  syncedLyrics?: unknown;
  lang?: unknown;
}

const LRCLIB_GET_URL = "https://lrclib.net/api/get";
const LRCLIB_SEARCH_URL = "https://lrclib.net/api/search";
const LRCLIB_TIMEOUT_MS = 5000;
const LRCLIB_ATTRIBUTION = "Lyrics provided via LRCLIB";
const MAX_DURATION_DIFF_SEC = 15;

export interface NormalizedLrclibEntry {
  payload: Omit<LyricsPayload, "trackId">;
  duration: number | null;
  trackName: string | null;
  artistName: string | null;
}

export function normalizeLrclibRecord(raw: unknown): NormalizedLrclibEntry | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const record = raw as LrclibRecord;
  const syncedSource =
    typeof record.syncedLyrics === "string" ? record.syncedLyrics : "";
  const syncedLines = syncedSource ? parseLrc(syncedSource) : [];
  const plainRaw =
    typeof record.plainLyrics === "string" ? record.plainLyrics.trim() : "";
  const isInstrumental = record.instrumental === true;

  if (syncedLines.length === 0 && !plainRaw && !isInstrumental) {
    return null;
  }

  const format = syncedLines.length > 0 ? "lrc" : "plain";
  const plainText =
    plainRaw ||
    (syncedLines.length > 0
      ? syncedLines.map((line) => line.text).join("\n")
      : null);
  const language =
    typeof record.lang === "string" && record.lang.trim()
      ? record.lang.trim()
      : "en";
  const duration =
    typeof record.duration === "number" && Number.isFinite(record.duration)
      ? record.duration
      : null;
  const trackName =
    typeof record.trackName === "string" && record.trackName.trim()
      ? record.trackName.trim()
      : null;
  const artistName =
    typeof record.artistName === "string" && record.artistName.trim()
      ? record.artistName.trim()
      : null;

  return {
    duration,
    trackName,
    artistName,
    payload: {
      found: true,
      format,
      plainText,
      syncedLines,
      language,
      isInstrumental,
      sourceProvider: "lrclib",
      rightsAttribution: LRCLIB_ATTRIBUTION,
    },
  };
}

function recordMatchesMetadata(
  entry: NormalizedLrclibEntry,
  expectedTitles: string[],
  expectedArtists: string[],
  strictFields = false,
): boolean {
  if (strictFields && (!entry.artistName || !entry.trackName)) {
    return false;
  }
  if (entry.artistName && !isArtistMatch(expectedArtists, entry.artistName)) {
    return false;
  }
  if (entry.trackName && !isTitleMatch(expectedTitles, entry.trackName)) {
    return false;
  }
  return true;
}

export function selectBestLrclibCandidate(
  items: unknown[],
  options: {
    expectedTitles: string[];
    expectedArtists: string[];
    durationSec?: number | null;
    maxDurationDiffSec?: number;
    strictMetadata?: boolean;
  },
): Omit<LyricsPayload, "trackId"> | null {
  const maxDiff = options.maxDurationDiffSec ?? MAX_DURATION_DIFF_SEC;
  const candidates = items
    .map((item) => normalizeLrclibRecord(item))
    .filter(
      (entry): entry is NormalizedLrclibEntry =>
        entry !== null &&
        recordMatchesMetadata(
          entry,
          options.expectedTitles,
          options.expectedArtists,
          options.strictMetadata,
        ),
    );

  if (candidates.length === 0) {
    return null;
  }

  if (
    typeof options.durationSec === "number" &&
    Number.isFinite(options.durationSec) &&
    options.durationSec > 0
  ) {
    let bestWithinWindow: NormalizedLrclibEntry | null = null;
    let bestDiff = Infinity;

    for (const candidate of candidates) {
      if (candidate.duration === null) continue;
      const diff = Math.abs(candidate.duration - options.durationSec);
      if (
        diff <= maxDiff &&
        (diff < bestDiff ||
          (diff === bestDiff &&
            candidate.payload.format === "lrc" &&
            bestWithinWindow?.payload.format !== "lrc"))
      ) {
        bestDiff = diff;
        bestWithinWindow = candidate;
      }
    }

    if (bestWithinWindow) {
      return bestWithinWindow.payload;
    }

    if (options.strictMetadata) {
      // Reject wild duration mismatches when relaxed search had to guess
      const hasAnyReasonableDuration = candidates.some(
        (c) => c.duration === null || Math.abs(c.duration - options.durationSec!) <= 35,
      );
      if (!hasAnyReasonableDuration) {
        return null;
      }
    }
  }

  return candidates[0]?.payload ?? null;
}

async function fetchJsonWithTimeout(
  url: URL,
  userAgent: string,
): Promise<{ status: number; ok: boolean; data: unknown } | null> {
  try {
    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": userAgent,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(LRCLIB_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { status: response.status, ok: false, data: null };
    }

    const data: unknown = await response.json();
    return { status: response.status, ok: true, data };
  } catch {
    return null;
  }
}

/**
 * Fetches synchronized or plain lyrics from LRCLIB (`/api/get` with `/api/search` fallback).
 * Never throws on network errors, timeouts, or malformed payloads; returns `null` instead.
 */
export async function fetchLrclibLyrics(
  params: FetchLrclibParams,
  userAgent: string,
): Promise<Omit<LyricsPayload, "trackId"> | null> {
  const trackName = params.trackName.trim();
  const artistName = params.artistName.trim();
  if (!trackName || !artistName) {
    return null;
  }

  const getUrl = new URL(LRCLIB_GET_URL);
  getUrl.searchParams.set("track_name", trackName);
  getUrl.searchParams.set("artist_name", artistName);

  const albumName = params.albumName?.trim();
  if (albumName) {
    getUrl.searchParams.set("album_name", albumName);
  }

  if (
    typeof params.durationSec === "number" &&
    Number.isFinite(params.durationSec) &&
    params.durationSec > 0
  ) {
    getUrl.searchParams.set("duration", String(Math.round(params.durationSec)));
  }

  const getResult = await fetchJsonWithTimeout(getUrl, userAgent);
  if (!getResult) {
    return null;
  }

  if (getResult.ok) {
    const normalized = normalizeLrclibRecord(getResult.data);
    if (
      normalized &&
      recordMatchesMetadata(normalized, [trackName], [artistName], false)
    ) {
      return normalized.payload;
    }
  } else if (getResult.status !== 404) {
    return null;
  }

  const searchUrl = new URL(LRCLIB_SEARCH_URL);
  searchUrl.searchParams.set("track_name", trackName);
  searchUrl.searchParams.set("artist_name", artistName);

  const searchResult = await fetchJsonWithTimeout(searchUrl, userAgent);
  if (!searchResult || !searchResult.ok || !Array.isArray(searchResult.data)) {
    return null;
  }

  return selectBestLrclibCandidate(searchResult.data, {
    expectedTitles: [trackName],
    expectedArtists: [artistName],
    durationSec: params.durationSec,
  });
}
