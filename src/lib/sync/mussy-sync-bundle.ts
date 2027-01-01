import {
  useAudioDspStore,
  type AudioDspSettings,
  type EightDDirection,
  type EqPresetId,
  type ReverbPresetId,
} from "@/stores/audio-dsp-store";
import {
  useDesktopStore,
  type BackgroundIntensity,
  type BackgroundMode,
  type SurfaceStyle,
} from "@/stores/desktop-store";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import {
  useUserLibraryStore,
  type LocalPlaylist,
  type SavedAlbum,
} from "@/stores/user-library-store";
import { sanitizeMediaUrl, type PlayerTrack } from "@/types/player";

export const MUSSY_SYNC_SCHEMA_VERSION = 1;

export interface SyncTrackDto {
  id: string;
  videoId?: string | null;
  title: string;
  artistName: string;
  artistId?: string | null;
  albumTitle?: string | null;
  albumId?: string | null;
  durationSec?: number;
  coverUrl?: string | null;
  sourceType?: "YOUTUBE" | "LOCAL" | "IMPORTED";
  localUri?: string | null;
  releaseYear?: string | null;
  playCount?: number | null;
  playCountText?: string | null;
  releaseDate?: string | null;
}

export interface SyncAppearanceSnapshot {
  themeMode: "SYSTEM" | "DARK" | "OLED" | "LIGHT";
  backgroundMode: "DYNAMIC" | "STATIC" | "SOLID";
  backgroundIntensity: "SUBTLE" | "BALANCED" | "VIVID";
  surfaceStyle: "GLASS" | "FROSTED" | "OUTLINE" | "MATTE";
  surfaceOpacity: number;
  surfaceBlur: number;
  auroraShaderEnabled: boolean;
}

export interface SyncDspSettingsDto {
  eqEnabled: boolean;
  preampDb: number;
  presetId: string;
  bands: number[];
  autoeqProfileName: string | null;
  spatialEnabled: boolean;
  spatialWidth: number;
  balance: number;
  loudnessEnabled: boolean;
  softFadeEnabled: boolean;
  eightDEnabled: boolean;
  eightDDirection: string;
  eightDPeriodSec: number;
  reverbEnabled: boolean;
  reverbPreset: string;
  reverbMix: number;
  delayEnabled: boolean;
  delayTimeMs: number;
  delayFeedback: number;
  delayMix: number;
  skipSilenceEnabled?: boolean;
  playbackSpeed?: number;
  playbackPitch?: number;
}

export interface SyncSmartAudioSettingsDto {
  crossfadeDurationSec: number;
  sponsorBlockEnabled: boolean;
  sponsorBlockCategories: string[];
  sponsorBlockSkippedSec?: number;
  sponsorBlockSkipCount?: number;
  btAutoProfileEnabled?: boolean;
}

export interface SyncLikedTrackDto {
  track: SyncTrackDto;
  likedAtMs: number;
}

export interface SyncPlaylistDto {
  id: string;
  name: string;
  description?: string | null;
  coverUrl?: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  tracks: SyncTrackDto[];
}

export interface SyncSavedAlbumDto {
  albumId: string;
  title: string;
  artistName: string;
  artistId?: string | null;
  year?: string | null;
  coverUrl?: string | null;
  releaseType?: string;
  savedAtMs: number;
}

export interface SyncFollowedArtistDto {
  artistId: string;
  name: string;
  avatarUrl?: string | null;
  subtitle?: string | null;
  followedAtMs: number;
}

export interface SyncRecentTrackDto {
  track: SyncTrackDto;
  playedAtMs: number;
  playCount?: number;
}

export interface SyncImportedTrackDto {
  track: SyncTrackDto;
  sourceUrl: string;
  importedAtMs: number;
}

export interface SyncCustomLyricDto {
  trackId: string;
  payloadJson: string;
  offsetSec?: number;
  updatedAtMs: number;
}

export interface MussySyncBundle {
  schemaVersion: number;
  app: string;
  exportedAtMs: number;
  deviceName: string;
  languageCode: string;
  appearance: SyncAppearanceSnapshot | null;
  dspSettings: SyncDspSettingsDto | null;
  smartAudioSettings: SyncSmartAudioSettingsDto | null;
  likedTracks: SyncLikedTrackDto[];
  playlists: SyncPlaylistDto[];
  savedAlbums: SyncSavedAlbumDto[];
  followedArtists: SyncFollowedArtistDto[];
  recentlyPlayed: SyncRecentTrackDto[];
  importedTracks: SyncImportedTrackDto[];
  customLyrics: SyncCustomLyricDto[];
}

export interface SyncImportReport {
  likedImported: number;
  playlistsImported: number;
  albumsImported: number;
  artistsImported: number;
  recentImported: number;
  importedTracksAdded: number;
  customLyricsImported: number;
  settingsRestored: boolean;
  totalItems: number;
  sourceApp: string;
  sourceDevice: string;
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const LRC_LINE_RE = /^\s*\[(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?\](.*)$/;

function extractYouTubeVideoId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (YT_ID_RE.test(trimmed)) return trimmed;
  const stripped = trimmed
    .replace(/^ytm[-_]/i, "")
    .replace(/^yt[-_]/i, "");
  if (YT_ID_RE.test(stripped)) return stripped;
  return null;
}

function normalizeDesktopTrackId(rawTrackId: string): string {
  const vid = extractYouTubeVideoId(rawTrackId);
  return vid ? `ytm-${vid}` : rawTrackId.trim();
}

export function playerTrackToSyncTrack(track: PlayerTrack): SyncTrackDto {
  const videoId =
    extractYouTubeVideoId(track.externalVideoId) ??
    extractYouTubeVideoId(track.id);
  const sourceType: "YOUTUBE" | "LOCAL" | "IMPORTED" =
    track.sourceProvider === "local"
      ? "LOCAL"
      : videoId || track.audioSourceType === "youtube_embed"
        ? "YOUTUBE"
        : "IMPORTED";

  return {
    id: videoId ? `ytm-${videoId}` : track.id,
    videoId,
    title: track.title,
    artistName: track.artistName,
    artistId: track.artistId ?? null,
    albumTitle: track.albumTitle ?? null,
    albumId: track.albumId ?? null,
    durationSec: Number.isFinite(track.durationSec)
      ? Math.max(0, Math.round(track.durationSec))
      : 0,
    coverUrl: track.coverUrl ?? null,
    sourceType,
    localUri:
      sourceType === "LOCAL"
        ? (track.externalId ?? null)
        : (track.externalStreamUrl ?? null),
    releaseYear: track.releaseYear ?? null,
    playCount:
      typeof track.playCount === "number" && Number.isFinite(track.playCount)
        ? Math.round(track.playCount)
        : null,
    playCountText: track.playCountText ?? null,
    releaseDate: track.releaseDate ?? null,
  };
}

export function syncTrackToPlayerTrack(
  raw: SyncTrackDto | null | undefined,
): PlayerTrack | null {
  if (!raw || typeof raw !== "object") return null;
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!title) return null;

  const videoId =
    extractYouTubeVideoId(raw.videoId) ?? extractYouTubeVideoId(raw.id);

  // Skip Android device-local content:// tracks that cannot resolve on Windows
  if (!videoId && raw.sourceType === "LOCAL") {
    const uri = raw.localUri ?? "";
    if (!uri || uri.startsWith("content://") || uri.startsWith("file:///storage")) {
      return null;
    }
  }

  const artistName =
    typeof raw.artistName === "string" && raw.artistName.trim()
      ? raw.artistName.trim()
      : "Unknown Artist";
  const safeDuration =
    typeof raw.durationSec === "number" && Number.isFinite(raw.durationSec) && raw.durationSec > 0
      ? Math.round(raw.durationSec)
      : 210;

  if (videoId) {
    const id = `ytm-${videoId}`;
    return {
      id,
      slug: id,
      title,
      artistId:
        raw.artistId ||
        `ytm-artist-${artistName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      artistName,
      artistBio: null,
      albumId: raw.albumId ?? null,
      albumTitle: raw.albumTitle ?? null,
      releaseYear: raw.releaseYear ?? null,
      releaseDate: raw.releaseDate ?? null,
      playCount:
        typeof raw.playCount === "number" && Number.isFinite(raw.playCount)
          ? raw.playCount
          : null,
      playCountText: raw.playCountText ?? null,
      durationSec: safeDuration,
      coverUrl:
        sanitizeMediaUrl(raw.coverUrl) ??
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      audioSourceType: "youtube_embed",
      sourceProvider: "youtube_embed",
      licenseType: "licensed",
      licenseAttribution: "YouTube Music",
      audioPath: null,
      externalStreamUrl: null,
      externalVideoId: videoId,
      externalId: videoId,
      isDownloadable: false,
      mood: null,
      bpm: null,
    };
  }

  const safeUrl = sanitizeMediaUrl(raw.localUri);
  if (!safeUrl) return null;

  const cleanId =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : `imp-${Date.now()}`;
  return {
    id: cleanId,
    slug: cleanId,
    title,
    artistId: raw.artistId ?? null,
    artistName,
    artistBio: null,
    albumId: raw.albumId ?? null,
    albumTitle: raw.albumTitle ?? null,
    releaseYear: raw.releaseYear ?? null,
    releaseDate: raw.releaseDate ?? null,
    playCount: raw.playCount ?? null,
    playCountText: raw.playCountText ?? null,
    durationSec: safeDuration,
    coverUrl: sanitizeMediaUrl(raw.coverUrl),
    audioSourceType: "external_licensed",
    sourceProvider: "direct_url",
    licenseType: "licensed",
    licenseAttribution: "Imported",
    audioPath: null,
    externalStreamUrl: safeUrl,
    externalVideoId: null,
    externalId: safeUrl,
    isDownloadable: false,
    mood: null,
    bpm: null,
  };
}

function buildAndroidLyricsPayloadJson(
  trackId: string,
  rawText: string,
  offsetSec: number,
  language: string,
): string {
  const syncedLines: Array<{ timeMs: number; text: string }> = [];
  for (const line of rawText.split(/\r?\n/)) {
    const m = line.match(LRC_LINE_RE);
    if (!m) continue;
    const mins = Number(m[1] ?? 0);
    const secs = Number(m[2] ?? 0);
    const frac = m[3] ? Number(m[3].padEnd(3, "0").slice(0, 3)) : 0;
    const text = (m[4] ?? "").trim();
    if (!text) continue;
    syncedLines.push({
      timeMs: mins * 60_000 + secs * 1000 + frac,
      text,
    });
  }
  const hasSynced = syncedLines.length > 0;
  return JSON.stringify({
    trackId,
    found: true,
    format: hasSynced ? "LRC" : "PLAIN",
    plainText: rawText,
    syncedLines,
    language,
    isInstrumental: false,
    sourceProvider: "custom",
    offsetSec,
    isCustom: true,
  });
}

function formatLrcTimestamp(timeMs: number): string {
  const clamped = Math.max(0, Math.round(timeMs));
  const mins = Math.floor(clamped / 60_000);
  const secs = Math.floor((clamped % 60_000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `[${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(centis).padStart(2, "0")}]`;
}

function extractLyricsTextFromAndroidPayload(payloadJson: string): string | null {
  const trimmed = payloadJson.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      format?: string;
      plainText?: string | null;
      syncedLines?: Array<{ timeMs?: number; text?: string }>;
    };
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.syncedLines) &&
      parsed.syncedLines.length > 0
    ) {
      const lrcLines = parsed.syncedLines
        .filter(
          (l) =>
            typeof l?.timeMs === "number" &&
            Number.isFinite(l.timeMs) &&
            typeof l?.text === "string" &&
            l.text.trim().length > 0,
        )
        .map((l) => `${formatLrcTimestamp(l.timeMs!)} ${l.text!.trim()}`);
      if (lrcLines.length > 0) {
        return lrcLines.join("\n");
      }
    }
    if (typeof parsed?.plainText === "string" && parsed.plainText.trim()) {
      return parsed.plainText.trim();
    }
    return null;
  } catch {
    // Plain LRC/text fallback if caller passed raw text
    return trimmed;
  }
}

export function exportMussySyncBundle(): MussySyncBundle {
  const now = Date.now();
  const lib = useUserLibraryStore.getState();
  const dsp = useAudioDspStore.getState();
  const desktop = useDesktopStore.getState();
  const ui = useUIStore.getState();
  const lang = useLanguageStore.getState().language;
  const player = usePlayerStore.getState();

  const likedTracks: SyncLikedTrackDto[] = lib.likedTracks.map((t, idx) => ({
    track: playerTrackToSyncTrack(t),
    likedAtMs: now - idx * 1000,
  }));

  const playlists: SyncPlaylistDto[] = lib.playlists.map((pl) => {
    const parsedCreated = Date.parse(pl.createdAt);
    const createdAtMs = Number.isFinite(parsedCreated) ? parsedCreated : now;
    return {
      id: pl.id,
      name: pl.title,
      description: pl.description || null,
      coverUrl: pl.tracks[0]?.coverUrl ?? null,
      createdAtMs,
      updatedAtMs: now,
      tracks: pl.tracks.map(playerTrackToSyncTrack),
    };
  });

  const savedAlbums: SyncSavedAlbumDto[] = lib.savedAlbums.map((a) => {
    const parsedSaved = Date.parse(a.savedAt);
    return {
      albumId: a.browseId || a.id,
      title: a.title,
      artistName: a.artistName,
      artistId: a.artistId ?? null,
      year: a.year ?? null,
      coverUrl: a.coverUrl ?? null,
      releaseType:
        a.type === "ep" ? "EP" : a.type === "single" ? "Single" : "Album",
      savedAtMs: Number.isFinite(parsedSaved) ? parsedSaved : now,
    };
  });

  const followedArtists: SyncFollowedArtistDto[] = lib.followedArtists.map(
    (artist, idx) => ({
      artistId: artist,
      name: artist,
      avatarUrl: null,
      subtitle: null,
      followedAtMs: now - idx * 1000,
    }),
  );

  const recentlyPlayed: SyncRecentTrackDto[] = lib.recentlyPlayed.map(
    (t, idx) => ({
      track: playerTrackToSyncTrack(t),
      playedAtMs: now - idx * 60_000,
      playCount: 1,
    }),
  );

  const importedTracks: SyncImportedTrackDto[] = lib.importedTracks.map(
    (t, idx) => ({
      track: playerTrackToSyncTrack(t),
      sourceUrl:
        t.externalStreamUrl ||
        (t.externalVideoId
          ? `https://music.youtube.com/watch?v=${t.externalVideoId}`
          : ""),
      importedAtMs: now - idx * 1000,
    }),
  );

  const customLyrics: SyncCustomLyricDto[] = [];
  for (const [trackId, text] of Object.entries(lib.customLyricsByTrackId)) {
    if (!text.trim()) continue;
    const offsetSec = lib.lyricsOffsetByTrackId[trackId] ?? 0;
    customLyrics.push({
      trackId,
      payloadJson: buildAndroidLyricsPayloadJson(trackId, text, offsetSec, lang),
      offsetSec,
      updatedAtMs: now,
    });
  }

  return {
    schemaVersion: MUSSY_SYNC_SCHEMA_VERSION,
    app: "mussy-desktop",
    exportedAtMs: now,
    deviceName: "Mussy Windows PC",
    languageCode: lang,
    appearance: {
      themeMode: ui.theme === "light" ? "LIGHT" : "DARK",
      backgroundMode: desktop.backgroundMode.toUpperCase() as
        | "DYNAMIC"
        | "STATIC"
        | "SOLID",
      backgroundIntensity: desktop.backgroundIntensity.toUpperCase() as
        | "SUBTLE"
        | "BALANCED"
        | "VIVID",
      surfaceStyle: desktop.surfaceStyle.toUpperCase() as
        | "GLASS"
        | "FROSTED"
        | "OUTLINE"
        | "MATTE",
      surfaceOpacity: desktop.surfaceOpacity,
      surfaceBlur: desktop.surfaceBlur,
      auroraShaderEnabled: desktop.ambientMotionEnabled,
    },
    dspSettings: {
      eqEnabled: dsp.eqEnabled,
      preampDb: dsp.preampDb,
      presetId: dsp.presetId,
      bands: [...dsp.bands],
      autoeqProfileName: dsp.autoeqProfileName,
      spatialEnabled: dsp.spatialEnabled,
      spatialWidth: dsp.spatialWidth,
      balance: dsp.balance,
      loudnessEnabled: dsp.loudnessEnabled,
      softFadeEnabled: dsp.softFadeEnabled,
      eightDEnabled: dsp.eightDEnabled,
      eightDDirection: dsp.eightDDirection,
      eightDPeriodSec: dsp.eightDPeriodSec,
      reverbEnabled: dsp.reverbEnabled,
      reverbPreset: dsp.reverbPreset,
      reverbMix: dsp.reverbMix,
      delayEnabled: dsp.delayEnabled,
      delayTimeMs: dsp.delayTimeMs,
      delayFeedback: dsp.delayFeedback,
      delayMix: dsp.delayMix,
      skipSilenceEnabled: false,
      playbackSpeed: 1.0,
      playbackPitch: 1.0,
    },
    smartAudioSettings: {
      crossfadeDurationSec: player.crossfadeSeconds,
      sponsorBlockEnabled: dsp.sponsorBlockEnabled,
      sponsorBlockCategories: [...dsp.sponsorBlockCategories],
    },
    likedTracks,
    playlists,
    savedAlbums,
    followedArtists,
    recentlyPlayed,
    importedTracks,
    customLyrics,
  };
}

export function exportMussySyncBundleJson(): string {
  return JSON.stringify(exportMussySyncBundle(), null, 2);
}

export function importMussySyncBundleJson(rawJson: string): SyncImportReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Tệp không phải JSON hợp lệ (.mussy-sync.json)");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Cấu trúc tệp sao lưu Mussy không hợp lệ");
  }
  const bundle = parsed as Partial<MussySyncBundle>;
  const hasAnySection =
    Array.isArray(bundle.likedTracks) ||
    Array.isArray(bundle.playlists) ||
    Array.isArray(bundle.savedAlbums) ||
    Array.isArray(bundle.followedArtists) ||
    Array.isArray(bundle.recentlyPlayed) ||
    Array.isArray(bundle.importedTracks) ||
    Array.isArray(bundle.customLyrics) ||
    Boolean(bundle.appearance) ||
    Boolean(bundle.dspSettings) ||
    Boolean(bundle.smartAudioSettings);
  if (!hasAnySection) {
    throw new Error("Tệp JSON không chứa dữ liệu đồng bộ Mussy");
  }

  const likedTracks: PlayerTrack[] = (bundle.likedTracks ?? [])
    .map((item) => syncTrackToPlayerTrack(item?.track))
    .filter((t): t is PlayerTrack => t !== null);

  const playlists: LocalPlaylist[] = (bundle.playlists ?? [])
    .filter((pl) => pl && typeof pl.name === "string" && pl.name.trim().length > 0)
    .map((pl) => ({
      id: typeof pl.id === "string" && pl.id.trim() ? pl.id.trim() : `pl-${Date.now()}`,
      title: pl.name.trim(),
      description: typeof pl.description === "string" ? pl.description : "",
      tracks: (pl.tracks ?? [])
        .map((t) => syncTrackToPlayerTrack(t))
        .filter((t): t is PlayerTrack => t !== null),
      createdAt:
        typeof pl.createdAtMs === "number" && Number.isFinite(pl.createdAtMs)
          ? new Date(pl.createdAtMs).toISOString()
          : new Date().toISOString(),
    }));

  const savedAlbums: SavedAlbum[] = (bundle.savedAlbums ?? [])
    .filter((a) => a && typeof a.title === "string" && a.title.trim().length > 0)
    .map((a) => {
      const rel = (a.releaseType ?? "Album").toLowerCase();
      const type: "album" | "ep" | "single" =
        rel === "ep" ? "ep" : rel === "single" ? "single" : "album";
      return {
        id: a.albumId || `album-${Date.now()}`,
        title: a.title.trim(),
        artistName: (a.artistName || "Unknown Artist").trim(),
        artistId: a.artistId ?? null,
        type,
        year: a.year ?? null,
        coverUrl: sanitizeMediaUrl(a.coverUrl),
        browseId: a.albumId || null,
        playlistId: null,
        tracks: [],
        savedAt:
          typeof a.savedAtMs === "number" && Number.isFinite(a.savedAtMs)
            ? new Date(a.savedAtMs).toISOString()
            : new Date().toISOString(),
      };
    });

  const followedArtists: string[] = (bundle.followedArtists ?? [])
    .map((ar) => (ar?.name || ar?.artistId || "").trim())
    .filter(Boolean);

  const recentlyPlayed: PlayerTrack[] = (bundle.recentlyPlayed ?? [])
    .map((item) => syncTrackToPlayerTrack(item?.track))
    .filter((t): t is PlayerTrack => t !== null);

  const importedTracks: PlayerTrack[] = (bundle.importedTracks ?? [])
    .map((item) => syncTrackToPlayerTrack(item?.track))
    .filter((t): t is PlayerTrack => t !== null);

  const customLyricsByTrackId: Record<string, string> = {};
  const lyricsOffsetByTrackId: Record<string, number> = {};
  for (const item of bundle.customLyrics ?? []) {
    if (!item || typeof item.trackId !== "string" || !item.trackId.trim()) continue;
    const tid = normalizeDesktopTrackId(item.trackId);
    const extracted =
      typeof item.payloadJson === "string"
        ? extractLyricsTextFromAndroidPayload(item.payloadJson)
        : null;
    if (extracted) {
      customLyricsByTrackId[tid] = extracted;
    }
    if (
      typeof item.offsetSec === "number" &&
      Number.isFinite(item.offsetSec) &&
      Math.abs(item.offsetSec) >= 0.05
    ) {
      lyricsOffsetByTrackId[tid] = item.offsetSec;
    }
  }

  const mergeRes = useUserLibraryStore.getState().mergeSyncedLibrary({
    likedTracks,
    playlists,
    savedAlbums,
    followedArtists,
    recentlyPlayed,
    importedTracks,
    customLyricsByTrackId,
    lyricsOffsetByTrackId,
  });

  let settingsRestored = false;

  if (bundle.appearance && typeof bundle.appearance === "object") {
    const ap = bundle.appearance;
    const desktop = useDesktopStore.getState();
    const ui = useUIStore.getState();

    const tm = String(ap.themeMode ?? "").toUpperCase();
    if (tm === "LIGHT") {
      ui.setTheme("light");
    } else if (tm === "DARK" || tm === "OLED") {
      ui.setTheme("dark");
    } else if (tm === "SYSTEM" && typeof window !== "undefined" && window.matchMedia) {
      const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
      ui.setTheme(prefersLight ? "light" : "dark");
    }

    const bm = String(ap.backgroundMode ?? "").toLowerCase();
    if (bm === "dynamic" || bm === "static" || bm === "solid") {
      desktop.setBackgroundMode(bm as BackgroundMode);
    }

    const bi = String(ap.backgroundIntensity ?? "").toLowerCase();
    if (bi === "subtle" || bi === "balanced" || bi === "vivid") {
      desktop.setBackgroundIntensity(bi as BackgroundIntensity);
    }

    const ss = String(ap.surfaceStyle ?? "").toLowerCase();
    if (ss === "glass" || ss === "frosted" || ss === "outline" || ss === "matte") {
      desktop.setSurfaceStyle(ss as SurfaceStyle);
    }

    if (typeof ap.surfaceOpacity === "number" && Number.isFinite(ap.surfaceOpacity)) {
      desktop.setSurfaceOpacity(ap.surfaceOpacity);
    }
    if (typeof ap.surfaceBlur === "number" && Number.isFinite(ap.surfaceBlur)) {
      desktop.setSurfaceBlur(ap.surfaceBlur);
    }
    settingsRestored = true;
  }

  if (bundle.languageCode === "vi" || bundle.languageCode === "en") {
    useLanguageStore.getState().setLanguage(bundle.languageCode);
    settingsRestored = true;
  }

  const dspPatch: Partial<AudioDspSettings> = {};
  if (bundle.dspSettings && typeof bundle.dspSettings === "object") {
    const d = bundle.dspSettings;
    if (typeof d.eqEnabled === "boolean") dspPatch.eqEnabled = d.eqEnabled;
    if (typeof d.preampDb === "number") dspPatch.preampDb = d.preampDb;
    if (typeof d.presetId === "string") dspPatch.presetId = d.presetId as EqPresetId;
    if (Array.isArray(d.bands) && d.bands.length === 10) {
      dspPatch.bands = d.bands as AudioDspSettings["bands"];
    }
    if (d.autoeqProfileName !== undefined) dspPatch.autoeqProfileName = d.autoeqProfileName;
    if (typeof d.spatialEnabled === "boolean") dspPatch.spatialEnabled = d.spatialEnabled;
    if (typeof d.spatialWidth === "number") dspPatch.spatialWidth = d.spatialWidth;
    if (typeof d.balance === "number") dspPatch.balance = d.balance;
    if (typeof d.loudnessEnabled === "boolean") dspPatch.loudnessEnabled = d.loudnessEnabled;
    if (typeof d.softFadeEnabled === "boolean") dspPatch.softFadeEnabled = d.softFadeEnabled;
    if (typeof d.eightDEnabled === "boolean") dspPatch.eightDEnabled = d.eightDEnabled;
    if (d.eightDDirection === "left_to_right" || d.eightDDirection === "right_to_left") {
      dspPatch.eightDDirection = d.eightDDirection as EightDDirection;
    }
    if (typeof d.eightDPeriodSec === "number") dspPatch.eightDPeriodSec = d.eightDPeriodSec;
    if (typeof d.reverbEnabled === "boolean") dspPatch.reverbEnabled = d.reverbEnabled;
    if (typeof d.reverbPreset === "string") {
      dspPatch.reverbPreset = d.reverbPreset as ReverbPresetId;
    }
    if (typeof d.reverbMix === "number") dspPatch.reverbMix = d.reverbMix;
    if (typeof d.delayEnabled === "boolean") dspPatch.delayEnabled = d.delayEnabled;
    if (typeof d.delayTimeMs === "number") dspPatch.delayTimeMs = d.delayTimeMs;
    if (typeof d.delayFeedback === "number") dspPatch.delayFeedback = d.delayFeedback;
    if (typeof d.delayMix === "number") dspPatch.delayMix = d.delayMix;
    settingsRestored = true;
  }

  if (bundle.smartAudioSettings && typeof bundle.smartAudioSettings === "object") {
    const sm = bundle.smartAudioSettings;
    if (
      typeof sm.crossfadeDurationSec === "number" &&
      Number.isFinite(sm.crossfadeDurationSec)
    ) {
      usePlayerStore.getState().setCrossfadeSeconds(sm.crossfadeDurationSec);
    }
    if (typeof sm.sponsorBlockEnabled === "boolean") {
      dspPatch.sponsorBlockEnabled = sm.sponsorBlockEnabled;
    }
    if (Array.isArray(sm.sponsorBlockCategories)) {
      dspPatch.sponsorBlockCategories = sm.sponsorBlockCategories;
    }
    settingsRestored = true;
  }

  if (Object.keys(dspPatch).length > 0) {
    useAudioDspStore.getState().applySyncedDspSettings(dspPatch);
  }

  const totalItems =
    likedTracks.length +
    playlists.length +
    savedAlbums.length +
    followedArtists.length +
    recentlyPlayed.length +
    importedTracks.length +
    Object.keys(customLyricsByTrackId).length;

  return {
    likedImported: mergeRes.likedAdded,
    playlistsImported: mergeRes.playlistsMerged,
    albumsImported: mergeRes.albumsAdded,
    artistsImported: mergeRes.artistsAdded,
    recentImported: mergeRes.recentAdded,
    importedTracksAdded: mergeRes.importedAdded,
    customLyricsImported: mergeRes.customLyricsAdded,
    settingsRestored,
    totalItems,
    sourceApp: typeof bundle.app === "string" ? bundle.app : "mussy",
    sourceDevice: typeof bundle.deviceName === "string" ? bundle.deviceName : "",
  };
}
