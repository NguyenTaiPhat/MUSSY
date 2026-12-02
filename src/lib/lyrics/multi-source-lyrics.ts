import {
  fetchLrclibLyrics,
  selectBestLrclibCandidate,
} from "@/lib/lyrics/lrclib";
import { fetchLyricsOvh } from "@/lib/lyrics/lyrics-ovh";
import {
  buildLyricsCandidates,
  cleanArtistName,
  cleanMetadataString,
} from "@/lib/lyrics/normalize-query";
import type { LyricsPayload } from "@/types/player";

export interface MultiSourceLyricsInput {
  trackName: string;
  artistName: string;
  albumName?: string | null;
  durationSec?: number | null;
}

const LRCLIB_SEARCH_URL = "https://lrclib.net/api/search";
const RELAXED_TIMEOUT_MS = 4500;

async function fetchLrclibRelaxedQuery(
  query: string,
  options: {
    expectedTitles: string[];
    expectedArtists: string[];
    durationSec?: number | null;
  },
  userAgent: string,
): Promise<Omit<LyricsPayload, "trackId"> | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(LRCLIB_SEARCH_URL);
    url.searchParams.set("q", trimmed);
    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": userAgent,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(RELAXED_TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const items = (await response.json()) as unknown;
    if (!Array.isArray(items)) return null;

    return selectBestLrclibCandidate(items, {
      expectedTitles: options.expectedTitles,
      expectedArtists: options.expectedArtists,
      durationSec: options.durationSec,
      maxDurationDiffSec: 25,
      strictMetadata: true,
    });
  } catch {
    return null;
  }
}

/**
 * Multi-source free lyrics lookup cascade:
 * 1. Cleaned/extracted candidates via LRCLIB (`/api/get` + `/api/search`)
 * 2. Relaxed LRCLIB `?q=` search strictly verified against expected artist & title
 * 3. Free `Lyrics.ovh` REST API fallback
 */
export async function fetchMultiSourceLyrics(
  input: MultiSourceLyricsInput,
  userAgent: string,
): Promise<Omit<LyricsPayload, "trackId"> | null> {
  const candidates = buildLyricsCandidates(input.trackName, input.artistName);

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i]!;
    const hit = await fetchLrclibLyrics(
      {
        trackName: candidate.trackName,
        artistName: candidate.artistName,
        albumName: i === 0 ? input.albumName : null,
        durationSec: input.durationSec,
      },
      userAgent,
    );
    if (hit) {
      return hit;
    }
  }

  const expectedTitles = Array.from(
    new Set([input.trackName, ...candidates.map((c) => c.trackName)]),
  );
  const expectedArtists = Array.from(
    new Set([input.artistName, ...candidates.map((c) => c.artistName)]),
  );

  const relaxedTitle = cleanMetadataString(input.trackName);
  const relaxedArtist = cleanArtistName(input.artistName);
  const relaxedQuery = [relaxedTitle, relaxedArtist].filter(Boolean).join(" ").trim();
  if (relaxedQuery) {
    const relaxedHit = await fetchLrclibRelaxedQuery(
      relaxedQuery,
      {
        expectedTitles,
        expectedArtists,
        durationSec: input.durationSec,
      },
      userAgent,
    );
    if (relaxedHit) {
      return relaxedHit;
    }
  }

  for (const candidate of candidates) {
    const ovhHit = await fetchLyricsOvh(candidate);
    if (ovhHit) {
      return ovhHit;
    }
  }

  return null;
}
