import { useEffect } from "react";
import {
  emitPlaybackSync,
  isTauriRuntime,
  listenEvent,
  updateTrayTooltip,
  type PlaybackSyncPayload,
  type RemoteCommandPayload,
} from "@/lib/desktop/tauri-bridge";
import { useActiveSyncedLyricPreview } from "@/lib/lyrics/use-track-lyrics";
import { useDesktopStore } from "@/stores/desktop-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function DesktopSyncBridge() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackProgressStore((s) => s.durationSec);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const theme = useUIStore((s) => s.theme);
  const miniLyricsFontSize = useDesktopStore((s) => s.miniLyricsFontSize);
  const miniLyricsOpacity = useDesktopStore((s) => s.miniLyricsOpacity);
  const lyricPreview = useActiveSyncedLyricPreview(currentTrack);

  // Hydrate desktop settings, check YT Music status, and silently check for updates on boot
  useEffect(() => {
    void useDesktopStore.getState().hydrate();
    void useYtMusicStore.getState().checkStatus();
    const updateTimer = setTimeout(() => {
      if (useDesktopStore.getState().autoUpdateEnabled) {
        void useDesktopStore.getState().checkForUpdates(true);
      }
    }, 4500);
    return () => clearTimeout(updateTimer);
  }, []);

  // Update Windows System Tray tooltip when active track changes
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (currentTrack) {
      const prefix = status === "playing" ? "▶ " : "⏸ ";
      void updateTrayTooltip(
        `${prefix}${currentTrack.title} — ${currentTrack.artistName}`,
      );
    } else {
      void updateTrayTooltip("Mussy — Windows Music Player");
    }
  }, [currentTrack, status]);

  // Broadcast live playback + lyric snapshot to Floating Widget & Mini Lyrics windows
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const isLiked = currentTrack
      ? likedTracks.some((t) => t.id === currentTrack.id)
      : false;
    const payload: PlaybackSyncPayload = {
      track: currentTrack
        ? {
            id: currentTrack.id,
            title: currentTrack.title,
            artistName: currentTrack.artistName,
            coverUrl: currentTrack.coverUrl,
            durationSec:
              durationSec > 0 ? durationSec : currentTrack.durationSec,
          }
        : null,
      status,
      currentTimeSec,
      durationSec:
        durationSec > 0 ? durationSec : (currentTrack?.durationSec ?? 0),
      isLiked,
      activeLyricLine: lyricPreview.current,
      nextLyricLine: lyricPreview.next,
      repeatMode,
      shuffle,
      theme,
      miniLyricsFontSize,
      miniLyricsOpacity,
    };
    void emitPlaybackSync(payload);
  }, [
    currentTrack,
    status,
    Math.floor(currentTimeSec * 4),
    durationSec,
    likedTracks,
    lyricPreview.current,
    lyricPreview.next,
    repeatMode,
    shuffle,
    theme,
    miniLyricsFontSize,
    miniLyricsOpacity,
  ]);

  // Listen to remote commands from Tray, Global Hotkeys, Floating Widget, and YT Music login
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlistenCmd: (() => void) | null = null;
    let unlistenReq: (() => void) | null = null;
    let unlistenAuth: (() => void) | null = null;
    let unlistenWinState: (() => void) | null = null;

    void listenEvent<RemoteCommandPayload>("mussy:remote-command", (cmd) => {
      const store = usePlayerStore.getState();
      const progress = usePlaybackProgressStore.getState();

      switch (cmd.action) {
        case "toggle_play":
          store.togglePlayPause();
          break;
        case "next":
          store.nextTrack("manual");
          break;
        case "prev":
          store.previousTrack(progress.currentTimeSec);
          break;
        case "seek":
          if (typeof cmd.value === "number") {
            store.requestSeek(cmd.value);
          }
          break;
        case "toggle_like":
          if (store.currentTrack) {
            const lib = useUserLibraryStore.getState();
            const wasLiked = lib.likedTracks.some(
              (t) => t.id === store.currentTrack!.id,
            );
            lib.toggleLike(store.currentTrack);
            void useYtMusicStore
              .getState()
              .syncLikeToYtMusic(store.currentTrack, !wasLiked);
          }
          break;
        case "cycle_repeat":
          store.cycleRepeatMode();
          break;
        case "toggle_shuffle":
          store.toggleShuffle();
          break;
        case "volume_up":
          store.setVolume(Math.min(1, store.volume + 0.05));
          break;
        case "volume_down":
          store.setVolume(Math.max(0, store.volume - 0.05));
          break;
        case "toggle_mute":
          store.toggleMute();
          break;
      }
    }).then((fn) => {
      unlistenCmd = fn;
    });

    void listenEvent("mussy:request-sync", () => {
      const store = usePlayerStore.getState();
      const progress = usePlaybackProgressStore.getState();
      const lib = useUserLibraryStore.getState();
      const track = store.currentTrack;
      void emitPlaybackSync({
        track: track
          ? {
              id: track.id,
              title: track.title,
              artistName: track.artistName,
              coverUrl: track.coverUrl,
              durationSec:
                progress.durationSec > 0
                  ? progress.durationSec
                  : track.durationSec,
            }
          : null,
        status: store.status,
        currentTimeSec: progress.currentTimeSec,
        durationSec:
          progress.durationSec > 0
            ? progress.durationSec
            : (track?.durationSec ?? 0),
        isLiked: track ? lib.likedTracks.some((t) => t.id === track.id) : false,
        activeLyricLine: lyricPreview.current,
        nextLyricLine: lyricPreview.next,
        repeatMode: store.repeatMode,
        shuffle: store.shuffle,
        theme: useUIStore.getState().theme,
        miniLyricsFontSize: useDesktopStore.getState().miniLyricsFontSize,
        miniLyricsOpacity: useDesktopStore.getState().miniLyricsOpacity,
      });
    }).then((fn) => {
      unlistenReq = fn;
    });

    void listenEvent("ytm:auth-changed", () => {
      void useYtMusicStore.getState().checkStatus();
    }).then((fn) => {
      unlistenAuth = fn;
    });

    void listenEvent<{ widgetOpen: boolean; miniLyricsOpen: boolean }>(
      "mussy:window-states",
      (states) => {
        useDesktopStore.setState({
          widgetOpen: states.widgetOpen,
          miniLyricsOpen: states.miniLyricsOpen,
        });
      },
    ).then((fn) => {
      unlistenWinState = fn;
    });

    return () => {
      unlistenCmd?.();
      unlistenReq?.();
      unlistenAuth?.();
      unlistenWinState?.();
    };
  }, [lyricPreview.current, lyricPreview.next]);

  return null;
}
