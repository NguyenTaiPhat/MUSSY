"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FastForward,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rewind,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { YouTubeEmbedDeck } from "@/components/player/YouTubeEmbedDeck";
import { useToast } from "@/components/ui/ToastProvider";
import { getAudioEngine } from "@/lib/audio/audio-engine";
import {
  canResolveAudioStream,
  fetchSponsorBlockSegments,
} from "@/lib/desktop/audio-stream-bridge";
import { fetchYtmRadio, isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { YtmPlaybackSessionTracker } from "@/lib/desktop/ytm-playback-tracker";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import {
  bindMediaSessionHandlers,
  syncMediaSessionMetadata,
  syncMediaSessionState,
} from "@/lib/audio/media-session";
import {
  loadPlayerSnapshot,
  savePlayerSnapshot,
  toServerPlaybackSessionPayload,
} from "@/lib/audio/player-persistence";
import { useAuthStore } from "@/stores/auth-store";
import { useLanguageStore } from "@/stores/language-store";
import { useListeningStatsStore } from "@/stores/listening-stats-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
  type PlayerState,
} from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

const SLEEP_CHECK_INTERVAL_MS = 1000;
const PLAYING_PERSIST_INTERVAL_MS = 2000;
const SERVER_SYNC_DEBOUNCE_MS = 2000;

function hasPersistableStateChanged(
  next: PlayerState,
  prev: PlayerState,
): boolean {
  return (
    next.currentTrack !== prev.currentTrack ||
    next.queue !== prev.queue ||
    next.queueIndex !== prev.queueIndex ||
    next.shuffle !== prev.shuffle ||
    next.repeatMode !== prev.repeatMode ||
    next.volume !== prev.volume ||
    next.isMuted !== prev.isMuted ||
    next.crossfadeSeconds !== prev.crossfadeSeconds ||
    next.gaplessEnabled !== prev.gaplessEnabled ||
    next.status !== prev.status ||
    next.seekRequestSeq !== prev.seekRequestSeq
  );
}

function buildCurrentSnapshot() {
  const player = usePlayerStore.getState();
  const progress = usePlaybackProgressStore.getState();
  return {
    currentTrack: player.currentTrack,
    queue: player.queue,
    queueIndex: player.queueIndex,
    positionSec: progress.currentTimeSec,
    shuffle: player.shuffle,
    repeatMode: player.repeatMode,
    volume: player.volume,
    isMuted: player.isMuted,
    crossfadeSeconds: player.crossfadeSeconds,
    gaplessEnabled: player.gaplessEnabled,
    updatedAt: Date.now(),
  };
}

/**
 * Global client playback coordinator mounted once in RootLayout.
 * Hydrates persisted playback state, starts MussyAudioEngine, binds OS Media Session,
 * checks sleep timers, syncs preferences, and renders the persistent YouTube stage.
 */
export function AudioEngineProvider() {
  const { toast } = useToast();
  const authStatus = useAuthStore((s) => s.status);
  const preferences = useAuthStore((s) => s.preferences);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const queueLength = usePlayerStore((s) => s.queue.length);
  const autoplayEnabled = usePlayerStore((s) => s.autoplayEnabled);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const sponsorBlockEnabled = useAudioDspStore((s) => s.sponsorBlockEnabled);
  const sponsorBlockCategories = useAudioDspStore(
    (s) => s.sponsorBlockCategories,
  );
  const nativeAudioActive = useAudioDspStore((s) => s.nativeAudioActive);
  const ytmStatus = useYtMusicStore((s) => s.status);

  const ytmTrackerRef = useRef<YtmPlaybackSessionTracker | null>(null);
  if (!ytmTrackerRef.current) {
    ytmTrackerRef.current = new YtmPlaybackSessionTracker({
      onPlaybackStarted: (track) => {
        useYtMusicStore.getState().recordPlayedHistoryTrack(track);
      },
    });
  }

  const lastAppliedPrefsUpdatedAtRef = useRef<string | null>(null);
  const lastSyncedServerJsonRef = useRef<string | null>(null);
  const serverSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasHydratedRef = useRef(false);
  const radioSeededRef = useRef<string | null>(null);
  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hud, setHud] = useState<{
    id: number;
    icon:
      | "play"
      | "pause"
      | "rewind"
      | "forward"
      | "vol"
      | "mute"
      | "next"
      | "prev"
      | "like"
      | "expand"
      | "collapse";
    label: string;
  } | null>(null);

  const showHud = useCallback(
    (
      icon:
        | "play"
        | "pause"
        | "rewind"
        | "forward"
        | "vol"
        | "mute"
        | "next"
        | "prev"
        | "like"
        | "expand"
        | "collapse",
      label: string,
    ) => {
      if (hudTimerRef.current !== null) {
        clearTimeout(hudTimerRef.current);
      }
      setHud({ id: Date.now(), icon, label });
      hudTimerRef.current = setTimeout(() => {
        hudTimerRef.current = null;
        setHud(null);
      }, 1150);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        clearTimeout(hudTimerRef.current);
      }
    };
  }, []);

  // One-time mount: hydrate snapshot, start AudioEngine, bind MediaSession, sleep timer, and persistence
  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      useUserLibraryStore.getState().hydrate();
      useListeningStatsStore.getState().hydrate();
      const snapshot = loadPlayerSnapshot();
      if (snapshot) {
        usePlayerStore.getState().hydrateSavedState(snapshot);
        if (snapshot.currentTrack) {
          usePlaybackProgressStore.getState().setProgress({
            currentTimeSec: snapshot.positionSec,
          });
        }
      }
    }

    const engine = getAudioEngine();
    engine.start();

    // On Tauri Windows desktop, Rust SMTC (souvlaki) + global media shortcuts own hardware
    // media keys. Binding WebView2 navigator.mediaSession as well causes double track skips
    // and double play/pause toggles.
    const unbindMediaSession = isTauriRuntime()
      ? () => {}
      : bindMediaSessionHandlers({
          onPlay: () => {
            const store = usePlayerStore.getState();
            if (
              store.status === "paused" ||
              store.status === "idle" ||
              store.status === "error"
            ) {
              store.togglePlayPause();
            }
          },
          onPause: () => {
            const store = usePlayerStore.getState();
            if (
              store.status === "playing" ||
              store.status === "loading" ||
              store.status === "buffering" ||
              store.status === "retrying"
            ) {
              store.togglePlayPause();
            }
          },
          onPrevious: () => {
            const currentTimeSec =
              usePlaybackProgressStore.getState().currentTimeSec;
            usePlayerStore.getState().previousTrack(currentTimeSec);
          },
          onNext: () => {
            usePlayerStore.getState().nextTrack("manual");
          },
          onSeekTo: (seekTimeSec) => {
            usePlayerStore.getState().requestSeek(seekTimeSec);
          },
          onSeekBackward: (offsetSec) => {
            const currentTimeSec =
              usePlaybackProgressStore.getState().currentTimeSec;
            usePlayerStore
              .getState()
              .requestSeek(Math.max(0, currentTimeSec - offsetSec));
          },
          onSeekForward: (offsetSec) => {
            const { currentTimeSec, durationSec } =
              usePlaybackProgressStore.getState();
            const target =
              durationSec > 0
                ? Math.min(durationSec, currentTimeSec + offsetSec)
                : currentTimeSec + offsetSec;
            usePlayerStore.getState().requestSeek(target);
          },
        });

    const scheduleServerSync = () => {
      if (useAuthStore.getState().status !== "authenticated") {
        return;
      }

      const player = usePlayerStore.getState();
      const progress = usePlaybackProgressStore.getState();
      const payload = toServerPlaybackSessionPayload({
        currentTrack: player.currentTrack,
        queue: player.queue,
        queueIndex: player.queueIndex,
        positionSec: progress.currentTimeSec,
        shuffle: player.shuffle,
        repeatMode: player.repeatMode,
      });

      if (
        lastSyncedServerJsonRef.current === null &&
        payload.current_track_id === null &&
        payload.queue_track_ids.length === 0
      ) {
        return;
      }

      const serialized = JSON.stringify(payload);
      if (serialized === lastSyncedServerJsonRef.current) {
        return;
      }

      if (serverSyncTimerRef.current !== null) {
        clearTimeout(serverSyncTimerRef.current);
      }

      serverSyncTimerRef.current = setTimeout(() => {
        serverSyncTimerRef.current = null;
        if (useAuthStore.getState().status !== "authenticated") {
          return;
        }
        const latestPlayer = usePlayerStore.getState();
        const latestProgress = usePlaybackProgressStore.getState();
        const latestPayload = toServerPlaybackSessionPayload({
          currentTrack: latestPlayer.currentTrack,
          queue: latestPlayer.queue,
          queueIndex: latestPlayer.queueIndex,
          positionSec: latestProgress.currentTimeSec,
          shuffle: latestPlayer.shuffle,
          repeatMode: latestPlayer.repeatMode,
        });
        const latestJson = JSON.stringify(latestPayload);
        if (latestJson === lastSyncedServerJsonRef.current) {
          return;
        }
        lastSyncedServerJsonRef.current = latestJson;

        void fetch("/api/me/playback-session", {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: latestJson,
        }).catch(() => {
          // Ignore background network failures for session sync
        });
      }, SERVER_SYNC_DEBOUNCE_MS);
    };

    const persistSnapshot = () => {
      savePlayerSnapshot(buildCurrentSnapshot());
      scheduleServerSync();
    };

    const unsubscribeStore = usePlayerStore.subscribe((next, prev) => {
      if (hasPersistableStateChanged(next, prev)) {
        persistSnapshot();
      }
    });

    const enforceSleepTimerIfExpired = () => {
      const store = usePlayerStore.getState();
      if (
        store.sleepTimerEndsAt !== null &&
        Date.now() >= store.sleepTimerEndsAt
      ) {
        store.setSleepTimer(null);
        if (
          store.status === "playing" ||
          store.status === "loading" ||
          store.status === "buffering" ||
          store.status === "retrying"
        ) {
          store.setStatus("paused");
        }
        toast({ title: "Sleep timer paused playback", tone: "neutral" });
      }
    };

    const sleepAndMediaInterval = setInterval(() => {
      enforceSleepTimerIfExpired();

      if (!isTauriRuntime()) {
        const store = usePlayerStore.getState();
        const progress = usePlaybackProgressStore.getState();
        if (store.status === "playing") {
          syncMediaSessionState({
            status: store.status,
            durationSec: progress.durationSec,
            positionSec: progress.currentTimeSec,
          });
        }
      }
    }, SLEEP_CHECK_INTERVAL_MS);

    const playingPersistInterval = setInterval(() => {
      if (usePlayerStore.getState().status === "playing") {
        persistSnapshot();
      }
    }, PLAYING_PERSIST_INTERVAL_MS);

    const flushPlaybackSnapshot = () => {
      savePlayerSnapshot(buildCurrentSnapshot());
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPlaybackSnapshot();
      } else if (document.visibilityState === "visible") {
        if (isTauriRuntime()) {
          void engine
            .reconcileNativeState()
            .catch(() => {})
            .finally(() => {
              enforceSleepTimerIfExpired();
            });
        } else {
          enforceSleepTimerIfExpired();
        }
      }
    };
    window.addEventListener("pagehide", flushPlaybackSnapshot);
    window.addEventListener("beforeunload", flushPlaybackSnapshot);
    window.addEventListener("blur", flushPlaybackSnapshot);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let isDisposed = false;
    let unlistenSaveSession: (() => void) | undefined;
    if (isTauriRuntime()) {
      void import("@tauri-apps/api/event")
        .then(({ listen }) =>
          listen("mussy:save-playback-session", () => {
            // Persist current state synchronously first in case shutdown occurs immediately,
            // then reconcile native Rust audio state and re-flush freshest track/position.
            flushPlaybackSnapshot();
            void engine
              .reconcileNativeState()
              .then(() => {
                if (!isDisposed) {
                  flushPlaybackSnapshot();
                }
              })
              .catch(() => {});
          }),
        )
        .then((unlisten) => {
          if (isDisposed) {
            unlisten();
          } else {
            unlistenSaveSession = unlisten;
          }
        })
        .catch(() => {});
    }

    return () => {
      isDisposed = true;
      flushPlaybackSnapshot();
      unlistenSaveSession?.();
      window.removeEventListener("pagehide", flushPlaybackSnapshot);
      window.removeEventListener("beforeunload", flushPlaybackSnapshot);
      window.removeEventListener("blur", flushPlaybackSnapshot);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(sleepAndMediaInterval);
      clearInterval(playingPersistInterval);
      if (serverSyncTimerRef.current !== null) {
        clearTimeout(serverSyncTimerRef.current);
        serverSyncTimerRef.current = null;
      }
      unsubscribeStore();
      unbindMediaSession();
      engine.destroy();
    };
  }, [toast]);

  // Sync MediaSession metadata whenever active track changes (web only; Rust SMTC owns desktop)
  useEffect(() => {
    if (isTauriRuntime()) return;
    syncMediaSessionMetadata(currentTrack);
  }, [currentTrack]);

  // Load SponsorBlock skip segments for YouTube tracks when enabled (skip duplicate fetch when Rust native audio owns track)
  useEffect(() => {
    if (process.env.NODE_ENV === "test") return;
    const videoId =
      currentTrack?.audioSourceType === "youtube_embed"
        ? currentTrack.externalVideoId
        : null;
    if (!sponsorBlockEnabled || !videoId || !canResolveAudioStream()) {
      useAudioDspStore.getState().setActiveSponsorSegments([]);
      useAudioDspStore.getState().setLastSkippedSegmentLabel(null);
      return;
    }

    if (nativeAudioActive) {
      return;
    }

    let cancelled = false;
    void fetchSponsorBlockSegments(videoId, sponsorBlockCategories).then(
      (segments) => {
        if (cancelled) return;
        if (useAudioDspStore.getState().nativeAudioActive) return;
        if (usePlayerStore.getState().currentTrack?.id !== currentTrack?.id) {
          return;
        }
        useAudioDspStore.getState().setActiveSponsorSegments(segments);
        useAudioDspStore.getState().setLastSkippedSegmentLabel(null);
      },
    );

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    currentTrack?.audioSourceType,
    currentTrack?.externalVideoId,
    sponsorBlockEnabled,
    sponsorBlockCategories,
    nativeAudioActive,
  ]);

  // Record track in local recently played when playback activates
  useEffect(() => {
    if (
      currentTrack &&
      (status === "playing" || status === "loading")
    ) {
      useUserLibraryStore.getState().recordRecentlyPlayed(currentTrack);
    }
  }, [currentTrack, status]);

  // Record real listening duration every 15s while playing (zero work when paused)
  useEffect(() => {
    if (status !== "playing" || !currentTrack) return;
    const timer = window.setInterval(() => {
      const latest = usePlayerStore.getState();
      if (latest.status === "playing" && latest.currentTrack) {
        const dsp = useAudioDspStore.getState();
        useListeningStatsStore
          .getState()
          .recordListeningTick(latest.currentTrack, 15, {
            durationSec: latest.currentTrack.durationSec,
            dspActive:
              dsp.dspActiveForCurrentTrack &&
              (dsp.eqEnabled ||
                dsp.eightDEnabled ||
                dsp.reverbEnabled ||
                dsp.delayEnabled ||
                dsp.spatialEnabled),
            eightD: dsp.dspActiveForCurrentTrack && dsp.eightDEnabled,
            eqEnabled: dsp.dspActiveForCurrentTrack && dsp.eqEnabled,
            reverb: dsp.dspActiveForCurrentTrack && dsp.reverbEnabled,
            delay: dsp.dspActiveForCurrentTrack && dsp.delayEnabled,
            spatial: dsp.dspActiveForCurrentTrack && dsp.spatialEnabled,
            eqPreset: dsp.presetId,
            bands: dsp.bands,
            autoEqName: dsp.autoeqProfileName,
            codec:
              dsp.activeStreamInfo?.codec ??
              (latest.currentTrack.sourceProvider === "local"
                ? "local"
                : "iframe"),
          });
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [status, currentTrack?.id]);

  // Report playback start (>=3s) and watchtime heartbeats to YT Music ONLY when signed in
  useEffect(() => {
    const tracker = ytmTrackerRef.current;
    if (!tracker) return;
    const isAuthenticated = isTauriRuntime() && ytmStatus === "authenticated";
    tracker.sync({
      authenticated: isAuthenticated,
      track: currentTrack,
      isPlaying: status === "playing",
      currentTimeSec: usePlaybackProgressStore.getState().currentTimeSec,
    });

    if (
      !isAuthenticated ||
      status !== "playing" ||
      !currentTrack?.externalVideoId ||
      currentTrack.audioSourceType !== "youtube_embed"
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      const latest = usePlayerStore.getState();
      if (latest.status !== "playing") return;
      tracker.tick(1, usePlaybackProgressStore.getState().currentTimeSec);
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    ytmStatus,
    currentTrack?.id,
    currentTrack?.audioSourceType,
    currentTrack?.externalVideoId,
    status,
  ]);

  useEffect(() => {
    return () => {
      ytmTrackerRef.current?.dispose();
    };
  }, []);

  // Smart Radio Autoplay: when reaching the final track in queue, seamlessly queue related songs
  useEffect(() => {
    if (
      !isTauriRuntime() ||
      !autoplayEnabled ||
      repeatMode !== "off" ||
      !currentTrack?.externalVideoId ||
      queueLength === 0 ||
      queueIndex < queueLength - 1 ||
      (status !== "playing" && status !== "loading")
    ) {
      return;
    }

    const seedKey = `${currentTrack.id}:${queueLength}`;
    if (radioSeededRef.current === seedKey) {
      return;
    }
    radioSeededRef.current = seedKey;

    let cancelled = false;
    const videoId = currentTrack.externalVideoId;
    const trackId = currentTrack.id;

    void fetchYtmRadio(videoId, 12)
      .then((tracks) => {
        if (cancelled) return;
        if (tracks.length === 0) {
          if (radioSeededRef.current === seedKey) {
            radioSeededRef.current = null;
          }
          return;
        }
        const latest = usePlayerStore.getState();
        if (
          latest.currentTrack?.id === trackId &&
          latest.autoplayEnabled &&
          latest.repeatMode === "off"
        ) {
          latest.appendAutoplayTracks(tracks, false);
        }
      })
      .catch(() => {
        if (!cancelled && radioSeededRef.current === seedKey) {
          radioSeededRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    currentTrack?.externalVideoId,
    queueIndex,
    queueLength,
    autoplayEnabled,
    repeatMode,
    status,
  ]);

  // Sync MediaSession playbackState when status changes (web only; Rust SMTC owns desktop)
  useEffect(() => {
    if (isTauriRuntime()) return;
    const progress = usePlaybackProgressStore.getState();
    syncMediaSessionState({
      status,
      durationSec: progress.durationSec,
      positionSec: progress.currentTimeSec,
    });
  }, [status, currentTrack?.id]);

  // Sync authenticated preferences into player store once per preferences.updated_at
  useEffect(() => {
    if (authStatus !== "authenticated" || !preferences) {
      lastAppliedPrefsUpdatedAtRef.current = null;
      return;
    }

    if (lastAppliedPrefsUpdatedAtRef.current === preferences.updated_at) {
      return;
    }
    lastAppliedPrefsUpdatedAtRef.current = preferences.updated_at;

    const store = usePlayerStore.getState();
    store.setCrossfadeSeconds(preferences.crossfade_seconds);
    store.setGaplessEnabled(preferences.gapless_enabled);
    store.setAutoplayEnabled(preferences.autoplay_enabled);
    store.setVolume(preferences.volume);
    if (usePlayerStore.getState().isMuted !== preferences.is_muted) {
      store.toggleMute();
    }

    // Trigger initial server sync if a local queue/track exists upon signing in
    const payload = toServerPlaybackSessionPayload({
      currentTrack: store.currentTrack,
      queue: store.queue,
      queueIndex: store.queueIndex,
      positionSec: usePlaybackProgressStore.getState().currentTimeSec,
      shuffle: store.shuffle,
      repeatMode: store.repeatMode,
    });
    if (payload.current_track_id !== null || payload.queue_track_ids.length > 0) {
      const serialized = JSON.stringify(payload);
      if (serialized !== lastSyncedServerJsonRef.current) {
        if (serverSyncTimerRef.current !== null) {
          clearTimeout(serverSyncTimerRef.current);
        }
        serverSyncTimerRef.current = setTimeout(() => {
          serverSyncTimerRef.current = null;
          if (useAuthStore.getState().status !== "authenticated") return;
          lastSyncedServerJsonRef.current = serialized;
          void fetch("/api/me/playback-session", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: serialized,
          }).catch(() => {});
        }, SERVER_SYNC_DEBOUNCE_MS);
      }
    }
  }, [authStatus, preferences]);

  // Global playback keyboard shortcuts + Mini HUD feedback
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      let isRangeInput = false;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "TEXTAREA" || tag === "SELECT") return;
        if (tag === "INPUT") {
          const inputType = (target as HTMLInputElement).type;
          if (inputType !== "range") return;
          isRangeInput = true;
        }
        if (
          target.isContentEditable ||
          target.getAttribute("role") === "textbox"
        ) {
          return;
        }
      }

      const store = usePlayerStore.getState();
      const progress = usePlaybackProgressStore.getState();
      const isVi = useLanguageStore.getState().language === "vi";
      const code = event.code;

      // Space: Play / Pause
      if ((code === "Space" || event.key === " ") && !event.shiftKey) {
        if (event.repeat || !store.currentTrack) return;
        event.preventDefault();
        const willPause =
          store.status === "playing" ||
          store.status === "loading" ||
          store.status === "buffering" ||
          store.status === "retrying";
        store.togglePlayPause();
        showHud(
          willPause ? "pause" : "play",
          willPause
            ? isVi
              ? "Tạm dừng"
              : "Paused"
            : isVi
              ? "Đang phát"
              : "Playing",
        );
        return;
      }

      // Arrow keys: ignore when focus is on a range slider
      if (isRangeInput) return;

      if (code === "ArrowRight" || code === "ArrowLeft") {
        if (!store.currentTrack) return;
        event.preventDefault();
        const delta = (event.shiftKey ? 15 : 5) * (code === "ArrowRight" ? 1 : -1);
        const duration =
          progress.durationSec > 0
            ? progress.durationSec
            : store.currentTrack.durationSec ?? 0;
        const nextPos = Math.max(
          0,
          duration > 0
            ? Math.min(duration, progress.currentTimeSec + delta)
            : progress.currentTimeSec + delta,
        );
        store.requestSeek(nextPos);
        showHud(
          delta > 0 ? "forward" : "rewind",
          `${delta > 0 ? "+" : ""}${delta}s`,
        );
        return;
      }

      if (code === "ArrowUp" || code === "ArrowDown") {
        if (event.shiftKey) return;
        event.preventDefault();
        const step = code === "ArrowUp" ? 0.05 : -0.05;
        const base = store.isMuted ? 0 : store.volume;
        const nextVol = Math.round(Math.min(1, Math.max(0, base + step)) * 100) / 100;
        store.setVolume(nextVol);
        showHud(
          nextVol === 0 ? "mute" : "vol",
          `${Math.round(nextVol * 100)}%`,
        );
        return;
      }

      if (event.repeat || event.shiftKey) return;

      if (code === "KeyM") {
        event.preventDefault();
        const nextMuted = !store.isMuted;
        store.toggleMute();
        showHud(
          nextMuted ? "mute" : "vol",
          nextMuted
            ? isVi
              ? "Đã tắt tiếng"
              : "Muted"
            : `${Math.round(store.volume * 100)}%`,
        );
        return;
      }

      if (code === "KeyN") {
        if (!store.currentTrack) return;
        event.preventDefault();
        store.nextTrack("manual");
        showHud("next", isVi ? "Bài tiếp" : "Next track");
        return;
      }

      if (code === "KeyP") {
        if (!store.currentTrack) return;
        event.preventDefault();
        store.previousTrack(progress.currentTimeSec);
        showHud("prev", isVi ? "Bài trước" : "Previous track");
        return;
      }

      if (code === "KeyL") {
        if (!store.currentTrack) return;
        event.preventDefault();
        const lib = useUserLibraryStore.getState();
        const wasLiked = lib.likedTracks.some(
          (item) => item.id === store.currentTrack!.id,
        );
        lib.toggleLike(store.currentTrack);
        showHud(
          "like",
          wasLiked
            ? isVi
              ? "Đã bỏ thích"
              : "Removed like"
            : isVi
              ? "Đã thích"
              : "Liked",
        );
        return;
      }

      if (code === "KeyF") {
        if (!store.currentTrack) return;
        event.preventDefault();
        const nextOpen = !store.expandedOpen;
        store.setExpandedOpen(nextOpen);
        showHud(
          nextOpen ? "expand" : "collapse",
          nextOpen
            ? isVi
              ? "Trình phát lớn"
              : "Expanded"
            : isVi
              ? "Thu gọn"
              : "Collapsed",
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showHud]);

  const HudIcon =
    hud?.icon === "pause"
      ? Pause
      : hud?.icon === "play"
        ? Play
        : hud?.icon === "rewind"
          ? Rewind
          : hud?.icon === "forward"
            ? FastForward
            : hud?.icon === "mute"
              ? VolumeX
              : hud?.icon === "vol"
                ? Volume2
                : hud?.icon === "next"
                  ? SkipForward
                  : hud?.icon === "prev"
                    ? SkipBack
                    : hud?.icon === "like"
                      ? Heart
                      : hud?.icon === "expand"
                        ? Maximize2
                        : Minimize2;

  return (
    <>
      <YouTubeEmbedDeck />
      {hud ? (
        <div
          key={hud.id}
          role="status"
          aria-live="polite"
          data-testid="player-shortcut-hud"
          className="animate-toast-enter pointer-events-none fixed bottom-[132px] left-1/2 z-[60] inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/92 px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.4)] backdrop-blur-2xl md:bottom-[92px]"
        >
          <HudIcon size={14} strokeWidth={2.2} className="text-[var(--accent)]" />
          <span>{hud.label}</span>
        </div>
      ) : null}
    </>
  );
}
