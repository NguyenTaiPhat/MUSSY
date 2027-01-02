"use client";

import { create } from "zustand";
import { sanitizePersistedTrack } from "@/lib/audio/player-persistence";
import {
  isTauriRuntime,
  registerLocalMusicFolders,
} from "@/lib/desktop/tauri-bridge";
import {
  GLOBAL_CURATED_TRACKS,
  VIETNAMESE_CURATED_TRACKS,
} from "@/lib/catalog/curated-youtube-catalog";
import {
  DEFAULT_USER_TASTE_PROFILE,
  sanitizeTasteProfile,
  type UserTasteProfile,
} from "@/lib/catalog/taste-profile";
import type { PlayerTrack } from "@/types/player";

export const USER_LIBRARY_STORAGE_KEY = "mussy:user-library:v1";

type YtmLikeSyncHandler = (track: PlayerTrack, liked: boolean) => void;
let ytmLikeSyncHandler: YtmLikeSyncHandler | null = null;

export function registerYtmLikeSyncHandler(handler: YtmLikeSyncHandler): void {
  ytmLikeSyncHandler = handler;
}

export interface LocalPlaylist {
  id: string;
  title: string;
  description: string;
  tracks: PlayerTrack[];
  createdAt: string;
}

export interface SavedAlbum {
  id: string;
  title: string;
  artistName: string;
  artistId: string | null;
  type: "album" | "ep" | "single";
  year: string | null;
  coverUrl: string | null;
  browseId: string | null;
  playlistId: string | null;
  tracks: PlayerTrack[];
  savedAt: string;
}

interface PersistedLibraryData {
  likedTracks: PlayerTrack[];
  importedTracks: PlayerTrack[];
  recentlyPlayed: PlayerTrack[];
  searchHistory: string[];
  playlists: LocalPlaylist[];
  savedAlbums?: SavedAlbum[];
  customLyricsByTrackId: Record<string, string>;
  lyricsOffsetByTrackId?: Record<string, number>;
  followedArtists?: string[];
  localFolders?: string[];
  localTracks?: PlayerTrack[];
  tasteProfile?: UserTasteProfile;
}

interface UserLibraryState extends PersistedLibraryData {
  hydrated: boolean;
  followedArtists: string[];
  savedAlbums: SavedAlbum[];
  lyricsOffsetByTrackId: Record<string, number>;
  localFolders: string[];
  localTracks: PlayerTrack[];
  tasteProfile: UserTasteProfile;
  tasteModalOpen: boolean;
  tailoredQuickPickTracks: PlayerTrack[];

  hydrate: () => void;
  setTasteProfile: (profile: UserTasteProfile) => void;
  setTasteModalOpen: (open: boolean) => void;
  setTailoredQuickPickTracks: (tracks: PlayerTrack[]) => void;
  addLocalFolderTracks: (folder: string, tracks: PlayerTrack[]) => void;
  removeLocalFolder: (folder: string) => void;
  toggleLike: (track: PlayerTrack) => boolean;
  isLiked: (trackId: string) => boolean;
  addImportedTrack: (track: PlayerTrack) => void;
  addImportedTracks: (tracks: PlayerTrack[]) => void;
  removeImportedTrack: (trackId: string) => void;
  toggleFollowArtist: (artistIdOrName: string) => boolean;
  isFollowingArtist: (artistIdOrName: string) => boolean;
  toggleSaveAlbum: (album: Omit<SavedAlbum, "savedAt">) => boolean;
  removeSavedAlbum: (albumId: string) => void;
  isAlbumSaved: (albumIdOrTitle: string, artistName?: string | null) => boolean;
  recordRecentlyPlayed: (track: PlayerTrack) => void;
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  createPlaylist: (title: string, description?: string) => LocalPlaylist;
  createPlaylistWithTracks: (
    title: string,
    description: string,
    tracks: PlayerTrack[],
  ) => LocalPlaylist;
  renamePlaylist: (playlistId: string, title: string, description?: string) => void;
  addTrackToPlaylist: (playlistId: string, track: PlayerTrack) => void;
  addTracksToPlaylist: (playlistId: string, tracks: PlayerTrack[]) => number;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  deletePlaylist: (playlistId: string) => void;
  setCustomLyrics: (trackId: string, lyricsText: string | null) => void;
  setLyricsOffset: (trackId: string, offsetSec: number) => void;
  getLyricsOffset: (trackId: string) => number;
  mergeSyncedLibrary: (patch: {
    likedTracks?: PlayerTrack[];
    playlists?: LocalPlaylist[];
    savedAlbums?: SavedAlbum[];
    followedArtists?: string[];
    recentlyPlayed?: PlayerTrack[];
    importedTracks?: PlayerTrack[];
    customLyricsByTrackId?: Record<string, string>;
    lyricsOffsetByTrackId?: Record<string, number>;
  }) => {
    likedAdded: number;
    playlistsMerged: number;
    albumsAdded: number;
    artistsAdded: number;
    recentAdded: number;
    importedAdded: number;
    customLyricsAdded: number;
  };
}

const MAX_RECENT_TRACKS = 30;
const MAX_SEARCH_HISTORY = 12;

const LEGACY_CURATED_VIDEO_IDS = new Set([
  "NbKCJtFkQ4s",
  "abPmZCZZrFA",
  "Wn6_Mh72t_M",
  "rB3T-P_i348",
  "F5tSoaJ93ac",
  "i0nd3NPJ4MI",
  "r6P_9G2xV2Q",
  "Y-i032_F250",
  "wWq6k92L1pE",
  "B2T9_0BvZgM",
  "O3fD_u9lU5M",
  "7Q0v3d8Xpms",
  "4NRXx6U8ABQ",
  "kPa7bsKwL-8",
  "V9PVRfjEBTI",
  "ic8j13piAhQ",
  "eVli-tstM5E",
  "T6eK-2OQtew",
]);

const CURATED_BY_TITLE_AND_ARTIST = new Map<string, PlayerTrack>(
  [...VIETNAMESE_CURATED_TRACKS, ...GLOBAL_CURATED_TRACKS].map((t) => [
    `${t.title.toLowerCase()}::${t.artistName.toLowerCase()}`,
    t,
  ]),
);

function upgradeStaleCuratedTrack(track: PlayerTrack): PlayerTrack {
  if (track.externalVideoId && LEGACY_CURATED_VIDEO_IDS.has(track.externalVideoId)) {
    const key = `${track.title.toLowerCase()}::${track.artistName.toLowerCase()}`;
    const replacement = CURATED_BY_TITLE_AND_ARTIST.get(key);
    if (replacement) {
      return replacement;
    }
  }
  return track;
}

function sanitizeTrackList(raw: unknown, maxLen = 200): PlayerTrack[] {
  if (!Array.isArray(raw)) return [];
  const out: PlayerTrack[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    const clean = sanitizePersistedTrack(item);
    if (!clean) continue;
    const upgraded = upgradeStaleCuratedTrack(clean);
    if (seenIds.has(upgraded.id)) continue;
    seenIds.add(upgraded.id);
    out.push(upgraded);
    if (out.length >= maxLen) break;
  }
  return out;
}

function saveToStorage(state: PersistedLibraryData): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersistedLibraryData = {
      likedTracks: state.likedTracks,
      importedTracks: state.importedTracks,
      recentlyPlayed: state.recentlyPlayed,
      searchHistory: state.searchHistory,
      playlists: state.playlists,
      savedAlbums: state.savedAlbums,
      customLyricsByTrackId: state.customLyricsByTrackId,
      lyricsOffsetByTrackId: state.lyricsOffsetByTrackId,
      followedArtists: state.followedArtists,
      localFolders: state.localFolders,
      localTracks: state.localTracks,
      tasteProfile: state.tasteProfile,
    };
    window.localStorage.setItem(
      USER_LIBRARY_STORAGE_KEY,
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export const useUserLibraryStore = create<UserLibraryState>((set, get) => ({
  hydrated: false,
  likedTracks: [],
  importedTracks: [],
  recentlyPlayed: [],
  searchHistory: [],
  playlists: [],
  savedAlbums: [],
  customLyricsByTrackId: {},
  lyricsOffsetByTrackId: {},

  followedArtists: [],
  localFolders: [],
  localTracks: [],
  tasteProfile: { ...DEFAULT_USER_TASTE_PROFILE },
  tasteModalOpen: false,
  tailoredQuickPickTracks: [],

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;

    let loaded: Partial<PersistedLibraryData> = {};
    try {
      const raw = window.localStorage.getItem(USER_LIBRARY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === "object") {
          const likedTracks = sanitizeTrackList(parsed.likedTracks);
          const importedTracks = sanitizeTrackList(parsed.importedTracks);
          const recentlyPlayed = sanitizeTrackList(
            parsed.recentlyPlayed,
            MAX_RECENT_TRACKS,
          );
          const searchHistory = Array.isArray(parsed.searchHistory)
            ? parsed.searchHistory
                .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
                .map((s) => s.trim())
                .slice(0, MAX_SEARCH_HISTORY)
            : [];
          const followedArtists = Array.isArray(parsed.followedArtists)
            ? parsed.followedArtists.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
            : [];

          const playlists: LocalPlaylist[] = Array.isArray(parsed.playlists)
            ? parsed.playlists
                .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
                .map((p) => ({
                  id: typeof p.id === "string" && p.id ? p.id : `pl-${Date.now()}`,
                  title:
                    typeof p.title === "string" && p.title.trim()
                      ? p.title.trim().slice(0, 80)
                      : "Untitled Playlist",
                  description:
                    typeof p.description === "string"
                      ? p.description.slice(0, 300)
                      : "",
                  tracks: sanitizeTrackList(p.tracks),
                  createdAt:
                    typeof p.createdAt === "string"
                      ? p.createdAt
                      : new Date().toISOString(),
                }))
            : [];

          const savedAlbums: SavedAlbum[] = Array.isArray(parsed.savedAlbums)
            ? parsed.savedAlbums
                .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
                .map((a) => ({
                  id: typeof a.id === "string" && a.id ? a.id : `album-${Date.now()}`,
                  title:
                    typeof a.title === "string" && a.title.trim()
                      ? a.title.trim().slice(0, 120)
                      : "Untitled Album",
                  artistName:
                    typeof a.artistName === "string" && a.artistName.trim()
                      ? a.artistName.trim().slice(0, 120)
                      : "Unknown Artist",
                  artistId: typeof a.artistId === "string" ? a.artistId : null,
                  type:
                    a.type === "ep" || a.type === "single" || a.type === "album"
                      ? a.type
                      : "album",
                  year: typeof a.year === "string" ? a.year : null,
                  coverUrl: typeof a.coverUrl === "string" ? a.coverUrl : null,
                  browseId: typeof a.browseId === "string" ? a.browseId : null,
                  playlistId: typeof a.playlistId === "string" ? a.playlistId : null,
                  tracks: sanitizeTrackList(a.tracks, 200),
                  savedAt:
                    typeof a.savedAt === "string"
                      ? a.savedAt
                      : new Date().toISOString(),
                }))
            : [];

          const customLyricsByTrackId: Record<string, string> = {};
          if (
            parsed.customLyricsByTrackId &&
            typeof parsed.customLyricsByTrackId === "object"
          ) {
            for (const [k, v] of Object.entries(
              parsed.customLyricsByTrackId as Record<string, unknown>,
            )) {
              if (typeof v === "string" && v.trim()) {
                customLyricsByTrackId[k] = v;
              }
            }
          }

          const lyricsOffsetByTrackId: Record<string, number> = {};
          if (
            parsed.lyricsOffsetByTrackId &&
            typeof parsed.lyricsOffsetByTrackId === "object"
          ) {
            for (const [k, v] of Object.entries(
              parsed.lyricsOffsetByTrackId as Record<string, unknown>,
            )) {
              if (typeof v === "number" && Number.isFinite(v)) {
                lyricsOffsetByTrackId[k] = v;
              }
            }
          }

          const localFolders = Array.isArray(parsed.localFolders)
            ? parsed.localFolders.filter(
                (v): v is string => typeof v === "string" && v.trim().length > 0,
              )
            : [];
          const localTracks = sanitizeTrackList(parsed.localTracks, 1000);
          const tasteProfile = sanitizeTasteProfile(
            parsed.tasteProfile,
            sanitizeTrackList,
          );

          loaded = {
            likedTracks,
            importedTracks,
            recentlyPlayed,
            searchHistory,
            playlists,
            savedAlbums,
            customLyricsByTrackId,
            lyricsOffsetByTrackId,
            followedArtists,
            localFolders,
            localTracks,
            tasteProfile,
          };
        }
      }
    } catch {
      // Ignore corrupt localStorage data
    }

    const hydratedLocalFolders = loaded.localFolders ?? [];
    if (hydratedLocalFolders.length > 0 && isTauriRuntime()) {
      void registerLocalMusicFolders(hydratedLocalFolders);
    }

    set({
      hydrated: true,
      likedTracks: loaded.likedTracks ?? [],
      importedTracks: loaded.importedTracks ?? [],
      recentlyPlayed: loaded.recentlyPlayed ?? [],
      searchHistory: loaded.searchHistory ?? [],
      playlists: loaded.playlists ?? [],
      savedAlbums: loaded.savedAlbums ?? [],
      customLyricsByTrackId: loaded.customLyricsByTrackId ?? {},
      lyricsOffsetByTrackId: loaded.lyricsOffsetByTrackId ?? {},
      followedArtists: loaded.followedArtists ?? [],
      localFolders: hydratedLocalFolders,
      localTracks: loaded.localTracks ?? [],
      tasteProfile: loaded.tasteProfile ?? { ...DEFAULT_USER_TASTE_PROFILE },
    });
  },

  setTasteProfile: (profile) => {
    const current = get();
    const sanitized = sanitizeTasteProfile(profile, sanitizeTrackList);
    const next = { ...current, tasteProfile: sanitized };
    set({ tasteProfile: sanitized });
    saveToStorage(next);
  },

  setTasteModalOpen: (open) => {
    set({ tasteModalOpen: open });
  },

  setTailoredQuickPickTracks: (tracks) => {
    set({ tailoredQuickPickTracks: sanitizeTrackList(tracks, 80) });
  },

  addLocalFolderTracks: (folder, tracks) => {
    const cleanFolder = folder.trim();
    if (!cleanFolder) return;
    const current = get();
    const localFolders = current.localFolders.includes(cleanFolder)
      ? current.localFolders
      : [...current.localFolders, cleanFolder];
    const incomingIds = new Set(tracks.map((t) => t.id));
    const kept = current.localTracks.filter((t) => {
      if (incomingIds.has(t.id)) return false;
      const extPath = typeof t.externalId === "string" ? t.externalId : "";
      return !extPath.startsWith(cleanFolder);
    });
    const localTracks = [...kept, ...tracks];
    const next = { ...current, localFolders, localTracks };
    set({ localFolders, localTracks });
    saveToStorage(next);
  },

  removeLocalFolder: (folder) => {
    const current = get();
    const localFolders = current.localFolders.filter((f) => f !== folder);
    const localTracks = current.localTracks.filter((t) => {
      const extPath = typeof t.externalId === "string" ? t.externalId : "";
      return !extPath.startsWith(folder);
    });
    const next = { ...current, localFolders, localTracks };
    set({ localFolders, localTracks });
    saveToStorage(next);
  },

  toggleLike: (track) => {
    const current = get();
    const exists = current.likedTracks.some((item) => item.id === track.id);
    const likedTracks = exists
      ? current.likedTracks.filter((item) => item.id !== track.id)
      : [track, ...current.likedTracks];

    const next = { ...current, likedTracks };
    set({ likedTracks });
    saveToStorage(next);
    ytmLikeSyncHandler?.(track, !exists);
    return !exists;
  },

  isLiked: (trackId) => get().likedTracks.some((item) => item.id === trackId),

  addImportedTrack: (track) => {
    const current = get();
    const importedTracks = [
      track,
      ...current.importedTracks.filter((item) => item.id !== track.id),
    ];
    const next = { ...current, importedTracks };
    set({ importedTracks });
    saveToStorage(next);
  },

  addImportedTracks: (tracks) => {
    const current = get();
    const newIds = new Set(tracks.map((t) => t.id));
    const importedTracks = [
      ...tracks,
      ...current.importedTracks.filter((item) => !newIds.has(item.id)),
    ];
    const next = { ...current, importedTracks };
    set({ importedTracks });
    saveToStorage(next);
  },

  removeImportedTrack: (trackId) => {
    const current = get();
    const importedTracks = current.importedTracks.filter(
      (item) => item.id !== trackId,
    );
    const next = { ...current, importedTracks };
    set({ importedTracks });
    saveToStorage(next);
  },

  toggleFollowArtist: (artistIdOrName) => {
    const current = get();
    const exists = current.followedArtists.includes(artistIdOrName);
    const followedArtists = exists
      ? current.followedArtists.filter((a) => a !== artistIdOrName)
      : [artistIdOrName, ...current.followedArtists];
    const next = { ...current, followedArtists };
    set({ followedArtists });
    saveToStorage(next);
    return !exists;
  },

  isFollowingArtist: (artistIdOrName) =>
    get().followedArtists.includes(artistIdOrName),

  toggleSaveAlbum: (album) => {
    const current = get();
    const normTitle = album.title.trim().toLowerCase();
    const normArtist = album.artistName.trim().toLowerCase();
    const matchFn = (item: SavedAlbum) =>
      item.id === album.id ||
      (item.title.trim().toLowerCase() === normTitle &&
        item.artistName.trim().toLowerCase() === normArtist);

    const exists = current.savedAlbums.some(matchFn);
    if (exists) {
      const savedAlbums = current.savedAlbums.filter((item) => !matchFn(item));
      const next = { ...current, savedAlbums };
      set({ savedAlbums });
      saveToStorage(next);
      return false;
    }

    const entry: SavedAlbum = {
      ...album,
      tracks: sanitizeTrackList(album.tracks, 200),
      savedAt: new Date().toISOString(),
    };
    const savedAlbums = [entry, ...current.savedAlbums.filter((item) => !matchFn(item))];

    let importedTracks = current.importedTracks;
    if (entry.tracks.length > 0) {
      const newIds = new Set(entry.tracks.map((t) => t.id));
      importedTracks = [
        ...entry.tracks,
        ...current.importedTracks.filter((item) => !newIds.has(item.id)),
      ];
    }

    const next = { ...current, savedAlbums, importedTracks };
    set({ savedAlbums, importedTracks });
    saveToStorage(next);
    return true;
  },

  removeSavedAlbum: (albumId) => {
    const current = get();
    const savedAlbums = current.savedAlbums.filter((item) => item.id !== albumId);
    const next = { ...current, savedAlbums };
    set({ savedAlbums });
    saveToStorage(next);
  },

  isAlbumSaved: (albumIdOrTitle, artistName) => {
    const cleanKey = albumIdOrTitle.trim();
    const normTitle = cleanKey.toLowerCase();
    const normArtist = (artistName ?? "").trim().toLowerCase();
    return get().savedAlbums.some((item) => {
      if (item.id === cleanKey) return true;
      if (!normTitle) return false;
      const titleMatch = item.title.trim().toLowerCase() === normTitle;
      if (!titleMatch) return false;
      return !normArtist || item.artistName.trim().toLowerCase() === normArtist;
    });
  },

  recordRecentlyPlayed: (track) => {
    const current = get();
    if (current.recentlyPlayed[0]?.id === track.id) return;
    const recentlyPlayed = [
      track,
      ...current.recentlyPlayed.filter((item) => item.id !== track.id),
    ].slice(0, MAX_RECENT_TRACKS);
    const next = { ...current, recentlyPlayed };
    set({ recentlyPlayed });
    saveToStorage(next);
  },

  addSearchHistory: (query) => {
    const clean = query.trim();
    if (!clean) return;
    const current = get();
    const searchHistory = [
      clean,
      ...current.searchHistory.filter(
        (item) => item.toLowerCase() !== clean.toLowerCase(),
      ),
    ].slice(0, MAX_SEARCH_HISTORY);
    const next = { ...current, searchHistory };
    set({ searchHistory });
    saveToStorage(next);
  },

  removeSearchHistory: (query) => {
    const current = get();
    const searchHistory = current.searchHistory.filter((item) => item !== query);
    const next = { ...current, searchHistory };
    set({ searchHistory });
    saveToStorage(next);
  },

  clearSearchHistory: () => {
    const current = get();
    const next = { ...current, searchHistory: [] };
    set({ searchHistory: [] });
    saveToStorage(next);
  },

  createPlaylist: (title, description = "") => {
    const current = get();
    const playlist: LocalPlaylist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || "New Playlist",
      description: description.trim(),
      tracks: [],
      createdAt: new Date().toISOString(),
    };
    const playlists = [playlist, ...current.playlists];
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
    return playlist;
  },

  createPlaylistWithTracks: (title, description, tracks) => {
    const current = get();
    const cleanTracks = sanitizeTrackList(tracks, 200);
    const playlist: LocalPlaylist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || "New Playlist",
      description: description.trim(),
      tracks: cleanTracks,
      createdAt: new Date().toISOString(),
    };
    const playlists = [playlist, ...current.playlists];
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
    return playlist;
  },

  renamePlaylist: (playlistId, title, description) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const current = get();
    const playlists = current.playlists.map((pl) =>
      pl.id === playlistId
        ? {
            ...pl,
            title: cleanTitle,
            description:
              description !== undefined ? description.trim() : pl.description,
          }
        : pl,
    );
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
  },

  addTrackToPlaylist: (playlistId, track) => {
    const current = get();
    const playlists = current.playlists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      if (pl.tracks.some((t) => t.id === track.id)) return pl;
      return { ...pl, tracks: [...pl.tracks, track] };
    });
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
  },

  addTracksToPlaylist: (playlistId, tracks) => {
    const clean = sanitizeTrackList(tracks, 200);
    if (clean.length === 0) return 0;
    const current = get();
    let added = 0;
    const playlists = current.playlists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      const existingIds = new Set(pl.tracks.map((t) => t.id));
      const toAppend = clean.filter((t) => !existingIds.has(t.id));
      added = toAppend.length;
      if (added === 0) return pl;
      return { ...pl, tracks: [...pl.tracks, ...toAppend] };
    });
    if (added === 0) return 0;
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
    return added;
  },

  removeTrackFromPlaylist: (playlistId, trackId) => {
    const current = get();
    const playlists = current.playlists.map((pl) =>
      pl.id === playlistId
        ? { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId) }
        : pl,
    );
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
  },

  deletePlaylist: (playlistId) => {
    const current = get();
    const playlists = current.playlists.filter((pl) => pl.id !== playlistId);
    const next = { ...current, playlists };
    set({ playlists });
    saveToStorage(next);
  },

  setCustomLyrics: (trackId, lyricsText) => {
    const current = get();
    const updated = { ...current.customLyricsByTrackId };
    if (!lyricsText || !lyricsText.trim()) {
      delete updated[trackId];
    } else {
      updated[trackId] = lyricsText.trim();
    }
    const next = { ...current, customLyricsByTrackId: updated };
    set({ customLyricsByTrackId: updated });
    saveToStorage(next);
  },

  setLyricsOffset: (trackId, offsetSec) => {
    const current = get();
    const updated = { ...current.lyricsOffsetByTrackId };
    const snapped = Math.max(-45, Math.min(45, Math.round(offsetSec * 20) / 20));
    if (!Number.isFinite(snapped) || Math.abs(snapped) < 0.025) {
      delete updated[trackId];
    } else {
      updated[trackId] = snapped;
    }
    const next = { ...current, lyricsOffsetByTrackId: updated };
    set({ lyricsOffsetByTrackId: updated });
    saveToStorage(next);
  },

  getLyricsOffset: (trackId) => {
    return get().lyricsOffsetByTrackId[trackId] ?? 0;
  },

  mergeSyncedLibrary: (patch) => {
    const current = get();
    const trackKey = (t: PlayerTrack) =>
      t.externalVideoId ? `vid:${t.externalVideoId}` : `id:${t.id}`;

    // Merge likedTracks (preserve existing order, prepend genuinely new incoming tracks)
    const existingLikedKeys = new Set(current.likedTracks.map(trackKey));
    const incomingLiked = sanitizeTrackList(patch.likedTracks ?? [], 500).filter(
      (t) => !existingLikedKeys.has(trackKey(t)),
    );
    const likedTracks = [...incomingLiked, ...current.likedTracks];

    // Merge importedTracks
    const existingImpKeys = new Set(current.importedTracks.map(trackKey));
    const incomingImp = sanitizeTrackList(patch.importedTracks ?? [], 500).filter(
      (t) => !existingImpKeys.has(trackKey(t)),
    );
    const importedTracks = [...incomingImp, ...current.importedTracks];

    // Merge recentlyPlayed (keep up to MAX_RECENT_TRACKS)
    const existingRecentKeys = new Set(current.recentlyPlayed.map(trackKey));
    const incomingRecent = sanitizeTrackList(
      patch.recentlyPlayed ?? [],
      MAX_RECENT_TRACKS,
    ).filter((t) => !existingRecentKeys.has(trackKey(t)));
    const recentlyPlayed = [...current.recentlyPlayed, ...incomingRecent].slice(
      0,
      MAX_RECENT_TRACKS,
    );

    // Merge playlists by id or case-insensitive title, preserving existing tracks + appending new unique ones
    let playlistsMerged = 0;
    const playlists = [...current.playlists];
    for (const incomingPl of patch.playlists ?? []) {
      const cleanTracks = sanitizeTrackList(incomingPl.tracks, 500);
      const normTitle = incomingPl.title.trim().toLowerCase();
      const idx = playlists.findIndex(
        (existing) =>
          existing.id === incomingPl.id ||
          (normTitle.length > 0 && existing.title.trim().toLowerCase() === normTitle),
      );
      if (idx >= 0) {
        const existing = playlists[idx]!;
        const seen = new Set(existing.tracks.map(trackKey));
        const extra = cleanTracks.filter((t) => !seen.has(trackKey(t)));
        playlists[idx] = {
          ...existing,
          description: existing.description || incomingPl.description,
          tracks: [...existing.tracks, ...extra],
        };
        playlistsMerged += 1;
      } else {
        playlists.unshift({
          id: incomingPl.id || `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: incomingPl.title.trim().slice(0, 80) || "Synced Playlist",
          description: incomingPl.description.slice(0, 300),
          tracks: cleanTracks,
          createdAt: incomingPl.createdAt || new Date().toISOString(),
        });
        playlistsMerged += 1;
      }
    }

    // Merge savedAlbums
    const savedAlbums = [...current.savedAlbums];
    let albumsAdded = 0;
    for (const incomingAlbum of patch.savedAlbums ?? []) {
      const normTitle = incomingAlbum.title.trim().toLowerCase();
      const normArtist = incomingAlbum.artistName.trim().toLowerCase();
      const exists = savedAlbums.some(
        (a) =>
          a.id === incomingAlbum.id ||
          (incomingAlbum.browseId && a.browseId === incomingAlbum.browseId) ||
          (normTitle &&
            a.title.trim().toLowerCase() === normTitle &&
            a.artistName.trim().toLowerCase() === normArtist),
      );
      if (!exists) {
        savedAlbums.unshift({
          ...incomingAlbum,
          tracks: sanitizeTrackList(incomingAlbum.tracks, 200),
        });
        albumsAdded += 1;
      }
    }

    // Merge followedArtists
    const existingArtistSet = new Set(
      current.followedArtists.map((a) => a.trim().toLowerCase()),
    );
    const newArtists: string[] = [];
    for (const artist of patch.followedArtists ?? []) {
      const clean = artist.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!existingArtistSet.has(lower)) {
        existingArtistSet.add(lower);
        newArtists.push(clean);
      }
    }
    const followedArtists = [...newArtists, ...current.followedArtists];

    // Merge customLyricsByTrackId & lyricsOffsetByTrackId
    const customLyricsByTrackId = { ...current.customLyricsByTrackId };
    let customLyricsAdded = 0;
    for (const [tid, text] of Object.entries(patch.customLyricsByTrackId ?? {})) {
      if (tid && typeof text === "string" && text.trim()) {
        if (customLyricsByTrackId[tid] !== text.trim()) {
          customLyricsAdded += 1;
        }
        customLyricsByTrackId[tid] = text.trim();
      }
    }

    const lyricsOffsetByTrackId = { ...current.lyricsOffsetByTrackId };
    for (const [tid, offset] of Object.entries(patch.lyricsOffsetByTrackId ?? {})) {
      if (tid && typeof offset === "number" && Number.isFinite(offset)) {
        const snapped = Math.max(-45, Math.min(45, Math.round(offset * 20) / 20));
        if (Math.abs(snapped) >= 0.025) {
          lyricsOffsetByTrackId[tid] = snapped;
        }
      }
    }

    const nextState = {
      ...current,
      likedTracks,
      importedTracks,
      recentlyPlayed,
      playlists,
      savedAlbums,
      followedArtists,
      customLyricsByTrackId,
      lyricsOffsetByTrackId,
    };
    set({
      likedTracks,
      importedTracks,
      recentlyPlayed,
      playlists,
      savedAlbums,
      followedArtists,
      customLyricsByTrackId,
      lyricsOffsetByTrackId,
    });
    saveToStorage(nextState);

    return {
      likedAdded: incomingLiked.length,
      playlistsMerged,
      albumsAdded,
      artistsAdded: newArtists.length,
      recentAdded: incomingRecent.length,
      importedAdded: incomingImp.length,
      customLyricsAdded,
    };
  },
}));
