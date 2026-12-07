import { create } from "zustand";
import {
  isTauriRuntime,
  safeInvoke,
  ytmItemToPlayerTrack,
  type YtmAccountStatus,
  type YtmHomeSection,
  type YtmPlaylistSummary,
  type YtmTrackItem,
} from "@/lib/desktop/tauri-bridge";
import {
  registerYtmLikeSyncHandler,
  useUserLibraryStore,
} from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface YtMusicState {
  status: "idle" | "loading" | "authenticated" | "unauthenticated";
  account: YtmAccountStatus | null;
  syncing: boolean;
  lastSyncedAt: number | null;
  homeSections: { title: string; tracks: PlayerTrack[] }[];
  likedSongs: PlayerTrack[];
  playlists: YtmPlaylistSummary[];
  history: PlayerTrack[];
  error: string | null;
  checkStatus: () => Promise<void>;
  openLogin: () => Promise<void>;
  logout: () => Promise<void>;
  syncAll: () => Promise<void>;
  syncLikeToYtMusic: (track: PlayerTrack, liked: boolean) => Promise<void>;
  recordPlayedHistoryTrack: (track: PlayerTrack) => void;
  loadPlaylistTracks: (playlistId: string) => Promise<PlayerTrack[]>;
}

export const useYtMusicStore = create<YtMusicState>((set, get) => ({
  status: "idle",
  account: null,
  syncing: false,
  lastSyncedAt: null,
  homeSections: [],
  likedSongs: [],
  playlists: [],
  history: [],
  error: null,

  checkStatus: async () => {
    if (!isTauriRuntime()) {
      set({ status: "unauthenticated", account: null });
      return;
    }
    set({ status: "loading", error: null });
    const account = await safeInvoke<YtmAccountStatus>("ytm_get_status");
    if (account && account.authenticated) {
      set({ status: "authenticated", account });
      void get().syncAll();
    } else {
      set({ status: "unauthenticated", account: null });
    }
  },

  openLogin: async () => {
    if (!isTauriRuntime()) {
      set({
        error: "YouTube Music login is available in the Windows Desktop app.",
      });
      return;
    }
    set({ error: null });
    await safeInvoke("ytm_open_login");
  },

  logout: async () => {
    await safeInvoke("ytm_logout");
    set({
      status: "unauthenticated",
      account: null,
      homeSections: [],
      likedSongs: [],
      playlists: [],
      history: [],
      lastSyncedAt: null,
    });
  },

  syncAll: async () => {
    if (!isTauriRuntime() || get().syncing) return;
    set({ syncing: true, error: null });
    try {
      const [homeRaw, likedRaw, playlistsRaw, historyRaw] = await Promise.all([
        safeInvoke<YtmHomeSection[]>("ytm_get_home"),
        safeInvoke<YtmTrackItem[]>("ytm_get_liked_songs"),
        safeInvoke<YtmPlaylistSummary[]>("ytm_get_playlists"),
        safeInvoke<YtmTrackItem[]>("ytm_get_history"),
      ]);

      const homeSections = (homeRaw ?? [])
        .map((sec) => ({
          title: sec.title,
          tracks: sec.tracks.map(ytmItemToPlayerTrack),
        }))
        .filter((sec) => sec.tracks.length > 0);

      const likedSongs = (likedRaw ?? []).map(ytmItemToPlayerTrack);
      const history = (historyRaw ?? []).map(ytmItemToPlayerTrack);
      const playlists = playlistsRaw ?? [];

      // Merge synced YT Music liked songs into local library store seamlessly
      if (likedSongs.length > 0) {
        const lib = useUserLibraryStore.getState();
        const existingIds = new Set(lib.likedTracks.map((t) => t.id));
        const merged = [
          ...likedSongs.filter((t) => !existingIds.has(t.id)),
          ...lib.likedTracks,
        ];
        useUserLibraryStore.setState({ likedTracks: merged });
      }

      set({
        homeSections,
        likedSongs,
        playlists,
        history,
        syncing: false,
        lastSyncedAt: Date.now(),
      });
    } catch (err) {
      set({
        syncing: false,
        error:
          err instanceof Error ? err.message : "Failed to sync YouTube Music",
      });
    }
  },

  syncLikeToYtMusic: async (track, liked) => {
    if (!isTauriRuntime() || get().status !== "authenticated") return;
    const videoId = track.externalVideoId;
    if (!videoId) return;
    set((state) => {
      const filtered = state.likedSongs.filter((t) => t.id !== track.id);
      return {
        likedSongs: liked ? [track, ...filtered] : filtered,
      };
    });
    await safeInvoke("ytm_set_like", { videoId, liked });
  },

  recordPlayedHistoryTrack: (track) => {
    if (get().status !== "authenticated") return;
    set((state) => {
      if (state.history[0]?.id === track.id) return state;
      const nextHistory = [
        track,
        ...state.history.filter((t) => t.id !== track.id),
      ].slice(0, 50);
      return { history: nextHistory };
    });
  },

  loadPlaylistTracks: async (playlistId) => {
    const items = await safeInvoke<YtmTrackItem[]>("ytm_get_playlist_tracks", {
      playlistId,
    });
    return (items ?? []).map(ytmItemToPlayerTrack);
  },
}));

registerYtmLikeSyncHandler((track, liked) => {
  const state = useYtMusicStore.getState();
  if (state.status === "authenticated") {
    void state.syncLikeToYtMusic(track, liked);
  }
});
