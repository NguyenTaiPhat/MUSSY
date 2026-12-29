import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildEightDWorkletCode,
  generateImpulseResponseSamples,
} from "@/lib/audio/audio-dsp";
import { MussyAudioEngine } from "@/lib/audio/audio-engine";
import {
  isCorsEnabledAudioSrc,
  shouldUseYouTubeIframe,
} from "@/lib/audio/playback-routing";
import {
  loadPlayerSnapshot,
  savePlayerSnapshot,
} from "@/lib/audio/player-persistence";
import { findSponsorBlockSkipTarget } from "@/lib/audio/sponsorblock";
import * as audioStreamBridge from "@/lib/desktop/audio-stream-bridge";
import * as tauriBridge from "@/lib/desktop/tauri-bridge";
import {
  EQ_BAND_FREQUENCIES,
  normalizeEqBands,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { usePlayerStore } from "@/stores/player-store";
import { sanitizeMediaUrl, type PlayerTrack } from "@/types/player";

function makeTrack(overrides: Partial<PlayerTrack> = {}): PlayerTrack {
  return {
    id: "yt-track-1",
    slug: "yt-track-1",
    title: "Test Track",
    artistId: "artist-1",
    artistName: "Test Artist",
    artistBio: null,
    albumId: "album-1",
    albumTitle: "Test Album",
    durationSec: 210,
    trackNumber: 1,
    audioSourceType: "youtube_embed",
    externalVideoId: "dQw4w9WgXcQ",
    externalStreamUrl: null,
    sourceProvider: "youtube_embed",
    licenseType: "youtube_standard",
    licenseAttribution: null,
    artworkUrl: null,
    genre: null,
    tags: [],
    ...overrides,
  };
}

function createFakeAudio(): HTMLAudioElement {
  const listeners = new Map<string, Set<EventListener>>();
  const attrs = new Map<string, string>();
  const el = {
    src: "",
    preload: "none",
    volume: 1,
    muted: false,
    paused: true,
    ended: false,
    currentTime: 0,
    duration: 210,
    readyState: 4,
    crossOrigin: null as string | null,
    buffered: {
      length: 0,
      start: () => 0,
      end: () => 0,
    },
    error: null as MediaError | null,
    play: vi.fn(async () => {
      el.paused = false;
    }),
    pause: vi.fn(() => {
      el.paused = true;
    }),
    load: vi.fn(),
    setAttribute: vi.fn((k: string, v: string) => {
      attrs.set(k, v);
      if (k === "crossorigin") el.crossOrigin = v;
    }),
    removeAttribute: vi.fn((k: string) => {
      attrs.delete(k);
      if (k === "crossorigin") el.crossOrigin = null;
      if (k === "src") el.src = "";
    }),
    getAttribute: vi.fn((k: string) => attrs.get(k) ?? null),
    addEventListener: vi.fn((type: string, fn: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    }),
    dispatchEvent: vi.fn((ev: Event) => {
      listeners.get(ev.type)?.forEach((fn) => fn(ev));
      return true;
    }),
  };
  return el as unknown as HTMLAudioElement;
}

describe("Audio DSP, Routing, Persistence & SponsorBlock", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAudioDspStore.setState({ hydrated: false });
    useAudioDspStore.getState().resetAll();
    usePlayerStore.getState().clearQueue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("upgrades EQ to 10 bands and migrates persisted 5-band configs safely", () => {
    expect(EQ_BAND_FREQUENCIES).toEqual([
      31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
    ]);

    const migrated = normalizeEqBands([6, 2, 0, -2, 4]);
    expect(migrated).toHaveLength(10);
    expect(migrated[0]).toBe(6);
    expect(migrated[9]).toBe(4);
    expect(migrated.every((v) => v >= -12 && v <= 12)).toBe(true);

    window.localStorage.setItem(
      "mussy:audio-dsp",
      JSON.stringify({
        bands: [5, 1, 0, 2, -3],
        eightDEnabled: true,
        eightDPeriodSec: 12,
        reverbPreset: "cathedral",
        delayTimeMs: 400,
      }),
    );

    useAudioDspStore.setState({ hydrated: false });
    useAudioDspStore.getState().hydrate();
    const state = useAudioDspStore.getState();
    expect(state.bands).toHaveLength(10);
    expect(state.eightDEnabled).toBe(true);
    expect(state.eightDPeriodSec).toBe(12);
    expect(state.reverbPreset).toBe("cathedral");
    expect(state.delayTimeMs).toBe(400);
  });

  it("applies AutoEQ profile metadata and clamps preamp/bands", () => {
    useAudioDspStore.getState().applyAutoEqProfile({
      name: "Sony WH-1000XM4",
      preampDb: -6.4,
      bands: [3, 2, 0, -1, -2, 0, 1, 2, 1, 0],
    });
    const state = useAudioDspStore.getState();
    expect(state.presetId).toBe("autoeq");
    expect(state.autoeqProfileName).toBe("Sony WH-1000XM4");
    expect(state.preampDb).toBe(-6.4);
    expect(state.bands[7]).toBe(2);
  });

  it("synthesizes bounded stereo Impulse Responses for all Reverb presets", () => {
    const room = generateImpulseResponseSamples("room", 48000);
    const plate = generateImpulseResponseSamples("plate", 48000);
    const hall = generateImpulseResponseSamples("hall", 48000);
    const cathedral = generateImpulseResponseSamples("cathedral", 48000);

    expect(room.left.length).toBeLessThan(plate.left.length);
    expect(plate.left.length).toBeLessThan(hall.left.length);
    expect(hall.left.length).toBeLessThan(cathedral.left.length);

    for (const ir of [room, plate, hall, cathedral]) {
      expect(ir.left.length).toBe(ir.right.length);
      for (let i = 0; i < Math.min(500, ir.left.length); i++) {
        expect(Number.isFinite(ir.left[i])).toBe(true);
        expect(Math.abs(ir.left[i] ?? 0)).toBeLessThanOrEqual(1);
        expect(Math.abs(ir.right[i] ?? 0)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("generates valid 8D AudioWorklet processor source code", () => {
    const code = buildEightDWorkletCode();
    expect(code).toContain("mussy-8d-processor");
    expect(code).toContain("periodSec");
    expect(code).toContain("direction");
    expect(code).toContain("7840");
  });

  it("allows custom mussy-stream and mussy-local URLs while blocking untrusted http/js URLs", () => {
    expect(
      sanitizeMediaUrl("http://mussy-stream.localhost/audio?key=abc_high_opus"),
    ).toBe("http://mussy-stream.localhost/audio?key=abc_high_opus");
    expect(
      sanitizeMediaUrl("http://mussy-local.localhost/file?path=song.flac"),
    ).toBe("http://mussy-local.localhost/file?path=song.flac");
    expect(sanitizeMediaUrl("http://insecure.example.com/a.mp3")).toBeNull();
    expect(sanitizeMediaUrl("javascript:alert(1)")).toBeNull();

    expect(isCorsEnabledAudioSrc("http://mussy-stream.localhost/audio?key=x")).toBe(
      true,
    );
    expect(isCorsEnabledAudioSrc("http://mussy-local.localhost/file?path=x")).toBe(
      true,
    );
    expect(isCorsEnabledAudioSrc("https://cdn.example.com/track.mp3")).toBe(
      false,
    );
  });

  it("persists local sourceProvider tracks without dropping them on snapshot load", () => {
    const localTrack = makeTrack({
      id: "local:file:song1",
      audioSourceType: "external_licensed",
      externalVideoId: null,
      externalStreamUrl: "http://mussy-local.localhost/file?path=test.mp3",
      sourceProvider: "local",
      licenseType: "cc_by",
    });

    savePlayerSnapshot({
      currentTrack: localTrack,
      queue: [localTrack],
      queueIndex: 0,
      positionSec: 18,
      volume: 0.75,
      isMuted: false,
      repeatMode: "off",
      isShuffled: false,
      crossfadeSeconds: 0,
      gaplessEnabled: true,
      autoplayEnabled: true,
      playbackSpeed: 1,
      savedAt: Date.now(),
    });

    const loaded = loadPlayerSnapshot();
    expect(loaded?.currentTrack?.id).toBe("local:file:song1");
    expect(loaded?.currentTrack?.sourceProvider).toBe("local");
  });

  it("enforces mutual-exclusion routing rules between MussyAudioEngine and YouTubeEmbedDeck", () => {
    const ytTrack = makeTrack();

    // Non-Tauri browser runtime always uses YouTube IFrame
    expect(
      shouldUseYouTubeIframe(ytTrack, {
        isTauri: false,
        directAudioEnabled: true,
        preferVideoPlayback: false,
      }),
    ).toBe(true);

    // Tauri desktop uses Direct Audio unless video preferred, disabled, or failed
    expect(
      shouldUseYouTubeIframe(ytTrack, {
        isTauri: true,
        directAudioEnabled: true,
        preferVideoPlayback: false,
      }),
    ).toBe(false);

    expect(
      shouldUseYouTubeIframe(ytTrack, {
        isTauri: true,
        directAudioEnabled: true,
        preferVideoPlayback: true,
      }),
    ).toBe(true);

    expect(
      shouldUseYouTubeIframe(ytTrack, {
        isTauri: true,
        directAudioEnabled: true,
        preferVideoPlayback: false,
        fallbackTrackIds: { [ytTrack.id]: true },
      }),
    ).toBe(true);
  });

  it("detects SponsorBlock skip targets accurately and avoids duplicate skips", () => {
    const segments = [
      { uuid: "seg-intro", category: "intro", startSec: 12, endSec: 28 },
      { uuid: "seg-short", category: "filler", startSec: 30, endSec: 30.2 },
    ];
    const skipped = new Set<string>();

    expect(findSponsorBlockSkipTarget(5, segments, skipped, 200)).toBeNull();

    const hit = findSponsorBlockSkipTarget(12.4, segments, skipped, 200);
    expect(hit).not.toBeNull();
    expect(hit?.segment.uuid).toBe("seg-intro");
    expect(hit?.seekTargetSec).toBe(28);

    skipped.add("seg-intro");
    expect(findSponsorBlockSkipTarget(15, segments, skipped, 200)).toBeNull();
    expect(findSponsorBlockSkipTarget(30.05, segments, skipped, 200)).toBeNull();
  });

  it("routes YouTube tracks to mussy-stream proxy in Tauri and auto-fallbacks when resolution fails", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);
    const resolveSpy = vi
      .spyOn(audioStreamBridge, "resolveYtmAudioStream")
      .mockResolvedValue({
        streamUrl: "http://mussy-stream.localhost/audio?key=dQw4w9WgXcQ_high_opus",
        mimeType: 'audio/webm; codecs="opus"',
        bitrateKbps: 134,
        itag: 251,
        codec: "opus",
        durationSec: 210,
        expiresAtMs: Date.now() + 600_000,
      });

    const decks = [createFakeAudio(), createFakeAudio()];
    let deckCounter = 0;
    const engine = new MussyAudioEngine({
      createAudio: () => decks[deckCounter++] ?? createFakeAudio(),
    });
    engine.start();

    const track = makeTrack({ id: "yt-direct-1" });
    usePlayerStore.getState().playTrack(track, [track]);

    await vi.waitFor(() => {
      expect(decks[0]?.src).toBe(
        "http://mussy-stream.localhost/audio?key=dQw4w9WgXcQ_high_opus",
      );
    });
    expect(decks[0]?.crossOrigin).toBe("anonymous");
    expect(useAudioDspStore.getState().activeStreamInfo?.codec).toBe("opus");
    expect(useAudioDspStore.getState().youtubeFallbackTrackIds[track.id]).toBeUndefined();

    // Simulate a noisy `stalled` event while >= 1.5s remain buffered ahead -> must NOT drop into buffering
    (decks[0] as unknown as { currentTime: number }).currentTime = 5;
    (decks[0] as unknown as {
      buffered: { length: number; start: () => number; end: () => number };
    }).buffered = {
      length: 1,
      start: () => 0,
      end: () => 25,
    };
    usePlayerStore.getState().setStatus("playing");
    decks[0]?.dispatchEvent(new Event("stalled"));
    expect(usePlayerStore.getState().status).toBe("playing");

    // Now simulate direct resolution returning null -> silent fallback to YouTube IFrame
    resolveSpy.mockResolvedValueOnce(null);
    const failTrack = makeTrack({
      id: "yt-fallback-2",
      externalVideoId: "fallbackVid1",
    });
    usePlayerStore.getState().playTrack(failTrack, [failTrack]);

    await vi.waitFor(() => {
      expect(useAudioDspStore.getState().youtubeFallbackTrackIds[failTrack.id]).toBe(
        true,
      );
    });

    engine.destroy();
  });

  it("resets AudioDspGraph internal state cleanly across destroy() and remount", async () => {
    const { AudioDspGraph } = await import("@/lib/audio/audio-dsp");
    const graph = new AudioDspGraph();
    graph.applySettings(useAudioDspStore.getState());
    graph.destroy();

    // Calling applySettings and destroy again after teardown must remain safe
    expect(() => graph.applySettings(useAudioDspStore.getState())).not.toThrow();
    expect(() => graph.destroy()).not.toThrow();
  });
});
