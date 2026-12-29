"use client";

import { useCallback, useEffect, useRef } from "react";
import { shouldUseYouTubeIframe } from "@/lib/audio/playback-routing";
import { findSponsorBlockSkipTarget } from "@/lib/audio/sponsorblock";
import { isDevServerProxyAvailable } from "@/lib/desktop/audio-stream-bridge";
import { setWebviewMediaSourceActive } from "@/lib/desktop/native-audio-bridge";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useLanguageStore } from "@/stores/language-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const YOUTUBE_IFRAME_API_SRC = "https://www.youtube.com/iframe_api";
const YT_POLL_INTERVAL_MS = 250;
const CROSSFADE_STEP_MS = 40;
const PRELOAD_LEAD_SEC = 3.5;
const BUFFER_DEBOUNCE_MS = 500;

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoLoadedFraction?: () => number;
  destroy: () => void;
}

export interface YTPlayerOptions {
  width?: string | number;
  height?: string | number;
  host?: string;
  videoId: string;
  playerVars?: {
    playsinline?: 0 | 1;
    rel?: 0 | 1;
    modestbranding?: 0 | 1;
    controls?: 0 | 1;
    disablekb?: 0 | 1;
    fs?: 0 | 1;
    iv_load_policy?: 1 | 3;
    autohide?: 0 | 1 | 2;
    start?: number;
    mute?: 0 | 1;
    autoplay?: 0 | 1;
  };
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
    onError?: (event: { data: number; target: YTPlayerInstance }) => void;
  };
}

export interface YouTubeNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerOptions,
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED?: number;
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
    BUFFERING?: number;
    CUED?: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiLoadPromise: Promise<YouTubeNamespace> | null = null;

/**
 * Loads the official YouTube IFrame Player API script once on demand.
 */
export function loadYouTubeIframeApi(): Promise<YouTubeNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("YouTube IFrame API cannot load on the server"),
    );
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (ytApiLoadPromise) {
    return ytApiLoadPromise;
  }

  ytApiLoadPromise = new Promise<YouTubeNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiLoadPromise = null;
        reject(new Error("YouTube IFrame API failed to expose YT.Player"));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_IFRAME_API_SRC}"]`,
    );
    if (existingScript) {
      return;
    }

    const script = document.createElement("script");
    script.src = YOUTUBE_IFRAME_API_SRC;
    script.async = true;
    script.onerror = () => {
      ytApiLoadPromise = null;
      reject(new Error("Failed to load YouTube IFrame API script"));
    };
    document.head.appendChild(script);
  });

  return ytApiLoadPromise;
}

function formatYouTubeError(code: number): string {
  const isVi = useLanguageStore.getState().language === "vi";
  switch (code) {
    case 2:
      return isVi
        ? "Mã video YouTube không hợp lệ."
        : "Invalid YouTube video identifier.";
    case 5:
      return isVi
        ? "Trình phát YouTube HTML5 gặp sự cố."
        : "YouTube HTML5 player encountered an error.";
    case 100:
      return isVi
        ? "Video YouTube này không khả dụng hoặc ở chế độ riêng tư."
        : "This YouTube video is unavailable or private.";
    case 101:
    case 150:
      return isVi
        ? "Chủ sở hữu video YouTube này không cho phép phát nhúng."
        : "This YouTube video cannot be embedded by its owner.";
    default:
      return isVi
        ? "Không thể phát video YouTube này."
        : "YouTube video playback failed.";
  }
}

function getSafeVideoId(
  audioSourceType: string | undefined,
  externalVideoId: string | null | undefined,
): string | null {
  if (audioSourceType !== "youtube_embed" || !externalVideoId) {
    return null;
  }
  const trimmed = externalVideoId.trim();
  return SAFE_VIDEO_ID_RE.test(trimmed) ? trimmed : null;
}

type DeckId = "A" | "B";

interface DeckSlot {
  player: YTPlayerInstance | null;
  trackId: string | null;
  videoId: string | null;
  ready: boolean;
  hasPlayedOnce: boolean;
  pendingSeek: number | null;
  fromYtState: "playing" | "paused" | "buffering" | null;
  mode: "active" | "outgoing" | "preload" | "idle";
  generation: number;
}

function createEmptySlot(): DeckSlot {
  return {
    player: null,
    trackId: null,
    videoId: null,
    ready: false,
    hasPlayedOnce: false,
    pendingSeek: null,
    fromYtState: null,
    mode: "idle",
    generation: 0,
  };
}

function getOtherDeck(id: DeckId): DeckId {
  return id === "A" ? "B" : "A";
}

/**
 * Persistent zero-reload A/B dual-deck YouTube IFrame audio stage.
 * Both deck containers remain fixed siblings inside `viewport` so iframes never reload
 * during overlapping equal-power crossfades.
 */
export function YouTubeEmbedDeck() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const seekRequestSeq = usePlayerStore((s) => s.seekRequestSeq);
  const seekTargetSec = usePlayerStore((s) => s.seekTargetSec);
  const seekMode = usePlayerStore((s) => s.seekMode);
  const directAudioEnabled = useAudioDspStore((s) => s.directAudioEnabled);
  const preferVideoPlayback = useAudioDspStore((s) => s.preferVideoPlayback);
  const youtubeFallbackTrackIds = useAudioDspStore(
    (s) => s.youtubeFallbackTrackIds,
  );
  const skippedSponsorUuidsRef = useRef<Map<string, Set<string>>>(new Map());

  const videoId = getSafeVideoId(
    currentTrack?.audioSourceType,
    currentTrack?.externalVideoId,
  );
  const isYouTubeActive = shouldUseYouTubeIframe(currentTrack, {
    isTauri: isTauriRuntime(),
    canUseDevProxy: isDevServerProxyAvailable(),
    directAudioEnabled,
    preferVideoPlayback,
    fallbackTrackIds: youtubeFallbackTrackIds,
  });

  const deckARef = useRef<HTMLDivElement | null>(null);
  const deckBRef = useRef<HTMLDivElement | null>(null);

  const decksRef = useRef<Record<DeckId, DeckSlot>>({
    A: createEmptySlot(),
    B: createEmptySlot(),
  });
  const activeDeckRef = useRef<DeckId>("A");
  const outgoingDeckRef = useRef<DeckId | null>(null);
  const crossfadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const crossfadeActiveRef = useRef(false);
  const transitionKindRef = useRef<"outro" | "manual">("manual");
  const autoCrossfadeTriggeredRef = useRef<string | null>(null);
  const bufferUiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevStatusRef = useRef(status);
  const webviewMediaReportedRef = useRef(false);

  // Prevent Windows WebView2 tray suspension only while YouTube IFrame fallback is actively playing.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const isPlayingInIframe =
      isYouTubeActive &&
      Boolean(currentTrack) &&
      (status === "playing" ||
        status === "loading" ||
        status === "buffering" ||
        status === "retrying");

    if (isPlayingInIframe && !webviewMediaReportedRef.current) {
      webviewMediaReportedRef.current = true;
      void setWebviewMediaSourceActive("iframe", true);
    } else if (!isPlayingInIframe && webviewMediaReportedRef.current) {
      webviewMediaReportedRef.current = false;
      void setWebviewMediaSourceActive("iframe", false);
    }
  }, [isYouTubeActive, currentTrack, status]);

  useEffect(() => {
    return () => {
      if (webviewMediaReportedRef.current) {
        webviewMediaReportedRef.current = false;
        void setWebviewMediaSourceActive("iframe", false);
      }
    };
  }, []);

  const clearBufferUiTimer = useCallback(() => {
    if (bufferUiTimerRef.current !== null) {
      clearTimeout(bufferUiTimerRef.current);
      bufferUiTimerRef.current = null;
    }
  }, []);

  const getDeckContainer = useCallback((deckId: DeckId): HTMLDivElement | null => {
    return deckId === "A" ? deckARef.current : deckBRef.current;
  }, []);

  const syncDeckLayerStyles = useCallback(() => {
    const activeId = activeDeckRef.current;
    const outgoingId = outgoingDeckRef.current;
    (["A", "B"] as const).forEach((id) => {
      const el = id === "A" ? deckARef.current : deckBRef.current;
      if (!el) return;
      if (id === activeId) {
        el.style.opacity = "1";
        el.style.zIndex = "20";
        el.style.pointerEvents = "auto";
      } else if (id === outgoingId) {
        el.style.opacity = "0";
        el.style.zIndex = "10";
        el.style.pointerEvents = "none";
      } else {
        el.style.opacity = "0";
        el.style.zIndex = "0";
        el.style.pointerEvents = "none";
      }
    });
  }, []);

  const microFadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearMicroFade = useCallback(() => {
    if (microFadeTimerRef.current !== null) {
      clearInterval(microFadeTimerRef.current);
      microFadeTimerRef.current = null;
    }
  }, []);

  const stopCrossfadeTimer = useCallback(() => {
    if (crossfadeTimerRef.current) {
      clearInterval(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    crossfadeActiveRef.current = false;
  }, []);

  const destroyDeck = useCallback(
    (deckId: DeckId) => {
      const slot = decksRef.current[deckId];
      slot.generation += 1;
      const player = slot.player;
      slot.player = null;
      slot.trackId = null;
      slot.videoId = null;
      slot.ready = false;
      slot.hasPlayedOnce = false;
      slot.pendingSeek = null;
      slot.fromYtState = null;
      slot.mode = "idle";

      if (outgoingDeckRef.current === deckId) {
        outgoingDeckRef.current = null;
      }

      if (player) {
        try {
          player.pauseVideo();
        } catch {
          // Ignore pause errors on teardown
        }
        try {
          player.destroy();
        } catch {
          // Ignore destroy errors if DOM node already removed
        }
      }

      const container = getDeckContainer(deckId);
      if (container) {
        container.innerHTML = "";
      }
    },
    [getDeckContainer],
  );

  /**
   * Runs a synchronized equal-power crossfade (`cos` / `sin`) between outgoing and active decks.
   * Because total acoustic energy `outGain^2 + inGain^2 ≈ 1`, there is no middle volume dip
   * and the outgoing track's tail blends cleanly under the incoming track.
   */
  const beginEqualPowerCrossfade = useCallback(
    (incomingDeckId: DeckId, outgoingDeckId: DeckId) => {
      stopCrossfadeTimer();

      const outSlot = decksRef.current[outgoingDeckId];
      const inSlot = decksRef.current[incomingDeckId];
      if (!outSlot.player || !inSlot.player) {
        destroyDeck(outgoingDeckId);
        syncDeckLayerStyles();
        return;
      }

      const store = usePlayerStore.getState();
      let outDur = 0;
      try {
        outDur = outSlot.player.getDuration?.() ?? 0;
      } catch {
        // Ignore duration lookup error
      }
      // Full equal-power overlap ONLY at outro melody; manual mid-song jump uses a crisp 0.6s micro-fade
      const baseCrossfade = Math.max(1.5, store.crossfadeSeconds || 5);
      const crossfadeSec =
        transitionKindRef.current === "outro"
          ? Number.isFinite(outDur) && outDur > 0
            ? Math.min(baseCrossfade, Math.max(1.5, outDur * 0.25))
            : baseCrossfade
          : 0.6;
      const durationMs = Math.round(crossfadeSec * 1000);
      const startTime = Date.now();
      crossfadeActiveRef.current = true;
      syncDeckLayerStyles();

      crossfadeTimerRef.current = setInterval(() => {
        const latestOut = decksRef.current[outgoingDeckId];
        const latestIn = decksRef.current[incomingDeckId];
        if (
          !latestOut.player ||
          !latestIn.player ||
          activeDeckRef.current !== incomingDeckId ||
          outgoingDeckRef.current !== outgoingDeckId
        ) {
          stopCrossfadeTimer();
          return;
        }

        const currentStore = usePlayerStore.getState();
        const masterVol = currentStore.isMuted
          ? 0
          : Math.round(Math.min(1, Math.max(0, currentStore.volume)) * 100);

        const elapsed = Date.now() - startTime;
        const t = Math.min(1, Math.max(0, elapsed / durationMs));

        // Equal-power trigonometric curves shaped slightly to keep outgoing final note lingering cleanly
        const outGain = Math.pow(Math.cos(t * Math.PI * 0.5), 1.15);
        const inGain = Math.pow(Math.sin(t * Math.PI * 0.5), 0.9);

        try {
          latestOut.player.setVolume(Math.round(masterVol * outGain));
        } catch {
          // Ignore transient player error
        }
        try {
          latestIn.player.setVolume(Math.round(masterVol * inGain));
        } catch {
          // Ignore transient player error
        }

        if (t >= 1) {
          stopCrossfadeTimer();
          destroyDeck(outgoingDeckId);
          syncDeckLayerStyles();
        }
      }, CROSSFADE_STEP_MS);
    },
    [destroyDeck, stopCrossfadeTimer, syncDeckLayerStyles],
  );

  const mountPlayerInDeck = useCallback(
    (
      deckId: DeckId,
      track: PlayerTrack,
      vid: string,
      mode: "active" | "preload",
    ) => {
      destroyDeck(deckId);

      const slot = decksRef.current[deckId];
      slot.mode = mode;
      slot.trackId = track.id;
      slot.videoId = vid;
      const myGen = slot.generation;

      void loadYouTubeIframeApi()
        .then((YT) => {
          const currentSlot = decksRef.current[deckId];
          if (currentSlot.generation !== myGen) return;
          const container = getDeckContainer(deckId);
          if (!container) return;

          const mountNode = document.createElement("div");
          mountNode.className = "h-full w-full";
          container.innerHTML = "";
          container.appendChild(mountNode);

          const ENDED = YT.PlayerState?.ENDED ?? 0;
          const PLAYING = YT.PlayerState?.PLAYING ?? 1;
          const PAUSED = YT.PlayerState?.PAUSED ?? 2;
          const BUFFERING = YT.PlayerState?.BUFFERING ?? 3;

          const storeAtMount = usePlayerStore.getState();
          const progressAtMount = usePlaybackProgressStore.getState();
          const restoreStartSec =
            mode === "active"
              ? (decksRef.current[deckId].pendingSeek ??
                storeAtMount.seekTargetSec ??
                (progressAtMount.trackId === track.id &&
                progressAtMount.currentTimeSec > 0
                  ? progressAtMount.currentTimeSec
                  : 0))
              : 0;
          const startSeconds =
            Number.isFinite(restoreStartSec) && restoreStartSec > 0
              ? Math.floor(restoreStartSec)
              : 0;
          const instance = new YT.Player(mountNode, {
            width: "100%",
            height: "100%",
            videoId: vid,
            playerVars: {
              playsinline: 1,
              rel: 0,
              modestbranding: 1,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              autohide: 1,
              start: startSeconds,
            },
            events: {
              onReady: (event) => {
                const liveSlot = decksRef.current[deckId];
                if (liveSlot.generation !== myGen) return;
                const player = event.target ?? instance;
                liveSlot.ready = true;

                // Standby preload mode: buffer silently at 0:00 until promoted
                if (liveSlot.mode === "preload" && activeDeckRef.current !== deckId) {
                  try {
                    player.mute();
                    player.setVolume(0);
                    player.seekTo(0, true);
                    player.pauseVideo();
                  } catch {
                    // Ignore preload seek/pause quirks
                  }
                  return;
                }

                if (activeDeckRef.current !== deckId) {
                  return;
                }

                const store = usePlayerStore.getState();
                const targetVol = Math.round(
                  (store.isMuted ? 0 : Math.min(1, Math.max(0, store.volume))) *
                    100,
                );

                const hasOutgoing = Boolean(
                  outgoingDeckRef.current &&
                    decksRef.current[outgoingDeckRef.current].player,
                );

                try {
                  if (store.isMuted) {
                    player.mute();
                  } else {
                    player.unMute();
                  }
                  player.setVolume(hasOutgoing ? 0 : targetVol);
                } catch {
                  // Ignore
                }

                const progressAtReady = usePlaybackProgressStore.getState();
                const restoredSeek =
                  liveSlot.mode === "active" &&
                  progressAtReady.trackId === track.id &&
                  progressAtReady.currentTimeSec > 0
                    ? progressAtReady.currentTimeSec
                    : null;
                const activeSeek =
                  liveSlot.pendingSeek ?? store.seekTargetSec;
                const explicitSeek = activeSeek ?? restoredSeek;
                const shouldDeferRestoredSeekUntilPlay =
                  liveSlot.mode === "active" &&
                  activeSeek === null &&
                  restoredSeek !== null &&
                  store.status === "paused";
                if (shouldDeferRestoredSeekUntilPlay) {
                  liveSlot.pendingSeek = restoredSeek;
                } else if (explicitSeek !== null && explicitSeek > 0) {
                  player.seekTo(explicitSeek, true);
                  usePlaybackProgressStore.getState().setProgress({
                    trackId: track.id,
                    currentTimeSec: explicitSeek,
                  });
                  if (activeSeek !== null) {
                    store.clearSeekRequest();
                  }
                  liveSlot.pendingSeek = null;
                } else {
                  player.seekTo(0, true);
                  usePlaybackProgressStore.getState().setProgress({
                    trackId: track.id,
                    currentTimeSec: 0,
                  });
                  liveSlot.pendingSeek = null;
                }

                if (
                  store.status === "playing" ||
                  store.status === "loading" ||
                  store.status === "buffering" ||
                  store.status === "retrying"
                ) {
                  player.playVideo();
                } else {
                  player.pauseVideo();
                }
              },
              onStateChange: (event) => {
                const liveSlot = decksRef.current[deckId];
                if (liveSlot.generation !== myGen) return;
                if (liveSlot.mode !== "active" || activeDeckRef.current !== deckId) {
                  return;
                }

                const player = event.target ?? instance;
                const store = usePlayerStore.getState();
                if (store.currentTrack?.id !== track.id) return;

                if (event.data === PLAYING) {
                  clearBufferUiTimer();
                  liveSlot.hasPlayedOnce = true;
                  if (store.status !== "playing") {
                    liveSlot.fromYtState = "playing";
                    store.setStatus("playing");
                  }

                  // Start equal-power crossfade only once incoming audio is genuinely playing
                  const outgoingId = outgoingDeckRef.current;
                  if (
                    outgoingId &&
                    outgoingId !== deckId &&
                    !crossfadeActiveRef.current
                  ) {
                    beginEqualPowerCrossfade(deckId, outgoingId);
                  }

                  const duration = player.getDuration();
                  const currentTime = player.getCurrentTime();
                  usePlaybackProgressStore.getState().setProgress({
                    trackId: track.id,
                    currentTimeSec: Number.isFinite(currentTime) ? currentTime : 0,
                    durationSec:
                      Number.isFinite(duration) && duration > 0
                        ? duration
                        : store.currentTrack?.durationSec ?? 0,
                  });
                  return;
                }

                if (event.data === BUFFERING) {
                  // Debounce brief adaptive-chunk buffering so normal YouTube DASH fetches
                  // never interrupt audio volume, progress polling, or flash the spinner.
                  if (store.status === "playing" || store.status === "loading") {
                    clearBufferUiTimer();
                    bufferUiTimerRef.current = setTimeout(() => {
                      bufferUiTimerRef.current = null;
                      const latestSlot = decksRef.current[deckId];
                      if (
                        latestSlot.generation !== myGen ||
                        latestSlot.mode !== "active" ||
                        activeDeckRef.current !== deckId
                      ) {
                        return;
                      }
                      const latestStore = usePlayerStore.getState();
                      if (
                        latestStore.currentTrack?.id === track.id &&
                        (latestStore.status === "playing" ||
                          latestStore.status === "loading")
                      ) {
                        latestSlot.fromYtState = "buffering";
                        latestStore.setStatus("buffering");
                      }
                    }, BUFFER_DEBOUNCE_MS);
                  }
                  return;
                }

                if (event.data === PAUSED) {
                  clearBufferUiTimer();
                  if (liveSlot.hasPlayedOnce && store.status === "playing") {
                    liveSlot.fromYtState = "paused";
                    store.setStatus("paused");
                  }
                  return;
                }

                if (event.data === ENDED) {
                  clearBufferUiTimer();
                  if (store.repeatMode === "one" && !store.sleepAfterTrack) {
                    player.seekTo(0, true);
                    player.playVideo();
                    usePlaybackProgressStore.getState().setProgress({
                      currentTimeSec: 0,
                    });
                    store.setStatus("playing");
                  } else {
                    store.nextTrack("ended");
                  }
                }
              },
              onError: (event) => {
                const liveSlot = decksRef.current[deckId];
                if (liveSlot.generation !== myGen) return;
                if (liveSlot.mode !== "active" || activeDeckRef.current !== deckId) {
                  return;
                }
                clearBufferUiTimer();
                usePlayerStore
                  .getState()
                  .setStatus("error", formatYouTubeError(event.data));
              },
            },
          });

          currentSlot.player = instance;
        })
        .catch((err) => {
          const liveSlot = decksRef.current[deckId];
          if (liveSlot.generation !== myGen) return;
          if (liveSlot.mode !== "active" || activeDeckRef.current !== deckId) {
            return;
          }
          clearBufferUiTimer();
          const message =
            err instanceof Error
              ? err.message
              : "Unable to initialize YouTube player.";
          usePlayerStore.getState().setStatus("error", message);
        });
    },
    [beginEqualPowerCrossfade, clearBufferUiTimer, destroyDeck, getDeckContainer],
  );

  // Unmount cleanup
  useEffect(() => {
    return () => {
      clearBufferUiTimer();
      clearMicroFade();
      stopCrossfadeTimer();
      destroyDeck("A");
      destroyDeck("B");
    };
  }, [clearBufferUiTimer, clearMicroFade, destroyDeck, stopCrossfadeTimer]);

  // Tear down decks immediately when switching away from YouTube (e.g. to HTML5 or idle)
  useEffect(() => {
    if (!isYouTubeActive) {
      clearMicroFade();
      stopCrossfadeTimer();
      destroyDeck("A");
      destroyDeck("B");
      autoCrossfadeTriggeredRef.current = null;
    }
  }, [isYouTubeActive, clearMicroFade, destroyDeck, stopCrossfadeTimer]);

  // Mount or promote A/B deck whenever active YouTube track changes
  useEffect(() => {
    if (!isYouTubeActive || !videoId || !currentTrack) {
      return;
    }

    const currentActiveId = activeDeckRef.current;
    const currentActiveSlot = decksRef.current[currentActiveId];
    const standbyId = getOtherDeck(currentActiveId);
    const standbySlot = decksRef.current[standbyId];

    // Already active on this exact track+video
    if (
      currentActiveSlot.player &&
      currentActiveSlot.trackId === currentTrack.id &&
      currentActiveSlot.videoId === videoId
    ) {
      const store = usePlayerStore.getState();
      if (store.status === "loading" && currentActiveSlot.ready) {
        clearMicroFade();
        autoCrossfadeTriggeredRef.current = null;
        try {
          currentActiveSlot.player.seekTo(0, true);
          currentActiveSlot.player.playVideo();
        } catch {
          // Ignore transient player error
        }
        usePlaybackProgressStore.getState().setProgress({
          trackId: currentTrack.id,
          currentTimeSec: 0,
        });
        currentActiveSlot.fromYtState = "playing";
        store.setStatus("playing");
      }
      return;
    }

    clearMicroFade();
    autoCrossfadeTriggeredRef.current = null;

    const existingProgress = usePlaybackProgressStore.getState();
    const shouldPreserveRestoredProgress =
      existingProgress.trackId === currentTrack.id &&
      existingProgress.currentTimeSec > 0;
    if (!shouldPreserveRestoredProgress) {
      usePlaybackProgressStore.getState().resetProgress(
        currentTrack.durationSec ?? 0,
        currentTrack.id,
      );
    }

    const store = usePlayerStore.getState();
    const canOverlapWithPrevious = Boolean(
      store.crossfadeSeconds > 0 &&
        store.lastTransitionReason !== "ended" &&
        currentActiveSlot.player &&
        currentActiveSlot.hasPlayedOnce &&
        store.status !== "idle" &&
        store.status !== "paused",
    );

    let isOutroTransition =
      store.lastTransitionReason === "crossfade" ||
      store.lastTransitionSource === "next";
    if (canOverlapWithPrevious && currentActiveSlot.player) {
      try {
        const outTime = currentActiveSlot.player.getCurrentTime?.() ?? 0;
        const outDur = currentActiveSlot.player.getDuration?.() ?? 0;
        const effectiveCrossfade =
          Number.isFinite(outDur) && outDur > 0
            ? Math.min(store.crossfadeSeconds, Math.max(1.5, outDur * 0.25))
            : Math.max(1.5, store.crossfadeSeconds);
        if (
          Number.isFinite(outDur) &&
          outDur > 0 &&
          outDur - outTime <= effectiveCrossfade + 2
        ) {
          isOutroTransition = true;
        } else if (
          store.lastTransitionSource === "next" &&
          Number.isFinite(outDur) &&
          outDur > effectiveCrossfade + 1
        ) {
          const outroStartSec = Math.max(0, outDur - effectiveCrossfade);
          currentActiveSlot.player.seekTo(outroStartSec, true);
          currentActiveSlot.player.playVideo?.();
          isOutroTransition = true;
        }
      } catch {
        // Ignore player time/seek errors
      }
    }
    transitionKindRef.current = isOutroTransition ? "outro" : "manual";

    // Tear down any lingering older outgoing deck from a previous skip
    if (
      outgoingDeckRef.current &&
      outgoingDeckRef.current !== currentActiveId
    ) {
      stopCrossfadeTimer();
      destroyDeck(outgoingDeckRef.current);
    }

    if (canOverlapWithPrevious) {
      // Keep the current active deck untouched in its own fixed DOM slot as outgoing!
      stopCrossfadeTimer();
      currentActiveSlot.mode = "outgoing";
      outgoingDeckRef.current = currentActiveId;
    } else {
      // Instant transition (crossfade = 0 or track never started)
      stopCrossfadeTimer();
      destroyDeck(currentActiveId);
      outgoingDeckRef.current = null;
    }

    // Switch active deck pointer to standby slot
    activeDeckRef.current = standbyId;
    syncDeckLayerStyles();

    // Check if standby deck was already pre-buffered with this exact next track
    if (
      standbySlot.player &&
      standbySlot.mode === "preload" &&
      standbySlot.trackId === currentTrack.id &&
      standbySlot.videoId === videoId
    ) {
      standbySlot.mode = "active";
      standbySlot.hasPlayedOnce = false;
      standbySlot.fromYtState = null;
      if (standbySlot.ready) {
        const targetVol = Math.round(
          (store.isMuted ? 0 : Math.min(1, Math.max(0, store.volume))) * 100,
        );
        try {
          if (store.isMuted) {
            standbySlot.player.mute();
          } else {
            standbySlot.player.unMute();
          }
          standbySlot.player.setVolume(outgoingDeckRef.current ? 0 : targetVol);
          standbySlot.player.seekTo(0, true);
          if (store.status !== "paused" && store.status !== "idle") {
            standbySlot.player.playVideo();
          } else {
            standbySlot.player.pauseVideo();
          }
        } catch {
          // Ignore
        }
      }
      return;
    }

    // Fresh mount into standby slot
    mountPlayerInDeck(standbyId, currentTrack, videoId, "active");
  }, [
    isYouTubeActive,
    videoId,
    currentTrack,
    clearMicroFade,
    destroyDeck,
    mountPlayerInDeck,
    stopCrossfadeTimer,
    syncDeckLayerStyles,
  ]);

  // Clear DSP active flag while YouTube IFrame is active
  useEffect(() => {
    if (isYouTubeActive) {
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
    }
    return () => {
      clearMicroFade();
    };
  }, [isYouTubeActive, clearMicroFade]);

  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = status;

    if (!isYouTubeActive) return;

    const activeId = activeDeckRef.current;
    const activeSlot = decksRef.current[activeId];
    const outgoingId = outgoingDeckRef.current;
    const outgoingPlayer = outgoingId ? decksRef.current[outgoingId].player : null;
    const softFade =
      process.env.NODE_ENV !== "test" &&
      useAudioDspStore.getState().softFadeEnabled &&
      !crossfadeActiveRef.current;

    // Never re-issue playVideo() or drop volume to 0 while YouTube is mid-buffer!
    if (status === "buffering" || status === "retrying") {
      if (activeSlot.fromYtState === "buffering") {
        activeSlot.fromYtState = null;
      }
      return;
    }

    if (status === "playing" || status === "loading") {
      if (activeSlot.fromYtState === "playing") {
        activeSlot.fromYtState = null;
        return;
      }
      // Recovering from buffering does NOT need a volume-zero kick or duplicate playVideo()
      if (prevStatus === "buffering" || prevStatus === "retrying") {
        activeSlot.fromYtState = null;
        return;
      }
      activeSlot.fromYtState = null;
      clearMicroFade();
      if (activeSlot.ready && activeSlot.player) {
        const player = activeSlot.player;
        const latest = usePlayerStore.getState();
        const isSameTrackRestart =
          status === "loading" &&
          activeSlot.trackId !== null &&
          activeSlot.trackId === latest.currentTrack?.id &&
          activeSlot.hasPlayedOnce &&
          activeSlot.pendingSeek === null;

        if (isSameTrackRestart) {
          autoCrossfadeTriggeredRef.current = null;
          player.seekTo(0, true);
          usePlaybackProgressStore.getState().setProgress({
            trackId: activeSlot.trackId,
            currentTimeSec: 0,
          });
          player.playVideo();
          if (prevStatus === "playing") {
            activeSlot.fromYtState = "playing";
            latest.setStatus("playing");
          }
          outgoingPlayer?.playVideo();
          return;
        }

        if (activeSlot.pendingSeek !== null && activeSlot.pendingSeek > 0) {
          player.seekTo(activeSlot.pendingSeek, true);
          usePlaybackProgressStore.getState().setProgress({
            currentTimeSec: activeSlot.pendingSeek,
          });
          activeSlot.pendingSeek = null;
        }
        const targetVol = Math.round(
          (latest.isMuted ? 0 : Math.min(1, Math.max(0, latest.volume))) * 100,
        );
        const isResumingFromPause = prevStatus === "paused";
        if (softFade && isResumingFromPause && targetVol > 2) {
          player.setVolume(0);
          player.playVideo();
          const startedAt = Date.now();
          microFadeTimerRef.current = setInterval(() => {
            if (crossfadeActiveRef.current) {
              clearMicroFade();
              return;
            }
            const nowState = usePlayerStore.getState();
            const liveTarget = Math.round(
              (nowState.isMuted ? 0 : Math.min(1, Math.max(0, nowState.volume))) *
                100,
            );
            const ratio = Math.min(1, (Date.now() - startedAt) / 140);
            player.setVolume(Math.round(liveTarget * ratio));
            if (ratio >= 1) {
              clearMicroFade();
            }
          }, 28);
        } else {
          player.playVideo();
        }
      }
      outgoingPlayer?.playVideo();
    } else if (status === "paused") {
      if (activeSlot.fromYtState === "paused") {
        activeSlot.fromYtState = null;
        return;
      }
      activeSlot.fromYtState = null;
      clearMicroFade();
      if (activeSlot.ready && activeSlot.player) {
        const player = activeSlot.player;
        if (activeSlot.pendingSeek !== null && activeSlot.pendingSeek > 0) {
          player.seekTo(activeSlot.pendingSeek, true);
          usePlaybackProgressStore.getState().setProgress({
            currentTimeSec: activeSlot.pendingSeek,
          });
          activeSlot.pendingSeek = null;
        }
        const latest = usePlayerStore.getState();
        const startVol = Math.round(
          (latest.isMuted ? 0 : Math.min(1, Math.max(0, latest.volume))) * 100,
        );
        if (softFade && startVol > 2) {
          const startedAt = Date.now();
          microFadeTimerRef.current = setInterval(() => {
            if (usePlayerStore.getState().status !== "paused") {
              clearMicroFade();
              return;
            }
            const ratio = Math.min(1, (Date.now() - startedAt) / 140);
            player.setVolume(Math.round(startVol * (1 - ratio)));
            if (ratio >= 1) {
              clearMicroFade();
              player.pauseVideo();
              const restored = usePlayerStore.getState();
              const restoredVol = Math.round(
                (restored.isMuted
                  ? 0
                  : Math.min(1, Math.max(0, restored.volume))) * 100,
              );
              player.setVolume(restoredVol);
            }
          }, 28);
        } else {
          player.pauseVideo();
        }
      }
      outgoingPlayer?.pauseVideo();
    }
  }, [isYouTubeActive, status, clearMicroFade]);

  // Sync volume & mute across active deck (when not mid-crossfade)
  useEffect(() => {
    if (!isYouTubeActive) return;

    const activeSlot = decksRef.current[activeDeckRef.current];
    const outgoingId = outgoingDeckRef.current;
    const outgoingPlayer = outgoingId ? decksRef.current[outgoingId].player : null;
    const targetVol = Math.round(
      (isMuted ? 0 : Math.min(1, Math.max(0, volume))) * 100,
    );

    if (activeSlot.ready && activeSlot.player && !crossfadeActiveRef.current) {
      activeSlot.player.setVolume(targetVol);
    }
    if (isMuted) {
      activeSlot.player?.mute();
      outgoingPlayer?.mute();
    } else {
      activeSlot.player?.unMute();
      outgoingPlayer?.unMute();
    }
  }, [isYouTubeActive, volume, isMuted]);

  // Sync seek requests & clean up any lingering outgoing crossfade
  useEffect(() => {
    if (!isYouTubeActive || seekTargetSec === null) return;

    autoCrossfadeTriggeredRef.current = null;
    if (outgoingDeckRef.current) {
      stopCrossfadeTimer();
      destroyDeck(outgoingDeckRef.current);
      syncDeckLayerStyles();
    }

    const activeSlot = decksRef.current[activeDeckRef.current];
    if (activeSlot.ready && activeSlot.player) {
      const player = activeSlot.player;
      const latest = usePlayerStore.getState();
      const startVol = Math.round(
        (latest.isMuted ? 0 : Math.min(1, Math.max(0, latest.volume))) * 100,
      );
      const shouldFade =
        seekMode === "fade" &&
        process.env.NODE_ENV !== "test" &&
        latest.status === "playing" &&
        startVol > 2;

      usePlaybackProgressStore.getState().setProgress({
        currentTimeSec: seekTargetSec,
      });
      latest.clearSeekRequest();
      activeSlot.pendingSeek = null;

      if (shouldFade) {
        clearMicroFade();
        const targetPos = seekTargetSec;
        const expectedTrackId = latest.currentTrack?.id ?? null;
        const fadeOutMs = 180;
        const fadeInMs = 220;
        let phase: "out" | "in" = "out";
        let phaseStartedAt = Date.now();

        microFadeTimerRef.current = setInterval(() => {
          if (crossfadeActiveRef.current) {
            clearMicroFade();
            return;
          }
          const nowState = usePlayerStore.getState();
          if (
            (expectedTrackId && nowState.currentTrack?.id !== expectedTrackId) ||
            nowState.status === "paused" ||
            nowState.status === "idle"
          ) {
            clearMicroFade();
            return;
          }
          const liveTarget = Math.round(
            (nowState.isMuted ? 0 : Math.min(1, Math.max(0, nowState.volume))) *
              100,
          );
          const now = Date.now();

          if (phase === "out") {
            const ratio = Math.min(1, (now - phaseStartedAt) / fadeOutMs);
            player.setVolume(Math.round(startVol * (1 - ratio)));
            if (ratio >= 1) {
              player.seekTo(targetPos, true);
              phase = "in";
              phaseStartedAt = now;
            }
          } else {
            const ratio = Math.min(1, (now - phaseStartedAt) / fadeInMs);
            player.setVolume(Math.round(liveTarget * ratio));
            if (ratio >= 1) {
              clearMicroFade();
              player.setVolume(liveTarget);
            }
          }
        }, 28);
      } else {
        clearMicroFade();
        player.seekTo(seekTargetSec, true);
        if (latest.status === "playing") {
          player.playVideo();
        }
      }
    } else {
      activeSlot.pendingSeek = seekTargetSec;
    }
  }, [
    isYouTubeActive,
    seekRequestSeq,
    seekTargetSec,
    seekMode,
    clearMicroFade,
    destroyDeck,
    stopCrossfadeTimer,
    syncDeckLayerStyles,
  ]);

  // Poll YouTube timing at 250ms, pre-buffer upcoming track, and trigger outro crossfade
  useEffect(() => {
    if (!isYouTubeActive || status !== "playing" || !currentTrack) return;
    const activeTrackId = currentTrack.id;

    const timer = setInterval(() => {
      const activeId = activeDeckRef.current;
      const activeSlot = decksRef.current[activeId];
      const player = activeSlot.player;
      if (!player || !activeSlot.ready) return;
      if (usePlayerStore.getState().currentTrack?.id !== activeTrackId) return;

      let currentTime = player.getCurrentTime();
      const duration = player.getDuration();
      const loadedFraction = player.getVideoLoadedFraction?.() ?? 0;
      const trackDuration =
        usePlayerStore.getState().currentTrack?.durationSec ?? 0;
      const effectiveDuration =
        Number.isFinite(duration) && duration > 0 ? duration : trackDuration;

      const dspState = useAudioDspStore.getState();
      if (
        dspState.sponsorBlockEnabled &&
        dspState.activeSponsorSegments.length > 0
      ) {
        let skippedSet = skippedSponsorUuidsRef.current.get(activeTrackId);
        if (!skippedSet) {
          skippedSet = new Set<string>();
          skippedSponsorUuidsRef.current.set(activeTrackId, skippedSet);
        }
        const match = findSponsorBlockSkipTarget(
          currentTime,
          dspState.activeSponsorSegments,
          skippedSet,
          effectiveDuration,
        );
        if (match) {
          skippedSet.add(match.segment.uuid);
          dspState.setLastSkippedSegmentLabel(match.category);
          player.seekTo(match.seekTargetSec, true);
          currentTime = match.seekTargetSec;
          usePlaybackProgressStore.getState().setProgress({
            trackId: activeTrackId,
            currentTimeSec: match.seekTargetSec,
          });
        }
      }

      const storeState = usePlayerStore.getState();
      const remaining = effectiveDuration - currentTime;

      if (
        storeState.crossfadeSeconds > 0 &&
        storeState.repeatMode !== "one" &&
        !storeState.sleepAfterTrack &&
        effectiveDuration > storeState.crossfadeSeconds * 2
      ) {
        const effectiveCrossfade = Math.min(
          storeState.crossfadeSeconds,
          Math.max(1.5, effectiveDuration * 0.25),
        );

        // 1. Pre-buffer next YouTube track silently in the standby deck before crossfade starts
        if (
          remaining <= effectiveCrossfade + PRELOAD_LEAD_SEC &&
          !outgoingDeckRef.current
        ) {
          const nextInfo = storeState.getNextTrackInfo("crossfade");
          const nextTrack = nextInfo?.track ?? null;
          const nextVid = nextTrack
            ? getSafeVideoId(nextTrack.audioSourceType, nextTrack.externalVideoId)
            : null;
          if (nextTrack && nextVid && nextTrack.id !== activeTrackId) {
            const standbyId = getOtherDeck(activeId);
            const standbySlot = decksRef.current[standbyId];
            if (
              standbySlot.trackId !== nextTrack.id ||
              standbySlot.videoId !== nextVid
            ) {
              mountPlayerInDeck(standbyId, nextTrack, nextVid, "preload");
            }
          }
        }

        // 2. Trigger overlapping equal-power crossfade on the outro tail
        if (
          remaining <= effectiveCrossfade &&
          autoCrossfadeTriggeredRef.current !== activeTrackId
        ) {
          const nextInfo = storeState.getNextTrackInfo("crossfade");
          if (nextInfo?.track && nextInfo.track.id !== activeTrackId) {
            autoCrossfadeTriggeredRef.current = activeTrackId;
            storeState.nextTrack("crossfade");
          }
        }
      }

      usePlaybackProgressStore.getState().setProgress({
        trackId: activeTrackId,
        currentTimeSec:
          Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0,
        durationSec: effectiveDuration,
        bufferedSec:
          effectiveDuration * Math.min(1, Math.max(0, loadedFraction)),
      });
    }, YT_POLL_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [isYouTubeActive, status, currentTrack, mountPlayerInDeck]);

  if (!isYouTubeActive || !currentTrack) {
    return null;
  }

  return (
    <div
      data-testid="youtube-embed-stage"
      aria-hidden="true"
      style={{
        position: "fixed",
        right: "0px",
        bottom: "0px",
        width: "260px",
        height: "200px",
        opacity: 0.002,
        pointerEvents: "none",
        zIndex: 1,
      }}
      className="min-w-[260px] min-h-[200px] overflow-hidden bg-black pointer-events-none"
    >
      <div
        data-testid="youtube-embed-viewport"
        className="relative min-w-[260px] min-h-[200px] h-full w-full bg-black pointer-events-none select-none"
      >
        {/* Fixed sibling Deck A and Deck B containers (never reparented so iframes never reload) */}
        <div
          ref={deckARef}
          data-testid="youtube-deck-a"
          className="absolute inset-0 transition-opacity duration-700 ease-out"
        />
        <div
          ref={deckBRef}
          data-testid="youtube-deck-b"
          className="absolute inset-0 opacity-0 transition-opacity duration-700 ease-out"
        />
      </div>
    </div>
  );
}
