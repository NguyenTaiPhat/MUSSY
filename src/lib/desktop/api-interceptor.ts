import {
  isTauriRuntime,
  safeInvoke,
  ytmItemToPlayerTrack,
  type YtmSearchPage,
  type YtmTrackItem,
} from "@/lib/desktop/tauri-bridge";
import {
  GLOBAL_CURATED_TRACKS,
  VIETNAMESE_CURATED_TRACKS,
} from "@/lib/catalog/curated-youtube-catalog";
import { parseLrc } from "@/lib/lyrics/lrc-parser";
import type { LyricsPayload, PlayerTrack } from "@/types/player";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function extractYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(
      trimmed.startsWith("http") ? trimmed : `https://${trimmed}`,
    );
    const host = u.hostname.toLowerCase();
    if (host === "youtu.be" || host === "www.youtu.be") {
      return u.pathname.split("/").filter(Boolean)[0] ?? null;
    }
    if (host.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if (
        parts.length >= 2 &&
        ["shorts", "embed", "live", "v"].includes(parts[0]!)
      ) {
        return parts[1] ?? null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function handleExternalSearch(url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(
    Math.max(Number(url.searchParams.get("limit") ?? "30") || 30, 1),
    60,
  );
  const continuation =
    (url.searchParams.get("continuation") ?? "").trim() || null;
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? "0") || 0);
  if (!q) {
    return jsonResponse({
      data: { tracks: [], continuation: null, hasMore: false },
    });
  }

  if (isTauriRuntime()) {
    const page = await safeInvoke<YtmSearchPage>("ytm_search_paged", {
      query: q,
      continuation,
      limit,
    });
    if (page && (page.tracks.length > 0 || continuation)) {
      return jsonResponse({
        data: {
          tracks: page.tracks.map(ytmItemToPlayerTrack),
          continuation: page.continuation ?? null,
          hasMore: Boolean(page.continuation),
        },
      });
    }
    if (continuation || offset > 0) {
      return jsonResponse({
        data: { tracks: [], continuation: null, hasMore: false },
      });
    }
  }

  // Fallback filter on curated tracks when offline or in browser preview
  const foldVi = (s: string) =>
    s
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const qNorm = foldVi(q);
  const pool = [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS];
  const matched = pool.filter(
    (t) =>
      foldVi(t.title).includes(qNorm) ||
      foldVi(t.artistName).includes(qNorm) ||
      (t.albumTitle ? foldVi(t.albumTitle).includes(qNorm) : false),
  );
  const pageTracks = matched.slice(offset, offset + limit);
  const hasMore = offset + limit < matched.length;
  return jsonResponse({
    data: { tracks: pageTracks, continuation: null, hasMore },
  });
}

interface RustLyricsResponse {
  format: "lrc" | "plain";
  content: string;
  source: string;
}

async function handleLyrics(url: URL, originalFetch: typeof fetch): Promise<Response> {
  const trackId = decodeURIComponent(
    url.pathname.split("/")[3] ?? "unknown",
  );
  const title = (url.searchParams.get("title") ?? "").trim();
  const artist = (url.searchParams.get("artist") ?? "").trim();
  const duration = Number(url.searchParams.get("duration") ?? "0") || 0;
  const explicitVideoId = (url.searchParams.get("videoId") ?? "").trim();
  const derivedVideoId =
    explicitVideoId ||
    (trackId.startsWith("ytm-")
      ? trackId.slice(4)
      : trackId.startsWith("ext:youtube_embed:")
        ? trackId.slice("ext:youtube_embed:".length)
        : "");

  if (!title) {
    return jsonResponse({ data: null });
  }

  if (isTauriRuntime()) {
    const raw = await safeInvoke<RustLyricsResponse | null>(
      "fetch_lyrics_remote",
      {
        title,
        artist,
        durationSec: duration > 0 ? Math.round(duration) : null,
        videoId: derivedVideoId || null,
      },
    );
    if (raw && raw.content) {
      const syncedLines = raw.format === "lrc" ? parseLrc(raw.content) : [];
      const sourceProvider: LyricsPayload["sourceProvider"] =
        raw.source === "ytmusic" ||
        raw.source === "netease" ||
        raw.source === "simpmusic" ||
        raw.source === "lyrics_ovh"
          ? raw.source
          : "lrclib";
      const payload: LyricsPayload = {
        found: true,
        trackId,
        format: syncedLines.length > 0 ? "lrc" : "plain",
        plainText: raw.content,
        syncedLines,
        language: "und",
        isInstrumental: false,
        sourceProvider,
        rightsAttribution: null,
      };
      return jsonResponse({ data: payload });
    }
    return jsonResponse({ data: null });
  }

  // Browser fallback: LRCLIB supports CORS directly
  try {
    const params = new URLSearchParams({ track_name: title });
    if (artist) params.set("artist_name", artist);
    const res = await originalFetch(
      `https://lrclib.net/api/search?${params.toString()}`,
    );
    if (!res.ok) return jsonResponse({ data: null });
    const list = (await res.json()) as Array<{
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
    }>;
    const hit = list.find((x) => x.syncedLyrics) ?? list.find((x) => x.plainLyrics);
    if (!hit) return jsonResponse({ data: null });
    if (hit.syncedLyrics) {
      const syncedLines = parseLrc(hit.syncedLyrics);
      return jsonResponse({
        data: {
          found: true,
          trackId,
          format: syncedLines.length > 0 ? "lrc" : "plain",
          plainText: hit.plainLyrics ?? hit.syncedLyrics,
          syncedLines,
          language: "und",
          isInstrumental: false,
          sourceProvider: "lrclib",
          rightsAttribution: null,
        } satisfies LyricsPayload,
      });
    }
    if (hit.plainLyrics) {
      return jsonResponse({
        data: {
          found: true,
          trackId,
          format: "plain",
          plainText: hit.plainLyrics,
          syncedLines: [],
          language: "und",
          isInstrumental: false,
          sourceProvider: "lrclib",
          rightsAttribution: null,
        } satisfies LyricsPayload,
      });
    }
  } catch {
    // ignore
  }
  return jsonResponse({ data: null });
}

async function handleImportLink(init?: RequestInit): Promise<Response> {
  try {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      url?: string;
      title?: string;
      artist?: string;
    };
    const rawUrl = (body.url ?? "").trim();
    if (!rawUrl) {
      return jsonResponse(
        { error: { message: "Vui lòng dán đường dẫn hợp lệ." } },
        400,
      );
    }

    const ytId = extractYouTubeId(rawUrl);
    if (ytId) {
      let resolvedTitle = body.title?.trim() || "";
      let resolvedArtist = body.artist?.trim() || "";
      let coverUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

      if (isTauriRuntime() && (!resolvedTitle || !resolvedArtist)) {
        const meta = await safeInvoke<YtmTrackItem | null>("import_link_remote", {
          url: rawUrl,
        });
        if (meta) {
          resolvedTitle = resolvedTitle || meta.title;
          resolvedArtist = resolvedArtist || meta.artistName;
          if (meta.coverUrl) coverUrl = meta.coverUrl;
        }
      }

      const track: PlayerTrack = {
        id: `ytm-${ytId}`,
        slug: `ytm-${ytId}`,
        title: resolvedTitle || `YouTube Track (${ytId})`,
        artistId: "imported-artist",
        artistName: resolvedArtist || "YouTube Music",
        artistBio: null,
        albumId: null,
        albumTitle: null,
        durationSec: 210,
        coverUrl,
        audioSourceType: "youtube_embed",
        sourceProvider: "youtube_embed",
        licenseType: "licensed",
        licenseAttribution: "YouTube Music",
        audioPath: null,
        externalStreamUrl: null,
        externalVideoId: ytId,
        externalId: ytId,
        isDownloadable: false,
        mood: null,
        bpm: null,
      };
      return jsonResponse({ data: { track } });
    }

    // Direct audio URL
    if (/^https?:\/\/.+\.(mp3|wav|ogg|m4a|flac|aac|opus)(\?.*)?$/i.test(rawUrl)) {
      const filename =
        rawUrl.split("/").pop()?.split("?")[0]?.replace(/\.[^.]+$/, "") ||
        "Imported Track";
      const track: PlayerTrack = {
        id: `direct-${Date.now()}`,
        slug: `direct-${Date.now()}`,
        title: body.title?.trim() || decodeURIComponent(filename),
        artistId: "imported-artist",
        artistName: body.artist?.trim() || "Direct Audio",
        artistBio: null,
        albumId: null,
        albumTitle: null,
        durationSec: 180,
        coverUrl: null,
        audioSourceType: "external_licensed",
        sourceProvider: "direct_url",
        licenseType: "licensed",
        licenseAttribution: null,
        audioPath: null,
        externalStreamUrl: rawUrl,
        externalVideoId: null,
        externalId: rawUrl,
        isDownloadable: false,
        mood: null,
        bpm: null,
      };
      return jsonResponse({ data: { track } });
    }

    return jsonResponse(
      {
        error: {
          message:
            "Hiện hỗ trợ link YouTube / YouTube Music hoặc link file âm thanh trực tiếp (.mp3, .m4a, .flac...).",
        },
      },
      400,
    );
  } catch {
    return jsonResponse(
      { error: { message: "Không thể xử lý đường dẫn này." } },
      400,
    );
  }
}

async function handleArtistSearch(
  url: URL,
  originalFetch: typeof fetch,
): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  if (!q) return jsonResponse({ data: { artist: null, artists: [] } });

  // 1. Primary: real YouTube Music artist search (returns exact UC... browseId & avatar!)
  if (isTauriRuntime()) {
    const ytmArtists = await safeInvoke<RustRelatedArtist[]>(
      "ytm_search_artists",
      { query: q },
    );
    if (ytmArtists && ytmArtists.length > 0) {
      const mapped = ytmArtists.map((a) => ({
        id: a.browseId ?? a.id,
        name: a.name,
        avatarUrl: a.avatarUrl,
        bannerUrl: a.avatarUrl,
        subtitle: a.subtitle ?? "Nghệ sĩ",
        bio: null,
        browseId: a.browseId ?? a.id,
      }));
      return jsonResponse({ data: { artist: mapped[0] ?? null, artists: mapped } });
    }
  }

  try {
    const [artistRes, albumRes] = await Promise.all([
      originalFetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=3`,
      ),
      originalFetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=album&limit=3`,
      ),
    ]);

    const artistData = artistRes.ok
      ? ((await artistRes.json()) as {
          results?: Array<{
            artistId: number;
            artistName: string;
            primaryGenreName?: string;
          }>;
        })
      : { results: [] };

    const albumData = albumRes.ok
      ? ((await albumRes.json()) as {
          results?: Array<{
            artistId?: number;
            artistName?: string;
            artworkUrl100?: string;
          }>;
        })
      : { results: [] };

    const first = artistData.results?.[0];
    if (!first) return jsonResponse({ data: { artist: null, artists: [] } });

    const matchedAlbum =
      albumData.results?.find((a) => a.artistId === first.artistId) ??
      albumData.results?.[0];
    const avatarUrl = matchedAlbum?.artworkUrl100
      ? matchedAlbum.artworkUrl100.replace("100x100bb", "600x600bb")
      : null;

    const summary = {
      id: first.artistName,
      name: first.artistName,
      avatarUrl,
      bannerUrl: avatarUrl,
      subtitle: first.primaryGenreName ?? null,
      bio: null,
      browseId: first.artistName,
    };

    const artists = (artistData.results ?? []).map((a) => {
      const alb = albumData.results?.find((x) => x.artistId === a.artistId);
      const img = alb?.artworkUrl100
        ? alb.artworkUrl100.replace("100x100bb", "600x600bb")
        : null;
      return {
        id: a.artistName,
        name: a.artistName,
        avatarUrl: img,
        bannerUrl: img,
        subtitle: a.primaryGenreName ?? null,
        bio: null,
        browseId: a.artistName,
      };
    });

    return jsonResponse({ data: { artist: summary, artists } });
  } catch {
    return jsonResponse({ data: { artist: null, artists: [] } });
  }
}

interface RustArtistRelease {
  id: string;
  title: string;
  releaseType: "album" | "ep" | "single";
  year: string | null;
  subtitle: string | null;
  coverUrl: string | null;
  browseId: string | null;
}

interface RustRelatedArtist {
  id: string;
  name: string;
  subtitle: string | null;
  avatarUrl: string | null;
  browseId: string | null;
}

interface RustArtistDetail {
  browseId: string;
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  subscriberCount: string | null;
  heroVideoId: string | null;
  bio: string | null;
  tracks: YtmTrackItem[];
  videos: YtmTrackItem[];
  albums: RustArtistRelease[];
  singles: RustArtistRelease[];
  relatedArtists: RustRelatedArtist[];
}

async function handleArtistDetail(
  rawId: string,
  originalFetch: typeof fetch,
): Promise<Response> {
  const decoded = decodeURIComponent(rawId).trim();
  if (!decoded) return jsonResponse({ data: null }, 404);

  // 1. Primary: real YouTube Music InnerTube Artist Browse (works for UC... IDs & artist names)
  if (isTauriRuntime()) {
    const ytmArtist = await safeInvoke<RustArtistDetail | null>(
      "ytm_get_artist",
      { idOrName: decoded },
    );
    if (ytmArtist && ytmArtist.name) {
      const mappedTracks = ytmArtist.tracks.map(ytmItemToPlayerTrack);
      const mappedVideos = (ytmArtist.videos ?? []).map(ytmItemToPlayerTrack);
      const heroVideoId =
        ytmArtist.heroVideoId ??
        mappedVideos.find((v) => Boolean(v.externalVideoId))?.externalVideoId ??
        null;
      return jsonResponse({
        data: {
          artist: {
            id: ytmArtist.browseId,
            name: ytmArtist.name,
            avatarUrl: ytmArtist.avatarUrl,
            bannerUrl: ytmArtist.bannerUrl,
            subtitle: ytmArtist.subscriberCount ?? "Nghệ sĩ",
            subscriberCount: ytmArtist.subscriberCount,
            heroVideoId,
            bio: ytmArtist.bio,
            browseId: ytmArtist.browseId,
          },
          tracks: mappedTracks,
          albums: ytmArtist.albums.map((r) => ({
            id: r.id,
            title: r.title,
            type: r.releaseType,
            year: r.year,
            subtitle: r.subtitle,
            coverUrl: r.coverUrl,
            browseId: r.browseId,
            playlistId: null,
          })),
          singles: ytmArtist.singles.map((r) => ({
            id: r.id,
            title: r.title,
            type: r.releaseType,
            year: r.year,
            subtitle: r.subtitle,
            coverUrl: r.coverUrl,
            browseId: r.browseId,
            playlistId: null,
          })),
          videos: mappedVideos,
          relatedArtists: ytmArtist.relatedArtists ?? [],
        },
      });
    }
  }

  let artistName = decoded;
  let genre: string | null = null;
  let avatarUrl: string | null = null;
  const albums: Array<{
    id: string;
    title: string;
    type: "album" | "ep" | "single";
    year: string | null;
    subtitle: string | null;
    coverUrl: string | null;
    browseId: string | null;
    playlistId: string | null;
  }> = [];

  const releaseMetaByAlbumKey = new Map<
    string,
    { year: string | null; date: string | null }
  >();
  const normalizeAlbumKey = (value: string) =>
    value
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  try {
    const isNumericId = /^\d+$/.test(decoded);
    const lookupUrl = isNumericId
      ? `https://itunes.apple.com/lookup?id=${encodeURIComponent(decoded)}&entity=album&limit=50`
      : `https://itunes.apple.com/search?term=${encodeURIComponent(decoded)}&entity=album&limit=50`;

    const res = await originalFetch(lookupUrl);
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          wrapperType?: string;
          collectionId?: number;
          collectionName?: string;
          artistName?: string;
          primaryGenreName?: string;
          artworkUrl100?: string;
          releaseDate?: string;
          trackCount?: number;
        }>;
      };
      for (const item of json.results ?? []) {
        if (item.wrapperType === "artist" && item.artistName) {
          artistName = item.artistName;
          genre = item.primaryGenreName ?? genre;
        } else if (item.collectionName) {
          if (isNumericId && item.artistName && artistName === decoded) {
            artistName = item.artistName;
          }
          if (!genre && item.primaryGenreName) {
            genre = item.primaryGenreName;
          }
          const cover = item.artworkUrl100
            ? item.artworkUrl100.replace("100x100bb", "800x800bb")
            : null;
          if (!avatarUrl && cover) avatarUrl = cover;
          const isoDate =
            typeof item.releaseDate === "string" &&
            /^\d{4}-\d{2}-\d{2}/.test(item.releaseDate)
              ? item.releaseDate.slice(0, 10)
              : null;
          const year = isoDate
            ? isoDate.slice(0, 4)
            : item.releaseDate
              ? item.releaseDate.slice(0, 4)
              : null;
          const albumKey = normalizeAlbumKey(item.collectionName);
          if (albumKey && (year || isoDate) && !releaseMetaByAlbumKey.has(albumKey)) {
            releaseMetaByAlbumKey.set(albumKey, { year, date: isoDate });
          }
          const type: "album" | "ep" | "single" =
            (item.trackCount ?? 0) <= 3
              ? "single"
              : (item.trackCount ?? 0) <= 6
                ? "ep"
                : "album";
          albums.push({
            id: String(item.collectionId ?? item.collectionName),
            title: item.collectionName,
            type,
            year,
            subtitle: year ? `${type.toUpperCase()} · ${year}` : type.toUpperCase(),
            coverUrl: cover,
            browseId: item.collectionName,
            playlistId: null,
          });
        }
      }
    }
  } catch {
    // ignore iTunes lookup failures
  }

  let tracks: PlayerTrack[] = [];
  if (isTauriRuntime()) {
    const page = await safeInvoke<YtmSearchPage>("ytm_search_paged", {
      query: artistName,
      continuation: null,
      limit: 50,
    });
    if (page && page.tracks.length > 0) {
      const foldArtistKey = (s: string) =>
        s
          .replace(/[đĐ]/g, "d")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]/g, "");
      const normKey = foldArtistKey(artistName);
      const filtered = page.tracks.filter((item) => {
        const aNorm = foldArtistKey(item.artistName);
        return normKey.length > 0 && aNorm.includes(normKey);
      });
      tracks = filtered.map(ytmItemToPlayerTrack);
      if (!avatarUrl) {
        avatarUrl = tracks[0]?.coverUrl ?? null;
      }
    }
  }

  if (tracks.length === 0) {
    const lower = artistName.toLowerCase();
    tracks = [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS].filter(
      (t) =>
        t.artistName.toLowerCase().includes(lower) ||
        t.title.toLowerCase().includes(lower),
    );
    if (!avatarUrl && tracks[0]?.coverUrl) {
      avatarUrl = tracks[0].coverUrl;
    }
  }

  // Enrich fallback tracks with real ISO releaseDate/releaseYear from matching iTunes releases (never invent play counts)
  if (releaseMetaByAlbumKey.size > 0 && tracks.length > 0) {
    tracks = tracks.map((t) => {
      if (t.releaseDate && t.releaseYear) return t;
      const byAlbum = t.albumTitle
        ? releaseMetaByAlbumKey.get(normalizeAlbumKey(t.albumTitle))
        : undefined;
      const byTitle = releaseMetaByAlbumKey.get(normalizeAlbumKey(t.title));
      const matched = byAlbum ?? byTitle;
      if (!matched) return t;
      return {
        ...t,
        releaseDate: t.releaseDate ?? matched.date,
        releaseYear: t.releaseYear ?? matched.year,
      };
    });
  }

  return jsonResponse({
    data: {
      artist: {
        id: artistName,
        name: artistName,
        avatarUrl,
        bannerUrl: avatarUrl,
        subtitle: genre ?? "Nghệ sĩ",
        bio: null,
        browseId: artistName,
      },
      tracks,
      albums: albums.filter((a) => a.type === "album"),
      singles: albums.filter((a) => a.type !== "album"),
      videos: [],
      relatedArtists: [],
    },
  });
}

async function handleArtistRelease(url: URL): Promise<Response> {
  const browseId = (url.searchParams.get("browseId") ?? "").trim() || null;
  const playlistId = (url.searchParams.get("playlistId") ?? "").trim() || null;
  const albumTitle =
    (
      url.searchParams.get("albumTitle") ??
      url.searchParams.get("title") ??
      ""
    ).trim() || null;
  const artistName =
    (
      url.searchParams.get("artistName") ??
      url.searchParams.get("artist") ??
      ""
    ).trim() || null;
  const coverUrl = (url.searchParams.get("coverUrl") ?? "").trim() || null;

  if (isTauriRuntime()) {
    const items = await safeInvoke<YtmTrackItem[]>("ytm_get_album_tracks", {
      browseId,
      playlistId,
      albumTitle,
      artistName,
      coverUrl,
    });
    if (items && items.length > 0) {
      return jsonResponse({
        data: { tracks: items.map(ytmItemToPlayerTrack) },
      });
    }
  }

  // Fallback match curated catalog tracks by albumTitle / artistName in web/offline preview
  if (albumTitle) {
    const norm = (v: string) =>
      v
        .toLowerCase()
        .replace(/đ/g, "d")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
    const targetAlbum = norm(albumTitle);
    const targetArtist = artistName ? norm(artistName) : "";
    const catalog = [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS];
    const matched = catalog.filter((t) => {
      const aNorm = norm(t.albumTitle ?? "");
      if (!aNorm) return false;
      const albumMatches = aNorm === targetAlbum || aNorm.includes(targetAlbum);
      if (!albumMatches) return false;
      if (!targetArtist) return true;
      return norm(t.artistName).includes(targetArtist);
    });
    if (matched.length > 0) {
      return jsonResponse({ data: { tracks: matched } });
    }
  }
  return jsonResponse({ data: { tracks: [] } });
}

async function handleGenreCovers(): Promise<Response> {
  const covers: Record<string, string[]> = {};
  const fallbackCovers = VIETNAMESE_CURATED_TRACKS.map((t) => t.coverUrl).filter(
    (c): c is string => Boolean(c),
  );
  const slugs = [
    "ambient",
    "lofi",
    "synthwave",
    "electronic",
    "instrumental",
    "focus",
    "downtempo",
    "acoustic",
  ];
  slugs.forEach((slug, i) => {
    covers[slug] = fallbackCovers.slice(i * 2, i * 2 + 3);
  });
  return jsonResponse({ data: { covers } });
}

let installed = false;

export function installDesktopApiInterceptor(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!rawUrl.startsWith("/api/")) {
      return originalFetch(input, init);
    }

    const parsed = new URL(rawUrl, window.location.origin);
    const path = parsed.pathname;

    if (path === "/api/external/search") {
      return handleExternalSearch(parsed);
    }
    if (path.startsWith("/api/tracks/") && path.endsWith("/lyrics")) {
      return handleLyrics(parsed, originalFetch);
    }
    if (path === "/api/tracks/import-link") {
      return handleImportLink(init);
    }
    if (path === "/api/artists/search") {
      return handleArtistSearch(parsed, originalFetch);
    }
    if (path === "/api/artists/release") {
      return handleArtistRelease(parsed);
    }
    if (path.startsWith("/api/artists/")) {
      const artistId = path.slice("/api/artists/".length);
      return handleArtistDetail(artistId, originalFetch);
    }
    if (path === "/api/catalog/genre-covers") {
      return handleGenreCovers();
    }
    if (path.startsWith("/api/me") || path.startsWith("/api/auth")) {
      return jsonResponse({ data: null });
    }

    return jsonResponse({ data: null });
  };
}
