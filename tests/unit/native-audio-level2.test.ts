import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MussyAudioEngine } from "@/lib/audio/audio-engine";
import * as audioStreamBridge from "@/lib/desktop/audio-stream-bridge";
import * as nativeAudioBridge from "@/lib/desktop/native-audio-bridge";
import * as tauriBridge from "@/lib/desktop/tauri-bridge";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

function createFakeAudio(): HTMLAudioElement {
  const target = new EventTarget();
  const audio = {
    src: "",
    preload: "",
    volume: 1,
    muted: false,
    paused: true,
    currentTime: 0,
    duration: 180,
    readyState: 4,
    crossOrigin: null as string | null,
    buffered: {
      length: 0,
      start: () => 0,
      end: () => 0,
    },
    error: null as MediaError | null,
    play: vi.fn(function (this: { paused: boolean }) {
      this.paused = false;
      return Promise.resolve();
    }),
    pause: vi.fn(function (this: { paused: boolean }) {
      this.paused = true;
    }),
    load: vi.fn(),
    removeAttribute: vi.fn(function (
      this: { src: string; crossOrigin: string | null },
      name: string,
    ) {
      if (name === "src") this.src = "";
      if (name === "crossorigin") this.crossOrigin = null;
    }),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };
  return audio as unknown as HTMLAudioElement;
}

function makeTrack(overrides: Partial<PlayerTrack> = {}): PlayerTrack {
  return {
    id: overrides.id ?? "yt-native-1",
    slug: overrides.slug ?? "yt-native-1",
    title: overrides.title ?? "Native Rust Track",
    artistId: overrides.artistId ?? "artist-1",
    artistName: overrides.artistName ?? "Rust Synth",
    albumId: overrides.albumId ?? null,
    albumTitle: overrides.albumTitle ?? "Level 2 Album",
    durationSec: overrides.durationSec ?? 200,
    coverUrl: overrides.coverUrl ?? "https://example.com/cover.jpg",
    audioSourceType: overrides.audioSourceType ?? "youtube_embed",
    sourceProvider: overrides.sourceProvider ?? "youtube_embed",
    externalVideoId:
      overrides.externalVideoId !== undefined
        ? overrides.externalVideoId
        : "dQw4w9WgXcQ",
    externalStreamUrl: overrides.externalStreamUrl ?? null,
    audioPath: overrides.audioPath ?? null,
    licenseType: overrides.licenseType ?? "youtube_official",
    licenseAttribution: overrides.licenseAttribution ?? "YouTube Music",
    isDownloadable: overrides.isDownloadable ?? false,
  };
}

function createDeferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Level 2 Pure-Rust Native Audio & Tray Suspension Routing", () => {
  let activeEngine: MussyAudioEngine | null = null;

  beforeEach(() => {
    vi.restoreAllMocks();
    audioStreamBridge.resetDirectRustBlock();
    nativeAudioBridge.resetWebviewMediaSourcesForTests();
    usePlayerStore.getState().clearQueue();
    usePlayerStore.setState({
      crossfadeSeconds: 0,
      repeatMode: "off",
      shuffle: false,
      shuffledOrder: [],
      sleepAfterTrack: false,
      sleepTimerEndsAt: null,
    });
    usePlaybackProgressStore.getState().resetProgress(0, null);
    useAudioDspStore.setState({
      nativeAudioActive: false,
      dspActiveForCurrentTrack: false,
      activeStreamInfo: null,
      activeSponsorSegments: [],
      lastSkippedSegmentLabel: null,
      youtubeFallbackTrackIds: {},
    });
    useAudioDspStore.getState().resetAll();
    useDesktopStore.setState({ discordRpcEnabled: false });
  });

  afterEach(() => {
    activeEngine?.destroy();
    activeEngine = null;
    audioStreamBridge.resetDirectRustBlock();
    nativeAudioBridge.resetWebviewMediaSourcesForTests();
    vi.restoreAllMocks();
    usePlayerStore.getState().clearQueue();
    usePlaybackProgressStore.getState().resetProgress(0, null);
    useAudioDspStore.setState({
      nativeAudioActive: false,
      dspActiveForCurrentTrack: false,
      activeStreamInfo: null,
      activeSponsorSegments: [],
      lastSkippedSegmentLabel: null,
      youtubeFallbackTrackIds: {},
    });
    useAudioDspStore.getState().resetAll();
  });

  it("plays via Rust NativeAudio first in Tauri, keeps HTML5 idle, forwards controls, and stops on video fallback", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 204,
        loadSeq: 1,
        streamInfo: {
          streamUrl: "native://direct",
          mimeType: 'audio/mp4; codecs="mp4a.40.2"',
          bitrateKbps: 129,
          itag: 140,
          codec: "aac",
          durationSec: 204,
          expiresAtMs: Date.now() + 300_000,
        },
      });
    const pauseSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPause")
      .mockResolvedValue();
    const resumeSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioResume")
      .mockResolvedValue();
    const seekSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSeek")
      .mockResolvedValue();
    const stopSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioStop")
      .mockResolvedValue();
    const volumeSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSetVolume")
      .mockResolvedValue();
    const dspSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSetDsp")
      .mockResolvedValue();
    const syncQueueSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSyncQueue")
      .mockResolvedValue();
    const webviewMediaSourceSpy = vi
      .spyOn(nativeAudioBridge, "setWebviewMediaSourceActive")
      .mockResolvedValue();

    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockResolvedValue(
      () => {},
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const decks = [createFakeAudio(), createFakeAudio()];
    let deckCounter = 0;
    const engine = new MussyAudioEngine({
      createAudio: () => decks[deckCounter++] ?? createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const track = makeTrack({ id: "yt-rust-1" });
    usePlayerStore.getState().playTrack(track, [track]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(usePlayerStore.getState().status).toBe("playing");
    });

    // HTML5 decks stay completely unloaded & WebView2 is allowed to suspend in Tray
    expect(decks[0]?.src).toBe("");
    expect(decks[1]?.src).toBe("");
    expect(webviewMediaSourceSpy).toHaveBeenCalledWith("html5", false);
    expect(useAudioDspStore.getState().activeStreamInfo?.codec).toBe("aac");
    expect(useAudioDspStore.getState().dspActiveForCurrentTrack).toBe(true);
    expect(useAudioDspStore.getState().nativeAudioActive).toBe(true);
    expect(usePlaybackProgressStore.getState().durationSec).toBe(204);
    expect(syncQueueSpy).toHaveBeenCalled();

    // Forward pause / resume / seek / volume / DSP directly to Rust
    usePlayerStore.getState().togglePlayPause();
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    usePlayerStore.getState().togglePlayPause();
    expect(resumeSpy).toHaveBeenCalledTimes(1);

    usePlayerStore.getState().requestSeek(45, { fade: false });
    expect(seekSpy).toHaveBeenCalledWith(45);

    usePlayerStore.getState().setVolume(0.42);
    expect(volumeSpy).toHaveBeenCalledWith(0.42, false);

    useAudioDspStore.getState().setEightDEnabled(true);
    expect(dspSpy).toHaveBeenCalled();

    // Toggling Prefer Video Playback stops Native Rust Audio cleanly
    useAudioDspStore.getState().setPreferVideoPlayback(true);
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(useAudioDspStore.getState().nativeAudioActive).toBe(false);
    expect(useAudioDspStore.getState().dspActiveForCurrentTrack).toBe(false);

    engine.destroy();
    activeEngine = null;
  });

  it("resyncs autonomous Rust queue advances on Tray wake without looping nativeAudioPlayTrack", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 200,
        loadSeq: 1,
        streamInfo: null,
      });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const track1 = makeTrack({ id: "t-1", title: "Song 1" });
    const track2 = makeTrack({ id: "t-2", title: "Song 2", externalVideoId: "vid2" });
    usePlayerStore.getState().playTrack(track1, [track1, track2]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(stateListener).not.toBeNull();
    });

    // Simulate Tray wake after Rust autonomously advanced to track 2 at 37.5s via crossfade
    stateListener!({
      active: true,
      trackId: "t-2",
      queueIndex: 1,
      status: "playing",
      positionSec: 37.5,
      durationSec: 215,
      bufferedSec: 215,
      streamInfo: {
        streamUrl: "native://direct",
        mimeType: 'audio/mp4; codecs="mp4a.40.2"',
        bitrateKbps: 128,
        itag: 140,
        codec: "aac",
        durationSec: 215,
        expiresAtMs: null,
      },
      sponsorSegments: [],
      lastSkippedSponsor: "intro",
      isResync: true,
      trackChanged: true,
      loadSeq: 2,
      transitionReason: "crossfade",
    });

    expect(usePlayerStore.getState().currentTrack?.id).toBe("t-2");
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().lastTransitionReason).toBe("crossfade");
    expect(usePlayerStore.getState().lastTransitionSource).toBe("crossfade");
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(37.5);
    expect(useAudioDspStore.getState().lastSkippedSegmentLabel).toBe("intro");
    // Must NOT trigger a duplicate native_audio_play_track call during resync
    expect(playSpy).toHaveBeenCalledTimes(1);

    engine.destroy();
  });

  it("ignores stale 200ms Track A ticks while Track B is loading and passes useCrossfade on manual Next", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const deferredB = createDeferred<nativeAudioBridge.NativePlayResult>();
    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValueOnce({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        loadSeq: 1,
        streamInfo: null,
      })
      .mockImplementationOnce(() => deferredB.promise);

    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    const syncQueueSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSyncQueue")
      .mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const t1 = makeTrack({ id: "t-1", externalVideoId: "vid1" });
    const t2 = makeTrack({ id: "t-2", externalVideoId: "vid2" });
    const t3 = makeTrack({ id: "t-3", externalVideoId: "vid3" });
    usePlayerStore.setState({ crossfadeSeconds: 5 });
    usePlayerStore.getState().playTrack(t1, [t1, t2]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(usePlayerStore.getState().status).toBe("playing");
    });

    // User clicks Next -> Track B begins loading with useCrossfade=true and queueIndex=1
    usePlayerStore.getState().nextTrack("manual");
    expect(usePlayerStore.getState().currentTrack?.id).toBe("t-2");
    expect(usePlayerStore.getState().status).toBe("loading");
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        useCrossfade: true,
        queueIndex: 1,
      }),
    );

    // Queue sync while Track A is still playing must not prematurely jump Rust's queueIndex to 1
    const lastSync = syncQueueSpy.mock.calls.at(-1)?.[0];
    expect(lastSync?.queueIndex).toBe(0);

    // Simulate stale 200ms monitor ticks from outgoing Track A while Track B is still resolving
    for (let i = 0; i < 3; i += 1) {
      stateListener!({
        active: true,
        trackId: "t-1",
        queueIndex: 0,
        status: "playing",
        positionSec: 80 + i * 0.2,
        durationSec: 180,
        bufferedSec: 120,
        streamInfo: null,
        sponsorSegments: [],
        lastSkippedSponsor: null,
        isResync: false,
        trackChanged: false,
        loadSeq: 1,
      });
    }

    // Status must stay "loading" and unrelated store updates must NOT restart Track B load
    expect(usePlayerStore.getState().status).toBe("loading");
    usePlayerStore.getState().setVolume(0.6);
    usePlayerStore.getState().addToQueue(t3);
    expect(playSpy).toHaveBeenCalledTimes(2);

    // Resolve Track B
    deferredB.resolve({
      ok: true,
      fallbackReason: null,
      durationSec: 222,
      loadSeq: 2,
      streamInfo: null,
    });

    await vi.waitFor(() => {
      expect(usePlayerStore.getState().status).toBe("playing");
    });
    expect(usePlaybackProgressStore.getState().durationSec).toBe(222);
    expect(playSpy).toHaveBeenCalledTimes(2);

    engine.destroy();
  });

  it("handles Pause and ClearQueue while nativeAudioPlayTrack is in flight without bricking Play or reviving idle", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const deferredB = createDeferred<nativeAudioBridge.NativePlayResult>();
    const deferredC = createDeferred<nativeAudioBridge.NativePlayResult>();
    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValueOnce({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        loadSeq: 1,
        streamInfo: null,
      })
      .mockImplementationOnce(() => deferredB.promise)
      .mockImplementationOnce(() => deferredC.promise);

    const pauseSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPause")
      .mockResolvedValue();
    const resumeSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioResume")
      .mockResolvedValue();
    const stopSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioStop")
      .mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const t1 = makeTrack({ id: "t-1", externalVideoId: "vid1" });
    const t2 = makeTrack({ id: "t-2", externalVideoId: "vid2" });
    const t3 = makeTrack({ id: "t-3", externalVideoId: "vid3" });
    usePlayerStore.getState().playTrack(t1, [t1, t2, t3]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(usePlayerStore.getState().status).toBe("playing");
    });

    // Switch to Track B, then pause BEFORE Track B finishes loading
    usePlayerStore.getState().nextTrack("manual");
    usePlayerStore.getState().togglePlayPause();
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    // Track B finishes loading while paused -> pauses newly-loaded Track B and keeps native track armed
    deferredB.resolve({
      ok: true,
      fallbackReason: null,
      durationSec: 210,
      loadSeq: 2,
      streamInfo: null,
    });
    await vi.waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(2);
    });
    expect(useAudioDspStore.getState().nativeAudioActive).toBe(true);

    // Stale pre-pause "playing" tick must NOT undo the user's pause
    stateListener!({
      active: true,
      trackId: "t-2",
      queueIndex: 1,
      status: "playing",
      positionSec: 0.2,
      durationSec: 210,
      bufferedSec: 20,
      streamInfo: null,
      sponsorSegments: [],
      lastSkippedSponsor: null,
      isResync: false,
      trackChanged: false,
      loadSeq: 2,
    });
    expect(usePlayerStore.getState().status).toBe("paused");

    // Clicking Play MUST resume Track B cleanly (Play button is NOT bricked!)
    usePlayerStore.getState().togglePlayPause();
    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().status).toBe("playing");

    // Switch to Track C, then clearQueue() before Track C resolves
    usePlayerStore.getState().nextTrack("manual");
    usePlayerStore.getState().clearQueue();
    expect(stopSpy).toHaveBeenCalledTimes(1);

    deferredC.resolve({
      ok: true,
      fallbackReason: null,
      durationSec: 195,
      loadSeq: 3,
      streamInfo: null,
    });
    await Promise.resolve();
    await Promise.resolve();

    // Late tick after clearQueue must NEVER set status="playing" on empty queue
    stateListener!({
      active: true,
      trackId: "t-3",
      queueIndex: 2,
      status: "playing",
      positionSec: 1,
      durationSec: 195,
      bufferedSec: 20,
      streamInfo: null,
      sponsorSegments: [],
      lastSkippedSponsor: null,
      isResync: false,
      trackChanged: false,
      loadSeq: 3,
    });
    expect(usePlayerStore.getState().currentTrack).toBeNull();
    expect(usePlayerStore.getState().status).toBe("idle");
    expect(useAudioDspStore.getState().nativeAudioActive).toBe(false);

    engine.destroy();
  });

  it("ignores SUPERSEDED from nativeAudioPlayTrack and fallback events without killing the newer track", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const deferredB = createDeferred<nativeAudioBridge.NativePlayResult>();
    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValueOnce({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        loadSeq: 1,
        streamInfo: null,
      })
      .mockImplementationOnce(() => deferredB.promise);

    const stopSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioStop")
      .mockResolvedValue();
    const resolveStreamSpy = vi.spyOn(
      audioStreamBridge,
      "resolveYtmAudioStream",
    );
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    let fallbackListener:
      | ((payload: nativeAudioBridge.NativeFallbackTrackEvent) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockImplementation(
      async (cb) => {
        fallbackListener = cb;
        return () => {};
      },
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const t1 = makeTrack({ id: "t-1", externalVideoId: "vid1" });
    const t2 = makeTrack({ id: "t-2", externalVideoId: "vid2" });
    const t3 = makeTrack({ id: "t-3", externalVideoId: "vid3" });
    usePlayerStore.getState().playTrack(t1, [t1, t2, t3]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });

    // Start loading Track B, then Rust autonomously switches to Track C (higher loadSeq=3)
    usePlayerStore.getState().jumpToQueueIndex(1);
    stateListener!({
      active: true,
      trackId: "t-3",
      queueIndex: 2,
      status: "playing",
      positionSec: 0,
      durationSec: 200,
      bufferedSec: 30,
      streamInfo: null,
      sponsorSegments: [],
      lastSkippedSponsor: null,
      isResync: false,
      trackChanged: true,
      loadSeq: 3,
      transitionReason: "manual",
    });

    // Track B resolves as SUPERSEDED + stray SUPERSEDED fallback arrives
    deferredB.resolve({
      ok: false,
      fallbackReason: "SUPERSEDED",
      durationSec: 200,
      streamInfo: null,
    });
    fallbackListener!({
      trackId: "t-2",
      queueIndex: 1,
      reason: "SUPERSEDED",
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(stopSpy).not.toHaveBeenCalled();
    expect(resolveStreamSpy).not.toHaveBeenCalled();
    expect(usePlayerStore.getState().currentTrack?.id).toBe("t-3");
    expect(useAudioDspStore.getState().nativeAudioActive).toBe(true);

    engine.destroy();
  });

  it("handles NATIVE_RESOLVE_FAILED via WebPO+HTML5 with skipRustResolve=true, and handles native-fallback-track for Opus/IFrame", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValueOnce({
        ok: false,
        fallbackReason: "NATIVE_RESOLVE_FAILED",
        durationSec: 200,
        streamInfo: null,
      })
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        loadSeq: 2,
        streamInfo: null,
      });

    const resolveSpy = vi
      .spyOn(audioStreamBridge, "resolveYtmAudioStream")
      .mockResolvedValue({
        streamUrl: "http://mussy-stream.localhost/audio?key=webpo_opus",
        mimeType: 'audio/webm; codecs="opus"',
        bitrateKbps: 132,
        itag: 251,
        codec: "opus",
        durationSec: 200,
        expiresAtMs: Date.now() + 300_000,
      });

    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    const webviewMediaSourceSpy = vi
      .spyOn(nativeAudioBridge, "setWebviewMediaSourceActive")
      .mockResolvedValue();

    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockResolvedValue(
      () => {},
    );
    let fallbackListener:
      | ((payload: nativeAudioBridge.NativeFallbackTrackEvent) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockImplementation(
      async (cb) => {
        fallbackListener = cb;
        return () => {};
      },
    );

    const decks = [createFakeAudio(), createFakeAudio()];
    let deckCounter = 0;
    const engine = new MussyAudioEngine({
      createAudio: () => decks[deckCounter++] ?? createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const ytNativeFail = makeTrack({
      id: "yt-native-fail-1",
      externalVideoId: "webPoVid1",
    });
    const opusLocal = makeTrack({
      id: "local:file:opus-1",
      audioSourceType: "external_licensed",
      sourceProvider: "local",
      externalVideoId: null,
      externalStreamUrl: "http://mussy-local.localhost/file?path=test.opus",
    });
    const ytBlocked = makeTrack({
      id: "yt-blocked-2",
      externalVideoId: "blockedVid2",
    });

    // 1) NATIVE_RESOLVE_FAILED -> skips redundant Rust resolve, falls back to WebPO + HTML5 (NOT straight to YouTube IFrame)
    usePlayerStore
      .getState()
      .playTrack(ytNativeFail, [ytNativeFail, opusLocal, ytBlocked]);

    await vi.waitFor(() => {
      expect(decks[0]?.src).toBe(
        "http://mussy-stream.localhost/audio?key=webpo_opus",
      );
    });
    expect(resolveSpy).toHaveBeenCalledWith(
      "webPoVid1",
      "high_opus",
      false,
      { skipRustResolve: true },
    );
    expect(
      useAudioDspStore.getState().youtubeFallbackTrackIds[ytNativeFail.id],
    ).toBeUndefined();
    expect(webviewMediaSourceSpy).toHaveBeenCalledWith("html5", true);

    // 2) Native decode failure event on local Opus -> plays via HTML5 without retrying native
    usePlayerStore.getState().jumpToQueueIndex(1);
    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
    });
    fallbackListener!({
      trackId: opusLocal.id,
      queueIndex: 1,
      reason: "UNSUPPORTED_CODEC_OPUS",
    });
    await vi.waitFor(() => {
      expect(decks[0]?.src).toBe(
        "http://mussy-local.localhost/file?path=test.opus",
      );
    });
    expect(playSpy).toHaveBeenCalledTimes(2);

    // 3) Stream resolve failure on track #3 -> marks YouTube IFrame fallback
    fallbackListener!({
      trackId: ytBlocked.id,
      queueIndex: 2,
      reason: "STREAM_RESOLVE_FAILED",
    });
    await vi.waitFor(() => {
      expect(
        useAudioDspStore.getState().youtubeFallbackTrackIds[ytBlocked.id],
      ).toBe(true);
    });

    engine.destroy();
  });

  it("re-syncs DSP after nativeAudioPlayTrack, filters telemetry spam, and forwards all 18 DSP settings", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    vi.spyOn(nativeAudioBridge, "nativeAudioPlayTrack").mockResolvedValue({
      ok: true,
      fallbackReason: null,
      durationSec: 200,
      loadSeq: 1,
      streamInfo: null,
    });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    const dspSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSetDsp")
      .mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockResolvedValue(
      () => {},
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    // Initial startup push
    expect(dspSpy).toHaveBeenCalledTimes(1);

    const t1 = makeTrack({ id: "t-dsp-1" });
    usePlayerStore.getState().playTrack(t1, [t1]);
    await vi.waitFor(() => {
      expect(usePlayerStore.getState().status).toBe("playing");
    });
    // Must re-sync DSP after native play (safeguards against non-48kHz WASAPI init)
    expect(dspSpy).toHaveBeenCalledTimes(2);

    dspSpy.mockClear();

    // Telemetry updates MUST NOT trigger nativeAudioSetDsp IPC spam
    useAudioDspStore.getState().setActiveStreamInfo({
      streamUrl: "native://direct",
      mimeType: "audio/mp4",
      bitrateKbps: 128,
      itag: 140,
      codec: "aac",
      durationSec: 200,
      expiresAtMs: null,
    });
    useAudioDspStore.getState().setActiveSponsorSegments([
      { uuid: "u1", category: "intro", startSec: 0, endSec: 5 },
    ]);
    useAudioDspStore.getState().setLastSkippedSegmentLabel("intro");
    useAudioDspStore.getState().setDspActiveForCurrentTrack(false);
    useAudioDspStore.getState().setDspActiveForCurrentTrack(true);
    expect(dspSpy).not.toHaveBeenCalled();

    // Actual DSP change sends complete settings object
    useAudioDspStore.getState().setPreampDb(3.5);
    useAudioDspStore.getState().setBandGain(2, 4.0);
    useAudioDspStore.getState().setSpatialEnabled(true);
    useAudioDspStore.getState().setSpatialWidth(1.6);
    useAudioDspStore.getState().setBalance(-0.25);
    useAudioDspStore.getState().setLoudnessEnabled(true);
    useAudioDspStore.getState().setSoftFadeEnabled(false);
    useAudioDspStore.getState().setEightDEnabled(true);
    useAudioDspStore.getState().setEightDDirection("right_to_left");
    useAudioDspStore.getState().setEightDPeriodSec(14);
    useAudioDspStore.getState().setReverbPreset("plate");
    useAudioDspStore.getState().setReverbMix(0.45);
    useAudioDspStore.getState().setDelayEnabled(true);
    useAudioDspStore.getState().setDelayTimeMs(360);
    useAudioDspStore.getState().setDelayFeedback(0.42);
    useAudioDspStore.getState().setDelayMix(0.35);

    const lastDspArg = dspSpy.mock.calls.at(-1)?.[0];
    expect(lastDspArg).toMatchObject({
      eqEnabled: true,
      preampDb: 3.5,
      spatialEnabled: true,
      spatialWidth: 1.6,
      balance: -0.25,
      loudnessEnabled: true,
      softFadeEnabled: false,
      eightDEnabled: true,
      eightDDirection: "right_to_left",
      eightDPeriodSec: 14,
      reverbEnabled: true,
      reverbPreset: "plate",
      reverbMix: 0.45,
      delayEnabled: true,
      delayTimeMs: 360,
      delayFeedback: 0.42,
      delayMix: 0.35,
    });
    expect(lastDspArg?.bands[2]).toBe(4.0);

    engine.destroy();
  });

  it("syncs sleep timer to Rust, handles sleepTimerTriggered, and reconciles state on reconcileNativeState()", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    vi.spyOn(nativeAudioBridge, "nativeAudioPlayTrack").mockResolvedValue({
      ok: true,
      fallbackReason: null,
      durationSec: 200,
      loadSeq: 1,
      streamInfo: null,
    });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    const syncQueueSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioSyncQueue")
      .mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );
    const getStateSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioGetState")
      .mockResolvedValue({
        active: true,
        trackId: "t-2",
        queueIndex: 1,
        status: "paused",
        positionSec: 51.2,
        durationSec: 210,
        bufferedSec: 210,
        streamInfo: null,
        sponsorSegments: [],
        lastSkippedSponsor: null,
        isResync: true,
        trackChanged: false,
        loadSeq: 2,
      });

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const t1 = makeTrack({ id: "t-1" });
    const t2 = makeTrack({ id: "t-2", externalVideoId: "vid2" });
    usePlayerStore.getState().playTrack(t1, [t1, t2]);
    await vi.waitFor(() => {
      expect(usePlayerStore.getState().status).toBe("playing");
    });

    // Enable end-of-track sleep timer -> synced to Rust
    usePlayerStore.getState().setSleepTimer("end-of-track");
    expect(syncQueueSpy.mock.calls.at(-1)?.[0]).toMatchObject({
      sleepAfterTrack: true,
      sleepTimerEndsAt: null,
    });

    // Enable timed sleep timer -> synced to Rust
    usePlayerStore.getState().setSleepTimer(15);
    expect(syncQueueSpy.mock.calls.at(-1)?.[0]?.sleepTimerEndsAt).toBeGreaterThan(
      Date.now(),
    );

    // Rust reports sleep timer triggered -> clears timer & pauses store
    stateListener!({
      active: true,
      trackId: "t-1",
      queueIndex: 0,
      status: "paused",
      positionSec: 120,
      durationSec: 200,
      bufferedSec: 180,
      streamInfo: null,
      sponsorSegments: [],
      lastSkippedSponsor: null,
      isResync: false,
      trackChanged: false,
      loadSeq: 1,
      sleepTimerTriggered: true,
    });
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);
    expect(usePlayerStore.getState().status).toBe("paused");

    // Reconcile state pulls nativeAudioGetState() and syncs track 2 + position
    await engine.reconcileNativeState();
    expect(getStateSpy).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().currentTrack?.id).toBe("t-2");
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(51.2);

    engine.destroy();
  });

  it("guards StrictMode start -> destroy -> start against async listener leaks and ref-counts webview media sources", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();

    const firstUnlisten = vi.fn();
    const secondUnlisten = vi.fn();
    const firstDeferred = createDeferred<() => void>();
    const secondDeferred = createDeferred<() => void>();
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState")
      .mockImplementationOnce(() => firstDeferred.promise)
      .mockImplementationOnce(() => secondDeferred.promise);
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(
      () => {},
    );

    const engine = new MussyAudioEngine({
      createAudio: () => createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();
    engine.destroy();
    engine.start();

    firstDeferred.resolve(firstUnlisten);
    secondDeferred.resolve(secondUnlisten);
    await Promise.resolve();
    await Promise.resolve();

    // First mount's delayed listener MUST be immediately unsubscribed on resolve
    expect(firstUnlisten).toHaveBeenCalledTimes(1);
    expect(secondUnlisten).not.toHaveBeenCalled();

    engine.destroy();
    expect(secondUnlisten).toHaveBeenCalledTimes(1);

    // Verify ref-counted setWebviewMediaSourceActive across html5 and iframe
    nativeAudioBridge.resetWebviewMediaSourcesForTests();
    const safeInvokeSpy = vi
      .spyOn(tauriBridge, "safeInvoke")
      .mockResolvedValue(null);

    await nativeAudioBridge.setWebviewMediaSourceActive("iframe", true);
    expect(safeInvokeSpy).toHaveBeenCalledWith("set_webview_media_active", {
      active: true,
    });

    // Deactivating html5 while iframe is still active must NOT disable webview media
    safeInvokeSpy.mockClear();
    await nativeAudioBridge.setWebviewMediaSourceActive("html5", false);
    expect(safeInvokeSpy).not.toHaveBeenCalled();

    // Deactivating iframe now drops ref-count to 0 -> reports false
    await nativeAudioBridge.setWebviewMediaSourceActive("iframe", false);
    expect(safeInvokeSpy).toHaveBeenCalledWith("set_webview_media_active", {
      active: false,
    });
  });

  it("prefers Rust ytm_resolve_audio_stream before importing youtubei.js WebPO in Tauri and honors skipRustResolve", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const invokeMock = vi.fn().mockResolvedValue({
      streamUrl: "http://mussy-stream.localhost/audio?key=rust_first_140",
      mimeType: 'audio/mp4; codecs="mp4a.40.2"',
      bitrateKbps: 129,
      itag: 140,
      codec: "aac",
      durationSec: 210,
      expiresAtMs: Date.now() + 600_000,
    });

    vi.doMock("@tauri-apps/api/core", () => ({
      invoke: invokeMock,
    }));

    const webPoSpy = vi.fn().mockResolvedValue({
      streamUrl: "http://mussy-stream.localhost/audio?key=webpo_251",
      mimeType: 'audio/webm; codecs="opus"',
      bitrateKbps: 132,
      itag: 251,
      codec: "opus",
      durationSec: 210,
      expiresAtMs: Date.now() + 600_000,
    });
    vi.doMock("@/lib/audio/ytm-webpo-resolver", () => ({
      resolveYtmStreamWithWebPo: webPoSpy,
    }));

    const resolved = await audioStreamBridge.resolveYtmAudioStream(
      "dQw4w9WgXcQ",
      "high_aac",
    );

    expect(invokeMock).toHaveBeenCalledWith("ytm_resolve_audio_stream", {
      videoId: "dQw4w9WgXcQ",
      quality: "high_aac",
      forceRefresh: false,
    });
    expect(resolved?.itag).toBe(140);
    expect(webPoSpy).not.toHaveBeenCalled();

    // With skipRustResolve=true, skips redundant Rust invoke and goes straight to WebPO
    invokeMock.mockClear();
    const skipped = await audioStreamBridge.resolveYtmAudioStream(
      "dQw4w9WgXcQ",
      "high_opus",
      false,
      { skipRustResolve: true },
    );
    expect(invokeMock).not.toHaveBeenCalled();
    expect(webPoSpy).toHaveBeenCalledWith("dQw4w9WgXcQ", "high_opus", false);
    expect(skipped?.itag).toBe(251);

    vi.doUnmock("@tauri-apps/api/core");
    vi.doUnmock("@/lib/audio/ytm-webpo-resolver");
  });

  it("resumes near current playback position on mid-track NATIVE_DECODE_ERROR fallback", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 210,
        loadSeq: 1,
        streamInfo: null,
      });
    vi.spyOn(audioStreamBridge, "resolveYtmAudioStream").mockResolvedValue({
      streamUrl: "http://mussy-stream.localhost/audio?key=decode_err_fallback",
      mimeType: 'audio/mp4; codecs="mp4a.40.2"',
      bitrateKbps: 128,
      itag: 140,
      codec: "aac",
      durationSec: 210,
      expiresAtMs: Date.now() + 300_000,
    });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();

    let stateListener:
      | ((payload: nativeAudioBridge.NativeAudioEventPayload) => void)
      | null = null;
    let fallbackListener:
      | ((payload: nativeAudioBridge.NativeFallbackTrackEvent) => void)
      | null = null;
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockImplementation(
      async (cb) => {
        stateListener = cb;
        return () => {};
      },
    );
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockImplementation(
      async (cb) => {
        fallbackListener = cb;
        return () => {};
      },
    );

    const decks = [createFakeAudio(), createFakeAudio()];
    let deckCounter = 0;
    const engine = new MussyAudioEngine({
      createAudio: () => decks[deckCounter++] ?? createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const track = makeTrack({
      id: "yt-decode-err-1",
      externalVideoId: "decodeErrVid1",
    });
    usePlayerStore.getState().playTrack(track, [track]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(stateListener).not.toBeNull();
      expect(fallbackListener).not.toBeNull();
    });

    // Advance native playback progress to 74.5s
    stateListener!({
      active: true,
      trackId: track.id,
      queueIndex: 0,
      status: "playing",
      positionSec: 74.5,
      durationSec: 210,
      bufferedSec: 120,
      streamInfo: null,
      sponsorSegments: [],
      lastSkippedSponsor: null,
      isResync: false,
      trackChanged: false,
      loadSeq: 1,
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(74.5);

    // Mid-track NATIVE_DECODE_ERROR -> HTML5 fallback should seek to 74.5s instead of restarting at 0
    fallbackListener!({
      trackId: track.id,
      queueIndex: 0,
      reason: "NATIVE_DECODE_ERROR",
    });

    await vi.waitFor(() => {
      expect(decks[0]?.src).toBe(
        "http://mussy-stream.localhost/audio?key=decode_err_fallback",
      );
    });
    expect(decks[0]?.currentTime).toBe(74.5);
    expect(playSpy).toHaveBeenCalledTimes(1);

    engine.destroy();
  });

  it("trips 20m direct-cliff circuit breaker on NATIVE_RESOLVE_FAILED so subsequent YouTube tracks skip doomed Rust probes while local tracks still use Native Rust", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValueOnce({
        ok: false,
        fallbackReason: "NATIVE_RESOLVE_FAILED",
        durationSec: 200,
        streamInfo: null,
      })
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        loadSeq: 2,
        streamInfo: null,
      });

    const resolveSpy = vi
      .spyOn(audioStreamBridge, "resolveYtmAudioStream")
      .mockResolvedValue({
        streamUrl: "http://mussy-stream.localhost/audio?key=webpo_fast",
        mimeType: 'audio/webm; codecs="opus"',
        bitrateKbps: 132,
        itag: 251,
        codec: "opus",
        durationSec: 200,
        expiresAtMs: Date.now() + 300_000,
      });

    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaSourceActive").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "listenNativeAudioState").mockResolvedValue(() => {});
    vi.spyOn(nativeAudioBridge, "listenNativeFallbackTrack").mockResolvedValue(() => {});

    const decks = [createFakeAudio(), createFakeAudio()];
    let deckCounter = 0;
    const engine = new MussyAudioEngine({
      createAudio: () => decks[deckCounter++] ?? createFakeAudio(),
    });
    activeEngine = engine;
    engine.start();

    const yt1 = makeTrack({ id: "yt-cb-1", externalVideoId: "cbVid1" });
    const yt2 = makeTrack({ id: "yt-cb-2", externalVideoId: "cbVid2" });
    const localFile = makeTrack({
      id: "local:file:cb-3",
      audioSourceType: "external_licensed",
      sourceProvider: "local",
      externalVideoId: null,
      externalStreamUrl: "http://mussy-local.localhost/file?path=song.flac",
    });

    // Track 1 hits NATIVE_RESOLVE_FAILED -> trips circuit breaker
    usePlayerStore.getState().playTrack(yt1, [yt1, yt2, localFile]);
    await vi.waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledTimes(1);
    });
    expect(audioStreamBridge.isDirectRustBlocked()).toBe(true);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Track 2 (another YouTube track) skips nativeAudioPlayTrack completely and goes straight to WebPO
    usePlayerStore.getState().jumpToQueueIndex(1);
    await vi.waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledTimes(2);
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(resolveSpy).toHaveBeenLastCalledWith("cbVid2", "high_opus", false, {
      skipRustResolve: true,
    });

    // Track 3 (local file) STILL routes through Native Rust Audio
    usePlayerStore.getState().jumpToQueueIndex(2);
    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
    });

    engine.destroy();
  });
});
