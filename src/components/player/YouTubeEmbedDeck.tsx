"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Minimize2, Play, Video, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useLanguageStore, useTranslation } from "@/stores/language-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import type { PlayerTrack } from "@/types/player";

const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const YOUTUBE_IFRAME_API_SRC = "https://www.youtube.com/iframe_api";
const YT_POLL_INTERVAL_MS = 250;
const CROSSFADE_STEP_MS = 40;
const PRELOAD_LEAD_SEC = 3.5;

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
  fromYtState: "playing" | "paused" | null;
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
 * Persistent zero-reload A/B dual-deck YouTube IFrame player stage.
 * Both deck containers remain fixed siblings inside `viewport` so iframes never reload
 * during overlapping equal-power crossfades.
 */
export function YouTubeEmbedDeck() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const expandedOpen = usePlayerStore((s) => s.expandedOpen);
  const seekRequestSeq = usePlayerStore((s) => s.seekRequestSeq);
  const seekTargetSec = usePlayerStore((s) => s.seekTargetSec);
  const seekMode = usePlayerStore((s) => s.seekMode);
  const expandedVideoSlotRect = useUIStore((s) => s.expandedVideoSlotRect);
  const rightPanelVideoSlotRect = useUIStore((s) => s.rightPanelVideoSlotRect);
  const floatingVideoHidden = useUIStore((s) => s.floatingVideoHidden);
  const setFloatingVideoHidden = useUIStore((s) => s.setFloatingVideoHidden);
  const { t } = useTranslation();

  const videoId = getSafeVideoId(
    currentTrack?.audioSourceType,
    currentTrack?.externalVideoId,
  );
  const isYouTubeActive = Boolean(currentTrack && videoId);

  const [minimizedTrackId, setMinimizedTrackId] = useState<string | null>(null);
  const isPlayingOrActive = status !== "paused" && status !== "idle";
  const isMinimized =
    !isPlayingOrActive &&
    currentTrack !== null &&
    minimizedTrackId === currentTrack.id;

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
              start: 0,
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

                const explicitSeek = liveSlot.pendingSeek ?? store.seekTargetSec;
                if (explicitSeek !== null && explicitSeek > 0) {
                  player.seekTo(explicitSeek, true);
                  store.clearSeekRequest();
                } else {
                  player.seekTo(0, true);
                  usePlaybackProgressStore.getState().setProgress({
                    trackId: track.id,
                    currentTimeSec: 0,
                  });
                }
                liveSlot.pendingSeek = null;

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
                  if (store.status === "playing" || store.status === "loading") {
                    store.setStatus("buffering");
                  }
                  return;
                }

                if (event.data === PAUSED) {
                  if (liveSlot.hasPlayedOnce && store.status === "playing") {
                    liveSlot.fromYtState = "paused";
                    store.setStatus("paused");
                  }
                  return;
                }

                if (event.data === ENDED) {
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
          const message =
            err instanceof Error
              ? err.message
              : "Unable to initialize YouTube player.";
          usePlayerStore.getState().setStatus("error", message);
        });
    },
    [beginEqualPowerCrossfade, destroyDeck, getDeckContainer],
  );

  // Unmount cleanup
  useEffect(() => {
    return () => {
      stopCrossfadeTimer();
      destroyDeck("A");
      destroyDeck("B");
    };
  }, [destroyDeck, stopCrossfadeTimer]);

  // Tear down decks immediately when switching away from YouTube (e.g. to HTML5 or idle)
  useEffect(() => {
    if (!isYouTubeActive) {
      stopCrossfadeTimer();
      destroyDeck("A");
      destroyDeck("B");
      autoCrossfadeTriggeredRef.current = null;
    }
  }, [isYouTubeActive, destroyDeck, stopCrossfadeTimer]);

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
      return;
    }

    usePlaybackProgressStore.getState().resetProgress(
      currentTrack.durationSec ?? 0,
      currentTrack.id,
    );

    const store = usePlayerStore.getState();
    const canOverlapWithPrevious = Boolean(
      store.crossfadeSeconds > 0 &&
        store.lastTransitionReason !== "ended" &&
        currentActiveSlot.player &&
        currentActiveSlot.hasPlayedOnce &&
        store.status !== "idle",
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
          standbySlot.player.playVideo();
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
    destroyDeck,
    mountPlayerInDeck,
    stopCrossfadeTimer,
    syncDeckLayerStyles,
  ]);

  // Sync play/pause transitions across active and outgoing decks
  const microFadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearMicroFade = useCallback(() => {
    if (microFadeTimerRef.current !== null) {
      clearInterval(microFadeTimerRef.current);
      microFadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isYouTubeActive) {
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
    }
    return () => {
      clearMicroFade();
    };
  }, [isYouTubeActive, clearMicroFade]);

  useEffect(() => {
    if (!isYouTubeActive) return;

    const activeId = activeDeckRef.current;
    const activeSlot = decksRef.current[activeId];
    const outgoingId = outgoingDeckRef.current;
    const outgoingPlayer = outgoingId ? decksRef.current[outgoingId].player : null;
    const softFade =
      process.env.NODE_ENV !== "test" &&
      useAudioDspStore.getState().softFadeEnabled &&
      !crossfadeActiveRef.current;

    if (
      status === "playing" ||
      status === "loading" ||
      status === "buffering" ||
      status === "retrying"
    ) {
      if (activeSlot.fromYtState === "playing") {
        activeSlot.fromYtState = null;
        return;
      }
      activeSlot.fromYtState = null;
      clearMicroFade();
      if (activeSlot.ready && activeSlot.player) {
        const player = activeSlot.player;
        const latest = usePlayerStore.getState();
        const targetVol = Math.round(
          (latest.isMuted ? 0 : Math.min(1, Math.max(0, latest.volume))) * 100,
        );
        if (softFade && targetVol > 2) {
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

      const currentTime = player.getCurrentTime();
      const duration = player.getDuration();
      const loadedFraction = player.getVideoLoadedFraction?.() ?? 0;
      const trackDuration =
        usePlayerStore.getState().currentTrack?.durationSec ?? 0;
      const effectiveDuration =
        Number.isFinite(duration) && duration > 0 ? duration : trackDuration;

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
          if (nextTrack && nextVid) {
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
          if (nextInfo?.track) {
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

  const handleMinimize = () => {
    setMinimizedTrackId(currentTrack.id);
    const store = usePlayerStore.getState();
    if (store.status !== "paused" && store.status !== "idle") {
      store.togglePlayPause();
    }
  };

  const handleResume = () => {
    setMinimizedTrackId(null);
    const store = usePlayerStore.getState();
    if (
      store.status === "paused" ||
      store.status === "idle" ||
      store.status === "error"
    ) {
      store.togglePlayPause();
    }
  };

  const isOutsideHidden = floatingVideoHidden;
  const isDockedInRightPanel =
    !expandedOpen && !isOutsideHidden && Boolean(rightPanelVideoSlotRect);

  const stageStyle: React.CSSProperties | undefined = isOutsideHidden
    ? {
        position: "fixed",
        right: "16px",
        bottom: "96px",
        width: "320px",
        height: "234px",
        opacity: 0,
        transform: "translateY(18px) scale(0.9)",
        pointerEvents: "none",
        zIndex: -1,
      }
    : expandedOpen && expandedVideoSlotRect
      ? {
          position: "fixed",
          top: `${expandedVideoSlotRect.top}px`,
          left: `${expandedVideoSlotRect.left}px`,
          width: `${expandedVideoSlotRect.width}px`,
          height: `${expandedVideoSlotRect.height}px`,
          zIndex: 60,
          borderRadius: "20px",
          boxShadow: "0 25px 60px -12px rgba(0, 0, 0, 0.8)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
        }
      : isDockedInRightPanel && rightPanelVideoSlotRect
        ? {
            position: "fixed",
            top: `${rightPanelVideoSlotRect.top}px`,
            left: `${rightPanelVideoSlotRect.left}px`,
            width: `${rightPanelVideoSlotRect.width}px`,
            height: `${rightPanelVideoSlotRect.height}px`,
            zIndex: 25,
            borderRadius: "16px",
            boxShadow: "0 14px 36px -10px rgba(0, 0, 0, 0.65)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }
        : undefined;

  return (
    <>
      <div
        data-testid="youtube-embed-stage"
        aria-label="Official YouTube player stage"
        style={stageStyle}
        className={cn(
          "group min-w-[260px] min-h-[200px] overflow-hidden bg-black transition-[opacity,transform,width,height,top,left,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          isOutsideHidden
            ? "pointer-events-none opacity-0"
            : expandedOpen
              ? expandedVideoSlotRect
                ? "pointer-events-auto z-[60] opacity-100 scale-100 translate-y-0"
                : "fixed top-20 left-1/2 z-[60] w-[calc(100vw-32px)] max-w-[420px] -translate-x-1/2 rounded-[20px] border border-white/10 shadow-2xl opacity-100 scale-100"
              : isDockedInRightPanel
                ? "pointer-events-auto z-[25] opacity-100 scale-100 translate-y-0"
                : "fixed right-4 bottom-[128px] z-30 w-[calc(100vw-32px)] max-w-[360px] sm:w-[340px] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-2xl opacity-100 scale-100 translate-y-0 md:bottom-[96px]",
          isMinimized && "hidden",
        )}
      >
        {!expandedOpen && !isOutsideHidden && !isDockedInRightPanel ? (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-rail)] px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <Video
                size={14}
                strokeWidth={1.5}
                className="shrink-0 text-[var(--accent)]"
              />
              <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {currentTrack.title}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Minimize video player"
                onClick={handleMinimize}
                className="mussy-focus-ring flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <Minimize2 size={13} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                aria-label={t.hideVideoNotice}
                title={t.hideVideoNotice}
                onClick={() => setFloatingVideoHidden(true)}
                className="mussy-focus-ring flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={13} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ) : null}

        <div className="relative h-full w-full overflow-hidden">
          {isDockedInRightPanel ? (
            <div className="absolute top-2.5 right-2.5 z-40 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                aria-label="Minimize video player"
                onClick={handleMinimize}
                className="mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/85 backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white"
              >
                <Minimize2 size={12} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label={t.hideVideoNotice}
                title={t.hideVideoNotice}
                onClick={() => setFloatingVideoHidden(true)}
                className="mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/85 backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white"
              >
                <X size={12} strokeWidth={1.75} />
              </button>
            </div>
          ) : null}

          <div
            data-testid="youtube-embed-viewport"
            className={cn(
              "relative min-w-[260px] min-h-[200px] w-full bg-black pointer-events-none select-none",
              expandedOpen || isDockedInRightPanel ? "h-full" : "h-[200px]",
            )}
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
          {/* Transparent interactive overlay that captures clicks to toggle play/pause and prevents YouTube from displaying hover UI */}
          <button
            type="button"
            aria-label={status === "playing" ? "Pause video" : "Play video"}
            onClick={() => usePlayerStore.getState().togglePlayPause()}
            className="mussy-focus-ring absolute inset-0 z-30 h-full w-full cursor-pointer bg-transparent"
          />
        </div>
      </div>

      {isMinimized ? (
        <button
          type="button"
          onClick={handleResume}
          className="mussy-focus-ring fixed right-4 bottom-[128px] z-30 flex items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:border-[var(--accent)] md:bottom-[96px]"
        >
          <Play size={14} strokeWidth={1.5} className="text-[var(--accent)]" />
          <span>{t.youtubePausedResume}</span>
        </button>
      ) : null}
    </>
  );
}
