import { useEffect, useRef } from "react";
import {
  clearNativeMediaState,
  emitPlaybackSync,
  isTauriRuntime,
  listenEvent,
  updateLanSyncSnapshot,
  updateNativeMediaState,
  updateTrayTooltip,
  type PlaybackSyncPayload,
  type RemoteCommandPayload,
} from "@/lib/desktop/tauri-bridge";
import { resetDirectRustBlock } from "@/lib/desktop/audio-stream-bridge";
import {
  exportMussySyncBundleJson,
  importMussySyncBundleJson,
} from "@/lib/sync/mussy-sync-bundle";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import { useActiveSyncedLyricPreview } from "@/lib/lyrics/use-track-lyrics";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

/**
 * Only mounted while the floating Widget (or Mini Lyrics) window is actually visible.
 * Avoids 4Hz React re-renders and 4Hz Tauri Rust IPC spam during normal listening.
 */
function FloatingWindowSync() {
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
  const karaokeLyricsEnabled = useDesktopStore((s) => s.karaokeLyricsEnabled);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const lyricPreview = useActiveSyncedLyricPreview(currentTrack);

  const lyricPreviewRef = useRef(lyricPreview);
  lyricPreviewRef.current = lyricPreview;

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
      activeLyricStartMs: lyricPreview.currentLine?.timeMs ?? null,
      activeLyricEndMs: lyricPreview.currentLine?.endTimeMs ?? null,
      activeLyricWords: lyricPreview.currentLine?.words ?? null,
      activeLyricOffsetSec: lyricPreview.offsetSec,
      karaokeEnabled: karaokeLyricsEnabled,
      reduceMotion,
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
    lyricPreview.currentLine,
    lyricPreview.offsetSec,
    karaokeLyricsEnabled,
    reduceMotion,
    repeatMode,
    shuffle,
    theme,
    miniLyricsFontSize,
    miniLyricsOpacity,
  ]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlistenReq: (() => void) | null = null;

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
        activeLyricLine: lyricPreviewRef.current.current,
        nextLyricLine: lyricPreviewRef.current.next,
        activeLyricStartMs: lyricPreviewRef.current.currentLine?.timeMs ?? null,
        activeLyricEndMs: lyricPreviewRef.current.currentLine?.endTimeMs ?? null,
        activeLyricWords: lyricPreviewRef.current.currentLine?.words ?? null,
        activeLyricOffsetSec: lyricPreviewRef.current.offsetSec,
        karaokeEnabled: useDesktopStore.getState().karaokeLyricsEnabled,
        reduceMotion: useDesktopStore.getState().reduceMotion,
        repeatMode: store.repeatMode,
        shuffle: store.shuffle,
        theme: useUIStore.getState().theme,
        miniLyricsFontSize: useDesktopStore.getState().miniLyricsFontSize,
        miniLyricsOpacity: useDesktopStore.getState().miniLyricsOpacity,
      });
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlistenReq = fn;
      }
    });

    return () => {
      disposed = true;
      unlistenReq?.();
    };
  }, []);

  return null;
}

export function DesktopSyncBridge() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const seekRequestSeq = usePlayerStore((s) => s.seekRequestSeq);
  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const miniLyricsOpen = useDesktopStore((s) => s.miniLyricsOpen);
  const discordRpcEnabled = useDesktopStore((s) => s.discordRpcEnabled);
  const nativeAudioActive = useAudioDspStore((s) => s.nativeAudioActive);
  const toastCtx = useOptionalToast();
  const toastRef = useRef(toastCtx?.toast);
  toastRef.current = toastCtx?.toast;

  // Hydrate desktop settings, check YT Music status, pre-warm WebPO resolver, and silently check for updates on boot
  useEffect(() => {
    void useDesktopStore.getState().hydrate();
    void useYtMusicStore.getState().checkStatus();
    const warmUpTimer = setTimeout(() => {
      if (
        isTauriRuntime() &&
        (typeof process === "undefined" || process.env?.NODE_ENV !== "test")
      ) {
        const dsp = useAudioDspStore.getState();
        if (dsp.directAudioEnabled && !dsp.preferVideoPlayback) {
          void import("@/lib/audio/ytm-webpo-resolver")
            .then((mod) => mod.warmUpWebPoResolver())
            .catch(() => {});
        }
      }
    }, 1500);
    const updateTimer = setTimeout(() => {
      if (useDesktopStore.getState().autoUpdateEnabled) {
        void useDesktopStore.getState().checkForUpdates(true);
      }
    }, 4500);
    return () => {
      clearTimeout(warmUpTimer);
      clearTimeout(updateTimer);
    };
  }, []);

  // Update Windows System Tray tooltip & SMTC/Discord when JS/WebView owns playback.
  // Yield to Rust's native push_os_media_integrations while native Rust audio is active.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (nativeAudioActive) return;
    if (currentTrack) {
      const prefix = status === "playing" ? "▶ " : "⏸ ";
      void updateTrayTooltip(
        `${prefix}${currentTrack.title} — ${currentTrack.artistName}`,
      );
      const progress = usePlaybackProgressStore.getState();
      const durationSec =
        progress.durationSec > 0
          ? progress.durationSec
          : currentTrack.durationSec;
      void updateNativeMediaState({
        title: currentTrack.title,
        artist: currentTrack.artistName,
        album: currentTrack.albumTitle ?? null,
        coverUrl: currentTrack.coverUrl ?? null,
        isPlaying:
          status === "playing" ||
          status === "loading" ||
          status === "buffering",
        positionSec: progress.currentTimeSec,
        durationSec,
        discordEnabled: discordRpcEnabled,
      });
    } else {
      void updateTrayTooltip("Mussy — Windows Music Player");
      void clearNativeMediaState();
    }
  }, [currentTrack, status, seekRequestSeq, discordRpcEnabled, nativeAudioActive]);

  // Register global Tauri listeners ONCE on mount with leak-safe async cleanup
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlistenCmd: (() => void) | null = null;
    let unlistenAuth: (() => void) | null = null;
    let unlistenWinState: (() => void) | null = null;
    let unlistenPin: (() => void) | null = null;
    let unlistenLanSync: (() => void) | null = null;

    void listenEvent<RemoteCommandPayload>("mussy:remote-command", (cmd) => {
      const store = usePlayerStore.getState();
      const progress = usePlaybackProgressStore.getState();
      const action = cmd.action as string;

      switch (action) {
        case "play":
          if (
            store.status === "paused" ||
            store.status === "idle" ||
            store.status === "error"
          ) {
            store.togglePlayPause();
          }
          break;
        case "pause":
        case "stop":
          if (
            store.status === "playing" ||
            store.status === "loading" ||
            store.status === "buffering" ||
            store.status === "retrying"
          ) {
            store.togglePlayPause();
          }
          break;
        case "toggle_play":
          store.togglePlayPause();
          break;
        case "next":
          store.nextTrack("manual");
          break;
        case "prev":
        case "previous":
          store.previousTrack(progress.currentTimeSec);
          break;
        case "seek":
          if (typeof cmd.value === "number") {
            store.requestSeek(cmd.value);
          }
          break;
        case "toggle_like":
          if (store.currentTrack) {
            useUserLibraryStore.getState().toggleLike(store.currentTrack);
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
      if (disposed) fn();
      else unlistenCmd = fn;
    });

    void listenEvent("ytm:auth-changed", () => {
      resetDirectRustBlock();
      void useYtMusicStore.getState().checkStatus();
    }).then((fn) => {
      if (disposed) fn();
      else unlistenAuth = fn;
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
      if (disposed) fn();
      else unlistenWinState = fn;
    });

    void listenEvent<boolean>("mussy:widget-pin-changed", (value) => {
      if (typeof value === "boolean") {
        useDesktopStore.setState({ widgetAlwaysOnTop: value });
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlistenPin = fn;
    });

    void listenEvent<string>("mussy:lan-sync-received", (rawJson) => {
      if (typeof rawJson !== "string" || !rawJson.trim()) return;
      try {
        const report = importMussySyncBundleJson(rawJson);
        void updateLanSyncSnapshot(exportMussySyncBundleJson());
        toastRef.current?.({
          title: `Đồng bộ LAN hoàn tất (+${report.totalItems} mục${report.sourceDevice ? ` từ ${report.sourceDevice}` : ""})`,
          tone: "positive",
        });
      } catch (err) {
        toastRef.current?.({
          title:
            err instanceof Error
              ? err.message
              : "Gói đồng bộ LAN không hợp lệ",
          tone: "negative",
        });
      }
    }).then((fn) => {
      if (disposed) fn();
      else unlistenLanSync = fn;
    });

    return () => {
      disposed = true;
      unlistenCmd?.();
      unlistenAuth?.();
      unlistenWinState?.();
      unlistenPin?.();
      unlistenLanSync?.();
    };
  }, []);

  return widgetOpen || miniLyricsOpen ? <FloatingWindowSync /> : null;
}
