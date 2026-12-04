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
import type { PlayerTrack } from "@/types/player";

export const USER_LIBRARY_STORAGE_KEY = "mussy:user-library:v1";

export interface LocalPlaylist {
  id: string;
  title: string;
  description: string;
  tracks: PlayerTrack[];
  createdAt: string;
}

interface PersistedLibraryData {
  likedTracks: PlayerTrack[];
  importedTracks: PlayerTrack[];
  recentlyPlayed: PlayerTrack[];
  searchHistory: string[];
  playlists: LocalPlaylist[];
  customLyricsByTrackId: Record<string, string>;
  lyricsOffsetByTrackId?: Record<string, number>;
  followedArtists?: string[];
  localFolders?: string[];
  localTracks?: PlayerTrack[];
}

interface UserLibraryState extends PersistedLibraryData {
  hydrated: boolean;
  followedArtists: string[];
  lyricsOffsetByTrackId: Record<string, number>;
  localFolders: string[];
  localTracks: PlayerTrack[];

  hydrate: () => void;
  addLocalFolderTracks: (folder: string, tracks: PlayerTrack[]) => void;
  removeLocalFolder: (folder: string) => void;
  toggleLike: (track: PlayerTrack) => boolean;
  isLiked: (trackId: string) => boolean;
  addImportedTrack: (track: PlayerTrack) => void;
  addImportedTracks: (tracks: PlayerTrack[]) => void;
  removeImportedTrack: (trackId: string) => void;
  toggleFollowArtist: (artistIdOrName: string) => boolean;
  isFollowingArtist: (artistIdOrName: string) => boolean;
  recordRecentlyPlayed: (track: PlayerTrack) => void;
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  createPlaylist: (title: string, description?: string) => LocalPlaylist;
  addTrackToPlaylist: (playlistId: string, track: PlayerTrack) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  deletePlaylist: (playlistId: string) => void;
  setCustomLyrics: (trackId: string, lyricsText: string | null) => void;
  setLyricsOffset: (trackId: string, offsetSec: number) => void;
  getLyricsOffset: (trackId: string) => number;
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
      customLyricsByTrackId: state.customLyricsByTrackId,
      lyricsOffsetByTrackId: state.lyricsOffsetByTrackId,
      followedArtists: state.followedArtists,
      localFolders: state.localFolders,
      localTracks: state.localTracks,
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
  customLyricsByTrackId: {},
  lyricsOffsetByTrackId: {},

  followedArtists: [],
  localFolders: [],
  localTracks: [],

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

          loaded = {
            likedTracks,
            importedTracks,
            recentlyPlayed,
            searchHistory,
            playlists,
            customLyricsByTrackId,
            lyricsOffsetByTrackId,
            followedArtists,
            localFolders,
            localTracks,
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
      customLyricsByTrackId: loaded.customLyricsByTrackId ?? {},
      lyricsOffsetByTrackId: loaded.lyricsOffsetByTrackId ?? {},
      followedArtists: loaded.followedArtists ?? [],
      localFolders: hydratedLocalFolders,
      localTracks: loaded.localTracks ?? [],
    });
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
    if (Math.abs(offsetSec) < 0.05) {
      delete updated[trackId];
    } else {
      updated[trackId] = Math.round(offsetSec * 10) / 10;
    }
    const next = { ...current, lyricsOffsetByTrackId: updated };
    set({ lyricsOffsetByTrackId: updated });
    saveToStorage(next);
  },

  getLyricsOffset: (trackId) => {
    return get().lyricsOffsetByTrackId[trackId] ?? 0;
  },
}));
