import type { LyricsPayload } from "@/types/player";

const LYRICS_OVH_BASE = "https://api.lyrics.ovh/v1";
const LYRICS_OVH_TIMEOUT_MS = 4000;

/**
 * Fetches plain-text lyrics from free no-key `api.lyrics.ovh`.
 * Returns `null` cleanly on 404, timeout, or network failure.
 */
export async function fetchLyricsOvh(params: {
  trackName: string;
  artistName: string;
}): Promise<Omit<LyricsPayload, "trackId"> | null> {
  const trackName = params.trackName.trim();
  const artistName = params.artistName.trim();
  if (!trackName || !artistName) {
    return null;
  }

  try {
    const url = `${LYRICS_OVH_BASE}/${encodeURIComponent(artistName)}/${encodeURIComponent(trackName)}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(LYRICS_OVH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as { lyrics?: unknown } | null;
    const rawLyrics =
      typeof payload?.lyrics === "string" ? payload.lyrics.trim() : "";
    if (!rawLyrics) {
      return null;
    }

    // Lyrics.ovh sometimes includes a "Paroles de la chanson ..." header line
    const normalized = rawLyrics
      .replace(/^Paroles de la chanson .+?\r?\n/i, "")
      .replace(/\r\n/g, "\n")
      .trim();

    if (!normalized) {
      return null;
    }

    return {
      found: true,
      format: "plain",
      plainText: normalized,
      syncedLines: [],
      language: "en",
      isInstrumental: false,
      sourceProvider: "lyrics_ovh",
      rightsAttribution: "Lyrics provided via Lyrics.ovh",
    };
  } catch {
    return null;
  }
}
