import { decodeHtmlEntities } from "@/lib/audio/external-adapters";
import { withServerTtlCache } from "@/lib/cache/server-ttl-cache";
import { parsePlayCountText } from "@/lib/catalog/artist-track-filters";
import { sanitizeMediaUrl, type PlayerTrack } from "@/types/player";

export interface ArtistSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  subtitle: string | null;
  subscriberCount?: string | null;
  heroVideoId?: string | null;
  bio: string | null;
  bioSourceName?: string | null;
  bioSourceUrl?: string | null;
  browseId: string | null;
}

export interface RelatedArtist {
  id: string;
  name: string;
  subtitle: string | null;
  avatarUrl: string | null;
  browseId: string | null;
}

interface DescriptionRun {
  text?: string;
  navigationEndpoint?: {
    urlEndpoint?: {
      url?: string;
    };
  };
}

function sanitizeExternalSourceUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    let parsed = new URL(rawUrl.trim());
    if (
      (parsed.hostname === "www.youtube.com" || parsed.hostname === "youtube.com") &&
      parsed.pathname === "/redirect"
    ) {
      const target = parsed.searchParams.get("q");
      if (target) {
        parsed = new URL(target);
      }
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseArtistBioRuns(runs?: DescriptionRun[]): {
  bio: string | null;
  bioSourceName: string | null;
  bioSourceUrl: string | null;
} {
  if (!Array.isArray(runs) || runs.length === 0) {
    return { bio: null, bioSourceName: null, bioSourceUrl: null };
  }

  let endpointUrl: string | null = null;
  let endpointLabel: string | null = null;
  const parts: string[] = [];

  for (const run of runs) {
    const text = typeof run?.text === "string" ? run.text : "";
    const url = sanitizeExternalSourceUrl(run?.navigationEndpoint?.urlEndpoint?.url);
    if (url && !endpointUrl) {
      endpointUrl = url;
      const trimmedText = text.trim();
      if (trimmedText && !/^https?:\/\//i.test(trimmedText)) {
        endpointLabel = trimmedText;
      }
    }
    if (text) {
      parts.push(text);
    }
  }

  const fullText = decodeHtmlEntities(parts.join("")).normalize("NFC").trim();
  if (!fullText) {
    return { bio: null, bioSourceName: null, bioSourceUrl: null };
  }

  // Match trailing attribution lines such as:
  // "Nguồn: Wikipedia (https://vi.wikipedia.org/wiki/...) theo Creative Commons..."
  // or "From Wikipedia (https://en.wikipedia.org/wiki/...) under Creative Commons..."
  const trailingWithUrlRe =
    /(?:\r?\n)+\s*(?:Nguồn|Source|From)\s*:?\s*([^\r\n(]*?)\s*\(?\s*(https?:\/\/[^\s)]+)\s*\)?[^\r\n]*$/i;
  const urlMatch = fullText.match(trailingWithUrlRe);
  if (urlMatch) {
    const cleanBio = fullText.slice(0, urlMatch.index).trim();
    const matchedUrl = sanitizeExternalSourceUrl(urlMatch[2]) ?? endpointUrl;
    const rawName = urlMatch[1]?.replace(/[:\-–—\s]+$/, "").trim() || endpointLabel;
    let sourceName = rawName || null;
    if (!sourceName && matchedUrl) {
      try {
        sourceName = new URL(matchedUrl).hostname.replace(/^www\./, "");
      } catch {
        sourceName = null;
      }
    }
    return {
      bio: cleanBio || fullText,
      bioSourceName: sourceName,
      bioSourceUrl: matchedUrl,
    };
  }

  // Fallback when trailing attribution has no inline URL text, e.g. "Nguồn: Wikipedia" with urlEndpoint
  const trailingLabelOnlyRe =
    /(?:\r?\n)+\s*(?:Nguồn|Source|From)\s*:?\s*([^\r\n(]+?)\s*\(?\s*\)?\s*$/i;
  const labelMatch = fullText.match(trailingLabelOnlyRe);
  if (labelMatch && endpointUrl) {
    const cleanBio = fullText.slice(0, labelMatch.index).trim();
    const rawName = labelMatch[1]?.replace(/[:\-–—\s]+$/, "").trim() || endpointLabel;
    return {
      bio: cleanBio || fullText,
      bioSourceName: rawName || null,
      bioSourceUrl: endpointUrl,
    };
  }

  let fallbackName = endpointLabel;
  if (!fallbackName && endpointUrl) {
    try {
      fallbackName = new URL(endpointUrl).hostname.replace(/^www\./, "");
    } catch {
      fallbackName = null;
    }
  }

  return {
    bio: fullText,
    bioSourceName: fallbackName,
    bioSourceUrl: endpointUrl,
  };
}

export interface ArtistRelease {
  id: string;
  title: string;
  type: "album" | "ep" | "single";
  year: string | null;
  subtitle: string | null;
  coverUrl: string | null;
  browseId: string | null;
  playlistId: string | null;
}

export interface ArtistProfile {
  artist: ArtistSummary;
  tracks: PlayerTrack[];
  albums?: ArtistRelease[];
  singles?: ArtistRelease[];
  videos?: PlayerTrack[];
  relatedArtists?: RelatedArtist[];
}

const SEARCH_TIMEOUT_MS = 6000;
const MAX_PLAYLIST_CONTINUATIONS = 3;
const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

interface BrowsePlaylistEndpoint {
  browseId: string;
  params?: string;
}

function extractPlaylistShelf(
  json: Record<string, unknown>,
): Record<string, unknown> | null {
  const singleSections = (
    (
      (
        (json?.contents as Record<string, unknown> | undefined)
          ?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined
      )?.tabs as Array<{
        tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } };
      }>
    )?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents
  );

  const twoColSections = (
    (
      (json?.contents as Record<string, unknown> | undefined)
        ?.twoColumnBrowseResultsRenderer as Record<string, unknown> | undefined
    )?.secondaryContents as { sectionListRenderer?: { contents?: unknown[] } } | undefined
  )?.sectionListRenderer?.contents;

  for (const sections of [twoColSections, singleSections]) {
    if (!Array.isArray(sections)) continue;
    for (const s of sections) {
      if (!s || typeof s !== "object") continue;
      const shelf =
        ((s as Record<string, unknown>).musicPlaylistShelfRenderer as
          | Record<string, unknown>
          | undefined) ??
        ((s as Record<string, unknown>).musicShelfRenderer as
          | Record<string, unknown>
          | undefined);
      if (shelf) return shelf;
    }
  }
  return null;
}

function extractContinuationToken(
  shelfOrContainer: Record<string, unknown> | null,
  items: unknown[],
): string | null {
  const conts = shelfOrContainer?.continuations;
  if (Array.isArray(conts)) {
    for (const c of conts) {
      const token = (
        (c as Record<string, unknown> | undefined)?.nextContinuationData as
          | { continuation?: string }
          | undefined
      )?.continuation;
      if (token) return token;
    }
  }

  for (let i = items.length - 1; i >= 0; i -= 1) {
    const entry = items[i] as Record<string, unknown> | undefined;
    const token = (
      (
        (entry?.continuationItemRenderer as Record<string, unknown> | undefined)
          ?.continuationEndpoint as Record<string, unknown> | undefined
      )?.continuationCommand as { token?: string } | undefined
    )?.token;
    if (token) return token;
  }

  return null;
}

async function fetchYouTubeMusicPlaylistItems(
  endpoint: BrowsePlaylistEndpoint,
  headers: Record<string, string>,
  clientContext: Record<string, unknown>,
  onRenderer: (renderer: Record<string, unknown>) => void,
): Promise<void> {
  try {
    const res = await fetch("https://music.youtube.com/youtubei/v1/browse", {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: clientContext,
        browseId: endpoint.browseId,
        ...(endpoint.params ? { params: endpoint.params } : {}),
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    if (!res.ok) return;

    const json = (await res.json()) as Record<string, unknown>;
    const shelf = extractPlaylistShelf(json);
    const firstItems = Array.isArray(shelf?.contents) ? shelf.contents : [];
    for (const entry of firstItems) {
      const renderer = (entry as Record<string, unknown> | undefined)
        ?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
      if (renderer) onRenderer(renderer);
    }

    let token = extractContinuationToken(shelf, firstItems);
    let page = 0;

    while (token && page < MAX_PLAYLIST_CONTINUATIONS) {
      page += 1;
      const contRes = await fetch("https://music.youtube.com/youtubei/v1/browse", {
        method: "POST",
        headers,
        body: JSON.stringify({
          context: clientContext,
          continuation: token,
        }),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!contRes.ok) break;

      const contJson = (await contRes.json()) as Record<string, unknown>;
      const playlistCont = (
        contJson?.continuationContents as Record<string, unknown> | undefined
      )?.musicPlaylistShelfContinuation as Record<string, unknown> | undefined;

      const appendedActions = Array.isArray(contJson?.onResponseReceivedActions)
        ? contJson.onResponseReceivedActions
        : [];
      let pageItems: unknown[] = Array.isArray(playlistCont?.contents)
        ? playlistCont.contents
        : [];

      if (pageItems.length === 0) {
        for (const act of appendedActions) {
          const items = (
            (act as Record<string, unknown> | undefined)
              ?.appendContinuationItemsAction as { continuationItems?: unknown[] } | undefined
          )?.continuationItems;
          if (Array.isArray(items) && items.length > 0) {
            pageItems = items;
            break;
          }
        }
      }

      if (pageItems.length === 0) break;

      for (const entry of pageItems) {
        const renderer = (entry as Record<string, unknown> | undefined)
          ?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
        if (renderer) onRenderer(renderer);
      }

      token = extractContinuationToken(playlistCont ?? null, pageItems);
    }
  } catch {
    // Best-effort playlist expansion; landing shelf tracks are still preserved
  }
}

function upscaleArtistAvatar(url: string | null): string | null {
  if (!url) return null;
  return url
    .replace(/=w\d+-h\d+/g, "=w544-h544")
    .replace(/=s\d+-c/g, "=s544-c");
}

function parseDurationFromRuns(text: string): number {
  const match = text.match(/\b(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/);
  if (!match) return 0;
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const mins = Number.parseInt(match[2]!, 10);
  const secs = Number.parseInt(match[3]!, 10);
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || !Number.isFinite(secs)) {
    return 0;
  }
  return hours * 3600 + mins * 60 + secs;
}

function extractDurationFromRenderer(item: Record<string, unknown>): number {
  const fixed = Array.isArray(item.fixedColumns) ? item.fixedColumns : [];
  for (const col of fixed) {
    const renderer = (col as Record<string, unknown> | undefined)
      ?.musicResponsiveListItemFixedColumnRenderer as Record<string, unknown> | undefined;
    const runs = (renderer?.text as { runs?: Array<{ text?: string }> } | undefined)?.runs;
    if (Array.isArray(runs)) {
      const joined = runs.map((r) => r.text ?? "").join("");
      const parsed = parseDurationFromRuns(joined);
      if (parsed > 0) return parsed;
    }
  }

  const flex = Array.isArray(item.flexColumns) ? item.flexColumns : [];
  for (const col of flex) {
    const renderer = (col as Record<string, unknown> | undefined)
      ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
    const runs = (renderer?.text as { runs?: Array<{ text?: string }> } | undefined)?.runs;
    if (Array.isArray(runs)) {
      const joined = runs.map((r) => r.text ?? "").join("");
      const parsed = parseDurationFromRuns(joined);
      if (parsed > 0) return parsed;
    }
  }

  return 0;
}

const PLAY_COUNT_SEGMENT_RE =
  /(?:\b(?:plays?|views?|streams?)\b|lượt\s*(?:phát|xem|nghe))/i;
const RELEASE_YEAR_RE = /\b((?:19|20)\d{2})\b/;

function extractPlayCountAndYearFromRuns(runs: Array<{ text?: string }> | undefined): {
  playCount: number | null;
  playCountText: string | null;
  releaseYear: string | null;
  cleanParts: string[];
} {
  if (!Array.isArray(runs) || runs.length === 0) {
    return {
      playCount: null,
      playCountText: null,
      releaseYear: null,
      cleanParts: [],
    };
  }

  let playCount: number | null = null;
  let playCountText: string | null = null;
  let releaseYear: string | null = null;
  const cleanParts: string[] = [];

  for (const run of runs) {
    const raw = (run?.text ?? "").trim();
    if (!raw || raw === "•" || raw === "·" || raw === "—" || raw === "-") {
      continue;
    }

    if (PLAY_COUNT_SEGMENT_RE.test(raw)) {
      const parsed = parsePlayCountText(raw);
      if (parsed !== null && playCount === null) {
        playCount = parsed;
        playCountText = decodeHtmlEntities(raw);
      }
      continue;
    }

    if (/^(?:19|20)\d{2}$/.test(raw)) {
      if (!releaseYear) releaseYear = raw;
      continue;
    }

    if (!releaseYear) {
      const yrMatch = RELEASE_YEAR_RE.exec(raw);
      if (yrMatch?.[1] && raw.length <= 12) {
        releaseYear = yrMatch[1];
      }
    }

    cleanParts.push(raw);
  }

  return { playCount, playCountText, releaseYear, cleanParts };
}

function extractTrackMetaFromFlexColumns(flex: unknown[]): {
  albumTitle: string | null;
  playCount: number | null;
  playCountText: string | null;
  releaseYear: string | null;
} {
  let playCount: number | null = null;
  let playCountText: string | null = null;
  let releaseYear: string | null = null;
  let albumTitle: string | null = null;

  for (let idx = 1; idx < flex.length; idx += 1) {
    const col = (
      flex[idx] as Record<string, unknown> | undefined
    )?.musicResponsiveListItemFlexColumnRenderer as
      | Record<string, unknown>
      | undefined;
    const runs = (col?.text as { runs?: Array<{ text?: string }> } | undefined)
      ?.runs;
    const extracted = extractPlayCountAndYearFromRuns(runs);
    if (playCount === null && extracted.playCount !== null) {
      playCount = extracted.playCount;
      playCountText = extracted.playCountText;
    }
    if (releaseYear === null && extracted.releaseYear !== null) {
      releaseYear = extracted.releaseYear;
    }
    if (albumTitle === null && extracted.cleanParts.length > 0) {
      const candidate = extracted.cleanParts.join(" · ").trim();
      if (candidate && !/^\d{1,2}:\d{2}$/.test(candidate)) {
        albumTitle = decodeHtmlEntities(candidate);
      }
    }
  }

  return { albumTitle, playCount, playCountText, releaseYear };
}

function mergeTrackMetadata(
  existing: PlayerTrack,
  incoming: {
    durationSec?: number;
    coverUrl?: string | null;
    albumTitle?: string | null;
    releaseYear?: string | null;
    releaseDate?: string | null;
    playCount?: number | null;
    playCountText?: string | null;
  },
): void {
  if (
    existing.durationSec <= 0 &&
    typeof incoming.durationSec === "number" &&
    incoming.durationSec > 0
  ) {
    existing.durationSec = incoming.durationSec;
  }
  if (incoming.coverUrl && existing.coverUrl?.includes("=w120-")) {
    existing.coverUrl = incoming.coverUrl;
  }
  if (!existing.albumTitle && incoming.albumTitle) {
    existing.albumTitle = incoming.albumTitle;
  }
  if (!existing.releaseYear && incoming.releaseYear) {
    existing.releaseYear = incoming.releaseYear;
  }
  if (!existing.releaseDate && incoming.releaseDate) {
    existing.releaseDate = incoming.releaseDate;
  }
  if (
    (existing.playCount === null || existing.playCount === undefined) &&
    typeof incoming.playCount === "number" &&
    Number.isFinite(incoming.playCount)
  ) {
    existing.playCount = incoming.playCount;
  }
  if (!existing.playCountText && incoming.playCountText) {
    existing.playCountText = incoming.playCountText;
  }
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("artist-catalog cannot be called in a browser context");
  }
}

/**
 * Searches for an artist using YouTube Music InnerTube endpoint.
 */
export async function searchArtistSummary(query: string): Promise<ArtistSummary | null> {
  assertServerOnly();
  const trimmed = query.trim();
  if (!trimmed) return null;

  const headers = {
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Origin: "https://music.youtube.com",
  };
  const clientContext = {
    client: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20240101.01.00",
      hl: "vi",
      gl: "VN",
    },
  };

  try {
    // 1. Try unfiltered search first for top-card exact match
    const res = await fetch("https://music.youtube.com/youtubei/v1/search", {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: clientContext,
        query: trimmed,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      const sectionList = (
        json?.contents as Record<string, unknown> | undefined
      )?.tabbedSearchResultsRenderer as Record<string, unknown> | undefined;
      const tabs = Array.isArray(sectionList?.tabs) ? sectionList?.tabs : [];
      const tabContent = (
        tabs[0] as Record<string, unknown> | undefined
      )?.tabRenderer as Record<string, unknown> | undefined;
      const sections = (
        (tabContent?.content as Record<string, unknown> | undefined)
          ?.sectionListRenderer as Record<string, unknown> | undefined
      )?.contents;

      if (Array.isArray(sections)) {
        for (const s of sections) {
          if (!s || typeof s !== "object") continue;
          const card = (s as Record<string, unknown>).musicCardShelfRenderer as Record<string, unknown> | undefined;
          if (!card) continue;

          const titleRuns = (card?.title as { runs?: Array<{ text?: string; navigationEndpoint?: unknown }> })?.runs;
          const firstRun = titleRuns?.[0];
          const endpoint = firstRun?.navigationEndpoint as Record<string, unknown> | undefined;
          const browseConfig = (
            (endpoint?.browseEndpoint as Record<string, unknown> | undefined)
              ?.browseEndpointContextSupportedConfigs as Record<string, unknown> | undefined
          )?.browseEndpointContextMusicConfig as { pageType?: string } | undefined;

          const subtitleRuns = (card?.subtitle as { runs?: Array<{ text?: string }> })?.runs;
          const subtitleText = Array.isArray(subtitleRuns)
            ? subtitleRuns.map((r) => r.text ?? "").join("").trim()
            : "";

          if (
            browseConfig?.pageType === "MUSIC_PAGE_TYPE_ARTIST" ||
            subtitleText.toLowerCase().includes("nghệ sĩ") ||
            subtitleText.toLowerCase().includes("artist")
          ) {
            const browseId =
              (endpoint?.browseEndpoint as { browseId?: string } | undefined)?.browseId ?? null;
            const name = firstRun?.text?.trim() || trimmed;
            const thumbnails = (
              (card?.thumbnail as Record<string, unknown>)
                ?.musicThumbnailRenderer as Record<string, unknown>
            )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
            const avatarUrl = sanitizeMediaUrl(
              upscaleArtistAvatar(thumbnails?.thumbnails?.pop()?.url ?? null),
            );

            return {
              id: browseId || encodeURIComponent(name),
              name: decodeHtmlEntities(name),
              avatarUrl,
              bannerUrl: null,
              subtitle: decodeHtmlEntities(subtitleText),
              bio: null,
              browseId,
            };
          }
        }
      }
    }

    // 2. Fallback to YouTube Music Artists-filtered search (`EgWKAQIgAWoKEAkQChADEBAQBA%3D%3D`)
    const artistRes = await fetch("https://music.youtube.com/youtubei/v1/search", {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: clientContext,
        query: trimmed,
        params: "EgWKAQIgAWoKEAkQChADEBAQBA%3D%3D",
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!artistRes.ok) return null;

    const artistJson = (await artistRes.json()) as Record<string, unknown>;
    const secList = (
      artistJson?.contents as Record<string, unknown> | undefined
    )?.tabbedSearchResultsRenderer as Record<string, unknown> | undefined;
    const tabs = Array.isArray(secList?.tabs) ? secList?.tabs : [];
    const tabContent = (
      tabs[0] as Record<string, unknown> | undefined
    )?.tabRenderer as Record<string, unknown> | undefined;
    const sections = (
      (tabContent?.content as Record<string, unknown> | undefined)
        ?.sectionListRenderer as Record<string, unknown> | undefined
    )?.contents;

    if (!Array.isArray(sections)) return null;

    const candidates: ArtistSummary[] = [];
    for (const s of sections) {
      const shelf = (s as Record<string, unknown>)?.musicShelfRenderer as Record<string, unknown> | undefined;
      if (!shelf || !Array.isArray(shelf.contents)) continue;

      for (const c of shelf.contents) {
        const item = (c as Record<string, unknown>)?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
        if (!item) continue;
        const flex = Array.isArray(item.flexColumns) ? item.flexColumns : [];
        const firstCol = (flex[0] as Record<string, unknown> | undefined)
          ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
        const secondCol = (flex[1] as Record<string, unknown> | undefined)
          ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;

        const name = Array.isArray((firstCol?.text as { runs?: Array<{ text?: string }> })?.runs)
          ? (firstCol!.text as { runs: Array<{ text?: string }> }).runs.map((r) => r.text ?? "").join("").trim()
          : trimmed;
        const subtitleText = Array.isArray((secondCol?.text as { runs?: Array<{ text?: string }> })?.runs)
          ? (secondCol!.text as { runs: Array<{ text?: string }> }).runs.map((r) => r.text ?? "").join("").trim()
          : "";

        const browseId =
          ((item.navigationEndpoint as Record<string, unknown> | undefined)
            ?.browseEndpoint as { browseId?: string } | undefined)?.browseId ?? null;
        const thumbnails = (
          (item.thumbnail as Record<string, unknown>)
            ?.musicThumbnailRenderer as Record<string, unknown>
        )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
        const avatarUrl = sanitizeMediaUrl(
          upscaleArtistAvatar(thumbnails?.thumbnails?.pop()?.url ?? null),
        );

        candidates.push({
          id: browseId || encodeURIComponent(name),
          name: decodeHtmlEntities(name),
          avatarUrl,
          bannerUrl: null,
          subtitle: decodeHtmlEntities(subtitleText) || "Nghệ sĩ",
          bio: null,
          browseId,
        });
      }
    }

    if (candidates.length === 0) return null;
    // Prefer official artist entry with monthly audience stats
    return (
      candidates.find(
        (c) =>
          c.subtitle?.toLowerCase().includes("khán thính giả") ||
          c.subtitle?.toLowerCase().includes("monthly"),
      ) ?? candidates[0]!
    );
  } catch {
    return null;
  }
}

/**
 * Loads the complete artist profile and their tracks from YouTube Music.
 */
export async function getArtistProfile(
  browseIdOrName: string,
): Promise<ArtistProfile | null> {
  const key = `artist:profile:${browseIdOrName.trim().toLowerCase()}`;
  return withServerTtlCache(
    key,
    {
      ttlMs: 15 * 60_000,
      staleMs: 45 * 60_000,
      shouldCache: (val) => Boolean(val && val.tracks.length > 0),
    },
    () => fetchArtistProfileUncached(browseIdOrName),
  );
}

async function fetchArtistProfileUncached(
  browseIdOrName: string,
): Promise<ArtistProfile | null> {
  assertServerOnly();
  const trimmed = decodeURIComponent(browseIdOrName.trim());
  if (!trimmed) return null;

  let browseId: string | null = trimmed.startsWith("UC") ? trimmed : null;
  let artistName = trimmed;
  let avatarUrl: string | null = null;
  let subtitle: string | null = null;

  // If not a browseId, search for artist first
  if (!browseId) {
    const summary = await searchArtistSummary(trimmed);
    if (summary?.browseId) {
      browseId = summary.browseId;
      artistName = summary.name;
      avatarUrl = summary.avatarUrl;
      subtitle = summary.subtitle;
    }
  }

  let bannerUrl: string | null = null;
  let subscriberCount: string | null = null;
  let bio: string | null = null;
  let bioSourceName: string | null = null;
  let bioSourceUrl: string | null = null;
  const tracks: PlayerTrack[] = [];
  const albums: ArtistRelease[] = [];
  const singles: ArtistRelease[] = [];
  const videos: PlayerTrack[] = [];
  const relatedArtists: RelatedArtist[] = [];
  const seenReleaseKeys = new Set<string>();
  const seenRelatedKeys = new Set<string>();
  const seenVideoShelfIds = new Set<string>();
  const seenVideoIds = new Set<string>();
  const trackIndexByVideoId = new Map<string, number>();

  function parseResponsiveItem(
    item: Record<string, unknown> | null | undefined,
    defaultArtist: string,
    appendIfMissing = true,
  ): void {
    if (!item) return;
    const flex = Array.isArray(item.flexColumns) ? item.flexColumns : [];
    if (flex.length === 0) return;

    const firstCol = (
      flex[0] as Record<string, unknown> | undefined
    )?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
    const titleRuns = (firstCol?.text as { runs?: Array<{ text?: string }> })?.runs;
    const title = Array.isArray(titleRuns)
      ? titleRuns.map((r) => r.text ?? "").join("").trim()
      : "";

    const extractedMeta = extractTrackMetaFromFlexColumns(flex);

    let videoId =
      typeof item?.playlistItemData === "object" && item?.playlistItemData
        ? (item.playlistItemData as { videoId?: string })?.videoId
        : undefined;

    if (!videoId) {
      const overlayPlay = (
        item?.overlay as Record<string, unknown>
      )?.musicItemThumbnailOverlayRenderer as Record<string, unknown>;
      const playBtn = (
        overlayPlay?.content as Record<string, unknown>
      )?.musicPlayButtonRenderer as Record<string, unknown>;
      const endpoint = (
        playBtn?.playNavigationEndpoint as Record<string, unknown>
      )?.watchEndpoint as { videoId?: string } | undefined;
      videoId = endpoint?.videoId;
    }

    if (!videoId) {
      const ep = (
        item?.navigationEndpoint as Record<string, unknown>
      )?.watchEndpoint as { videoId?: string } | undefined;
      videoId = ep?.videoId;
    }

    if (!videoId && Array.isArray(titleRuns) && titleRuns[0]) {
      const ep = (titleRuns[0] as { navigationEndpoint?: { watchEndpoint?: { videoId?: string } } })
        ?.navigationEndpoint?.watchEndpoint;
      videoId = ep?.videoId;
    }

    if (!videoId || !SAFE_VIDEO_ID_RE.test(videoId) || !title) {
      return;
    }

    const parsedDuration = extractDurationFromRenderer(item);
    const thumbnails = (
      (item?.thumbnail as Record<string, unknown>)
        ?.musicThumbnailRenderer as Record<string, unknown>
    )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
    const rawThumb =
      thumbnails?.thumbnails?.pop()?.url ??
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const thumbUrl = sanitizeMediaUrl(upscaleArtistAvatar(rawThumb) ?? rawThumb);

    if (seenVideoIds.has(videoId)) {
      const existingIdx = trackIndexByVideoId.get(videoId);
      if (existingIdx !== undefined) {
        mergeTrackMetadata(tracks[existingIdx]!, {
          durationSec: parsedDuration,
          coverUrl: thumbUrl,
          albumTitle: extractedMeta.albumTitle,
          releaseYear: extractedMeta.releaseYear,
          playCount: extractedMeta.playCount,
          playCountText: extractedMeta.playCountText,
        });
      }
      return;
    }

    if (!appendIfMissing) {
      return;
    }

    seenVideoIds.add(videoId);
    trackIndexByVideoId.set(videoId, tracks.length);

    tracks.push({
      id: `ext:youtube_embed:${videoId}`,
      slug: `youtube-${videoId}`,
      title: decodeHtmlEntities(title),
      artistId: null,
      artistName: decodeHtmlEntities(defaultArtist),
      artistBio: null,
      albumId: null,
      albumTitle: extractedMeta.albumTitle,
      releaseYear: extractedMeta.releaseYear,
      releaseDate: null,
      playCount: extractedMeta.playCount,
      playCountText: extractedMeta.playCountText,
      durationSec: parsedDuration,
      coverUrl: thumbUrl,
      audioSourceType: "youtube_embed",
      sourceProvider: "youtube_embed",
      licenseType: "youtube_official",
      licenseAttribution: "Official YouTube Embedded Player",
      audioPath: null,
      externalStreamUrl: null,
      externalVideoId: videoId,
      externalId: videoId,
      isDownloadable: false,
      mood: null,
      bpm: null,
    });
  }

  // 1. If browseId is available, browse artist discography
  if (browseId) {
    const browseHeaders = {
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Origin: "https://music.youtube.com",
    };
    const browseContext = {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20240101.01.00",
        hl: "vi",
        gl: "VN",
      },
    };

    try {
      const res = await fetch("https://music.youtube.com/youtubei/v1/browse", {
        method: "POST",
        headers: browseHeaders,
        body: JSON.stringify({
          context: browseContext,
          browseId,
        }),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });

      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        const header = (
          json?.header as Record<string, unknown> | undefined
        )?.musicImmersiveHeaderRenderer as Record<string, unknown> | undefined ??
          (json?.header as Record<string, unknown> | undefined)
            ?.musicVisualHeaderRenderer as Record<string, unknown> | undefined;

        if (header) {
          const headerTitle = (header.title as { runs?: Array<{ text?: string }> })?.runs?.[0]?.text;
          if (headerTitle) {
            artistName = headerTitle.trim();
          }
          const parsedBio = parseArtistBioRuns(
            (header.description as { runs?: DescriptionRun[] } | undefined)?.runs,
          );
          if (parsedBio.bio) {
            bio = parsedBio.bio;
            bioSourceName = parsedBio.bioSourceName;
            bioSourceUrl = parsedBio.bioSourceUrl;
          }
          const subBtn = (
            header.subscriptionButton as Record<string, unknown> | undefined
          )?.subscribeButtonRenderer as Record<string, unknown> | undefined;
          const subTextRuns = (
            (subBtn?.subscriberCountText as { runs?: Array<{ text?: string }> } | undefined)?.runs ??
            (subBtn?.longSubscriberCountText as { runs?: Array<{ text?: string }> } | undefined)?.runs
          );
          if (Array.isArray(subTextRuns) && subTextRuns.length > 0) {
            const subJoined = subTextRuns.map((r) => r.text ?? "").join("").trim();
            if (subJoined) {
              subscriberCount = decodeHtmlEntities(subJoined);
            }
          }
          const bannerThumbs = (
            (header.thumbnail as Record<string, unknown>)
              ?.musicThumbnailRenderer as Record<string, unknown>
          )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
          bannerUrl = sanitizeMediaUrl(bannerThumbs?.thumbnails?.pop()?.url ?? null);
          const fgThumbs = (
            (header.foregroundThumbnail as Record<string, unknown>)
              ?.musicThumbnailRenderer as Record<string, unknown>
          )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
          const fgAvatar = sanitizeMediaUrl(
            upscaleArtistAvatar(fgThumbs?.thumbnails?.pop()?.url ?? null),
          );
          if (!avatarUrl) {
            avatarUrl = fgAvatar ?? sanitizeMediaUrl(upscaleArtistAvatar(bannerUrl));
          }
        }

        const secList = (
          (json?.contents as Record<string, unknown> | undefined)
            ?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined
        )?.tabs as Array<{ tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }>;
        const sections = secList?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents;
        let allSongsEndpoint: BrowsePlaylistEndpoint | null = null;

        if (Array.isArray(sections)) {
          // Discover the artist's full "All Songs" playlist endpoint first so studio tracks appear at top
          for (const s of sections) {
            if (!s || typeof s !== "object") continue;
            const shelf = (s as Record<string, unknown>).musicShelfRenderer as
              | Record<string, unknown>
              | undefined;
            const bottomEp = (
              shelf?.bottomEndpoint as Record<string, unknown> | undefined
            )?.browseEndpoint as
              | { browseId?: string; params?: string }
              | undefined;
            if (bottomEp?.browseId) {
              allSongsEndpoint = {
                browseId: bottomEp.browseId,
                params: bottomEp.params,
              };
              break;
            }
          }

          if (allSongsEndpoint) {
            await fetchYouTubeMusicPlaylistItems(
              allSongsEndpoint,
              browseHeaders,
              browseContext,
              (renderer) => parseResponsiveItem(renderer, artistName),
            );
          }

          for (const s of sections) {
            if (!s || typeof s !== "object") continue;
            const secObj = s as Record<string, unknown>;

            const shelf = secObj.musicShelfRenderer as Record<string, unknown> | undefined;
            if (shelf && Array.isArray(shelf.contents)) {
              for (const item of shelf.contents) {
                parseResponsiveItem(
                  (item as Record<string, unknown>)?.musicResponsiveListItemRenderer as Record<string, unknown>,
                  artistName,
                );
              }
            }

            const carousel = secObj.musicCarouselShelfRenderer as Record<string, unknown> | undefined;
            if (carousel && Array.isArray(carousel.contents)) {
              const headerRuns = (
                (
                  (carousel.header as Record<string, unknown> | undefined)
                    ?.musicCarouselShelfBasicHeaderRenderer as Record<string, unknown> | undefined
                )?.title as { runs?: Array<{ text?: string }> } | undefined
              )?.runs;
              const carouselTitle = (
                Array.isArray(headerRuns)
                  ? headerRuns.map((r) => r.text ?? "").join("").trim()
                  : ""
              ).toLowerCase();
              const isAlbumsShelf =
                carouselTitle.includes("album");
              const isSinglesShelf =
                carouselTitle.includes("single") ||
                carouselTitle.includes("đĩa đơn") ||
                carouselTitle.includes("đĩa nhạc") ||
                carouselTitle.includes("release") ||
                carouselTitle.includes("ep");
              const isVideosShelf = carouselTitle.includes("video");
              const isRelatedArtistsShelf =
                carouselTitle.includes("fans might also like") ||
                carouselTitle.includes("người hâm mộ") ||
                carouselTitle.includes("nghệ sĩ liên quan") ||
                carouselTitle.includes("related") ||
                carouselTitle.includes("tương tự");

              for (const item of carousel.contents) {
                if (!item || typeof item !== "object") continue;
                const cItem = item as Record<string, unknown>;
                parseResponsiveItem(
                  cItem.musicResponsiveListItemRenderer as Record<string, unknown>,
                  artistName,
                );

                const twoRow = cItem.musicTwoRowItemRenderer as Record<string, unknown> | undefined;
                if (twoRow) {
                  const navEp = twoRow.navigationEndpoint as Record<string, unknown> | undefined;
                  const watchEp = navEp?.watchEndpoint as { videoId?: string } | undefined;
                  const releaseBrowseEp = navEp?.browseEndpoint as { browseId?: string } | undefined;
                  const playOverlay = (
                    twoRow.thumbnailOverlay as Record<string, unknown> | undefined
                  )?.musicItemThumbnailOverlayRenderer as Record<string, unknown> | undefined;
                  const playBtn = (
                    playOverlay?.content as Record<string, unknown> | undefined
                  )?.musicPlayButtonRenderer as Record<string, unknown> | undefined;
                  const playNavEp = playBtn?.playNavigationEndpoint as
                    | Record<string, unknown>
                    | undefined;
                  const playEp = playNavEp?.watchEndpoint as { videoId?: string } | undefined;
                  const playListEp = playNavEp?.watchPlaylistEndpoint as
                    | { playlistId?: string }
                    | undefined;

                  const titleRuns = (twoRow.title as { runs?: Array<{ text?: string }> })?.runs;
                  const itemTitle = Array.isArray(titleRuns)
                    ? titleRuns.map((r) => r.text ?? "").join("").trim()
                    : "";
                  const subtitleRuns = (twoRow.subtitle as { runs?: Array<{ text?: string }> })?.runs;
                  const itemSubtitle = Array.isArray(subtitleRuns)
                    ? subtitleRuns.map((r) => r.text ?? "").join("").trim()
                    : "";

                  const twoRowThumbs = (
                    (twoRow.thumbnailRenderer as Record<string, unknown> | undefined)
                      ?.musicThumbnailRenderer as Record<string, unknown> | undefined
                  )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
                  const rawTwoThumb = twoRowThumbs?.thumbnails?.pop()?.url ?? null;

                  // Collect Album / EP / Single release cards
                  if (
                    (isAlbumsShelf || isSinglesShelf) &&
                    itemTitle &&
                    (releaseBrowseEp?.browseId || playListEp?.playlistId)
                  ) {
                    const releaseKey =
                      releaseBrowseEp?.browseId ??
                      playListEp?.playlistId ??
                      itemTitle.toLowerCase();
                    if (!seenReleaseKeys.has(releaseKey)) {
                      seenReleaseKeys.add(releaseKey);
                      const yearMatch = itemSubtitle.match(/\b(19|20)\d{2}\b/);
                      const lowerSub = itemSubtitle.toLowerCase();
                      const releaseType: ArtistRelease["type"] =
                        lowerSub.includes("ep")
                          ? "ep"
                          : lowerSub.includes("đĩa đơn") || lowerSub.includes("single")
                            ? "single"
                            : isAlbumsShelf ||
                                lowerSub.includes("album") ||
                                /^\d{4}$/.test(lowerSub.trim())
                              ? "album"
                              : "single";
                      const releaseEntry: ArtistRelease = {
                        id: releaseKey,
                        title: decodeHtmlEntities(itemTitle),
                        type: releaseType,
                        year: yearMatch ? yearMatch[0] : null,
                        subtitle: decodeHtmlEntities(itemSubtitle) || null,
                        coverUrl: sanitizeMediaUrl(
                          upscaleArtistAvatar(rawTwoThumb) ?? rawTwoThumb,
                        ),
                        browseId: releaseBrowseEp?.browseId ?? null,
                        playlistId: playListEp?.playlistId ?? null,
                      };
                      if (releaseType === "album" || isAlbumsShelf) {
                        albums.push(releaseEntry);
                      } else {
                        singles.push(releaseEntry);
                      }
                    }
                  }

                  // Collect Related Artists (circular avatar shelf)
                  if (
                    isRelatedArtistsShelf &&
                    itemTitle &&
                    releaseBrowseEp?.browseId &&
                    releaseBrowseEp.browseId.startsWith("UC")
                  ) {
                    const relId = releaseBrowseEp.browseId;
                    if (!seenRelatedKeys.has(relId)) {
                      seenRelatedKeys.add(relId);
                      relatedArtists.push({
                        id: relId,
                        name: decodeHtmlEntities(itemTitle),
                        subtitle: decodeHtmlEntities(itemSubtitle) || null,
                        avatarUrl: sanitizeMediaUrl(
                          upscaleArtistAvatar(rawTwoThumb) ?? rawTwoThumb,
                        ),
                        browseId: relId,
                      });
                    }
                  }

                  const vid = watchEp?.videoId || playEp?.videoId;
                  const twoRowMeta = extractPlayCountAndYearFromRuns(subtitleRuns);
                  const cleanTwoRowSub =
                    twoRowMeta.cleanParts.length > 0
                      ? decodeHtmlEntities(twoRowMeta.cleanParts.join(" · "))
                      : null;

                  // Collect dedicated 16:9 Music Videos shelf
                  if (
                    isVideosShelf &&
                    vid &&
                    SAFE_VIDEO_ID_RE.test(vid) &&
                    !seenVideoShelfIds.has(vid) &&
                    itemTitle
                  ) {
                    seenVideoShelfIds.add(vid);
                    const videoThumb = sanitizeMediaUrl(
                      rawTwoThumb ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                    );
                    videos.push({
                      id: `ext:youtube_embed:${vid}`,
                      slug: `youtube-${vid}`,
                      title: decodeHtmlEntities(itemTitle),
                      artistId: null,
                      artistName: decodeHtmlEntities(artistName),
                      artistBio: null,
                      albumId: null,
                      albumTitle: cleanTwoRowSub,
                      releaseYear: twoRowMeta.releaseYear,
                      releaseDate: null,
                      playCount: twoRowMeta.playCount,
                      playCountText: twoRowMeta.playCountText,
                      durationSec: 0,
                      coverUrl: videoThumb,
                      audioSourceType: "youtube_embed",
                      sourceProvider: "youtube_embed",
                      licenseType: "youtube_official",
                      licenseAttribution: "Official YouTube Embedded Player",
                      audioPath: null,
                      externalStreamUrl: null,
                      externalVideoId: vid,
                      externalId: vid,
                      isDownloadable: false,
                      mood: null,
                      bpm: null,
                    });
                  }

                  if (vid && SAFE_VIDEO_ID_RE.test(vid) && itemTitle) {
                    const existingIdx = trackIndexByVideoId.get(vid);
                    if (existingIdx !== undefined) {
                      mergeTrackMetadata(tracks[existingIdx]!, {
                        albumTitle: cleanTwoRowSub,
                        releaseYear: twoRowMeta.releaseYear,
                        playCount: twoRowMeta.playCount,
                        playCountText: twoRowMeta.playCountText,
                      });
                    } else if (!seenVideoIds.has(vid)) {
                      seenVideoIds.add(vid);
                      trackIndexByVideoId.set(vid, tracks.length);
                      const fallbackThumb =
                        rawTwoThumb ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
                      const thumbUrl = sanitizeMediaUrl(
                        upscaleArtistAvatar(fallbackThumb) ?? fallbackThumb,
                      );

                      tracks.push({
                        id: `ext:youtube_embed:${vid}`,
                        slug: `youtube-${vid}`,
                        title: decodeHtmlEntities(itemTitle),
                        artistId: null,
                        artistName: decodeHtmlEntities(artistName),
                        artistBio: null,
                        albumId: null,
                        albumTitle: cleanTwoRowSub,
                        releaseYear: twoRowMeta.releaseYear,
                        releaseDate: null,
                        playCount: twoRowMeta.playCount,
                        playCountText: twoRowMeta.playCountText,
                        durationSec: 0,
                        coverUrl: thumbUrl,
                        audioSourceType: "youtube_embed",
                        sourceProvider: "youtube_embed",
                        licenseType: "youtube_official",
                        licenseAttribution: "Official YouTube Embedded Player",
                        audioPath: null,
                        externalStreamUrl: null,
                        externalVideoId: vid,
                        externalId: vid,
                        isDownloadable: false,
                        mood: null,
                        bpm: null,
                      });
                    }
                  }
                }
              }
            }
          }
        }
      }
    } catch {
      // Fall through to search query if browse fails
    }
  }

  // 2. Enrich durations from YouTube Music Songs & Videos search (since browse omits track durations)
  const hasMissingDuration = tracks.some((t) => t.durationSec <= 0);
  if (tracks.length < 15 || hasMissingDuration) {
    const searchHeaders = {
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Origin: "https://music.youtube.com",
    };
    const searchContext = {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20240101.01.00",
        hl: "vi",
        gl: "VN",
      },
    };

    const searchQueries: Array<{ q: string; params?: string }> = [
      { q: artistName, params: "EgWKAQIIAWoKEAkQChADEBAQBA%3D%3D" },
      { q: artistName, params: "EgWKAQIQAWoKEAkQChADEBAQBA%3D%3D" },
    ];
    if (tracks.length < 10) {
      searchQueries.push({ q: `${artistName} bài hát` });
    }

    const durationByTitle = new Map<string, number>();

    const settled = await Promise.allSettled(
      searchQueries.map((sq) =>
        fetch("https://music.youtube.com/youtubei/v1/search", {
          method: "POST",
          headers: searchHeaders,
          body: JSON.stringify({
            context: searchContext,
            query: sq.q,
            ...(sq.params ? { params: sq.params } : {}),
          }),
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        }).then((r) => (r.ok ? (r.json() as Promise<Record<string, unknown>>) : null)),
      ),
    );

    const shouldAppendNewTracks = tracks.length < 15;
    for (const outcome of settled) {
      if (outcome.status !== "fulfilled" || !outcome.value) continue;
      const json = outcome.value;
      const secList = (
        (json?.contents as Record<string, unknown> | undefined)
          ?.tabbedSearchResultsRenderer as Record<string, unknown> | undefined
      )?.tabs as Array<{ tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }>;
      const sections = secList?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents;
      if (!Array.isArray(sections)) continue;

      for (const s of sections) {
        const shelf = (s as Record<string, unknown>)?.musicShelfRenderer as Record<string, unknown> | undefined;
        const itemSec = (s as Record<string, unknown>)?.itemSectionRenderer as Record<string, unknown> | undefined;
        const contents = (shelf?.contents ?? itemSec?.contents) as unknown[];
        if (!Array.isArray(contents)) continue;

        for (const entry of contents) {
          const item = (entry as Record<string, unknown>)?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
          if (!item) continue;

          // Record title -> duration lookup so browse items with different videoIds still receive real duration
          const flex = Array.isArray(item.flexColumns) ? item.flexColumns : [];
          const firstCol = (flex[0] as Record<string, unknown> | undefined)
            ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
          const titleText = Array.isArray((firstCol?.text as { runs?: Array<{ text?: string }> })?.runs)
            ? (firstCol!.text as { runs: Array<{ text?: string }> }).runs.map((r) => r.text ?? "").join("").trim()
            : "";
          const dur = extractDurationFromRenderer(item);
          if (titleText && dur > 0) {
            const norm = normalizeTitleKey(titleText);
            if (norm && !durationByTitle.has(norm)) {
              durationByTitle.set(norm, dur);
            }
          }

          parseResponsiveItem(item, artistName, shouldAppendNewTracks);
        }
      }
    }

    // Backfill remaining tracks by normalized title match
    for (const t of tracks) {
      if (t.durationSec <= 0) {
        const matched = durationByTitle.get(normalizeTitleKey(t.title));
        if (matched && matched > 0) {
          t.durationSec = matched;
        }
      }
    }
  }

  // Enrich missing releaseYear from matching Artist Albums/Singles cards (without inventing play counts)
  if (tracks.length > 0 && (albums.length > 0 || singles.length > 0)) {
    const yearByTitleKey = new Map<string, string>();
    for (const rel of [...albums, ...singles]) {
      if (!rel.year) continue;
      const key = normalizeTitleKey(rel.title);
      if (key && !yearByTitleKey.has(key)) {
        yearByTitleKey.set(key, rel.year);
      }
    }
    if (yearByTitleKey.size > 0) {
      for (const t of tracks) {
        if (t.releaseYear) continue;
        const byAlbum = t.albumTitle
          ? yearByTitleKey.get(normalizeTitleKey(t.albumTitle))
          : undefined;
        const byTitle = yearByTitleKey.get(normalizeTitleKey(t.title));
        const matchedYear = byAlbum ?? byTitle;
        if (matchedYear) {
          t.releaseYear = matchedYear;
        }
      }
    }
  }

  const heroVideoId =
    videos[0]?.externalVideoId ?? tracks[0]?.externalVideoId ?? null;

  const artistSummary: ArtistSummary = {
    id: browseId || encodeURIComponent(artistName),
    name: decodeHtmlEntities(artistName),
    avatarUrl,
    bannerUrl,
    subtitle: subtitle || "Nghệ sĩ",
    subscriberCount,
    heroVideoId,
    bio: bio ? decodeHtmlEntities(bio) : null,
    bioSourceName,
    bioSourceUrl,
    browseId,
  };

  return {
    artist: artistSummary,
    tracks,
    albums,
    singles,
    videos,
    relatedArtists,
  };
}

/**
 * Fetches full tracklist for a specific Album / EP / Single release from YouTube Music.
 */
export async function getArtistReleaseTracks(input: {
  browseId?: string | null;
  playlistId?: string | null;
  artistName?: string | null;
  albumTitle?: string | null;
  coverUrl?: string | null;
}): Promise<PlayerTrack[]> {
  const targetBrowseId =
    input.browseId?.trim() ||
    (input.playlistId?.trim()
      ? input.playlistId.trim().startsWith("VL")
        ? input.playlistId.trim()
        : `VL${input.playlistId.trim()}`
      : null);
  if (!targetBrowseId) {
    return [];
  }

  return withServerTtlCache(
    `artist:release:${targetBrowseId}`,
    {
      ttlMs: 20 * 60_000,
      staleMs: 60 * 60_000,
      shouldCache: (items) => items.length > 0,
    },
    () => fetchArtistReleaseTracksUncached(targetBrowseId, input),
  );
}

async function fetchArtistReleaseTracksUncached(
  targetBrowseId: string,
  input: {
    artistName?: string | null;
    albumTitle?: string | null;
    coverUrl?: string | null;
  },
): Promise<PlayerTrack[]> {

  const browseHeaders = {
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Origin: "https://music.youtube.com",
  };
  const browseContext = {
    client: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20240101.01.00",
      hl: "vi",
      gl: "VN",
    },
  };

  const tracks: PlayerTrack[] = [];
  const seen = new Set<string>();
  const defaultArtist = input.artistName?.trim() || "Artist";
  const defaultAlbum = input.albumTitle?.trim() || null;
  const fallbackCover = sanitizeMediaUrl(input.coverUrl ?? null);

  await fetchYouTubeMusicPlaylistItems(
    { browseId: targetBrowseId },
    browseHeaders,
    browseContext,
    (item) => {
      if (!item) return;
      const flexCols = item.flexColumns as Array<Record<string, unknown>> | undefined;
      if (!Array.isArray(flexCols) || flexCols.length === 0) return;

      const titleCol = flexCols[0]?.musicResponsiveListItemFlexColumnRenderer as
        | Record<string, unknown>
        | undefined;
      const titleRuns = (titleCol?.text as { runs?: Array<Record<string, unknown>> })?.runs;
      const titleRun = titleRuns?.[0];
      const title = (titleRun?.text as string | undefined)?.trim();

      let videoId = (
        (titleRun?.navigationEndpoint as Record<string, unknown> | undefined)
          ?.watchEndpoint as { videoId?: string } | undefined
      )?.videoId;

      if (!videoId) {
        const overlay = (
          item.overlay as Record<string, unknown> | undefined
        )?.musicItemThumbnailOverlayRenderer as Record<string, unknown> | undefined;
        const playBtn = (
          overlay?.content as Record<string, unknown> | undefined
        )?.musicPlayButtonRenderer as Record<string, unknown> | undefined;
        videoId = (
          (playBtn?.playNavigationEndpoint as Record<string, unknown> | undefined)
            ?.watchEndpoint as { videoId?: string } | undefined
        )?.videoId;
      }

      if (!videoId) {
        const playlistData = item.playlistItemData as { videoId?: string } | undefined;
        videoId = playlistData?.videoId;
      }

      if (!videoId || !SAFE_VIDEO_ID_RE.test(videoId) || !title || seen.has(videoId)) {
        return;
      }
      seen.add(videoId);

      const durationSec = extractDurationFromRenderer(item);
      const releaseItemMeta = extractTrackMetaFromFlexColumns(flexCols);
      const thumbs = (
        (item.thumbnail as Record<string, unknown> | undefined)
          ?.musicThumbnailRenderer as Record<string, unknown> | undefined
      )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
      const rawThumb = thumbs?.thumbnails?.pop()?.url ?? null;
      const coverUrl =
        sanitizeMediaUrl(upscaleArtistAvatar(rawThumb) ?? rawThumb) ??
        fallbackCover ??
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      tracks.push({
        id: `ext:youtube_embed:${videoId}`,
        slug: `youtube-${videoId}`,
        title: decodeHtmlEntities(title),
        artistId: null,
        artistName: decodeHtmlEntities(defaultArtist),
        artistBio: null,
        albumId: targetBrowseId,
        albumTitle: defaultAlbum
          ? decodeHtmlEntities(defaultAlbum)
          : releaseItemMeta.albumTitle,
        releaseYear: releaseItemMeta.releaseYear,
        releaseDate: null,
        playCount: releaseItemMeta.playCount,
        playCountText: releaseItemMeta.playCountText,
        durationSec,
        coverUrl,
        audioSourceType: "youtube_embed",
        sourceProvider: "youtube_embed",
        licenseType: "youtube_official",
        licenseAttribution: "Official YouTube Embedded Player",
        audioPath: null,
        externalStreamUrl: null,
        externalVideoId: videoId,
        externalId: videoId,
        isDownloadable: false,
        mood: null,
        bpm: null,
      });
    },
  );

  return tracks;
}
