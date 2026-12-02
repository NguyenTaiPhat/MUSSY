import { getExternalMediaConfig } from "@/lib/env";
import {
  EXTERNAL_PROVIDERS,
  type ExternalProvider,
  type ExternalSourceFilter,
} from "@/lib/validators/playback";
import type { LicenseTypeDb } from "@/types/database";
import {
  sanitizeMediaUrl,
  type PlaybackDescriptor,
  type PlayerTrack,
} from "@/types/player";

export interface ExternalProviderStatus {
  provider: ExternalProvider;
  status: "ok" | "unconfigured" | "error";
  count: number;
  message?: string;
}

export interface ExternalProviderSearchResult {
  status: ExternalProviderStatus;
  tracks: PlayerTrack[];
}

export interface ExternalSearchAllResult {
  tracks: PlayerTrack[];
  providers: ExternalProviderStatus[];
}

const DEFAULT_DURATION_SEC = 180;
const SEARCH_TIMEOUT_MS = 4500;
const ARCHIVE_METADATA_TIMEOUT_MS = 4000;
const ARCHIVE_METADATA_CONCURRENCY_CAP = 5;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  "#39": "'",
  lt: "<",
  gt: ">",
};

const HTML_ENTITY_RE = /&(?:amp|quot|apos|#39|lt|gt|#\d+|#x[0-9a-fA-F]+);/gi;
const ISO_DURATION_RE =
  /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i;
const SAFE_EXTERNAL_ID_RE = /^[A-Za-z0-9._@-]{1,128}$/;
const SAFE_YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function isSafeExternalId(id: string): boolean {
  return Boolean(
    id && id !== "." && !id.includes("..") && SAFE_EXTERNAL_ID_RE.test(id),
  );
}

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("external-adapters cannot be called in a browser context");
  }
}

/**
 * Decodes common HTML entities returned by external APIs without double-unescaping.
 */
export function decodeHtmlEntities(input: string): string {
  if (!input) return "";
  return input.replace(HTML_ENTITY_RE, (entity) => {
    const inner = entity.slice(1, -1).toLowerCase();
    const mapped = NAMED_HTML_ENTITIES[inner];
    if (mapped !== undefined) {
      return mapped;
    }

    let codePoint = -1;
    if (inner.startsWith("#x")) {
      codePoint = Number.parseInt(inner.slice(2), 16);
    } else if (inner.startsWith("#")) {
      codePoint = Number.parseInt(inner.slice(1), 10);
    }

    if (
      Number.isInteger(codePoint) &&
      codePoint >= 0x20 &&
      codePoint <= 0x10ffff &&
      !(codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) {
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return entity;
      }
    }

    return entity;
  });
}

/**
 * Parses an ISO-8601 duration (e.g. `PT3M45S`) into whole seconds, defaulting to 180s.
 */
export function parseIso8601Duration(iso: string | null | undefined): number {
  if (typeof iso !== "string") return DEFAULT_DURATION_SEC;
  const trimmed = iso.trim();
  if (!trimmed) return DEFAULT_DURATION_SEC;

  const match = ISO_DURATION_RE.exec(trimmed);
  if (!match) return DEFAULT_DURATION_SEC;

  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);

  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  if (!Number.isFinite(total) || total <= 0) {
    return DEFAULT_DURATION_SEC;
  }

  return Math.max(1, Math.round(total));
}

function sanitizeErrorMessage(
  err: unknown,
  secrets: Array<string | null | undefined>,
): string {
  let msg = err instanceof Error ? err.message : String(err);
  msg = msg
    .replace(/([?&](?:key|client_id)=)[^&\s]+/gi, "$1[REDACTED]")
    .trim();

  for (const secret of secrets) {
    if (secret && secret.length > 0) {
      msg = msg.split(secret).join("[REDACTED]");
    }
  }

  if (!msg) return "Upstream request failed";
  return msg.length > 180 ? `${msg.slice(0, 177)}...` : msg;
}

async function fetchProviderJson(
  url: string,
  secrets: Array<string | null | undefined>,
  timeoutMs = SEARCH_TIMEOUT_MS,
): Promise<{ ok: true; data: unknown } | { ok: false; message: string }> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errJson = (await response.json()) as {
          error?: { message?: unknown };
          message?: unknown;
        } | null;
        const rawDetail =
          typeof errJson?.error?.message === "string"
            ? errJson.error.message
            : typeof errJson?.message === "string"
              ? errJson.message
              : "";
        if (rawDetail.trim()) {
          detail = `: ${sanitizeErrorMessage(rawDetail, secrets)}`;
        }
      } catch {
        // Ignore non-JSON error responses
      }
      return { ok: false, message: `Upstream HTTP ${response.status}${detail}` };
    }

    const data: unknown = await response.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, message: sanitizeErrorMessage(err, secrets) };
  }
}

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit)) return 8;
  return Math.max(1, Math.min(20, Math.round(limit)));
}

function normalizeDuration(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_DURATION_SEC;
  }
  return Math.max(1, Math.round(num));
}

function firstString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) {
        return entry.trim();
      }
    }
  }
  return null;
}

function parseArchiveDuration(length: unknown): number {
  if (typeof length === "number") {
    return normalizeDuration(length);
  }
  if (typeof length !== "string") {
    return DEFAULT_DURATION_SEC;
  }

  const trimmed = length.trim();
  if (!trimmed) return DEFAULT_DURATION_SEC;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return normalizeDuration(Number(trimmed));
  }

  const parts = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(trimmed);
  if (!parts) return DEFAULT_DURATION_SEC;

  const first = Number(parts[1]);
  const second = Number(parts[2]);
  const third = parts[3] !== undefined ? Number(parts[3]) : null;
  const total =
    third !== null ? first * 3600 + second * 60 + third : first * 60 + second;

  return normalizeDuration(total);
}

const ARCHIVE_EXT_PRIORITY: Array<{
  ext: string;
  priority: number;
  mimeType: string;
}> = [
  { ext: ".mp3", priority: 0, mimeType: "audio/mpeg" },
  { ext: ".ogg", priority: 1, mimeType: "audio/ogg" },
  { ext: ".m4a", priority: 2, mimeType: "audio/mp4" },
  { ext: ".flac", priority: 3, mimeType: "audio/flac" },
  { ext: ".wav", priority: 4, mimeType: "audio/wav" },
];

interface ArchiveFileCandidate {
  name: string;
  mimeType: string;
  durationSec: number;
  priority: number;
}

function pickArchiveAudioFile(files: unknown[]): ArchiveFileCandidate | null {
  let best: ArchiveFileCandidate | null = null;

  for (const rawFile of files) {
    if (!rawFile || typeof rawFile !== "object") continue;
    const file = rawFile as Record<string, unknown>;
    const rawName = typeof file.name === "string" ? file.name.trim() : "";
    if (!rawName || rawName.includes("..") || rawName.includes("\\")) continue;
    const baseName = rawName.split("/").pop() ?? rawName;
    if (baseName.startsWith("._")) continue;

    if (file.size !== undefined && file.size !== null) {
      const parsedSize = Number(file.size);
      if (Number.isFinite(parsedSize) && parsedSize <= 0) continue;
    }

    const lower = rawName.toLowerCase();
    const matchedExt = ARCHIVE_EXT_PRIORITY.find((entry) =>
      lower.endsWith(entry.ext),
    );
    if (!matchedExt) continue;

    if (!best || matchedExt.priority < best.priority) {
      best = {
        name: rawName,
        mimeType: matchedExt.mimeType,
        durationSec: parseArchiveDuration(file.length),
        priority: matchedExt.priority,
      };
    }
  }

  return best;
}

function buildArchiveDownloadUrl(
  identifier: string,
  fileName: string,
): string | null {
  const encodedPath = fileName
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  if (!encodedPath) return null;
  return sanitizeMediaUrl(
    `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
  );
}

function inferArchiveLicense(licenseUrl: string | null): LicenseTypeDb {
  if (!licenseUrl) return "public_domain";
  const lower = licenseUrl.toLowerCase();
  if (lower.includes("publicdomain/zero") || lower.includes("cc0")) {
    return "cc0";
  }
  if (lower.includes("licenses/by-sa")) {
    return "cc_by_sa";
  }
  if (lower.includes("licenses/by")) {
    return "cc_by";
  }
  return "public_domain";
}

function buildAudiusStreamUrl(externalId: string, appName: string): string | null {
  return sanitizeMediaUrl(
    `https://api.audius.co/v1/tracks/${encodeURIComponent(externalId)}/stream?app_name=${encodeURIComponent(appName)}`,
  );
}

/**
 * Searches Jamendo's official v3 API for CC-licensed tracks.
 */
export async function searchJamendoTracks(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const { jamendoClientId } = getExternalMediaConfig();

  if (!jamendoClientId) {
    return {
      status: {
        provider: "jamendo",
        status: "unconfigured",
        count: 0,
        message: "Jamendo client ID not configured",
      },
      tracks: [],
    };
  }

  const trimmed = query.trim();
  if (!trimmed) {
    return { status: { provider: "jamendo", status: "ok", count: 0 }, tracks: [] };
  }

  const url = new URL("https://api.jamendo.com/v3.0/tracks/");
  url.searchParams.set("client_id", jamendoClientId);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(clampLimit(limit)));
  url.searchParams.set("namesearch", trimmed);
  url.searchParams.set("audioformat", "mp32");

  const res = await fetchProviderJson(url.toString(), [jamendoClientId]);
  if (!res.ok) {
    return {
      status: {
        provider: "jamendo",
        status: "error",
        count: 0,
        message: res.message,
      },
      tracks: [],
    };
  }

  const payload = res.data as {
    headers?: { status?: string; error_message?: string };
    results?: unknown[];
  };
  if (payload?.headers?.status === "failed") {
    return {
      status: {
        provider: "jamendo",
        status: "error",
        count: 0,
        message: sanitizeErrorMessage(
          payload.headers.error_message || "Jamendo API error",
          [jamendoClientId],
        ),
      },
      tracks: [],
    };
  }

  const results = Array.isArray(payload?.results) ? payload.results : [];
  const tracks: PlayerTrack[] = [];

  for (const raw of results) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const rawId = item.id != null ? String(item.id).trim() : "";
    if (!isSafeExternalId(rawId)) continue;

    const externalStreamUrl = sanitizeMediaUrl(
      typeof item.audio === "string" ? item.audio : null,
    );
    if (!externalStreamUrl) continue;

    const title =
      decodeHtmlEntities(String(item.name ?? "Untitled Track")).trim() ||
      "Untitled Track";
    const artistName =
      decodeHtmlEntities(String(item.artist_name ?? "Unknown Artist")).trim() ||
      "Unknown Artist";
    const albumTitle =
      typeof item.album_name === "string" && item.album_name.trim()
        ? decodeHtmlEntities(item.album_name.trim())
        : null;
    const coverUrl = sanitizeMediaUrl(
      typeof item.album_image === "string"
        ? item.album_image
        : typeof item.image === "string"
          ? item.image
          : null,
    );

    tracks.push({
      id: `ext:jamendo:${rawId}`,
      slug: `jamendo-${rawId}`,
      title,
      artistId: null,
      artistName,
      artistBio: null,
      albumId: null,
      albumTitle,
      durationSec: normalizeDuration(item.duration),
      coverUrl,
      audioSourceType: "external_licensed",
      sourceProvider: "jamendo",
      licenseType: "cc_by",
      licenseAttribution: "Creative Commons — Jamendo",
      audioPath: null,
      externalStreamUrl,
      externalVideoId: null,
      externalId: rawId,
      isDownloadable: Boolean(item.audiodownload_allowed),
      mood: null,
      bpm: null,
    });
  }

  const sliced = tracks.slice(0, clampLimit(limit));
  return {
    status: { provider: "jamendo", status: "ok", count: sliced.length },
    tracks: sliced,
  };
}

export function normalizeAudiusTrackItem(
  raw: unknown,
  appName: string,
): PlayerTrack | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (item.is_streamable === false) return null;

  const rawId = item.id != null ? String(item.id).trim() : "";
  if (!isSafeExternalId(rawId)) return null;

  const externalStreamUrl = buildAudiusStreamUrl(rawId, appName);
  if (!externalStreamUrl) return null;

  const user =
    item.user && typeof item.user === "object"
      ? (item.user as Record<string, unknown>)
      : null;
  const artwork =
    item.artwork && typeof item.artwork === "object"
      ? (item.artwork as Record<string, unknown>)
      : null;

  const coverUrl = sanitizeMediaUrl(
    typeof artwork?.["480x480"] === "string"
      ? artwork["480x480"]
      : typeof artwork?.["150x150"] === "string"
        ? artwork["150x150"]
        : typeof artwork?.["1000x1000"] === "string"
          ? artwork["1000x1000"]
          : null,
  );

  return {
    id: `ext:audius:${rawId}`,
    slug: `audius-${rawId}`,
    title:
      decodeHtmlEntities(String(item.title ?? "Untitled Track")).trim() ||
      "Untitled Track",
    artistId: null,
    artistName:
      decodeHtmlEntities(
        String(user?.name ?? user?.handle ?? "Audius Artist"),
      ).trim() || "Audius Artist",
    artistBio: null,
    albumId: null,
    albumTitle: null,
    durationSec: normalizeDuration(item.duration),
    coverUrl,
    audioSourceType: "external_licensed",
    sourceProvider: "audius",
    licenseType: "cc_by",
    licenseAttribution: "Audius Stream",
    audioPath: null,
    externalStreamUrl,
    externalVideoId: null,
    externalId: rawId,
    isDownloadable: Boolean(item.downloadable),
    mood: typeof item.mood === "string" && item.mood.trim() ? item.mood.trim() : null,
    bpm: null,
  };
}

/**
 * Searches Audius's public catalog API for streamable tracks.
 */
export async function searchAudiusTracks(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const { audiusAppName } = getExternalMediaConfig();

  const trimmed = query.trim();
  if (!trimmed) {
    return { status: { provider: "audius", status: "ok", count: 0 }, tracks: [] };
  }

  const url = new URL("https://api.audius.co/v1/tracks/search");
  url.searchParams.set("query", trimmed);
  url.searchParams.set("app_name", audiusAppName);

  const res = await fetchProviderJson(url.toString(), []);
  if (!res.ok) {
    return {
      status: {
        provider: "audius",
        status: "error",
        count: 0,
        message: res.message,
      },
      tracks: [],
    };
  }

  const payload = res.data as { data?: unknown[] };
  const items = Array.isArray(payload?.data) ? payload.data : [];
  const tracks: PlayerTrack[] = [];

  for (const raw of items) {
    const normalized = normalizeAudiusTrackItem(raw, audiusAppName);
    if (normalized) {
      tracks.push(normalized);
    }
    if (tracks.length >= clampLimit(limit)) break;
  }

  return {
    status: { provider: "audius", status: "ok", count: tracks.length },
    tracks,
  };
}

const VIETNAM_TOP_100_PLAYLIST_ID = "VLPL4fGSI1pDJn4FPCRZtojwqQro5GPY6cuV";
const VN_TRENDING_CACHE_TTL_MS = 15 * 60 * 1000;
let vnTrendingCache: { tracks: PlayerTrack[]; expiresAt: number } | null = null;

function parseClockDurationSec(text: string): number {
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

function parseYouTubeChartPlaylistItems(
  json: Record<string, unknown>,
  limit: number,
): PlayerTrack[] {
  const twoCol = json?.contents as Record<string, unknown> | undefined;
  const secondary = (
    twoCol?.twoColumnBrowseResultsRenderer as Record<string, unknown> | undefined
  )?.secondaryContents as Record<string, unknown> | undefined;
  const singleTabs = (
    twoCol?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined
  )?.tabs as Array<{ tabRenderer?: { content?: { sectionListRenderer?: { contents?: unknown[] } } } }> | undefined;

  const sections =
    ((secondary?.sectionListRenderer as { contents?: unknown[] } | undefined)?.contents) ??
    singleTabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ??
    [];

  if (!Array.isArray(sections)) return [];

  const tracks: PlayerTrack[] = [];
  const seen = new Set<string>();

  for (const sec of sections) {
    if (!sec || typeof sec !== "object") continue;
    const secObj = sec as Record<string, unknown>;
    const shelf =
      (secObj.musicPlaylistShelfRenderer as Record<string, unknown> | undefined) ??
      (secObj.musicShelfRenderer as Record<string, unknown> | undefined);
    const items = Array.isArray(shelf?.contents) ? shelf.contents : [];

    for (const rawEntry of items) {
      const item = (rawEntry as Record<string, unknown> | undefined)
        ?.musicResponsiveListItemRenderer as Record<string, unknown> | undefined;
      if (!item) continue;

      const flex = Array.isArray(item.flexColumns) ? item.flexColumns : [];
      const firstCol = (flex[0] as Record<string, unknown> | undefined)
        ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
      const titleRuns = (firstCol?.text as { runs?: Array<{ text?: string }> })?.runs;
      const title = Array.isArray(titleRuns)
        ? titleRuns.map((r) => r.text ?? "").join("").trim()
        : "";

      const secondCol = (flex[1] as Record<string, unknown> | undefined)
        ?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
      const subtitleRuns = (
        secondCol?.text as {
          runs?: Array<{ text?: string; navigationEndpoint?: unknown }>;
        }
      )?.runs;
      let artist = "";
      if (Array.isArray(subtitleRuns)) {
        for (const r of subtitleRuns) {
          const endpoint = r.navigationEndpoint as Record<string, unknown> | undefined;
          const pageType = (
            (endpoint?.browseEndpoint as Record<string, unknown> | undefined)
              ?.browseEndpointContextSupportedConfigs as Record<string, unknown> | undefined
          )?.browseEndpointContextMusicConfig as { pageType?: string } | undefined;
          if (pageType?.pageType === "MUSIC_PAGE_TYPE_ARTIST") {
            artist = (r.text ?? "").trim();
            break;
          }
        }
        if (!artist) {
          const valid = subtitleRuns
            .map((r) => (r.text ?? "").trim())
            .filter(
              (text) =>
                text &&
                text !== "•" &&
                !/^\d+:\d+$/.test(text) &&
                !/^\d+\s+thg\s+\d+/i.test(text) &&
                !/lượt xem|views/i.test(text),
            );
          if (valid.length > 0) {
            artist = valid[0]!;
          }
        }
      }

      let videoId =
        typeof item?.playlistItemData === "object" && item?.playlistItemData
          ? (item.playlistItemData as { videoId?: string })?.videoId
          : undefined;
      if (!videoId) {
        const overlayPlay = (item?.overlay as Record<string, unknown>)
          ?.musicItemThumbnailOverlayRenderer as Record<string, unknown> | undefined;
        const playBtn = (overlayPlay?.content as Record<string, unknown> | undefined)
          ?.musicPlayButtonRenderer as Record<string, unknown> | undefined;
        videoId = (
          (playBtn?.playNavigationEndpoint as Record<string, unknown> | undefined)
            ?.watchEndpoint as { videoId?: string } | undefined
        )?.videoId;
      }
      if (!videoId) {
        videoId = (
          (item?.navigationEndpoint as Record<string, unknown> | undefined)
            ?.watchEndpoint as { videoId?: string } | undefined
        )?.videoId;
      }

      if (!videoId || !SAFE_YOUTUBE_VIDEO_ID_RE.test(videoId) || seen.has(videoId) || !title) {
        continue;
      }

      let durationSec = 0;
      const fixed = Array.isArray(item.fixedColumns) ? item.fixedColumns : [];
      for (const col of fixed) {
        const renderer = (col as Record<string, unknown> | undefined)
          ?.musicResponsiveListItemFixedColumnRenderer as Record<string, unknown> | undefined;
        const runs = (renderer?.text as { runs?: Array<{ text?: string }> } | undefined)?.runs;
        if (Array.isArray(runs)) {
          const parsed = parseClockDurationSec(runs.map((r) => r.text ?? "").join(""));
          if (parsed > 0) {
            durationSec = parsed;
            break;
          }
        }
      }

      if (durationSec > 15 * 60) {
        continue;
      }

      seen.add(videoId);

      const thumbnails = (
        (item?.thumbnail as Record<string, unknown> | undefined)
          ?.musicThumbnailRenderer as Record<string, unknown> | undefined
      )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
      const rawThumb =
        thumbnails?.thumbnails?.pop()?.url ??
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      const coverUrl = sanitizeMediaUrl(
        rawThumb.replace(/=w\d+-h\d+/g, "=w544-h544"),
      );

      tracks.push({
        id: `ext:youtube_embed:${videoId}`,
        slug: `youtube-${videoId}`,
        title: decodeHtmlEntities(title),
        artistId: null,
        artistName: decodeHtmlEntities(artist || "Nghệ sĩ Việt Nam"),
        artistBio: null,
        albumId: null,
        albumTitle: null,
        durationSec: durationSec > 0 ? durationSec : DEFAULT_DURATION_SEC,
        coverUrl,
        audioSourceType: "youtube_embed",
        sourceProvider: "youtube_embed",
        licenseType: "youtube_official",
        licenseAttribution: null,
        audioPath: null,
        externalStreamUrl: null,
        externalVideoId: videoId,
        externalId: videoId,
        isDownloadable: false,
        mood: null,
        bpm: null,
      });

      if (tracks.length >= limit) {
        return tracks;
      }
    }
  }

  return tracks;
}

async function fetchYouTubeMusicBrowse(
  browseId: string,
): Promise<Record<string, unknown> | null> {
  const res = await fetch("https://music.youtube.com/youtubei/v1/browse", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Origin: "https://music.youtube.com",
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: "1.20240101.01.00",
          hl: "vi",
          gl: "VN",
        },
      },
      browseId,
    }),
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  return (await res.json()) as Record<string, unknown>;
}

/**
 * Fetches real trending Vietnamese music chart tracks from YouTube Music Charts.
 */
export async function getTrendingVietnameseTracks(
  limit = 24,
): Promise<PlayerTrack[]> {
  assertServerOnly();
  const capped = Math.min(Math.max(1, Math.floor(limit)), 50);

  if (
    process.env.NODE_ENV !== "test" &&
    vnTrendingCache &&
    vnTrendingCache.expiresAt > Date.now() &&
    vnTrendingCache.tracks.length >= capped
  ) {
    return vnTrendingCache.tracks.slice(0, capped);
  }

  try {
    const primaryJson = await fetchYouTubeMusicBrowse(VIETNAM_TOP_100_PLAYLIST_ID);
    let tracks = primaryJson
      ? parseYouTubeChartPlaylistItems(primaryJson, Math.max(capped, 36))
      : [];

    if (tracks.length === 0) {
      const chartsJson = await fetchYouTubeMusicBrowse("FEmusic_charts");
      const sections = (
        (
          (chartsJson?.contents as Record<string, unknown> | undefined)
            ?.singleColumnBrowseResultsRenderer as Record<string, unknown> | undefined
        )?.tabs as Array<{
          tabRenderer?: {
            content?: { sectionListRenderer?: { contents?: unknown[] } };
          };
        }> | undefined
      )?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents;

      if (Array.isArray(sections)) {
        let discoveredPlaylistId: string | null = null;
        for (const sec of sections) {
          const carousel = (sec as Record<string, unknown> | undefined)
            ?.musicCarouselShelfRenderer as { contents?: unknown[] } | undefined;
          if (!carousel?.contents) continue;
          for (const entry of carousel.contents) {
            const twoRow = (entry as Record<string, unknown> | undefined)
              ?.musicTwoRowItemRenderer as Record<string, unknown> | undefined;
            const browseId = (
              (twoRow?.navigationEndpoint as Record<string, unknown> | undefined)
                ?.browseEndpoint as { browseId?: string } | undefined
            )?.browseId;
            const titleText = Array.isArray(
              (twoRow?.title as { runs?: Array<{ text?: string }> } | undefined)?.runs,
            )
              ? (twoRow!.title as { runs: Array<{ text?: string }> }).runs
                  .map((r) => r.text ?? "")
                  .join("")
              : "";
            if (browseId && (titleText.includes("100") || !discoveredPlaylistId)) {
              discoveredPlaylistId = browseId;
              if (titleText.includes("100")) break;
            }
          }
          if (discoveredPlaylistId) break;
        }

        if (discoveredPlaylistId && discoveredPlaylistId !== VIETNAM_TOP_100_PLAYLIST_ID) {
          const fallbackJson = await fetchYouTubeMusicBrowse(discoveredPlaylistId);
          if (fallbackJson) {
            tracks = parseYouTubeChartPlaylistItems(
              fallbackJson,
              Math.max(capped, 36),
            );
          }
        }
      }
    }

    if (process.env.NODE_ENV !== "test" && tracks.length > 0) {
      vnTrendingCache = {
        tracks,
        expiresAt: Date.now() + VN_TRENDING_CACHE_TTL_MS,
      };
    }

    return tracks.slice(0, capped);
  } catch {
    return [];
  }
}

/**
 * Fetches trending full-length tracks from Audius for Home & Explore shelves.
 */
export async function getTrendingAudiusTracks(
  limit = 12,
): Promise<PlayerTrack[]> {
  assertServerOnly();
  const { audiusAppName } = getExternalMediaConfig();

  const url = new URL("https://api.audius.co/v1/tracks/trending");
  url.searchParams.set("app_name", audiusAppName);
  url.searchParams.set("limit", String(clampLimit(limit)));

  const res = await fetchProviderJson(url.toString(), []);
  if (!res.ok) {
    return [];
  }

  const payload = res.data as { data?: unknown[] };
  const items = Array.isArray(payload?.data) ? payload.data : [];
  const tracks: PlayerTrack[] = [];
  for (const raw of items) {
    const normalized = normalizeAudiusTrackItem(raw, audiusAppName);
    if (normalized) {
      tracks.push(normalized);
    }
    if (tracks.length >= clampLimit(limit)) break;
  }
  return tracks;
}

/**
 * Searches Deezer's public catalog (hi-res covers + 30s official audio previews).
 */
export async function searchDeezerTracks(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const trimmed = query.trim();
  if (!trimmed) {
    return { status: { provider: "deezer", status: "ok", count: 0 }, tracks: [] };
  }

  const url = new URL("https://api.deezer.com/search");
  url.searchParams.set("q", trimmed);
  url.searchParams.set("limit", String(clampLimit(limit)));

  const res = await fetchProviderJson(url.toString(), []);
  if (!res.ok) {
    return {
      status: {
        provider: "deezer",
        status: "error",
        count: 0,
        message: res.message,
      },
      tracks: [],
    };
  }

  const items = Array.isArray((res.data as { data?: unknown[] })?.data)
    ? ((res.data as { data: unknown[] }).data)
    : [];
  const tracks: PlayerTrack[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const rawId = item.id != null ? String(item.id).trim() : "";
    if (!isSafeExternalId(rawId)) continue;

    const previewUrl = sanitizeMediaUrl(
      typeof item.preview === "string" ? item.preview : null,
    );
    if (!previewUrl) continue;

    const artistObj =
      item.artist && typeof item.artist === "object"
        ? (item.artist as Record<string, unknown>)
        : null;
    const albumObj =
      item.album && typeof item.album === "object"
        ? (item.album as Record<string, unknown>)
        : null;

    const coverUrl = sanitizeMediaUrl(
      typeof albumObj?.cover_big === "string"
        ? albumObj.cover_big
        : typeof albumObj?.cover_medium === "string"
          ? albumObj.cover_medium
          : null,
    );

    tracks.push({
      id: `ext:deezer:${rawId}`,
      slug: `deezer-${rawId}`,
      title:
        decodeHtmlEntities(String(item.title ?? "Untitled Track")).trim() ||
        "Untitled Track",
      artistId: null,
      artistName:
        decodeHtmlEntities(String(artistObj?.name ?? "Deezer Artist")).trim() ||
        "Deezer Artist",
      artistBio: null,
      albumId: null,
      albumTitle:
        typeof albumObj?.title === "string" && albumObj.title.trim()
          ? decodeHtmlEntities(albumObj.title.trim())
          : null,
      durationSec: 30,
      coverUrl,
      audioSourceType: "external_licensed",
      sourceProvider: "deezer",
      licenseType: "licensed",
      licenseAttribution: "Deezer 30s Preview",
      audioPath: null,
      externalStreamUrl: previewUrl,
      externalVideoId: null,
      externalId: rawId,
      isDownloadable: false,
      isPreview: true,
      mood: null,
      bpm: null,
    });
    if (tracks.length >= clampLimit(limit)) break;
  }

  return {
    status: { provider: "deezer", status: "ok", count: tracks.length },
    tracks,
  };
}

/**
 * Searches Apple iTunes Search API (official album art + 30s AAC audio previews).
 */
export async function searchItunesTracks(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const trimmed = query.trim();
  if (!trimmed) {
    return { status: { provider: "itunes", status: "ok", count: 0 }, tracks: [] };
  }

  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", trimmed);
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", String(clampLimit(limit)));

  const res = await fetchProviderJson(url.toString(), []);
  if (!res.ok) {
    return {
      status: {
        provider: "itunes",
        status: "error",
        count: 0,
        message: res.message,
      },
      tracks: [],
    };
  }

  const items = Array.isArray((res.data as { results?: unknown[] })?.results)
    ? ((res.data as { results: unknown[] }).results)
    : [];
  const tracks: PlayerTrack[] = [];

  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const rawId = item.trackId != null ? String(item.trackId).trim() : "";
    if (!isSafeExternalId(rawId)) continue;

    const previewUrl = sanitizeMediaUrl(
      typeof item.previewUrl === "string" ? item.previewUrl : null,
    );
    if (!previewUrl) continue;

    const rawArt =
      typeof item.artworkUrl100 === "string"
        ? item.artworkUrl100.replace(/100x100bb/g, "600x600bb")
        : null;

    tracks.push({
      id: `ext:itunes:${rawId}`,
      slug: `itunes-${rawId}`,
      title:
        decodeHtmlEntities(String(item.trackName ?? "Untitled Track")).trim() ||
        "Untitled Track",
      artistId: null,
      artistName:
        decodeHtmlEntities(String(item.artistName ?? "Artist")).trim() ||
        "Artist",
      artistBio: null,
      albumId: null,
      albumTitle:
        typeof item.collectionName === "string" && item.collectionName.trim()
          ? decodeHtmlEntities(item.collectionName.trim())
          : null,
      durationSec: 30,
      coverUrl: sanitizeMediaUrl(rawArt),
      audioSourceType: "external_licensed",
      sourceProvider: "itunes",
      licenseType: "licensed",
      licenseAttribution: "Apple iTunes 30s Preview",
      audioPath: null,
      externalStreamUrl: previewUrl,
      externalVideoId: null,
      externalId: rawId,
      isDownloadable: false,
      isPreview: true,
      mood:
        typeof item.primaryGenreName === "string" && item.primaryGenreName.trim()
          ? item.primaryGenreName.trim()
          : null,
      bpm: null,
    });
    if (tracks.length >= clampLimit(limit)) break;
  }

  return {
    status: { provider: "itunes", status: "ok", count: tracks.length },
    tracks,
  };
}

/**
 * Searches Internet Archive audio collections and resolves primary MP3/Ogg/M4A/WAV assets.
 */
export async function searchArchiveOrgTracks(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const safeLucene = query
    .trim()
    .replace(/["()[\]{}:\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!safeLucene) {
    return {
      status: { provider: "archive_org", status: "ok", count: 0 },
      tracks: [],
    };
  }

  const capped = clampLimit(limit);
  const searchUrl = new URL("https://archive.org/advancedsearch.php");
  searchUrl.searchParams.set(
    "q",
    `(title:(${safeLucene}) OR creator:(${safeLucene})) AND mediatype:(audio)`,
  );
  searchUrl.searchParams.append("fl[]", "identifier");
  searchUrl.searchParams.append("fl[]", "title");
  searchUrl.searchParams.append("fl[]", "creator");
  searchUrl.searchParams.append("fl[]", "licenseurl");
  searchUrl.searchParams.set("rows", String(Math.min(capped, 10)));
  searchUrl.searchParams.set("output", "json");

  const searchRes = await fetchProviderJson(searchUrl.toString(), []);
  if (!searchRes.ok) {
    return {
      status: {
        provider: "archive_org",
        status: "error",
        count: 0,
        message: searchRes.message,
      },
      tracks: [],
    };
  }

  const docsRaw = (searchRes.data as { response?: { docs?: unknown[] } })?.response
    ?.docs;
  const docs = (Array.isArray(docsRaw) ? docsRaw : [])
    .filter(
      (doc): doc is Record<string, unknown> =>
        Boolean(doc && typeof doc === "object"),
    )
    .slice(0, Math.min(capped, ARCHIVE_METADATA_CONCURRENCY_CAP));

  const metadataResults = await Promise.allSettled(
    docs.map(async (doc) => {
      const identifier = firstString(doc.identifier);
      if (!identifier || !isSafeExternalId(identifier)) return null;

      const metaRes = await fetchProviderJson(
        `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
        [],
        ARCHIVE_METADATA_TIMEOUT_MS,
      );
      if (!metaRes.ok) return null;

      const files = (metaRes.data as { files?: unknown[] })?.files;
      if (!Array.isArray(files)) return null;

      const audioFile = pickArchiveAudioFile(files);
      if (!audioFile) return null;

      const externalStreamUrl = buildArchiveDownloadUrl(
        identifier,
        audioFile.name,
      );
      if (!externalStreamUrl) return null;

      const licenseUrl = firstString(doc.licenseurl);
      const track: PlayerTrack = {
        id: `ext:archive_org:${identifier}`,
        slug: `archive-${identifier}`,
        title: decodeHtmlEntities(firstString(doc.title) ?? identifier),
        artistId: null,
        artistName: decodeHtmlEntities(
          firstString(doc.creator) ?? "Internet Archive",
        ),
        artistBio: null,
        albumId: null,
        albumTitle: null,
        durationSec: audioFile.durationSec,
        coverUrl: sanitizeMediaUrl(
          `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        ),
        audioSourceType: "external_licensed",
        sourceProvider: "archive_org",
        licenseType: inferArchiveLicense(licenseUrl),
        licenseAttribution: "Internet Archive Audio",
        audioPath: null,
        externalStreamUrl,
        externalVideoId: null,
        externalId: identifier,
        isDownloadable: true,
        mood: null,
        bpm: null,
      };
      return track;
    }),
  );

  const tracks: PlayerTrack[] = [];
  for (const outcome of metadataResults) {
    if (outcome.status === "fulfilled" && outcome.value) {
      tracks.push(outcome.value);
    }
  }

  return {
    status: { provider: "archive_org", status: "ok", count: tracks.length },
    tracks,
  };
}

function cleanYouTubeSubtitle(raw: string): string {
  if (!raw) return "YouTube Artist";
  const segments = raw.split("•").map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    if (
      !/^\d+:\d+$/.test(seg) &&
      !/\d+\s*(?:Tr|N|tr|n|k|M|B|lượt xem|views)/i.test(seg) &&
      !["Bài hát", "Video", "Đĩa nhạc", "Danh sách phát", "Song", "Track"].includes(seg)
    ) {
      return seg;
    }
  }
  return segments[0] || "YouTube Artist";
}

async function searchYouTubeInnerTube(
  query: string,
  limit: number,
): Promise<PlayerTrack[]> {
  try {
    const res = await fetch("https://music.youtube.com/youtubei/v1/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Origin: "https://music.youtube.com",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: "1.20240101.01.00",
            hl: "vi",
            gl: "VN",
          },
        },
        query,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!res.ok) return [];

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
    if (!Array.isArray(sections)) return [];

    const tracks: PlayerTrack[] = [];
    const seen = new Set<string>();

    function parseItem(item: Record<string, unknown> | null | undefined): void {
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

      const secondCol = (
        flex[1] as Record<string, unknown> | undefined
      )?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
      const subtitleRuns = (secondCol?.text as { runs?: Array<{ text?: string; navigationEndpoint?: unknown }> })?.runs;
      let artist = "";
      if (Array.isArray(subtitleRuns)) {
        for (const r of subtitleRuns) {
          const endpoint = r.navigationEndpoint as Record<string, unknown> | undefined;
          const pageType = (
            (endpoint?.browseEndpoint as Record<string, unknown> | undefined)
              ?.browseEndpointContextSupportedConfigs as Record<string, unknown> | undefined
          )?.browseEndpointContextMusicConfig as { pageType?: string } | undefined;
          if (pageType?.pageType === "MUSIC_PAGE_TYPE_ARTIST") {
            artist = (r.text ?? "").trim();
            break;
          }
        }
        if (!artist) {
          const valid = subtitleRuns
            .map((r) => (r.text ?? "").trim())
            .filter(
              (t) =>
                t &&
                t !== "•" &&
                !/^\d+:\d+$/.test(t) &&
                !["Bài hát", "Video", "Đĩa nhạc", "Danh sách phát", "Song", "Track"].includes(t),
            );
          if (valid.length > 0) {
            artist = valid[0]!;
          }
        }
      }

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

      if (!videoId || !SAFE_YOUTUBE_VIDEO_ID_RE.test(videoId) || seen.has(videoId) || !title) {
        return;
      }

      seen.add(videoId);

      const thumbnails = (
        (item?.thumbnail as Record<string, unknown>)
          ?.musicThumbnailRenderer as Record<string, unknown>
      )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
      const thumbUrl = sanitizeMediaUrl(
        thumbnails?.thumbnails?.pop()?.url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      );

      tracks.push({
        id: `ext:youtube_embed:${videoId}`,
        slug: `youtube-${videoId}`,
        title: decodeHtmlEntities(title),
        artistId: null,
        artistName: decodeHtmlEntities(artist || "YouTube Artist"),
        artistBio: null,
        albumId: null,
        albumTitle: null,
        durationSec: DEFAULT_DURATION_SEC,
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

    for (const sec of sections) {
      if (!sec || typeof sec !== "object") continue;
      const sectionObj = sec as Record<string, unknown>;

      if (sectionObj.musicCardShelfRenderer) {
        const card = sectionObj.musicCardShelfRenderer as Record<string, unknown>;
        const cardEndpoint = (
          (card?.onTap as Record<string, unknown> | undefined)?.watchEndpoint
        ) as { videoId?: string } | undefined;
        const titleRuns = (card?.title as { runs?: Array<{ text?: string }> })?.runs;
        const subtitleRuns = (card?.subtitle as { runs?: Array<{ text?: string }> })?.runs;
        const cardTitle = Array.isArray(titleRuns)
          ? titleRuns.map((r) => r.text ?? "").join("").trim()
          : "";
        const cardSubtitle = Array.isArray(subtitleRuns)
          ? subtitleRuns.map((r) => r.text ?? "").join("").trim()
          : "";
        const vid = cardEndpoint?.videoId;
        if (vid && SAFE_YOUTUBE_VIDEO_ID_RE.test(vid) && !seen.has(vid) && cardTitle) {
          seen.add(vid);
          const cardThumb = sanitizeMediaUrl(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
          tracks.push({
            id: `ext:youtube_embed:${vid}`,
            slug: `youtube-${vid}`,
            title: decodeHtmlEntities(cardTitle),
            artistId: null,
            artistName: decodeHtmlEntities(cleanYouTubeSubtitle(cardSubtitle)),
            artistBio: null,
            albumId: null,
            albumTitle: null,
            durationSec: DEFAULT_DURATION_SEC,
            coverUrl: cardThumb,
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

        if (Array.isArray(card.contents)) {
          for (const sub of card.contents) {
            parseItem(
              (sub as Record<string, unknown>)
                ?.musicResponsiveListItemRenderer as Record<string, unknown>,
            );
          }
        }
      }

      const itemSec = sectionObj.itemSectionRenderer as Record<string, unknown> | undefined;
      const shelfSec = sectionObj.musicShelfRenderer as Record<string, unknown> | undefined;
      const contents = (itemSec?.contents ?? shelfSec?.contents) as unknown[];
      if (Array.isArray(contents)) {
        for (const item of contents) {
          if (!item || typeof item !== "object") continue;
          parseItem(
            (item as Record<string, unknown>)
              .musicResponsiveListItemRenderer as Record<string, unknown>,
          );
          if (tracks.length >= limit) break;
        }
      }

      if (tracks.length >= limit) break;
    }

    return tracks.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Searches embeddable music videos via the official YouTube Data API v3,
 * with fallback to YouTube Music catalog if the key is restricted or unconfigured.
 * Never exposes `YOUTUBE_API_KEY` or scrapes stream URLs.
 */
export async function searchYouTubeVideos(
  query: string,
  limit: number,
): Promise<ExternalProviderSearchResult> {
  assertServerOnly();
  const { youtubeApiKey } = getExternalMediaConfig();

  const trimmed = query.trim();
  if (!trimmed) {
    return {
      status: { provider: "youtube_embed", status: "ok", count: 0 },
      tracks: [],
    };
  }

  const capped = clampLimit(limit);

  if (!youtubeApiKey) {
    if (process.env.NODE_ENV === "test") {
      return {
        status: {
          provider: "youtube_embed",
          status: "unconfigured",
          count: 0,
          message: "YouTube Data API key not configured",
        },
        tracks: [],
      };
    }
    const innerTracks = await searchYouTubeInnerTube(trimmed, capped);
    return {
      status: { provider: "youtube_embed", status: "ok", count: innerTracks.length },
      tracks: innerTracks,
    };
  }

  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("videoEmbeddable", "true");
  searchUrl.searchParams.set("videoCategoryId", "10");
  searchUrl.searchParams.set("maxResults", String(capped));
  searchUrl.searchParams.set("q", trimmed);
  searchUrl.searchParams.set("key", youtubeApiKey);

  const searchRes = await fetchProviderJson(searchUrl.toString(), [youtubeApiKey]);
  if (!searchRes.ok) {
    const fallbackTracks = await searchYouTubeInnerTube(trimmed, capped);
    if (fallbackTracks.length > 0) {
      return {
        status: {
          provider: "youtube_embed",
          status: "ok",
          count: fallbackTracks.length,
        },
        tracks: fallbackTracks,
      };
    }

    return {
      status: {
        provider: "youtube_embed",
        status: "error",
        count: 0,
        message: searchRes.message,
      },
      tracks: [],
    };
  }

  const items = Array.isArray((searchRes.data as { items?: unknown[] })?.items)
    ? ((searchRes.data as { items: unknown[] }).items)
    : [];

  const videoEntries: Array<{
    videoId: string;
    snippet: Record<string, unknown>;
  }> = [];

  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const idObj =
      item.id && typeof item.id === "object"
        ? (item.id as Record<string, unknown>)
        : null;
    const videoId =
      typeof idObj?.videoId === "string" ? idObj.videoId.trim() : "";
    const snippet =
      item.snippet && typeof item.snippet === "object"
        ? (item.snippet as Record<string, unknown>)
        : null;

    if (
      !videoId ||
      !isSafeExternalId(videoId) ||
      !SAFE_YOUTUBE_VIDEO_ID_RE.test(videoId) ||
      !snippet
    ) {
      continue;
    }
    videoEntries.push({ videoId, snippet });
  }

  if (videoEntries.length === 0) {
    const fallbackTracks = await searchYouTubeInnerTube(trimmed, capped);
    if (fallbackTracks.length > 0) {
      return {
        status: {
          provider: "youtube_embed",
          status: "ok",
          count: fallbackTracks.length,
        },
        tracks: fallbackTracks,
      };
    }

    return {
      status: { provider: "youtube_embed", status: "ok", count: 0 },
      tracks: [],
    };
  }

  const durationById = new Map<string, number>();
  const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  videosUrl.searchParams.set("part", "contentDetails");
  videosUrl.searchParams.set(
    "id",
    videoEntries.map((entry) => entry.videoId).join(","),
  );
  videosUrl.searchParams.set("key", youtubeApiKey);

  const videosRes = await fetchProviderJson(videosUrl.toString(), [youtubeApiKey]);
  if (videosRes.ok) {
    const detailItems = Array.isArray(
      (videosRes.data as { items?: unknown[] })?.items,
    )
      ? ((videosRes.data as { items: unknown[] }).items)
      : [];

    for (const rawDetail of detailItems) {
      if (!rawDetail || typeof rawDetail !== "object") continue;
      const detail = rawDetail as Record<string, unknown>;
      const id = typeof detail.id === "string" ? detail.id.trim() : "";
      const contentDetails =
        detail.contentDetails && typeof detail.contentDetails === "object"
          ? (detail.contentDetails as Record<string, unknown>)
          : null;
      if (!id) continue;
      durationById.set(
        id,
        parseIso8601Duration(
          typeof contentDetails?.duration === "string"
            ? contentDetails.duration
            : null,
        ),
      );
    }
  }

  const tracks: PlayerTrack[] = videoEntries.map(({ videoId, snippet }) => {
    const thumbnails =
      snippet.thumbnails && typeof snippet.thumbnails === "object"
        ? (snippet.thumbnails as Record<string, { url?: unknown } | undefined>)
        : null;
    const thumbUrl = sanitizeMediaUrl(
      typeof thumbnails?.high?.url === "string"
        ? thumbnails.high.url
        : typeof thumbnails?.medium?.url === "string"
          ? thumbnails.medium.url
          : typeof thumbnails?.default?.url === "string"
            ? thumbnails.default.url
            : null,
    );

    return {
      id: `ext:youtube_embed:${videoId}`,
      slug: `youtube-${videoId}`,
      title:
        decodeHtmlEntities(String(snippet.title ?? "YouTube Track")).trim() ||
        "YouTube Track",
      artistId: null,
      artistName:
        decodeHtmlEntities(String(snippet.channelTitle ?? "YouTube")).trim() ||
        "YouTube",
      artistBio: null,
      albumId: null,
      albumTitle: null,
      durationSec: durationById.get(videoId) ?? DEFAULT_DURATION_SEC,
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
    };
  });

  return {
    status: { provider: "youtube_embed", status: "ok", count: tracks.length },
    tracks,
  };
}

/**
 * Resolves a single external track identifier into a playback descriptor.
 */
export async function resolveExternalPlayback(
  provider: ExternalProvider,
  externalId: string,
): Promise<PlaybackDescriptor | null> {
  assertServerOnly();

  const cleanId = externalId.trim();
  if (!isSafeExternalId(cleanId)) {
    return null;
  }

  const config = getExternalMediaConfig();

  switch (provider) {
    case "youtube_embed": {
      if (!SAFE_YOUTUBE_VIDEO_ID_RE.test(cleanId)) {
        return null;
      }
      return {
        trackId: `ext:youtube_embed:${cleanId}`,
        sourceType: "youtube_embed",
        streamUrl: null,
        videoId: cleanId,
        mimeType: null,
        sourceProvider: "youtube_embed",
        licenseType: "youtube_official",
        licenseAttribution: "Official YouTube Embedded Player",
        expiresAt: null,
      };
    }
    case "audius": {
      const streamUrl = buildAudiusStreamUrl(cleanId, config.audiusAppName);
      if (!streamUrl) return null;
      return {
        trackId: `ext:audius:${cleanId}`,
        sourceType: "external_licensed",
        streamUrl,
        videoId: null,
        mimeType: "audio/mpeg",
        sourceProvider: "audius",
        licenseType: "cc_by",
        licenseAttribution: "Audius Stream",
        expiresAt: null,
      };
    }
    case "jamendo": {
      if (!config.jamendoClientId) return null;
      const url = new URL("https://api.jamendo.com/v3.0/tracks/");
      url.searchParams.set("client_id", config.jamendoClientId);
      url.searchParams.set("format", "json");
      url.searchParams.set("id", cleanId);
      url.searchParams.set("audioformat", "mp32");

      const res = await fetchProviderJson(url.toString(), [config.jamendoClientId]);
      if (!res.ok) return null;

      const results = (res.data as { results?: unknown[] })?.results;
      const first =
        Array.isArray(results) && results[0] && typeof results[0] === "object"
          ? (results[0] as Record<string, unknown>)
          : null;
      const streamUrl = sanitizeMediaUrl(
        typeof first?.audio === "string" ? first.audio : null,
      );
      if (!streamUrl) return null;

      return {
        trackId: `ext:jamendo:${cleanId}`,
        sourceType: "external_licensed",
        streamUrl,
        videoId: null,
        mimeType: "audio/mpeg",
        sourceProvider: "jamendo",
        licenseType: "cc_by",
        licenseAttribution: "Creative Commons — Jamendo",
        expiresAt: null,
      };
    }
    case "archive_org": {
      const metaRes = await fetchProviderJson(
        `https://archive.org/metadata/${encodeURIComponent(cleanId)}`,
        [],
      );
      if (!metaRes.ok) return null;

      const metaData = metaRes.data as {
        metadata?: { licenseurl?: unknown };
        files?: unknown[];
      };
      const files = metaData?.files;
      if (!Array.isArray(files)) return null;

      const audioFile = pickArchiveAudioFile(files);
      if (!audioFile) return null;

      const streamUrl = buildArchiveDownloadUrl(cleanId, audioFile.name);
      if (!streamUrl) return null;

      const licenseUrl = firstString(metaData?.metadata?.licenseurl);

      return {
        trackId: `ext:archive_org:${cleanId}`,
        sourceType: "external_licensed",
        streamUrl,
        videoId: null,
        mimeType: audioFile.mimeType,
        sourceProvider: "archive_org",
        licenseType: inferArchiveLicense(licenseUrl),
        licenseAttribution: "Internet Archive Audio",
        expiresAt: null,
      };
    }
    case "deezer": {
      const res = await fetchProviderJson(
        `https://api.deezer.com/track/${encodeURIComponent(cleanId)}`,
        [],
      );
      if (!res.ok) return null;
      const item = res.data as { preview?: unknown } | null;
      const streamUrl = sanitizeMediaUrl(
        typeof item?.preview === "string" ? item.preview : null,
      );
      if (!streamUrl) return null;
      return {
        trackId: `ext:deezer:${cleanId}`,
        sourceType: "external_licensed",
        streamUrl,
        videoId: null,
        mimeType: "audio/mpeg",
        sourceProvider: "deezer",
        licenseType: "licensed",
        licenseAttribution: "Deezer 30s Preview",
        expiresAt: null,
      };
    }
    case "itunes": {
      const res = await fetchProviderJson(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(cleanId)}`,
        [],
      );
      if (!res.ok) return null;
      const results = (res.data as { results?: unknown[] })?.results;
      const first =
        Array.isArray(results) && results[0] && typeof results[0] === "object"
          ? (results[0] as Record<string, unknown>)
          : null;
      const streamUrl = sanitizeMediaUrl(
        typeof first?.previewUrl === "string" ? first.previewUrl : null,
      );
      if (!streamUrl) return null;
      return {
        trackId: `ext:itunes:${cleanId}`,
        sourceType: "external_licensed",
        streamUrl,
        videoId: null,
        mimeType: "audio/mp4",
        sourceProvider: "itunes",
        licenseType: "licensed",
        licenseAttribution: "Apple iTunes 30s Preview",
        expiresAt: null,
      };
    }
  }
}

const PROVIDER_HANDLERS: Record<
  ExternalProvider,
  (query: string, limit: number) => Promise<ExternalProviderSearchResult>
> = {
  jamendo: searchJamendoTracks,
  audius: searchAudiusTracks,
  archive_org: searchArchiveOrgTracks,
  youtube_embed: searchYouTubeVideos,
  deezer: searchDeezerTracks,
  itunes: searchItunesTracks,
};

function interleaveTrackLists(lists: PlayerTrack[][], limit: number): PlayerTrack[] {
  // Separate full-length track lists from 30s preview track lists
  const fullLists: PlayerTrack[][] = [];
  const previewLists: PlayerTrack[][] = [];

  for (const list of lists) {
    const full = list.filter((t) => !t.isPreview);
    const preview = list.filter((t) => t.isPreview);
    if (full.length > 0) fullLists.push(full);
    if (preview.length > 0) previewLists.push(preview);
  }

  const result: PlayerTrack[] = [];
  const appendFrom = (sourceLists: PlayerTrack[][]) => {
    let round = 0;
    while (result.length < limit) {
      let addedInRound = false;
      for (const list of sourceLists) {
        const item = list[round];
        if (item) {
          result.push(item);
          addedInRound = true;
          if (result.length >= limit) break;
        }
      }
      if (!addedInRound) break;
      round += 1;
    }
  };

  // Prioritize full tracks first
  appendFrom(fullLists);
  // Only backfill with preview clips if full tracks did not fulfill the limit
  if (result.length < limit) {
    appendFrom(previewLists);
  }

  return result;
}

/**
 * Dispatches external media search across selected providers in parallel.
 */
export async function searchAllExternalSources(params: {
  query: string;
  source: ExternalSourceFilter;
  limit: number;
}): Promise<ExternalSearchAllResult> {
  assertServerOnly();

  const { youtubeApiKey, jamendoClientId } = getExternalMediaConfig();
  const secrets = [youtubeApiKey, jamendoClientId];
  const cappedLimit = clampLimit(params.limit);
  const selectedProviders: ExternalProvider[] =
    params.source === "all" ? [...EXTERNAL_PROVIDERS] : [params.source];

  const settled = await Promise.allSettled(
    selectedProviders.map((provider) =>
      PROVIDER_HANDLERS[provider](params.query, cappedLimit),
    ),
  );

  const providers: ExternalProviderStatus[] = [];
  const trackLists: PlayerTrack[][] = [];

  for (let i = 0; i < selectedProviders.length; i += 1) {
    const provider = selectedProviders[i]!;
    const outcome = settled[i];
    if (outcome?.status === "fulfilled") {
      providers.push(outcome.value.status);
      trackLists.push(outcome.value.tracks);
    } else {
      const reason =
        outcome?.status === "rejected" ? outcome.reason : "Provider failed";
      providers.push({
        provider,
        status: "error",
        count: 0,
        message: sanitizeErrorMessage(reason, secrets),
      });
    }
  }

  const tracks =
    selectedProviders.length === 1
      ? (trackLists[0] ?? []).slice(0, cappedLimit)
      : interleaveTrackLists(trackLists, cappedLimit);

  return { tracks, providers };
}
