import { AudioDspGraph } from "@/lib/audio/audio-dsp";
import {
  isCorsEnabledAudioSrc,
  isProxiedStreamUrl,
  shouldUseYouTubeIframe,
} from "@/lib/audio/playback-routing";
import { findSponsorBlockSkipTarget } from "@/lib/audio/sponsorblock";
import { useListeningStatsStore } from "@/stores/listening-stats-store";
import {
  isDevServerProxyAvailable,
  isDirectRustBlocked,
  markDirectRustBlocked,
  resolveYtmAudioStream,
  type ResolvedAudioStream,
} from "@/lib/desktop/audio-stream-bridge";
import {
  listenNativeAudioState,
  listenNativeFallbackTrack,
  nativeAudioGetState,
  nativeAudioPause,
  nativeAudioPlayTrack,
  nativeAudioResume,
  nativeAudioSeek,
  nativeAudioSetDsp,
  nativeAudioSetVolume,
  nativeAudioStop,
  nativeAudioSyncQueue,
  setWebviewMediaSourceActive,
  toNativeTrackMeta,
  type NativeAudioEventPayload,
  type NativeFallbackTrackEvent,
} from "@/lib/desktop/native-audio-bridge";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import {
  useAudioDspStore,
  type AudioDspSettings,
} from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
  type PlayerState,
} from "@/stores/player-store";
import {
  sanitizeMediaUrl,
  type PlaybackDescriptor,
  type PlayerTrack,
} from "@/types/player";

const DESCRIPTOR_CACHE_TTL_MS = 45_000;
const TICK_INTERVAL_MS = 250;
const CROSSFADE_STEP_MS = 50;
const MICRO_FADE_DURATION_MS = 140;
const MICRO_FADE_STEP_MS = 28;
const GAPLESS_PRELOAD_WINDOW_SEC = 10;
const CROSSFADE_PRELOAD_BUFFER_SEC = 4;
const BUFFER_DEBOUNCE_MS = 450;
const PROXIED_STALL_RECOVERY_MS = 6000;
const RETRY_DELAYS_MS = [800, 1600] as const;
const NATIVE_DSP_THROTTLE_MS = 32;
const NATIVE_TRANSPORT_INTENT_TTL_MS = 1500;

function hasDspParamsChanged(
  next: AudioDspSettings,
  prev: AudioDspSettings,
): boolean {
  if (
    next.eqEnabled !== prev.eqEnabled ||
    next.preampDb !== prev.preampDb ||
    next.spatialEnabled !== prev.spatialEnabled ||
    next.spatialWidth !== prev.spatialWidth ||
    next.balance !== prev.balance ||
    next.loudnessEnabled !== prev.loudnessEnabled ||
    next.softFadeEnabled !== prev.softFadeEnabled ||
    next.eightDEnabled !== prev.eightDEnabled ||
    next.eightDDirection !== prev.eightDDirection ||
    next.eightDPeriodSec !== prev.eightDPeriodSec ||
    next.reverbEnabled !== prev.reverbEnabled ||
    next.reverbPreset !== prev.reverbPreset ||
    next.reverbMix !== prev.reverbMix ||
    next.delayEnabled !== prev.delayEnabled ||
    next.delayTimeMs !== prev.delayTimeMs ||
    next.delayFeedback !== prev.delayFeedback ||
    next.delayMix !== prev.delayMix
  ) {
    return true;
  }
  if (next.bands !== prev.bands) {
    if (next.bands.length !== prev.bands.length) return true;
    for (let i = 0; i < next.bands.length; i += 1) {
      if (next.bands[i] !== prev.bands[i]) return true;
    }
  }
  return false;
}

const MEDIA_ERR_NETWORK = 2;
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

export interface AudioEngineOptions {
  createAudio?: () => HTMLAudioElement;
  fetchImpl?: typeof fetch;
}

interface CachedDescriptor {
  descriptor: PlaybackDescriptor;
  cachedAt: number;
  expiresAtMs: number | null;
}

interface CrossfadeState {
  outgoingIndex: 0 | 1;
  incomingIndex: 0 | 1;
  startedAt: number;
  durationMs: number;
  timerId: ReturnType<typeof setInterval>;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function isAbortError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: unknown }).name === "AbortError"
  );
}

function isNotAllowedError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: unknown }).name === "NotAllowedError"
  );
}

function createAbortError(): Error {
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

function readBufferedEndSec(
  audio: HTMLAudioElement,
  currentTimeSec: number,
): number {
  try {
    const buffered = audio.buffered;
    if (!buffered || buffered.length === 0) return 0;

    for (let i = 0; i < buffered.length; i += 1) {
      const start = buffered.start(i);
      const end = buffered.end(i);
      if (currentTimeSec >= start && currentTimeSec <= end) {
        return Number.isFinite(end) ? Math.max(0, end) : 0;
      }
    }

    const lastEnd = buffered.end(buffered.length - 1);
    return Number.isFinite(lastEnd) ? Math.max(0, lastEnd) : 0;
  } catch {
    return 0;
  }
}

function formatMediaErrorMessage(code: number | undefined): string {
  switch (code) {
    case MEDIA_ERR_NETWORK:
      return "Playback failed due to a network error.";
    case MEDIA_ERR_DECODE:
      return "Audio file could not be decoded.";
    case MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "Audio format or stream source is not supported.";
    default:
      return "Unable to play this track.";
  }
}

/**
 * Global dual-deck HTML5 audio engine supporting gapless preloading,
 * equal-power crossfading, network retries, and YouTube mutual exclusion.
 */
export class MussyAudioEngine {
  private readonly createAudioFn?: () => HTMLAudioElement;
  private readonly fetchFn?: typeof fetch;

  private decks: [HTMLAudioElement, HTMLAudioElement] | null = null;
  private deckCleanupFns: Array<() => void> = [];
  private activeDeckIndex: 0 | 1 = 0;
  private deckTrackIds: [string | null, string | null] = [null, null];
  private deckResolvedSrc: [string | null, string | null] = [null, null];
  private pendingSeekByDeck: [number | null, number | null] = [null, null];

  private descriptorCache = new Map<string, CachedDescriptor>();

  private started = false;
  private destroyed = false;
  private unsubscribeStore: (() => void) | null = null;
  private unsubscribeDsp: (() => void) | null = null;
  private dspGraph = new AudioDspGraph();
  private microFadeTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private bufferUiTimer: ReturnType<typeof setTimeout> | null = null;
  private stallRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
  private crossfadeState: CrossfadeState | null = null;

  private activeLoadController: AbortController | null = null;
  private preloadController: AbortController | null = null;
  private loadSeq = 0;
  private preloadSeq = 0;
  private isLoadingActiveDeck = false;

  private preloadedTrackId: string | null = null;
  private preloadedDeckIndex: 0 | 1 | null = null;
  private preloadingTrackId: string | null = null;
  private handedOffTrackId: string | null = null;

  private retryCount = 0;
  private lastHandledSeekSeq = 0;

  private resolvedStreamMeta = new Map<string, ResolvedAudioStream>();
  private skippedSponsorUuidsByTrack = new Map<string, Set<string>>();
  private recordedNativeSponsorSkips = new Set<string>();
  private streamRefreshAttemptedTrackIds = new Set<string>();
  private nativeFailedTrackIds = new Set<string>();
  private rustResolveFailedTrackIds = new Set<string>();
  private directNativeBlockedUntilMs = 0;
  private startEpoch = 0;
  private nativeActive = false;
  private nativeTrackId: string | null = null;
  private pendingNativeTrackId: string | null = null;
  private lastNativeLoadSeq = 0;
  private localNativeTransportIntent: {
    status: "paused" | "playing" | "stopped";
    atMs: number;
  } | null = null;
  private applyingNativeSync = false;
  private clearingSeekRequest = false;
  private nativeDspSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastNativeDspSyncAt = 0;
  private pendingNativeDspSettings: AudioDspSettings | null = null;
  private unsubscribeDesktop: (() => void) | null = null;
  private unlistenNativeState: (() => void) | null = null;
  private unlistenNativeFallback: (() => void) | null = null;
  private onWindowWake: (() => void) | null = null;

  constructor(options: AudioEngineOptions = {}) {
    this.createAudioFn = options.createAudio;
    this.fetchFn = options.fetchImpl;
  }

  private shouldRouteToYouTubeIframe(
    track: PlayerTrack | null | undefined,
  ): boolean {
    const dsp = useAudioDspStore.getState();
    return shouldUseYouTubeIframe(track, {
      isTauri: isTauriRuntime(),
      canUseDevProxy: isDevServerProxyAvailable(),
      directAudioEnabled: dsp.directAudioEnabled,
      preferVideoPlayback: dsp.preferVideoPlayback,
      fallbackTrackIds: dsp.youtubeFallbackTrackIds,
    });
  }

  private applyDeckCorsAttribute(
    deck: HTMLAudioElement,
    safeUrl: string,
  ): void {
    if (isCorsEnabledAudioSrc(safeUrl)) {
      deck.crossOrigin = "anonymous";
    } else if (deck.crossOrigin !== null) {
      deck.crossOrigin = null;
      deck.removeAttribute?.("crossorigin");
    }
  }

  private maybeSkipSponsorBlock(
    track: PlayerTrack,
    currentTimeSec: number,
    durationSec: number,
  ): void {
    if (track.audioSourceType !== "youtube_embed") return;
    const dsp = useAudioDspStore.getState();
    if (!dsp.sponsorBlockEnabled || dsp.activeSponsorSegments.length === 0) {
      return;
    }

    let skippedSet = this.skippedSponsorUuidsByTrack.get(track.id);
    if (!skippedSet) {
      skippedSet = new Set<string>();
      this.skippedSponsorUuidsByTrack.set(track.id, skippedSet);
    }

    const match = findSponsorBlockSkipTarget(
      currentTimeSec,
      dsp.activeSponsorSegments,
      skippedSet,
      durationSec,
    );
    if (!match) return;

    skippedSet.add(match.segment.uuid);
    dsp.setLastSkippedSegmentLabel(match.category);
    useListeningStatsStore
      .getState()
      .recordSponsorSkip(
        Math.max(0, match.segment.endSec - match.segment.startSec),
        match.category,
      );
    this.applySeek(match.seekTargetSec, track, false);
  }

  private handleRoutingOrQualityChange(
    qualityChanged: boolean,
    explicitPreferenceChanged = false,
  ): void {
    if (!this.started || this.destroyed) return;

    const dspStore = useAudioDspStore.getState();

    if (qualityChanged) {
      for (const [id, entry] of this.descriptorCache.entries()) {
        if (
          entry.descriptor.sourceProvider === "youtube_embed" ||
          isProxiedStreamUrl(entry.descriptor.streamUrl)
        ) {
          this.descriptorCache.delete(id);
        }
      }
      this.resolvedStreamMeta.clear();
      this.streamRefreshAttemptedTrackIds.clear();
      this.nativeFailedTrackIds.clear();
      this.rustResolveFailedTrackIds.clear();
      this.clearPreload();
    }

    const store = usePlayerStore.getState();
    const track = store.currentTrack;
    if (!track || track.audioSourceType !== "youtube_embed") {
      return;
    }

    if (
      explicitPreferenceChanged &&
      dspStore.directAudioEnabled &&
      !dspStore.preferVideoPlayback &&
      dspStore.youtubeFallbackTrackIds[track.id]
    ) {
      dspStore.clearYoutubeFallback(track.id);
    }

    const needsIframe = this.shouldRouteToYouTubeIframe(track);
    const activeIndex = this.activeDeckIndex;
    const currentlyPlayingNative =
      this.nativeActive && this.nativeTrackId === track.id;
    const currentlyPlayingOnDeck =
      currentlyPlayingNative ||
      (this.deckTrackIds[activeIndex] === track.id &&
        Boolean(this.deckResolvedSrc[activeIndex]));

    if (needsIframe && currentlyPlayingOnDeck) {
      const resumeSec = Math.max(
        0,
        usePlaybackProgressStore.getState().currentTimeSec,
      );
      if (resumeSec > 1) {
        store.requestSeek(resumeSec, { fade: false });
        this.lastHandledSeekSeq = usePlayerStore.getState().seekRequestSeq;
      }
      useAudioDspStore.getState().setActiveStreamInfo(null);
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
      if (this.nativeActive || this.pendingNativeTrackId !== null) {
        this.localNativeTransportIntent = {
          status: "stopped",
          atMs: Date.now(),
        };
        this.setNativeActiveState(false, null);
        this.pendingNativeTrackId = null;
        void nativeAudioStop();
      }
      if (isTauriRuntime()) {
        void setWebviewMediaSourceActive("html5", false);
      }
      this.stopAndResetAllHtml5(true);
      if (store.status === "error" || store.status === "retrying") {
        store.setStatus("loading");
      }
      return;
    }

    if (
      !needsIframe &&
      (!currentlyPlayingOnDeck || qualityChanged) &&
      (store.status === "playing" ||
        store.status === "loading" ||
        store.status === "buffering")
    ) {
      const resumeSec = Math.max(
        0,
        usePlaybackProgressStore.getState().currentTimeSec,
      );
      void this.loadAndPlayTrack(track, resumeSec, {
        forceRefresh: qualityChanged,
      });
    }
  }

  private getFetch(): typeof fetch {
    if (this.fetchFn) return this.fetchFn;
    if (typeof globalThis.fetch !== "function") {
      throw new Error("Fetch API is unavailable in this environment");
    }
    return globalThis.fetch.bind(globalThis);
  }

  private ensureDecks(): [HTMLAudioElement, HTMLAudioElement] | null {
    if (this.decks) return this.decks;
    if (!this.createAudioFn && typeof window === "undefined") {
      return null;
    }

    const factory =
      this.createAudioFn ??
      (() => {
        if (typeof Audio === "undefined") {
          throw new Error("HTMLAudioElement is unavailable in this environment");
        }
        return new Audio();
      });

    const deckA = factory();
    const deckB = factory();

    // Never assign crossOrigin so third-party streams without CORS headers play
    // while still supporting dual-deck .volume crossfading.
    deckA.preload = "auto";
    deckB.preload = "auto";

    this.decks = [deckA, deckB];
    this.attachDeckListeners(0, deckA);
    this.attachDeckListeners(1, deckB);
    return this.decks;
  }

  private clearBufferTimers(): void {
    if (this.bufferUiTimer !== null) {
      clearTimeout(this.bufferUiTimer);
      this.bufferUiTimer = null;
    }
    if (this.stallRecoveryTimer !== null) {
      clearTimeout(this.stallRecoveryTimer);
      this.stallRecoveryTimer = null;
    }
  }

  private scheduleStallRecovery(deckIndex: 0 | 1, audio: HTMLAudioElement): void {
    if (process.env.NODE_ENV === "test") return;
    const src = this.deckResolvedSrc[deckIndex];
    if (!isProxiedStreamUrl(src)) return;
    if (this.stallRecoveryTimer !== null) return;

    const stalledTrackId = this.deckTrackIds[deckIndex];
    const stalledAtSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

    this.stallRecoveryTimer = setTimeout(() => {
      this.stallRecoveryTimer = null;
      if (this.destroyed || !this.started || deckIndex !== this.activeDeckIndex) {
        return;
      }
      const state = usePlayerStore.getState();
      const track = state.currentTrack;
      if (
        !track ||
        track.id !== stalledTrackId ||
        this.shouldRouteToYouTubeIframe(track) ||
        state.status === "paused" ||
        state.status === "idle" ||
        state.status === "retrying" ||
        audio.paused
      ) {
        return;
      }

      const nowSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      if (nowSec > stalledAtSec + 0.35 && audio.readyState >= 3) {
        return;
      }

      const preservedTime =
        nowSec > 0 ? nowSec : usePlaybackProgressStore.getState().currentTimeSec;
      this.recoverProxiedStream(track, preservedTime);
    }, PROXIED_STALL_RECOVERY_MS);
  }

  private recoverProxiedStream(
    track: PlayerTrack,
    preservedTime: number,
    errorCode?: number,
  ): void {
    this.clearBufferTimers();
    const state = usePlayerStore.getState();
    if (
      !this.streamRefreshAttemptedTrackIds.has(track.id) &&
      track.externalVideoId
    ) {
      this.streamRefreshAttemptedTrackIds.add(track.id);
      this.descriptorCache.delete(track.id);
      markDirectRustBlocked();
      const videoId = track.externalVideoId;
      state.setStatus("retrying");
      void resolveYtmAudioStream(
        videoId,
        useAudioDspStore.getState().audioQuality,
        true,
        { skipRustResolve: true },
      ).then((refreshed) => {
        if (this.destroyed) return;
        const latest = usePlayerStore.getState();
        if (latest.currentTrack?.id !== track.id) return;
        if (refreshed && refreshed.streamUrl) {
          void this.loadAndPlayTrack(track, preservedTime);
          return;
        }
        if (preservedTime > 1) {
          latest.requestSeek(preservedTime, { fade: false });
        }
        useAudioDspStore.getState().setActiveStreamInfo(null);
        useAudioDspStore.getState().markYoutubeFallback(track.id);
      });
      return;
    }

    console.warn(
      `[MussyAudio] Direct stream interrupted on ${track.id} (code=${errorCode ?? "stalled"}); falling back to YouTube IFrame.`,
    );
    if (preservedTime > 1) {
      state.requestSeek(preservedTime, { fade: false });
    }
    useAudioDspStore.getState().setActiveStreamInfo(null);
    useAudioDspStore.getState().markYoutubeFallback(track.id);
  }

  private handleBufferingSignal(
    deckIndex: 0 | 1,
    audio: HTMLAudioElement,
    isStalledEvent: boolean,
  ): void {
    if (this.destroyed || deckIndex !== this.activeDeckIndex) return;
    const state = usePlayerStore.getState();
    if (
      this.shouldRouteToYouTubeIframe(state.currentTrack) ||
      state.status === "paused" ||
      state.status === "idle" ||
      state.status === "retrying"
    ) {
      return;
    }

    if (isStalledEvent) {
      const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const bufferedEnd = readBufferedEndSec(audio, current);
      if (bufferedEnd > current + 1.5) {
        return;
      }
    }

    this.scheduleStallRecovery(deckIndex, audio);

    if (process.env.NODE_ENV === "test" && !isStalledEvent) {
      state.setStatus("buffering");
      return;
    }

    if (state.status === "buffering" || this.bufferUiTimer !== null) {
      return;
    }

    this.bufferUiTimer = setTimeout(() => {
      this.bufferUiTimer = null;
      if (this.destroyed || deckIndex !== this.activeDeckIndex) return;
      const latest = usePlayerStore.getState();
      if (
        this.shouldRouteToYouTubeIframe(latest.currentTrack) ||
        latest.status === "paused" ||
        latest.status === "idle" ||
        latest.status === "retrying" ||
        latest.status === "error"
      ) {
        return;
      }
      if (!audio.paused && audio.readyState < 3) {
        latest.setStatus("buffering");
      }
    }, BUFFER_DEBOUNCE_MS);
  }

  private attachDeckListeners(deckIndex: 0 | 1, audio: HTMLAudioElement): void {
    const onWaiting = () => {
      this.handleBufferingSignal(deckIndex, audio, false);
    };

    const onStalled = () => {
      this.handleBufferingSignal(deckIndex, audio, true);
    };

    const onPlayingOrCanPlay = () => {
      if (this.destroyed || deckIndex !== this.activeDeckIndex) return;
      this.clearBufferTimers();
      const state = usePlayerStore.getState();
      if (this.shouldRouteToYouTubeIframe(state.currentTrack)) return;

      if (
        state.status === "loading" ||
        state.status === "buffering" ||
        state.status === "retrying"
      ) {
        if (!audio.paused || state.status === "loading" || state.status === "buffering") {
          this.retryCount = 0;
          state.setStatus("playing");
        }
      }
    };

    const onPlaying = () => {
      if (this.destroyed || deckIndex !== this.activeDeckIndex) return;
      this.clearBufferTimers();
      const state = usePlayerStore.getState();
      if (this.shouldRouteToYouTubeIframe(state.currentTrack)) return;
      this.retryCount = 0;
      if (state.status !== "paused" && state.status !== "idle") {
        state.setStatus("playing");
      }
    };

    const onLoadedMetadata = () => {
      if (this.destroyed) return;
      const pendingSeek = this.pendingSeekByDeck[deckIndex];
      if (pendingSeek !== null) {
        this.pendingSeekByDeck[deckIndex] = null;
        try {
          const duration =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration
              : null;
          audio.currentTime =
            duration !== null ? Math.min(duration, Math.max(0, pendingSeek)) : Math.max(0, pendingSeek);
        } catch {
          // Ignore seek failures before media buffer is seekable
        }
      }

      if (deckIndex !== this.activeDeckIndex) return;
      const state = usePlayerStore.getState();
      if (
        !state.currentTrack ||
        this.shouldRouteToYouTubeIframe(state.currentTrack)
      ) {
        return;
      }
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        usePlaybackProgressStore.getState().setProgress({
          trackId: state.currentTrack.id,
          durationSec: audio.duration,
        });
      }
    };

    const onEnded = () => {
      this.handleDeckEnded(deckIndex);
    };

    const onError = () => {
      this.handleDeckError(deckIndex, audio);
    };

    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("stalled", onStalled);
    audio.addEventListener("canplay", onPlayingOrCanPlay);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("durationchange", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    this.deckCleanupFns.push(() => {
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("stalled", onStalled);
      audio.removeEventListener("canplay", onPlayingOrCanPlay);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("durationchange", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    });
  }

  private setNativeActiveState(active: boolean, trackId: string | null): void {
    this.nativeActive = active;
    this.nativeTrackId = active ? trackId : null;
    useAudioDspStore.getState().setNativeAudioActive(active);
  }

  private clearNativeDspSyncTimer(): void {
    if (this.nativeDspSyncTimer !== null) {
      clearTimeout(this.nativeDspSyncTimer);
      this.nativeDspSyncTimer = null;
    }
    this.pendingNativeDspSettings = null;
  }

  private syncNativeDspNow(settings: AudioDspSettings): void {
    if (!isTauriRuntime()) return;
    this.clearNativeDspSyncTimer();
    this.lastNativeDspSyncAt = Date.now();
    void nativeAudioSetDsp(settings);
  }

  private scheduleNativeDspSync(settings: AudioDspSettings): void {
    if (!isTauriRuntime()) return;
    const now = Date.now();
    if (
      process.env.NODE_ENV === "test" ||
      now - this.lastNativeDspSyncAt >= NATIVE_DSP_THROTTLE_MS
    ) {
      this.syncNativeDspNow(settings);
      return;
    }
    this.pendingNativeDspSettings = settings;
    if (this.nativeDspSyncTimer !== null) return;
    const waitMs = Math.max(
      4,
      NATIVE_DSP_THROTTLE_MS - (now - this.lastNativeDspSyncAt),
    );
    this.nativeDspSyncTimer = setTimeout(() => {
      this.nativeDspSyncTimer = null;
      const latest = this.pendingNativeDspSettings;
      this.pendingNativeDspSettings = null;
      if (latest && !this.destroyed && this.started) {
        this.lastNativeDspSyncAt = Date.now();
        void nativeAudioSetDsp(latest);
      }
    }, waitMs);
  }

  public isNativeAudioActive(): boolean {
    return this.nativeActive;
  }

  public async reconcileNativeState(): Promise<void> {
    if (!this.started || this.destroyed || !isTauriRuntime()) return;
    if (this.isLoadingActiveDeck) return;
    const snap = await nativeAudioGetState();
    if (!snap || this.destroyed || !this.started || this.isLoadingActiveDeck) {
      return;
    }
    this.handleNativeAudioStateEvent({
      ...snap,
      isResync: true,
    });
  }

  /**
   * Starts listening to `usePlayerStore` and activates the 250ms playback tick.
   * Safe no-op on server when no `createAudio` factory is supplied.
   */
  public start(): void {
    if (this.started) return;
    const decks = this.ensureDecks();
    if (!decks) return;

    this.destroyed = false;
    this.started = true;
    this.startEpoch += 1;
    const myStartEpoch = this.startEpoch;
    this.lastNativeLoadSeq = 0;
    this.localNativeTransportIntent = null;
    this.pendingNativeTrackId = null;

    const initial = usePlayerStore.getState();
    this.lastHandledSeekSeq = initial.seekRequestSeq;

    this.unsubscribeStore = usePlayerStore.subscribe((next, prev) => {
      this.syncWithStore(next, prev);
    });

    const dspState = useAudioDspStore.getState();
    dspState.hydrate();
    this.dspGraph.applySettings(useAudioDspStore.getState());
    this.unsubscribeDsp = useAudioDspStore.subscribe((next, prev) => {
      const dspChanged = hasDspParamsChanged(next, prev);
      if (dspChanged) {
        this.dspGraph.applySettings(next);
        if (isTauriRuntime()) {
          this.scheduleNativeDspSync(next);
        }
      }
      if (
        isTauriRuntime() &&
        (next.audioQuality !== prev.audioQuality ||
          next.sponsorBlockEnabled !== prev.sponsorBlockEnabled ||
          next.sponsorBlockCategories !== prev.sponsorBlockCategories)
      ) {
        this.pushQueueSnapshotToNative(usePlayerStore.getState());
      }
      const qualityChanged = next.audioQuality !== prev.audioQuality;
      const explicitPreferenceChanged =
        qualityChanged ||
        next.directAudioEnabled !== prev.directAudioEnabled ||
        next.preferVideoPlayback !== prev.preferVideoPlayback;
      const fallbackChanged =
        next.youtubeFallbackTrackIds !== prev.youtubeFallbackTrackIds;
      if (explicitPreferenceChanged || fallbackChanged) {
        this.handleRoutingOrQualityChange(
          qualityChanged,
          explicitPreferenceChanged,
        );
      }
    });

    if (isTauriRuntime()) {
      void nativeAudioSetVolume(initial.volume, initial.isMuted);
      this.syncNativeDspNow(useAudioDspStore.getState());
      this.pushQueueSnapshotToNative(initial);

      this.unsubscribeDesktop = useDesktopStore.subscribe((next, prev) => {
        if (next.discordRpcEnabled !== prev.discordRpcEnabled) {
          this.pushQueueSnapshotToNative(usePlayerStore.getState());
        }
      });

      void listenNativeAudioState((ev) => {
        if (this.destroyed || myStartEpoch !== this.startEpoch) return;
        this.handleNativeAudioStateEvent(ev);
      }).then((fn) => {
        if (this.destroyed || myStartEpoch !== this.startEpoch) {
          fn();
        } else {
          this.unlistenNativeState = fn;
          if (process.env.NODE_ENV !== "test") {
            void this.reconcileNativeState();
          }
        }
      });

      void listenNativeFallbackTrack((ev) => {
        if (this.destroyed || myStartEpoch !== this.startEpoch) return;
        this.handleNativeFallbackEvent(ev);
      }).then((fn) => {
        if (this.destroyed || myStartEpoch !== this.startEpoch) {
          fn();
        } else {
          this.unlistenNativeFallback = fn;
        }
      });

      const onWake = () => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "hidden"
        ) {
          return;
        }
        void this.reconcileNativeState();
      };
      this.onWindowWake = onWake;
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onWake);
      }
      if (typeof window !== "undefined") {
        window.addEventListener("focus", onWake);
      }
    }

    this.tickTimer = setInterval(() => {
      this.onTick();
    }, TICK_INTERVAL_MS);

    if (
      initial.currentTrack &&
      !this.shouldRouteToYouTubeIframe(initial.currentTrack) &&
      (initial.status === "playing" || initial.status === "loading")
    ) {
      this.syncWithStore(initial, null);
    } else {
      const master = initial.isMuted ? 0 : clampUnit(initial.volume);
      const activeDeck = this.getActiveDeck();
      if (activeDeck) {
        activeDeck.volume = master;
        activeDeck.muted = initial.isMuted;
      }
    }
  }

  /**
   * Stops playback, cancels timers/in-flight requests, and detaches listeners.
   */
  public destroy(): void {
    this.destroyed = true;
    this.started = false;
    this.startEpoch += 1;

    this.clearNativeDspSyncTimer();

    if (this.onWindowWake) {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", this.onWindowWake);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", this.onWindowWake);
      }
      this.onWindowWake = null;
    }

    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }

    if (this.unsubscribeDsp) {
      this.unsubscribeDsp();
      this.unsubscribeDsp = null;
    }

    if (this.unsubscribeDesktop) {
      this.unsubscribeDesktop();
      this.unsubscribeDesktop = null;
    }

    if (this.unlistenNativeState) {
      this.unlistenNativeState();
      this.unlistenNativeState = null;
    }
    if (this.unlistenNativeFallback) {
      this.unlistenNativeFallback();
      this.unlistenNativeFallback = null;
    }
    if (this.nativeActive || this.pendingNativeTrackId !== null) {
      this.setNativeActiveState(false, null);
      this.pendingNativeTrackId = null;
      void nativeAudioStop();
    } else {
      useAudioDspStore.getState().setNativeAudioActive(false);
    }
    if (isTauriRuntime()) {
      void setWebviewMediaSourceActive("html5", false);
    }

    this.cancelMicroFade();
    this.dspGraph.destroy();

    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }

    this.clearBufferTimers();
    this.clearRetryTimer();
    this.cancelCrossfade(false);
    this.abortPendingLoads();

    if (this.decks) {
      this.resetDeck(0, this.decks[0]);
      this.resetDeck(1, this.decks[1]);
    }

    for (const cleanup of this.deckCleanupFns) {
      cleanup();
    }
    this.deckCleanupFns = [];
    this.decks = null;
    this.descriptorCache.clear();
    this.resolvedStreamMeta.clear();
    this.skippedSponsorUuidsByTrack.clear();
    this.recordedNativeSponsorSkips.clear();
    this.streamRefreshAttemptedTrackIds.clear();
    this.nativeFailedTrackIds.clear();
    this.rustResolveFailedTrackIds.clear();
    this.directNativeBlockedUntilMs = 0;
    this.lastNativeLoadSeq = 0;
    this.localNativeTransportIntent = null;
    this.pendingNativeTrackId = null;
    this.clearingSeekRequest = false;
    this.handedOffTrackId = null;
  }

  public getDecks(): readonly [HTMLAudioElement, HTMLAudioElement] | null {
    return this.decks;
  }

  public getActiveDeckIndex(): 0 | 1 {
    return this.activeDeckIndex;
  }

  public getActiveDeck(): HTMLAudioElement | null {
    return this.decks ? this.decks[this.activeDeckIndex] : null;
  }

  public getInactiveDeck(): HTMLAudioElement | null {
    if (!this.decks) return null;
    return this.decks[this.activeDeckIndex === 0 ? 1 : 0];
  }

  /**
   * Resolves a fresh or <=45s cached playback descriptor from `/api/tracks/[id]/playback-url`.
   */
  public async resolveDescriptor(
    track: PlayerTrack,
    signal?: AbortSignal,
    options?: { skipRustResolve?: boolean; forceRefresh?: boolean },
  ): Promise<PlaybackDescriptor> {
    if (signal?.aborted) {
      throw createAbortError();
    }

    if (
      (track.id.startsWith("local:url:") || track.id.startsWith("local:file:")) &&
      track.externalStreamUrl
    ) {
      const safeLocal = sanitizeMediaUrl(track.externalStreamUrl);
      if (!safeLocal) {
        throw new Error("Imported audio stream URL is invalid.");
      }
      return {
        trackId: track.id,
        sourceType: "external_licensed",
        streamUrl: safeLocal,
        videoId: null,
        mimeType: null,
        sourceProvider: track.sourceProvider,
        licenseType: track.licenseType,
        licenseAttribution: track.licenseAttribution ?? "Added from Link",
        expiresAt: null,
      };
    }

    if (track.audioSourceType === "youtube_embed") {
      if (this.shouldRouteToYouTubeIframe(track) || !track.externalVideoId) {
        return {
          trackId: track.id,
          sourceType: "youtube_embed",
          streamUrl: null,
          videoId: track.externalVideoId ?? null,
          mimeType: null,
          sourceProvider: track.sourceProvider,
          licenseType: track.licenseType,
          licenseAttribution:
            track.licenseAttribution ?? "YouTube Music / Embedded",
          expiresAt: null,
        };
      }

      const now = Date.now();
      const cachedDirect = this.descriptorCache.get(track.id);
      if (
        !options?.forceRefresh &&
        cachedDirect &&
        now - cachedDirect.cachedAt < DESCRIPTOR_CACHE_TTL_MS &&
        (cachedDirect.expiresAtMs === null || now < cachedDirect.expiresAtMs) &&
        cachedDirect.descriptor.sourceType !== "youtube_embed"
      ) {
        return cachedDirect.descriptor;
      }

      const quality = useAudioDspStore.getState().audioQuality;
      const resolved = await resolveYtmAudioStream(
        track.externalVideoId,
        quality,
        options?.forceRefresh ?? false,
        options?.skipRustResolve ? { skipRustResolve: true } : undefined,
      );
      if (signal?.aborted) {
        throw createAbortError();
      }

      if (resolved && resolved.streamUrl) {
        const safeProxy = sanitizeMediaUrl(resolved.streamUrl);
        if (safeProxy) {
          console.info(
            `[MussyAudio] Direct stream resolved (${track.externalVideoId}): ${resolved.codec} ${resolved.bitrateKbps} kbps itag=${resolved.itag}`,
          );
          this.resolvedStreamMeta.set(track.id, resolved);
          const directDescriptor: PlaybackDescriptor = {
            trackId: track.id,
            sourceType: "external_licensed",
            streamUrl: safeProxy,
            videoId: track.externalVideoId,
            mimeType: resolved.mimeType,
            sourceProvider: track.sourceProvider,
            licenseType: track.licenseType,
            licenseAttribution: `YouTube Music · ${resolved.codec.toUpperCase()} ${resolved.bitrateKbps} kbps`,
            expiresAt: resolved.expiresAtMs
              ? new Date(resolved.expiresAtMs).toISOString()
              : null,
          };
          this.descriptorCache.set(track.id, {
            descriptor: directDescriptor,
            cachedAt: now,
            expiresAtMs: resolved.expiresAtMs,
          });
          return directDescriptor;
        }
      }

      console.warn(
        `[MussyAudio] Direct stream unavailable for ${track.externalVideoId} (quality=${quality}); falling back to YouTube IFrame.`,
      );
      // Automatic silent fallback to YouTube IFrame when direct extraction fails
      useAudioDspStore.getState().markYoutubeFallback(track.id);
      return {
        trackId: track.id,
        sourceType: "youtube_embed",
        streamUrl: null,
        videoId: track.externalVideoId,
        mimeType: null,
        sourceProvider: track.sourceProvider,
        licenseType: track.licenseType,
        licenseAttribution:
          track.licenseAttribution ?? "YouTube Music / Embedded",
        expiresAt: null,
      };
    }

    const now = Date.now();
    const cached = this.descriptorCache.get(track.id);
    if (
      cached &&
      now - cached.cachedAt < DESCRIPTOR_CACHE_TTL_MS &&
      (cached.expiresAtMs === null || now < cached.expiresAtMs)
    ) {
      return cached.descriptor;
    }

    const fetchImpl = this.getFetch();
    const response = await fetchImpl(
      `/api/tracks/${encodeURIComponent(track.id)}/playback-url`,
      {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: track.title.slice(0, 200),
          artistName: track.artistName.slice(0, 200),
        }),
        signal,
      },
    );

    if (signal?.aborted) {
      throw createAbortError();
    }

    const payload = (await response.json().catch(() => null)) as {
      data?: PlaybackDescriptor | null;
      error?: { message?: string } | null;
    } | null;

    if (!response.ok || !payload?.data) {
      throw new Error(
        payload?.error?.message ||
          `Playback source unavailable (HTTP ${response.status})`,
      );
    }

    const descriptor = payload.data;
    const parsedExpiry = descriptor.expiresAt
      ? Date.parse(descriptor.expiresAt)
      : Number.NaN;
    const expiresAtMs = Number.isFinite(parsedExpiry) ? parsedExpiry : null;

    this.descriptorCache.set(track.id, {
      descriptor,
      cachedAt: Date.now(),
      expiresAtMs,
    });

    return descriptor;
  }

  public seekTo(sec: number): void {
    const state = usePlayerStore.getState();
    if (
      !state.currentTrack ||
      this.shouldRouteToYouTubeIframe(state.currentTrack)
    ) {
      return;
    }
    this.applySeek(sec, state.currentTrack);
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private abortPendingLoads(): void {
    if (this.activeLoadController) {
      this.activeLoadController.abort();
      this.activeLoadController = null;
    }
    if (this.preloadController) {
      this.preloadController.abort();
      this.preloadController = null;
    }
    this.isLoadingActiveDeck = false;
    this.preloadingTrackId = null;
  }

  private resetDeck(index: 0 | 1, audio: HTMLAudioElement): void {
    if (index === this.activeDeckIndex) {
      this.clearBufferTimers();
    }
    const hadSource =
      this.deckResolvedSrc[index] !== null || Boolean(audio.src);
    if (hadSource) {
      try {
        audio.pause();
      } catch {
        // Ignore pause errors in minimal environments
      }
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors on unloaded media
      }
      audio.removeAttribute?.("src");
      audio.src = "";
      try {
        audio.load?.();
      } catch {
        // Ignore load errors on reset
      }
    }
    this.deckTrackIds[index] = null;
    this.deckResolvedSrc[index] = null;
    this.pendingSeekByDeck[index] = null;
  }

  private clearPreload(): void {
    if (this.preloadController) {
      this.preloadController.abort();
      this.preloadController = null;
    }
    this.preloadSeq += 1;
    this.preloadingTrackId = null;

    if (
      this.preloadedDeckIndex !== null &&
      this.preloadedDeckIndex !== this.activeDeckIndex &&
      this.decks
    ) {
      this.resetDeck(this.preloadedDeckIndex, this.decks[this.preloadedDeckIndex]);
    }
    this.preloadedTrackId = null;
    this.preloadedDeckIndex = null;
  }

  private cancelCrossfade(resetOutgoingDeck: boolean): void {
    if (!this.crossfadeState) return;
    clearInterval(this.crossfadeState.timerId);
    const { outgoingIndex, incomingIndex } = this.crossfadeState;
    this.crossfadeState = null;

    if (this.decks) {
      const state = usePlayerStore.getState();
      const master = state.isMuted ? 0 : clampUnit(state.volume);
      this.decks[incomingIndex].volume = master;
      this.decks[incomingIndex].muted = state.isMuted;

      if (resetOutgoingDeck && outgoingIndex !== this.activeDeckIndex) {
        this.resetDeck(outgoingIndex, this.decks[outgoingIndex]);
      }
    }
  }

  private stopAndResetAllHtml5(abortRequests: boolean): void {
    this.clearRetryTimer();
    this.cancelCrossfade(true);
    if (abortRequests) {
      this.loadSeq += 1;
      this.abortPendingLoads();
    }
    this.clearPreload();
    this.handedOffTrackId = null;
    if (this.decks) {
      this.resetDeck(0, this.decks[0]);
      this.resetDeck(1, this.decks[1]);
    }
  }

  private applyCrossfadeVolumes(
    masterVolume: number,
    isMuted: boolean,
    progress?: number,
  ): void {
    const cf = this.crossfadeState;
    if (!cf || !this.decks) return;

    const t =
      progress !== undefined
        ? Math.min(1, Math.max(0, progress))
        : cf.durationMs > 0
          ? Math.min(1, Math.max(0, (Date.now() - cf.startedAt) / cf.durationMs))
          : 1;

    const angle = t * (Math.PI / 2);
    const outGain = Math.cos(angle);
    const inGain = Math.sin(angle);

    const outgoingDeck = this.decks[cf.outgoingIndex];
    const incomingDeck = this.decks[cf.incomingIndex];

    outgoingDeck.volume = clampUnit(masterVolume * outGain);
    incomingDeck.volume = clampUnit(masterVolume * inGain);
    outgoingDeck.muted = isMuted;
    incomingDeck.muted = isMuted;
  }

  private clearSeekRequestSafely(): void {
    this.clearingSeekRequest = true;
    try {
      usePlayerStore.getState().clearSeekRequest();
    } finally {
      this.clearingSeekRequest = false;
    }
  }

  private applySeek(
    targetSec: number,
    track: PlayerTrack,
    fade = false,
  ): void {
    const safeTarget = Number.isFinite(targetSec) ? Math.max(0, targetSec) : 0;

    if (this.nativeActive && this.nativeTrackId === track.id) {
      const progressDur = usePlaybackProgressStore.getState().durationSec;
      const nativeDur =
        Number.isFinite(progressDur) && progressDur > 0
          ? progressDur
          : track.durationSec;
      const clampedNative =
        nativeDur > 0 ? Math.min(nativeDur, safeTarget) : safeTarget;
      void nativeAudioSeek(clampedNative);
      usePlaybackProgressStore.getState().setProgress({
        trackId: track.id,
        currentTimeSec: clampedNative,
      });
      this.clearSeekRequestSafely();
      return;
    }

    const activeDeck = this.getActiveDeck();
    const deckDuration =
      activeDeck && Number.isFinite(activeDeck.duration) && activeDeck.duration > 0
        ? activeDeck.duration
        : track.durationSec;
    const clamped =
      deckDuration > 0 ? Math.min(deckDuration, safeTarget) : safeTarget;

    const shouldFade =
      fade &&
      process.env.NODE_ENV !== "test" &&
      Boolean(activeDeck && this.deckResolvedSrc[this.activeDeckIndex]) &&
      !activeDeck!.paused &&
      activeDeck!.volume > 0.01 &&
      this.crossfadeState === null;

    if (shouldFade && activeDeck) {
      this.cancelMicroFade();
      const startVol = clampUnit(activeDeck.volume);
      const fadeOutMs = 180;
      const fadeInMs = 220;
      let phase: "out" | "in" = "out";
      let phaseStartedAt = Date.now();
      const expectedTrackId = track.id;

      usePlaybackProgressStore.getState().setProgress({
        trackId: track.id,
        currentTimeSec: clamped,
      });
      this.clearSeekRequestSafely();

      this.microFadeTimer = setInterval(() => {
        if (this.destroyed || this.crossfadeState !== null) {
          this.cancelMicroFade();
          return;
        }
        const latest = usePlayerStore.getState();
        if (
          latest.currentTrack?.id !== expectedTrackId ||
          latest.status === "paused" ||
          latest.status === "idle"
        ) {
          this.cancelMicroFade();
          return;
        }
        const liveTarget = latest.isMuted ? 0 : clampUnit(latest.volume);
        const now = Date.now();

        if (phase === "out") {
          const ratio = Math.min(1, (now - phaseStartedAt) / fadeOutMs);
          activeDeck.volume = clampUnit(startVol * (1 - ratio));
          if (ratio >= 1) {
            this.pendingSeekByDeck[this.activeDeckIndex] = clamped;
            try {
              activeDeck.currentTime = clamped;
              this.pendingSeekByDeck[this.activeDeckIndex] = null;
            } catch {
              // Keep pendingSeekByDeck so loadedmetadata applies it once seekable
            }
            phase = "in";
            phaseStartedAt = now;
          }
        } else {
          const ratio = Math.min(1, (now - phaseStartedAt) / fadeInMs);
          activeDeck.volume = clampUnit(liveTarget * ratio);
          if (ratio >= 1) {
            this.cancelMicroFade();
            activeDeck.volume = liveTarget;
          }
        }
      }, MICRO_FADE_STEP_MS);
      return;
    }

    if (activeDeck && this.deckResolvedSrc[this.activeDeckIndex]) {
      this.pendingSeekByDeck[this.activeDeckIndex] = clamped;
      try {
        activeDeck.currentTime = clamped;
        this.pendingSeekByDeck[this.activeDeckIndex] = null;
        if (usePlayerStore.getState().status === "playing" && activeDeck.paused) {
          void activeDeck.play().catch(() => {});
        }
      } catch {
        // Keep pendingSeekByDeck so loadedmetadata applies it once seekable
      }
    }

    usePlaybackProgressStore.getState().setProgress({
      trackId: track.id,
      currentTimeSec: clamped,
    });
    this.clearSeekRequestSafely();
  }

  private pushQueueSnapshotToNative(state: PlayerState): void {
    if (!isTauriRuntime()) return;
    const dsp = useAudioDspStore.getState();
    const desktop = useDesktopStore.getState();
    // Avoid prematurely shifting Rust's active queueIndex while a new track load is pending
    const activeNativeIdx =
      this.nativeActive &&
      this.nativeTrackId &&
      state.currentTrack?.id !== this.nativeTrackId
        ? state.queue.findIndex((t) => t.id === this.nativeTrackId)
        : -1;
    const syncedQueueIndex =
      activeNativeIdx >= 0 ? activeNativeIdx : state.queueIndex;

    void nativeAudioSyncQueue({
      queue: state.queue.map(toNativeTrackMeta),
      queueIndex: syncedQueueIndex,
      repeatMode: state.repeatMode,
      shuffle: state.shuffle,
      shuffledOrder: state.shuffledOrder,
      crossfadeSeconds: state.crossfadeSeconds,
      gaplessEnabled: state.gaplessEnabled,
      audioQuality: dsp.audioQuality,
      sponsorBlockEnabled: dsp.sponsorBlockEnabled,
      sponsorBlockCategories: dsp.sponsorBlockCategories,
      discordEnabled: desktop.discordRpcEnabled,
      sleepAfterTrack: state.sleepAfterTrack,
      sleepTimerEndsAt: state.sleepTimerEndsAt,
    });
  }

  private handleNativeAudioStateEvent(ev: NativeAudioEventPayload): void {
    if (this.destroyed) {
      return;
    }

    if (typeof ev.loadSeq === "number" && ev.loadSeq > 0) {
      if (ev.loadSeq < this.lastNativeLoadSeq) {
        return;
      }
    }

    if (!ev.active || !ev.trackId) {
      if (this.isLoadingActiveDeck && this.pendingNativeTrackId !== null) {
        return;
      }
      if (this.nativeActive) {
        this.setNativeActiveState(false, null);
        if (!this.deckResolvedSrc[this.activeDeckIndex]) {
          useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
        }
      }
      if (ev.sleepTimerTriggered) {
        this.applyingNativeSync = true;
        try {
          usePlayerStore.setState({
            sleepTimerEndsAt: null,
            sleepAfterTrack: false,
            status: "paused",
          });
        } finally {
          this.applyingNativeSync = false;
        }
      }
      return;
    }

    const store = usePlayerStore.getState();

    // Guard 1: Ignore stale ticks when queue is empty / idle (except explicit tray resync with known queue track)
    if (!store.currentTrack || store.status === "idle") {
      if (!(ev.isResync && store.queue.some((t) => t.id === ev.trackId))) {
        return;
      }
    }

    // Guard 2: Respect local transport stop intent during async IPC settlement
    if (this.localNativeTransportIntent) {
      const intent = this.localNativeTransportIntent;
      const ageMs = Date.now() - intent.atMs;
      if (
        intent.status === "stopped" &&
        !ev.isResync &&
        !ev.trackChanged &&
        ageMs < NATIVE_TRANSPORT_INTENT_TTL_MS
      ) {
        return;
      }
      if (ev.isResync || ev.trackChanged || ageMs >= NATIVE_TRANSPORT_INTENT_TTL_MS) {
        this.localNativeTransportIntent = null;
      }
    }

    // Guard 3: Never let stale 200ms ticks hijack an in-flight JS load or HTML5 fallback
    if (this.isLoadingActiveDeck) {
      if (this.pendingNativeTrackId === null) {
        // Loading via HTML5/WebPO after native failed; ignore stale native ticks
        if (!ev.isResync) {
          return;
        }
      } else if (ev.trackId !== this.pendingNativeTrackId) {
        // Still resolving pendingNativeTrackId; ignore ticks from the outgoing track
        if (
          !(
            ev.trackChanged &&
            typeof ev.loadSeq === "number" &&
            ev.loadSeq > this.lastNativeLoadSeq
          )
        ) {
          return;
        }
      }
    } else if (!this.nativeActive && !ev.trackChanged && !ev.isResync) {
      // Native was explicitly deactivated (HTML5/IFrame/stop); ignore stray monitor ticks
      return;
    }

    // Guard 4: Never accept non-autonomous ticks for a different track than store.currentTrack
    const isTrackMatch = store.currentTrack?.id === ev.trackId;
    const isAutonomousSwitch = (ev.trackChanged || ev.isResync) && !isTrackMatch;
    if (!isTrackMatch && !isAutonomousSwitch) {
      return;
    }

    // Guard 5: Respect YouTube IFrame routing and validate autonomous switch target in queue
    let matchedTrack: PlayerTrack | null = store.currentTrack;
    let matchedIdx = store.queueIndex;
    if (isAutonomousSwitch) {
      const idxByHint =
        typeof ev.queueIndex === "number" &&
        store.queue[ev.queueIndex]?.id === ev.trackId
          ? ev.queueIndex
          : -1;
      const resolvedIdx =
        idxByHint >= 0
          ? idxByHint
          : store.queue.findIndex((t) => t.id === ev.trackId);
      if (resolvedIdx < 0 || !store.queue[resolvedIdx]) {
        return;
      }
      matchedTrack = store.queue[resolvedIdx] ?? null;
      matchedIdx = resolvedIdx;
    }

    if (matchedTrack && this.shouldRouteToYouTubeIframe(matchedTrack)) {
      return;
    }

    if (typeof ev.loadSeq === "number" && ev.loadSeq > this.lastNativeLoadSeq) {
      this.lastNativeLoadSeq = ev.loadSeq;
    }

    this.setNativeActiveState(true, ev.trackId);
    this.deckTrackIds[this.activeDeckIndex] = ev.trackId;
    if (this.crossfadeState) {
      this.cancelCrossfade(true);
    }

    const dsp = useAudioDspStore.getState();

    if (
      ev.streamInfo &&
      (dsp.activeStreamInfo?.itag !== ev.streamInfo.itag ||
        dsp.activeStreamInfo?.codec !== ev.streamInfo.codec ||
        dsp.activeStreamInfo?.bitrateKbps !== ev.streamInfo.bitrateKbps ||
        dsp.activeStreamInfo?.streamUrl !== ev.streamInfo.streamUrl)
    ) {
      dsp.setActiveStreamInfo(ev.streamInfo);
    }
    if (!dsp.dspActiveForCurrentTrack) {
      dsp.setDspActiveForCurrentTrack(true);
    }

    const nextSegments = Array.isArray(ev.sponsorSegments)
      ? ev.sponsorSegments
      : [];
    if (isAutonomousSwitch || ev.trackChanged) {
      dsp.setActiveSponsorSegments(nextSegments);
      dsp.setLastSkippedSegmentLabel(ev.lastSkippedSponsor ?? null);
    } else {
      if (
        nextSegments.length > 0 &&
        (dsp.activeSponsorSegments.length !== nextSegments.length ||
          dsp.activeSponsorSegments[0]?.uuid !== nextSegments[0]?.uuid)
      ) {
        dsp.setActiveSponsorSegments(nextSegments);
      }
      if (
        ev.lastSkippedSponsor &&
        dsp.lastSkippedSegmentLabel !== ev.lastSkippedSponsor
      ) {
        dsp.setLastSkippedSegmentLabel(ev.lastSkippedSponsor);
      }
    }

    if (ev.lastSkippedSponsor) {
      const skipKey = `${ev.trackId}:${ev.lastSkippedSponsor}`;
      if (!this.recordedNativeSponsorSkips.has(skipKey)) {
        this.recordedNativeSponsorSkips.add(skipKey);
        const matchedSeg = nextSegments.find(
          (s) => s.category === ev.lastSkippedSponsor,
        );
        const savedSec = matchedSeg
          ? Math.max(0, matchedSeg.endSec - matchedSeg.startSec)
          : 0;
        useListeningStatsStore
          .getState()
          .recordSponsorSkip(savedSec, ev.lastSkippedSponsor);
      }
    }

    const validStatus =
      ev.status === "playing" ||
      ev.status === "paused" ||
      ev.status === "loading" ||
      ev.status === "buffering" ||
      ev.status === "idle" ||
      ev.status === "error"
        ? ev.status
        : null;

    // Guard 6: Do not let a pre-command monitor tick undo an in-flight local Pause/Resume
    let suppressStatusSync = false;
    if (this.localNativeTransportIntent && validStatus) {
      if (validStatus === this.localNativeTransportIntent.status) {
        this.localNativeTransportIntent = null;
      } else if (
        !ev.isResync &&
        !ev.trackChanged &&
        Date.now() - this.localNativeTransportIntent.atMs <
          NATIVE_TRANSPORT_INTENT_TTL_MS
      ) {
        suppressStatusSync = true;
      }
    }
    if (ev.pendingTrackId && ev.pendingTrackId !== ev.trackId) {
      suppressStatusSync = true;
    }

    const effectiveStatus = ev.sleepTimerTriggered ? "paused" : validStatus;
    const needsStatusSync =
      !suppressStatusSync &&
      effectiveStatus !== null &&
      store.status !== effectiveStatus;

    if (isAutonomousSwitch || needsStatusSync || ev.sleepTimerTriggered) {
      this.applyingNativeSync = true;
      try {
        const sleepPatch = ev.sleepTimerTriggered
          ? { sleepTimerEndsAt: null, sleepAfterTrack: false }
          : {};
        if (isAutonomousSwitch && matchedTrack) {
          const transitionReason: "manual" | "ended" | "crossfade" =
            ev.transitionReason === "crossfade"
              ? "crossfade"
              : ev.transitionReason === "manual"
                ? "manual"
                : "ended";
          const transitionSource:
            | "play"
            | "next"
            | "prev"
            | "jump"
            | "ended"
            | "crossfade" =
            ev.transitionReason === "crossfade"
              ? "crossfade"
              : ev.transitionReason === "manual"
                ? "next"
                : "ended";
          usePlayerStore.setState({
            currentTrack: matchedTrack,
            queueIndex: matchedIdx,
            status: effectiveStatus ?? store.status,
            errorMessage: null,
            lastTransitionReason: transitionReason,
            lastTransitionSource: transitionSource,
            ...sleepPatch,
          });
          usePlaybackProgressStore
            .getState()
            .resetProgress(
              ev.durationSec || matchedTrack.durationSec,
              matchedTrack.id,
            );
        } else if (needsStatusSync && effectiveStatus) {
          usePlayerStore.setState({
            status: effectiveStatus,
            ...sleepPatch,
          });
        } else if (ev.sleepTimerTriggered) {
          usePlayerStore.setState(sleepPatch);
        }
      } finally {
        this.applyingNativeSync = false;
      }
    }

    if (usePlayerStore.getState().currentTrack?.id === ev.trackId) {
      usePlaybackProgressStore.getState().setProgress({
        trackId: ev.trackId,
        currentTimeSec: ev.positionSec,
        durationSec: ev.durationSec > 0 ? ev.durationSec : undefined,
        bufferedSec: ev.bufferedSec,
      });
    }
  }

  private handleNativeFallbackEvent(ev: NativeFallbackTrackEvent): void {
    if (this.destroyed) return;
    if (ev.reason === "SUPERSEDED") {
      return;
    }

    const store = usePlayerStore.getState();
    const idxByHint =
      typeof ev.queueIndex === "number" &&
      store.queue[ev.queueIndex]?.id === ev.trackId
        ? ev.queueIndex
        : -1;
    const targetIdx =
      idxByHint >= 0
        ? idxByHint
        : store.queue.findIndex((t) => t.id === ev.trackId);
    const fallbackTrack = targetIdx >= 0 ? store.queue[targetIdx] : undefined;
    if (!fallbackTrack) return;

    // Ignore stale fallback for an older track while a newer manual load is already in flight
    if (
      this.isLoadingActiveDeck &&
      this.pendingNativeTrackId !== null &&
      this.pendingNativeTrackId !== fallbackTrack.id
    ) {
      return;
    }

    this.setNativeActiveState(false, null);
    this.pendingNativeTrackId = null;
    this.deckTrackIds[this.activeDeckIndex] = null;
    this.nativeFailedTrackIds.add(fallbackTrack.id);

    if (
      ev.reason === "NATIVE_RESOLVE_FAILED" ||
      ev.reason === "STREAM_RESOLVE_FAILED"
    ) {
      this.rustResolveFailedTrackIds.add(fallbackTrack.id);
    }
    if (ev.reason === "STREAM_RESOLVE_FAILED") {
      useAudioDspStore.getState().markYoutubeFallback(fallbackTrack.id);
    }

    if (store.currentTrack?.id === fallbackTrack.id) {
      if (ev.reason !== "STREAM_RESOLVE_FAILED") {
        const resumeSec =
          ev.reason === "NATIVE_DECODE_ERROR"
            ? Math.max(0, usePlaybackProgressStore.getState().currentTimeSec)
            : 0;
        void this.loadAndPlayTrack(fallbackTrack, resumeSec, {
          queueIndex: targetIdx,
        });
      }
      return;
    }
    store.jumpToQueueIndex(targetIdx);
  }

  private syncWithStore(next: PlayerState, prev: PlayerState | null): void {
    if (
      !this.started ||
      this.destroyed ||
      this.applyingNativeSync ||
      this.clearingSeekRequest
    ) {
      return;
    }
    const decks = this.ensureDecks();
    if (!decks) return;

    if (isTauriRuntime()) {
      if (
        prev === null ||
        next.volume !== prev.volume ||
        next.isMuted !== prev.isMuted
      ) {
        void nativeAudioSetVolume(next.volume, next.isMuted);
      }
      if (
        prev === null ||
        next.queue !== prev.queue ||
        next.queueIndex !== prev.queueIndex ||
        next.repeatMode !== prev.repeatMode ||
        next.shuffle !== prev.shuffle ||
        next.shuffledOrder !== prev.shuffledOrder ||
        next.crossfadeSeconds !== prev.crossfadeSeconds ||
        next.gaplessEnabled !== prev.gaplessEnabled ||
        next.sleepAfterTrack !== prev.sleepAfterTrack ||
        next.sleepTimerEndsAt !== prev.sleepTimerEndsAt
      ) {
        this.pushQueueSnapshotToNative(next);
      }
    }

    const masterVolume = next.isMuted ? 0 : clampUnit(next.volume);
    if (this.crossfadeState) {
      this.applyCrossfadeVolumes(masterVolume, next.isMuted);
    } else {
      const activeDeck = decks[this.activeDeckIndex];
      activeDeck.volume = masterVolume;
      activeDeck.muted = next.isMuted;
    }

    if (!next.currentTrack || next.status === "idle") {
      this.lastHandledSeekSeq = next.seekRequestSeq;
      useAudioDspStore.getState().setActiveStreamInfo(null);
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
      if (this.nativeActive || this.pendingNativeTrackId !== null) {
        this.localNativeTransportIntent = {
          status: "stopped",
          atMs: Date.now(),
        };
        this.setNativeActiveState(false, null);
        this.pendingNativeTrackId = null;
        void nativeAudioStop();
      }
      if (isTauriRuntime()) {
        void setWebviewMediaSourceActive("html5", false);
      }
      this.stopAndResetAllHtml5(true);
      return;
    }

    if (this.shouldRouteToYouTubeIframe(next.currentTrack)) {
      // Preserve seekTargetSec for YouTubeEmbedDeck while updating sequence cursor
      this.lastHandledSeekSeq = next.seekRequestSeq;
      useAudioDspStore.getState().setActiveStreamInfo(null);
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
      if (this.nativeActive || this.pendingNativeTrackId !== null) {
        this.localNativeTransportIntent = {
          status: "stopped",
          atMs: Date.now(),
        };
        this.setNativeActiveState(false, null);
        this.pendingNativeTrackId = null;
        void nativeAudioStop();
      }
      if (isTauriRuntime()) {
        void setWebviewMediaSourceActive("html5", false);
      }
      this.stopAndResetAllHtml5(true);
      return;
    }

    if (
      !isTauriRuntime() &&
      (next.status === "loading" || next.status === "playing")
    ) {
      this.dspGraph.warmUp();
    }

    // Check seamless crossfade/gapless handoff BEFORE loading or reloading
    if (
      this.handedOffTrackId !== null &&
      next.currentTrack.id === this.handedOffTrackId
    ) {
      this.handedOffTrackId = null;
      this.lastHandledSeekSeq = next.seekRequestSeq;

      if (next.status === "loading") {
        usePlayerStore.getState().setStatus("playing");
      } else if (next.status === "paused") {
        this.cancelCrossfade(true);
        decks[this.activeDeckIndex].pause();
      }
      return;
    }

    if (
      next.seekRequestSeq !== this.lastHandledSeekSeq &&
      next.seekTargetSec !== null
    ) {
      this.lastHandledSeekSeq = next.seekRequestSeq;
      this.applySeek(
        next.seekTargetSec,
        next.currentTrack,
        next.seekMode === "fade",
      );
    }

    const activeIndex = this.activeDeckIndex;
    const activeDeck = decks[activeIndex];
    const currentDeckTrackId = this.deckTrackIds[activeIndex];
    const currentDeckSrc = this.deckResolvedSrc[activeIndex];

    const trackChanged = currentDeckTrackId !== next.currentTrack.id;
    const forcedTrackRestart =
      next.status === "loading" &&
      prev !== null &&
      (prev.status !== "loading" || prev.currentTrack?.id !== next.currentTrack.id);

    if (
      !trackChanged &&
      this.nativeActive &&
      this.nativeTrackId === next.currentTrack.id
    ) {
      if (forcedTrackRestart) {
        this.localNativeTransportIntent = {
          status: "playing",
          atMs: Date.now(),
        };
        void nativeAudioSeek(0);
        void nativeAudioResume();
        return;
      }
      if (next.status === "paused" && prev?.status !== "paused") {
        this.localNativeTransportIntent = {
          status: "paused",
          atMs: Date.now(),
        };
        void nativeAudioPause();
        return;
      }
      if (
        next.status === "playing" &&
        prev !== null &&
        prev.status !== "playing" &&
        prev.status !== "loading"
      ) {
        this.localNativeTransportIntent = {
          status: "playing",
          atMs: Date.now(),
        };
        void nativeAudioResume();
        return;
      }
      return;
    }

    if (trackChanged || (forcedTrackRestart && (!currentDeckSrc || prev?.status === "error"))) {
      this.clearRetryTimer();
      this.cancelCrossfade(true);
      this.clearPreload();

      if (next.status === "paused" || next.status === "error") {
        if (this.nativeActive || this.pendingNativeTrackId !== null) {
          this.localNativeTransportIntent = {
            status: "stopped",
            atMs: Date.now(),
          };
          this.setNativeActiveState(false, null);
          this.pendingNativeTrackId = null;
          void nativeAudioStop();
        }
        if (currentDeckTrackId !== next.currentTrack.id) {
          this.resetDeck(activeIndex, activeDeck);
        }
        return;
      }

      if (
        trackChanged &&
        !this.nativeActive &&
        next.lastTransitionSource === "next" &&
        next.lastTransitionReason !== "ended" &&
        next.crossfadeSeconds > 0 &&
        (next.status === "loading" || next.status === "playing") &&
        currentDeckTrackId !== null &&
        currentDeckSrc !== null &&
        !activeDeck.paused
      ) {
        const outDur =
          Number.isFinite(activeDeck.duration) && activeDeck.duration > 0
            ? activeDeck.duration
            : prev?.currentTrack?.durationSec ?? 0;
        const effectiveCrossfade =
          outDur > 0
            ? Math.min(next.crossfadeSeconds, Math.max(1.5, outDur * 0.25))
            : next.crossfadeSeconds;

        if (
          outDur > effectiveCrossfade + 1 &&
          outDur - activeDeck.currentTime > effectiveCrossfade + 1
        ) {
          try {
            activeDeck.currentTime = Math.max(0, outDur - effectiveCrossfade);
          } catch {
            // Ignore seek errors on outgoing deck
          }
        }

        const incomingIndex: 0 | 1 = activeIndex === 0 ? 1 : 0;
        const incomingDeck = decks[incomingIndex];
        incomingDeck.volume = 0;
        incomingDeck.muted = next.isMuted;
        activeDeck.volume = masterVolume;
        activeDeck.muted = next.isMuted;

        const timerId = setInterval(() => {
          this.tickCrossfade();
        }, CROSSFADE_STEP_MS);
        this.crossfadeState = {
          outgoingIndex: activeIndex,
          incomingIndex,
          startedAt: Date.now(),
          durationMs: Math.round(effectiveCrossfade * 1000),
          timerId,
        };
        this.activeDeckIndex = incomingIndex;
        void this.loadAndPlayTrack(next.currentTrack, 0, {
          queueIndex: next.queueIndex,
        });
        return;
      }

      if (next.status === "loading" || next.status === "playing") {
        const progress = usePlaybackProgressStore.getState();
        const resumeSec = !trackChanged
          ? progress.currentTimeSec
          : this.deckTrackIds[this.activeDeckIndex] === null &&
              progress.trackId === next.currentTrack.id &&
              progress.currentTimeSec > 0
            ? progress.currentTimeSec
            : 0;
        const shouldNativeCrossfade =
          trackChanged &&
          this.nativeActive &&
          next.lastTransitionSource === "next" &&
          next.lastTransitionReason !== "ended" &&
          next.crossfadeSeconds > 0;
        void this.loadAndPlayTrack(next.currentTrack, resumeSec, {
          useCrossfade: shouldNativeCrossfade,
          queueIndex: next.queueIndex,
        });
      }
      return;
    }

    if (forcedTrackRestart && currentDeckSrc) {
      this.clearRetryTimer();
      this.cancelCrossfade(true);
      this.retryCount = 0;
      activeDeck.currentTime = 0;
      void this.playDeck(activeDeck, next.currentTrack.id);
      return;
    }

    if (next.status === "paused") {
      this.clearRetryTimer();
      this.cancelCrossfade(true);
      if (this.nativeActive || this.pendingNativeTrackId !== null) {
        this.localNativeTransportIntent = {
          status: "paused",
          atMs: Date.now(),
        };
        void nativeAudioPause();
      }
      this.softPauseDeck(activeDeck);
      if (isTauriRuntime()) {
        void setWebviewMediaSourceActive("html5", false);
      }
      return;
    }

    if (
      next.status === "playing" &&
      currentDeckTrackId === next.currentTrack.id &&
      currentDeckSrc &&
      activeDeck.paused &&
      !this.isLoadingActiveDeck
    ) {
      void this.playDeck(activeDeck, next.currentTrack.id);
    }
  }

  private cancelMicroFade(): void {
    if (this.microFadeTimer !== null) {
      clearInterval(this.microFadeTimer);
      this.microFadeTimer = null;
    }
  }

  private isSameOriginAudioSrc(src: string | null): boolean {
    return isCorsEnabledAudioSrc(src);
  }

  private maybeAttachDspForDeck(deck: HTMLAudioElement): void {
    if (process.env.NODE_ENV === "test") return;
    const src = this.deckResolvedSrc[this.activeDeckIndex] ?? deck.src;
    if (this.isSameOriginAudioSrc(src)) {
      this.dspGraph.warmUp();
      const attached = this.dspGraph.attachElement(deck);
      if (attached) {
        this.dspGraph.resume();
        this.dspGraph.applySettings(useAudioDspStore.getState());
      }
      useAudioDspStore.getState().setDspActiveForCurrentTrack(attached);
    } else {
      useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
    }
  }

  private softPauseDeck(deck: HTMLAudioElement): void {
    this.cancelMicroFade();
    const dsp = useAudioDspStore.getState();
    if (
      process.env.NODE_ENV === "test" ||
      !dsp.softFadeEnabled ||
      deck.paused ||
      deck.volume <= 0.01
    ) {
      deck.pause();
      return;
    }

    const startVol = clampUnit(deck.volume);
    const startedAt = Date.now();
    this.microFadeTimer = setInterval(() => {
      if (this.destroyed || usePlayerStore.getState().status !== "paused") {
        this.cancelMicroFade();
        return;
      }
      const ratio = Math.min(1, (Date.now() - startedAt) / MICRO_FADE_DURATION_MS);
      deck.volume = clampUnit(startVol * (1 - ratio));
      if (ratio >= 1) {
        this.cancelMicroFade();
        deck.pause();
        const latest = usePlayerStore.getState();
        deck.volume = latest.isMuted ? 0 : clampUnit(latest.volume);
      }
    }, MICRO_FADE_STEP_MS);
  }

  private softFadeInDeck(deck: HTMLAudioElement): void {
    this.cancelMicroFade();
    const dsp = useAudioDspStore.getState();
    const state = usePlayerStore.getState();
    const targetVol = state.isMuted ? 0 : clampUnit(state.volume);
    if (
      process.env.NODE_ENV === "test" ||
      !dsp.softFadeEnabled ||
      this.crossfadeState !== null ||
      targetVol <= 0.01
    ) {
      deck.volume = targetVol;
      return;
    }

    deck.volume = 0;
    const startedAt = Date.now();
    this.microFadeTimer = setInterval(() => {
      if (this.destroyed || this.crossfadeState !== null) {
        this.cancelMicroFade();
        return;
      }
      const latest = usePlayerStore.getState();
      if (latest.status === "paused" || latest.status === "idle") {
        this.cancelMicroFade();
        return;
      }
      const currentTarget = latest.isMuted ? 0 : clampUnit(latest.volume);
      const ratio = Math.min(1, (Date.now() - startedAt) / MICRO_FADE_DURATION_MS);
      deck.volume = clampUnit(currentTarget * ratio);
      if (ratio >= 1) {
        this.cancelMicroFade();
        deck.volume = currentTarget;
      }
    }, MICRO_FADE_STEP_MS);
  }

  private async loadAndPlayTrack(
    track: PlayerTrack,
    initialPositionSec = 0,
    options: {
      forceRefresh?: boolean;
      useCrossfade?: boolean;
      queueIndex?: number | null;
    } = {},
  ): Promise<void> {
    const decks = this.ensureDecks();
    if (!decks || this.destroyed) return;

    this.loadSeq += 1;
    const mySeq = this.loadSeq;
    this.retryCount = 0;

    if (this.activeLoadController) {
      this.activeLoadController.abort();
    }
    const controller = new AbortController();
    this.activeLoadController = controller;
    this.isLoadingActiveDeck = true;

    const deckIndex = this.activeDeckIndex;
    const deck = decks[deckIndex];
    this.resetDeck(deckIndex, deck);
    this.deckTrackIds[deckIndex] = track.id;

    let skipRustResolve =
      this.rustResolveFailedTrackIds.has(track.id) ||
      (track.audioSourceType === "youtube_embed" && isDirectRustBlocked());

    const skipNativeForDirectCliff =
      track.audioSourceType === "youtube_embed" &&
      Date.now() < this.directNativeBlockedUntilMs;

    try {
      // Level 2: Prefer Pure-Rust Symphonia + CPAL WASAPI playback inside Tauri desktop so
      // WebView2 Audio/Media pipelines stay idle and the main window can safely TrySuspend in Tray.
      // Skip doomed Rust direct-profile probes on YouTube tracks when direct clients already tripped
      // YouTube's 1.5MB/EOF PoToken cliff (local files still go straight through Native Rust).
      if (
        isTauriRuntime() &&
        !this.shouldRouteToYouTubeIframe(track) &&
        !this.nativeFailedTrackIds.has(track.id) &&
        !skipNativeForDirectCliff
      ) {
        const dspState = useAudioDspStore.getState();
        const storeBeforeNative = usePlayerStore.getState();
        const resolvedQueueIndex =
          options.queueIndex !== undefined
            ? options.queueIndex
            : storeBeforeNative.queue[storeBeforeNative.queueIndex]?.id ===
                track.id
              ? storeBeforeNative.queueIndex
              : storeBeforeNative.queue.findIndex((t) => t.id === track.id);

        this.pendingNativeTrackId = track.id;
        this.localNativeTransportIntent = null;

        const nativeRes = await nativeAudioPlayTrack({
          track: toNativeTrackMeta(track),
          initialPositionSec:
            Number.isFinite(initialPositionSec) && initialPositionSec > 0
              ? initialPositionSec
              : 0,
          quality: dspState.audioQuality,
          forceRefresh: options.forceRefresh ?? false,
          useCrossfade: options.useCrossfade ?? false,
          queueIndex:
            resolvedQueueIndex !== null && resolvedQueueIndex >= 0
              ? resolvedQueueIndex
              : null,
        });

        if (
          this.destroyed ||
          mySeq !== this.loadSeq ||
          controller.signal.aborted ||
          nativeRes?.fallbackReason === "SUPERSEDED"
        ) {
          if (this.pendingNativeTrackId === track.id && mySeq === this.loadSeq) {
            this.pendingNativeTrackId = null;
          }
          return;
        }

        if (typeof nativeRes?.loadSeq === "number" && nativeRes.loadSeq > 0) {
          this.lastNativeLoadSeq = Math.max(
            this.lastNativeLoadSeq,
            nativeRes.loadSeq,
          );
        }
        this.pendingNativeTrackId = null;

        const latestAfterNative = usePlayerStore.getState();
        if (
          latestAfterNative.currentTrack?.id !== track.id ||
          latestAfterNative.status === "idle"
        ) {
          if (nativeRes?.ok) {
            this.localNativeTransportIntent = {
              status: "stopped",
              atMs: Date.now(),
            };
            this.setNativeActiveState(false, null);
            void nativeAudioStop();
          }
          return;
        }

        if (latestAfterNative.status === "paused") {
          if (nativeRes?.ok) {
            this.cancelCrossfade(true);
            this.setNativeActiveState(true, track.id);
            this.deckTrackIds[deckIndex] = track.id;
            this.deckResolvedSrc[deckIndex] = null;
            this.resetDeck(deckIndex === 0 ? 1 : 0, decks[deckIndex === 0 ? 1 : 0]);
            void setWebviewMediaSourceActive("html5", false);
            dspState.setActiveStreamInfo(nativeRes.streamInfo ?? null);
            dspState.setDspActiveForCurrentTrack(true);
            this.syncNativeDspNow(useAudioDspStore.getState());
            if (
              Number.isFinite(nativeRes.durationSec) &&
              nativeRes.durationSec > 0
            ) {
              usePlaybackProgressStore.getState().setProgress({
                trackId: track.id,
                durationSec: nativeRes.durationSec,
              });
            }
            this.localNativeTransportIntent = {
              status: "paused",
              atMs: Date.now(),
            };
            void nativeAudioPause();
          }
          return;
        }

        if (nativeRes?.ok) {
          this.cancelCrossfade(true);
          this.setNativeActiveState(true, track.id);
          this.deckTrackIds[deckIndex] = track.id;
          this.deckResolvedSrc[deckIndex] = null;
          this.resetDeck(deckIndex === 0 ? 1 : 0, decks[deckIndex === 0 ? 1 : 0]);
          void setWebviewMediaSourceActive("html5", false);
          dspState.setActiveStreamInfo(nativeRes.streamInfo ?? null);
          dspState.setDspActiveForCurrentTrack(true);
          this.syncNativeDspNow(useAudioDspStore.getState());
          if (
            Number.isFinite(nativeRes.durationSec) &&
            nativeRes.durationSec > 0
          ) {
            usePlaybackProgressStore.getState().setProgress({
              trackId: track.id,
              durationSec: nativeRes.durationSec,
            });
          }
          if (
            latestAfterNative.status === "loading" ||
            latestAfterNative.status === "retrying"
          ) {
            latestAfterNative.setStatus("playing");
          }
          return;
        }

        const reason = nativeRes?.fallbackReason ?? "";
        if (
          reason === "UNSUPPORTED_CODEC_OPUS" ||
          reason.startsWith("UNSUPPORTED_CODEC") ||
          reason.startsWith("UNSUPPORTED_CONTAINER") ||
          reason === "UNSUPPORTED_SOURCE"
        ) {
          this.nativeFailedTrackIds.add(track.id);
        }
        if (
          reason === "NATIVE_RESOLVE_FAILED" ||
          reason === "STREAM_RESOLVE_FAILED"
        ) {
          this.rustResolveFailedTrackIds.add(track.id);
          skipRustResolve = true;
          if (
            reason === "NATIVE_RESOLVE_FAILED" &&
            track.audioSourceType === "youtube_embed"
          ) {
            this.directNativeBlockedUntilMs = Date.now() + 20 * 60_000;
            markDirectRustBlocked();
          }
        }
        if (this.nativeActive) {
          this.localNativeTransportIntent = {
            status: "stopped",
            atMs: Date.now(),
          };
          this.setNativeActiveState(false, null);
          void nativeAudioStop();
        }
      }

      const descriptor = await this.resolveDescriptor(track, controller.signal, {
        skipRustResolve,
        forceRefresh: options.forceRefresh,
      });
      if (this.destroyed || mySeq !== this.loadSeq || controller.signal.aborted) {
        return;
      }

      const storeState = usePlayerStore.getState();
      if (
        storeState.currentTrack?.id !== track.id ||
        storeState.status === "paused" ||
        storeState.status === "idle"
      ) {
        return;
      }

      if (descriptor.sourceType === "youtube_embed") {
        this.cancelCrossfade(true);
        useAudioDspStore.getState().setActiveStreamInfo(null);
        useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
        this.resetDeck(deckIndex, deck);
        return;
      }

      const safeUrl = sanitizeMediaUrl(descriptor.streamUrl);
      if (!safeUrl) {
        storeState.setStatus("error", "Playback stream URL is invalid.");
        return;
      }

      useAudioDspStore
        .getState()
        .setActiveStreamInfo(this.resolvedStreamMeta.get(track.id) ?? null);

      const isCrossfadeIncoming =
        this.crossfadeState !== null &&
        this.crossfadeState.incomingIndex === deckIndex;
      const masterVolume = storeState.isMuted ? 0 : clampUnit(storeState.volume);
      this.applyDeckCorsAttribute(deck, safeUrl);
      deck.preload = "auto";
      if (!isCrossfadeIncoming) {
        deck.volume = masterVolume;
      }
      deck.muted = storeState.isMuted;
      this.deckResolvedSrc[deckIndex] = safeUrl;
      deck.src = safeUrl;
      deck.load?.();

      const seekTarget =
        Number.isFinite(initialPositionSec) && initialPositionSec > 0
          ? initialPositionSec
          : 0;
      if (seekTarget > 0) {
        this.pendingSeekByDeck[deckIndex] = seekTarget;
        try {
          deck.currentTime = seekTarget;
          if (deck.readyState >= 1) {
            this.pendingSeekByDeck[deckIndex] = null;
          }
        } catch {
          // Will apply on loadedmetadata
        }
      }

      await this.playDeck(deck, track.id, mySeq);
    } catch (err) {
      if (isAbortError(err) || this.destroyed || mySeq !== this.loadSeq) {
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Unable to resolve playback stream.";
      if (usePlayerStore.getState().currentTrack?.id === track.id) {
        usePlayerStore.getState().setStatus("error", message);
      }
    } finally {
      if (mySeq === this.loadSeq) {
        this.isLoadingActiveDeck = false;
        if (this.pendingNativeTrackId === track.id) {
          this.pendingNativeTrackId = null;
        }
        if (this.activeLoadController === controller) {
          this.activeLoadController = null;
        }
      }
    }
  }

  private async playDeck(
    deck: HTMLAudioElement,
    expectedTrackId?: string,
    expectedSeq?: number,
  ): Promise<void> {
    try {
      this.cancelMicroFade();
      this.maybeAttachDspForDeck(deck);
      const shouldFadeIn =
        process.env.NODE_ENV !== "test" &&
        useAudioDspStore.getState().softFadeEnabled &&
        this.crossfadeState === null &&
        deck.paused;
      if (shouldFadeIn) {
        deck.volume = 0;
      }
      await Promise.resolve(deck.play());
      this.dspGraph.resume();
      if (
        this.crossfadeState !== null &&
        this.decks &&
        this.decks[this.crossfadeState.incomingIndex] === deck
      ) {
        this.crossfadeState.startedAt = Date.now();
      }
      if (shouldFadeIn && !this.destroyed) {
        this.softFadeInDeck(deck);
      }
      if (this.destroyed) return;
      if (expectedSeq !== undefined && expectedSeq !== this.loadSeq) return;

      const currentState = usePlayerStore.getState();
      if (expectedTrackId && currentState.currentTrack?.id !== expectedTrackId) {
        return;
      }

      if (currentState.status === "paused" || currentState.status === "idle") {
        deck.pause();
        if (isTauriRuntime()) {
          void setWebviewMediaSourceActive("html5", false);
        }
        return;
      }

      if (isTauriRuntime()) {
        void setWebviewMediaSourceActive("html5", true);
      }

      if (
        currentState.status === "loading" ||
        currentState.status === "retrying"
      ) {
        currentState.setStatus("playing");
      }
    } catch (err) {
      if (this.destroyed || isAbortError(err)) return;
      if (expectedSeq !== undefined && expectedSeq !== this.loadSeq) return;

      const currentState = usePlayerStore.getState();
      if (expectedTrackId && currentState.currentTrack?.id !== expectedTrackId) {
        return;
      }

      if (isNotAllowedError(err)) {
        currentState.setStatus("paused", null);
        return;
      }

      const message =
        err instanceof Error && err.message ? err.message : "Playback failed.";
      currentState.setStatus("error", message);
    }
  }

  private onTick(): void {
    if (!this.started || this.destroyed || !this.decks || this.nativeActive) return;

    const state = usePlayerStore.getState();
    const activeTrack = state.currentTrack;
    if (!activeTrack || this.shouldRouteToYouTubeIframe(activeTrack)) {
      return;
    }

    if (state.status !== "playing" && state.status !== "buffering") {
      return;
    }

    if (this.deckTrackIds[this.activeDeckIndex] !== activeTrack.id) {
      return;
    }

    const activeDeck = this.decks[this.activeDeckIndex];
    if (activeDeck.paused) {
      return;
    }

    const currentTime =
      Number.isFinite(activeDeck.currentTime) && activeDeck.currentTime >= 0
        ? activeDeck.currentTime
        : 0;
    const duration =
      Number.isFinite(activeDeck.duration) && activeDeck.duration > 0
        ? activeDeck.duration
        : activeTrack.durationSec;
    const bufferedSec = readBufferedEndSec(activeDeck, currentTime);

    usePlaybackProgressStore.getState().setProgress({
      trackId: activeTrack.id,
      currentTimeSec: currentTime,
      durationSec: duration,
      bufferedSec,
    });

    this.maybeSkipSponsorBlock(activeTrack, currentTime, duration);

    if (duration <= 0 || this.crossfadeState) {
      return;
    }

    const nextInfo = state.getNextTrackInfo("ended");
    if (
      !nextInfo ||
      nextInfo.track.id === activeTrack.id ||
      this.shouldRouteToYouTubeIframe(nextInfo.track) ||
      state.repeatMode === "one" ||
      state.sleepAfterTrack
    ) {
      if (this.preloadedTrackId !== null || this.preloadingTrackId !== null) {
        this.clearPreload();
      }
      return;
    }

    if (
      (this.preloadedTrackId !== null &&
        this.preloadedTrackId !== nextInfo.track.id) ||
      (this.preloadingTrackId !== null &&
        this.preloadingTrackId !== nextInfo.track.id)
    ) {
      this.clearPreload();
    }

    const remaining = Math.max(0, duration - currentTime);
    const shouldCrossfade =
      state.crossfadeSeconds > 0 && duration > state.crossfadeSeconds * 2;

    if (shouldCrossfade) {
      if (remaining <= state.crossfadeSeconds + CROSSFADE_PRELOAD_BUFFER_SEC) {
        void this.ensurePreloaded(nextInfo.track);
      }
      if (
        remaining <= state.crossfadeSeconds &&
        remaining > 0.05 &&
        this.preloadedTrackId === nextInfo.track.id &&
        this.preloadedDeckIndex !== null
      ) {
        this.startCrossfade(nextInfo.track, state.crossfadeSeconds);
      }
      return;
    }

    if (state.gaplessEnabled && remaining <= GAPLESS_PRELOAD_WINDOW_SEC) {
      void this.ensurePreloaded(nextInfo.track);
    }
  }

  private async ensurePreloaded(track: PlayerTrack): Promise<void> {
    if (!this.decks || this.destroyed) return;
    if (
      this.preloadedTrackId === track.id ||
      this.preloadingTrackId === track.id
    ) {
      return;
    }

    this.preloadSeq += 1;
    const mySeq = this.preloadSeq;
    if (this.preloadController) {
      this.preloadController.abort();
    }
    const controller = new AbortController();
    this.preloadController = controller;
    this.preloadingTrackId = track.id;

    const targetIndex: 0 | 1 = this.activeDeckIndex === 0 ? 1 : 0;
    const targetDeck = this.decks[targetIndex];

    try {
      const descriptor = await this.resolveDescriptor(track, controller.signal);
      if (this.destroyed || mySeq !== this.preloadSeq || controller.signal.aborted) {
        return;
      }
      if (descriptor.sourceType === "youtube_embed") {
        return;
      }

      const safeUrl = sanitizeMediaUrl(descriptor.streamUrl);
      if (!safeUrl) return;

      // Ensure targetIndex is still the inactive deck before assigning
      if (targetIndex === this.activeDeckIndex) return;

      this.applyDeckCorsAttribute(targetDeck, safeUrl);
      targetDeck.preload = "auto";
      targetDeck.volume = 0;
      targetDeck.src = safeUrl;
      targetDeck.load?.();

      this.deckTrackIds[targetIndex] = track.id;
      this.deckResolvedSrc[targetIndex] = safeUrl;
      this.preloadedTrackId = track.id;
      this.preloadedDeckIndex = targetIndex;
    } catch {
      // Preload failures are non-fatal; normal load will handle fallback/retry
    } finally {
      if (mySeq === this.preloadSeq) {
        this.preloadingTrackId = null;
        if (this.preloadController === controller) {
          this.preloadController = null;
        }
      }
    }
  }

  private startCrossfade(
    nextTrack: PlayerTrack,
    crossfadeSeconds: number,
  ): void {
    if (!this.decks || this.preloadedDeckIndex === null) return;

    const outgoingIndex = this.activeDeckIndex;
    const incomingIndex = this.preloadedDeckIndex;
    if (outgoingIndex === incomingIndex) return;

    const outgoingDeck = this.decks[outgoingIndex];
    const incomingDeck = this.decks[incomingIndex];

    this.preloadedTrackId = null;
    this.preloadedDeckIndex = null;
    this.preloadingTrackId = null;

    const state = usePlayerStore.getState();
    const masterVolume = state.isMuted ? 0 : clampUnit(state.volume);

    incomingDeck.volume = 0;
    incomingDeck.muted = state.isMuted;
    outgoingDeck.volume = masterVolume;
    outgoingDeck.muted = state.isMuted;
    this.retryCount = 0;

    const startedAt = Date.now();
    const durationMs = crossfadeSeconds * 1000;
    const timerId = setInterval(() => {
      this.tickCrossfade();
    }, CROSSFADE_STEP_MS);

    this.crossfadeState = {
      outgoingIndex,
      incomingIndex,
      startedAt,
      durationMs,
      timerId,
    };

    // Promote incoming deck and mark handedOffTrackId BEFORE notifying store
    this.activeDeckIndex = incomingIndex;
    this.handedOffTrackId = nextTrack.id;

    void this.playDeck(incomingDeck, nextTrack.id);
    state.nextTrack("crossfade");
  }

  private tickCrossfade(): void {
    const cf = this.crossfadeState;
    if (!cf || !this.decks || this.destroyed) return;

    const elapsed = Math.max(0, Date.now() - cf.startedAt);
    const t = cf.durationMs > 0 ? Math.min(1, elapsed / cf.durationMs) : 1;

    const state = usePlayerStore.getState();
    const master = state.isMuted ? 0 : clampUnit(state.volume);
    this.applyCrossfadeVolumes(master, state.isMuted, t);

    if (t >= 1) {
      clearInterval(cf.timerId);
      this.crossfadeState = null;

      const incomingDeck = this.decks[cf.incomingIndex];
      incomingDeck.volume = master;
      incomingDeck.muted = state.isMuted;

      if (cf.outgoingIndex !== this.activeDeckIndex) {
        this.resetDeck(cf.outgoingIndex, this.decks[cf.outgoingIndex]);
      }
    }
  }

  private handleDeckEnded(deckIndex: 0 | 1): void {
    if (!this.started || this.destroyed || !this.decks) return;
    if (deckIndex !== this.activeDeckIndex) return;

    const state = usePlayerStore.getState();
    if (
      !state.currentTrack ||
      this.shouldRouteToYouTubeIframe(state.currentTrack)
    ) {
      return;
    }

    if (state.sleepAfterTrack || state.repeatMode === "one") {
      state.nextTrack("ended");
      return;
    }

    const nextInfo = state.getNextTrackInfo("ended");
    if (
      nextInfo &&
      state.gaplessEnabled &&
      this.preloadedTrackId === nextInfo.track.id &&
      this.preloadedDeckIndex !== null &&
      !this.shouldRouteToYouTubeIframe(nextInfo.track)
    ) {
      const incomingIndex = this.preloadedDeckIndex;
      const outgoingIndex = this.activeDeckIndex;
      const incomingDeck = this.decks[incomingIndex];
      const outgoingDeck = this.decks[outgoingIndex];

      this.preloadedTrackId = null;
      this.preloadedDeckIndex = null;
      this.preloadingTrackId = null;
      this.retryCount = 0;

      this.resetDeck(outgoingIndex, outgoingDeck);

      const masterVolume = state.isMuted ? 0 : clampUnit(state.volume);
      incomingDeck.volume = masterVolume;
      incomingDeck.muted = state.isMuted;

      // Mark handedOffTrackId BEFORE notifying usePlayerStore
      this.activeDeckIndex = incomingIndex;
      this.handedOffTrackId = nextInfo.track.id;

      void this.playDeck(incomingDeck, nextInfo.track.id);
      state.nextTrack("ended");
      return;
    }

    state.nextTrack("ended");
  }

  private handleDeckError(deckIndex: 0 | 1, audio: HTMLAudioElement): void {
    if (!this.started || this.destroyed) return;
    if (deckIndex !== this.activeDeckIndex) return;

    const state = usePlayerStore.getState();
    const track = state.currentTrack;
    if (!track || this.shouldRouteToYouTubeIframe(track)) return;
    if (state.status === "paused" || state.status === "idle") return;

    const currentSrc = this.deckResolvedSrc[deckIndex];
    if (track.audioSourceType === "youtube_embed" && isProxiedStreamUrl(currentSrc)) {
      const preservedTime =
        Number.isFinite(audio.currentTime) && audio.currentTime > 0
          ? audio.currentTime
          : usePlaybackProgressStore.getState().currentTimeSec;
      this.recoverProxiedStream(track, preservedTime, audio.error?.code);
      return;
    }

    const code = audio.error?.code;
    if (code === MEDIA_ERR_NETWORK && this.retryCount < RETRY_DELAYS_MS.length) {
      const delayMs = RETRY_DELAYS_MS[this.retryCount] ?? 1600;
      this.retryCount += 1;

      const preservedTime =
        Number.isFinite(audio.currentTime) && audio.currentTime > 0
          ? audio.currentTime
          : usePlaybackProgressStore.getState().currentTimeSec;

      state.setStatus("retrying");
      this.clearRetryTimer();
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.executeNetworkRetry(track, deckIndex, preservedTime);
      }, delayMs);
      return;
    }

    this.clearRetryTimer();
    state.setStatus("error", formatMediaErrorMessage(code));
  }

  private async executeNetworkRetry(
    track: PlayerTrack,
    deckIndex: 0 | 1,
    preservedTimeSec: number,
  ): Promise<void> {
    if (this.destroyed || !this.started || !this.decks) return;
    if (deckIndex !== this.activeDeckIndex) return;

    const state = usePlayerStore.getState();
    if (
      state.currentTrack?.id !== track.id ||
      state.status === "paused" ||
      state.status === "idle"
    ) {
      return;
    }

    const deck = this.decks[deckIndex];
    try {
      const descriptor = await this.resolveDescriptor(track);
      if (this.destroyed || deckIndex !== this.activeDeckIndex) return;
      const latest = usePlayerStore.getState();
      if (
        latest.currentTrack?.id !== track.id ||
        latest.status === "paused" ||
        latest.status === "idle"
      ) {
        return;
      }

      const safeUrl = sanitizeMediaUrl(descriptor.streamUrl);
      if (!safeUrl) {
        latest.setStatus("error", "Playback stream URL is invalid.");
        return;
      }

      this.applyDeckCorsAttribute(deck, safeUrl);
      this.deckResolvedSrc[deckIndex] = safeUrl;
      deck.src = safeUrl;
      deck.load?.();

      if (preservedTimeSec > 0) {
        this.pendingSeekByDeck[deckIndex] = preservedTimeSec;
        try {
          deck.currentTime = preservedTimeSec;
          if (deck.readyState >= 1) {
            this.pendingSeekByDeck[deckIndex] = null;
          }
        } catch {
          // Will apply on loadedmetadata
        }
      }

      await this.playDeck(deck, track.id);
    } catch (err) {
      if (this.destroyed) return;
      if (usePlayerStore.getState().currentTrack?.id === track.id) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Playback retry failed.";
        usePlayerStore.getState().setStatus("error", message);
      }
    }
  }
}

let singletonEngine: MussyAudioEngine | null = null;

/**
 * Returns the process-wide singleton `MussyAudioEngine` instance.
 */
export function getAudioEngine(): MussyAudioEngine {
  if (!singletonEngine) {
    singletonEngine = new MussyAudioEngine();
  }
  return singletonEngine;
}

/**
 * Destroys and resets the singleton `MussyAudioEngine` for deterministic tests.
 */
export function resetAudioEngineForTests(): void {
  if (singletonEngine) {
    singletonEngine.destroy();
    singletonEngine = null;
  }
}
