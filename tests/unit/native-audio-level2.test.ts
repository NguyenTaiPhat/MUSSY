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
    removeAttribute: vi.fn(function (this: { src: string; crossOrigin: string | null }, name: string) {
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
    sourceProvider: overrides.sourceProvider ?? "youtube_music",
    externalVideoId:
      overrides.externalVideoId !== undefined
        ? overrides.externalVideoId
        : "dQw4w9WgXcQ",
    externalStreamUrl: overrides.externalStreamUrl ?? null,
    audioPath: overrides.audioPath ?? null,
    licenseType: overrides.licenseType ?? "official_embed",
    licenseAttribution: overrides.licenseAttribution ?? "YouTube Music",
  };
}

describe("Level 2 Pure-Rust Native Audio & Tray Suspension Routing", () => {
  let activeEngine: MussyAudioEngine | null = null;

  beforeEach(() => {
    vi.restoreAllMocks();
    usePlayerStore.getState().clearQueue();
    usePlaybackProgressStore.getState().resetProgress(0, null);
    useAudioDspStore.getState().resetAll();
    useDesktopStore.setState({ discordRpcEnabled: false });
  });

  afterEach(() => {
    activeEngine?.destroy();
    activeEngine = null;
    vi.restoreAllMocks();
    usePlayerStore.getState().clearQueue();
    usePlaybackProgressStore.getState().resetProgress(0, null);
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
    const webviewMediaSpy = vi
      .spyOn(nativeAudioBridge, "setWebviewMediaActive")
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
    expect(webviewMediaSpy).toHaveBeenCalledWith(false);
    expect(useAudioDspStore.getState().activeStreamInfo?.codec).toBe("aac");
    expect(useAudioDspStore.getState().dspActiveForCurrentTrack).toBe(true);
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
        streamInfo: null,
      });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "setWebviewMediaActive").mockResolvedValue();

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

    // Simulate Tray wake after Rust autonomously advanced to track 2 at 37.5s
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
    });

    expect(usePlayerStore.getState().currentTrack?.id).toBe("t-2");
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(37.5);
    expect(useAudioDspStore.getState().lastSkippedSegmentLabel).toBe("intro");
    // Must NOT trigger a duplicate native_audio_play_track call during resync
    expect(playSpy).toHaveBeenCalledTimes(1);

    engine.destroy();
  });

  it("handles native-fallback-track for unsupported local codecs via HTML5 and stream failures via YouTube IFrame", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);

    const playSpy = vi
      .spyOn(nativeAudioBridge, "nativeAudioPlayTrack")
      .mockResolvedValue({
        ok: true,
        fallbackReason: null,
        durationSec: 180,
        streamInfo: null,
      });
    vi.spyOn(nativeAudioBridge, "nativeAudioSetVolume").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSetDsp").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioSyncQueue").mockResolvedValue();
    vi.spyOn(nativeAudioBridge, "nativeAudioStop").mockResolvedValue();
    const webviewMediaSpy = vi
      .spyOn(nativeAudioBridge, "setWebviewMediaActive")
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

    const opusLocal = makeTrack({
      id: "local:file:opus-1",
      audioSourceType: "external_licensed",
      sourceProvider: "local_file",
      externalVideoId: null,
      externalStreamUrl: "http://mussy-local.localhost/file?path=test.opus",
    });
    const ytBlocked = makeTrack({
      id: "yt-blocked-2",
      externalVideoId: "blockedVid2",
    });

    usePlayerStore.getState().playTrack(opusLocal, [opusLocal, ytBlocked]);

    await vi.waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(fallbackListener).not.toBeNull();
    });

    // 1) Native decode failure -> skips native retry, plays via HTML5, and marks WebView2 media active
    fallbackListener!({
      trackId: opusLocal.id,
      queueIndex: 0,
      reason: "NATIVE_DECODE_FAILED",
    });

    await vi.waitFor(() => {
      expect(decks[0]?.src).toBe("http://mussy-local.localhost/file?path=test.opus");
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(webviewMediaSpy).toHaveBeenCalledWith(true);

    // 2) Stream resolve failure on track #2 -> marks YouTube IFrame fallback
    fallbackListener!({
      trackId: ytBlocked.id,
      queueIndex: 1,
      reason: "STREAM_RESOLVE_FAILED",
    });

    await vi.waitFor(() => {
      expect(useAudioDspStore.getState().youtubeFallbackTrackIds[ytBlocked.id]).toBe(
        true,
      );
    });

    engine.destroy();
  });

  it("prefers Rust ytm_resolve_audio_stream before importing youtubei.js WebPO in Tauri", async () => {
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

    const webPoSpy = vi.fn();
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

    vi.doUnmock("@tauri-apps/api/core");
    vi.doUnmock("@/lib/audio/ytm-webpo-resolver");
  });
});
