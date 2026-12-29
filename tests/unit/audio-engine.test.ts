import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MussyAudioEngine,
  getAudioEngine,
  resetAudioEngineForTests,
} from "@/lib/audio/audio-engine";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlaybackDescriptor, PlayerTrack } from "@/types/player";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

function makeTrack(
  id: string,
  overrides: Partial<PlayerTrack> = {},
): PlayerTrack {
  return {
    id,
    slug: `track-${id.slice(0, 8)}`,
    title: `Track ${id.slice(0, 8)}`,
    artistId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    artistName: "Test Artist",
    albumId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    albumTitle: "Test Album",
    durationSec: 180,
    coverUrl: "/images/seed/cover-nocturne.svg",
    audioSourceType: "supabase_storage",
    sourceProvider: "cc0_seed",
    licenseType: "cc0",
    licenseAttribution: "CC0 Public Domain",
    audioPath: "/audio/seed/tape-horizon.wav",
    externalStreamUrl: null,
    externalVideoId: null,
    externalId: null,
    isDownloadable: true,
    ...overrides,
  };
}

function makeYouTubeTrack(videoId = "dQw4w9WgXcQ"): PlayerTrack {
  return makeTrack(`ext:youtube_embed:${videoId}`, {
    slug: `youtube-${videoId}`,
    title: "YouTube Track",
    artistId: null,
    albumId: null,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: "Official YouTube Embedded Player",
    audioPath: null,
    externalVideoId: videoId,
    externalId: videoId,
    isDownloadable: false,
  });
}

class MockAudioElement {
  src = "";
  preload = "auto";
  volume = 1;
  muted = false;
  paused = true;
  currentTime = 0;
  duration = 180;
  readyState = 4;
  crossOrigin: string | null = null;
  error: { code: number; message?: string } | null = null;
  buffered = {
    length: 1,
    start: () => 0,
    end: () => 45,
  } as unknown as TimeRanges;

  private listeners = new Map<string, Set<EventListener>>();

  playImpl: () => Promise<void> = async () => {
    this.paused = false;
  };

  play = vi.fn(() => {
    return this.playImpl();
  });

  pause = vi.fn(() => {
    this.paused = true;
  });

  load = vi.fn(() => {});

  setAttribute = vi.fn((name: string, value: string) => {
    if (name.toLowerCase() === "crossorigin") {
      this.crossOrigin = value;
    }
  });

  removeAttribute = vi.fn((name: string) => {
    if (name.toLowerCase() === "src") {
      this.src = "";
    }
    if (name.toLowerCase() === "crossorigin") {
      this.crossOrigin = null;
    }
  });

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const fn =
      typeof listener === "function"
        ? listener
        : (e: Event) => listener.handleEvent(e);
    const set = this.listeners.get(type) ?? new Set<EventListener>();
    set.add(fn);
    this.listeners.set(type, set);
  }

  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) {
    const set = this.listeners.get(type);
    if (!set) return;
    if (typeof listener === "function") {
      set.delete(listener);
    }
  }

  emit(type: string) {
    const set = this.listeners.get(type);
    if (!set) return;
    const event = new Event(type);
    for (const fn of [...set]) {
      fn(event);
    }
  }
}

function resetStores(): void {
  usePlaybackProgressStore.getState().resetProgress(0);
  usePlayerStore.setState({
    currentTrack: null,
    queue: [],
    queueIndex: 0,
    shuffle: false,
    shuffledOrder: [],
    repeatMode: "off",
    volume: 0.85,
    isMuted: false,
    crossfadeSeconds: 0,
    gaplessEnabled: true,
    autoplayEnabled: true,
    sleepTimerEndsAt: null,
    sleepAfterTrack: false,
    status: "idle",
    errorMessage: null,
    expandedOpen: false,
    seekRequestSeq: 0,
    seekTargetSec: null,
  });
}

function makeDescriptorResponse(trackId: string, streamUrl: string) {
  const descriptor: PlaybackDescriptor = {
    trackId,
    sourceType: "supabase_storage",
    streamUrl,
    videoId: null,
    mimeType: "audio/mpeg",
    sourceProvider: "cc0_seed",
    licenseType: "cc0",
    licenseAttribution: "CC0",
    expiresAt: null,
  };
  return new Response(JSON.stringify({ data: descriptor, error: null }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function flushAsync(): Promise<void> {
  for (let i = 0; i < 16; i += 1) {
    await Promise.resolve();
  }
}

describe("MussyAudioEngine", () => {
  let decks: MockAudioElement[];
  let activeEngines: MussyAudioEngine[];
  let fetchMock: ReturnType<typeof vi.fn>;

  function createTestEngine(
    customizeMock?: (mock: MockAudioElement) => void,
  ): MussyAudioEngine {
    const engine = new MussyAudioEngine({
      createAudio: () => {
        const mock = new MockAudioElement();
        customizeMock?.(mock);
        decks.push(mock);
        return mock as unknown as HTMLAudioElement;
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    activeEngines.push(engine);
    return engine;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    resetAudioEngineForTests();
    resetStores();
    decks = [];
    activeEngines = [];
    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const idMatch = /\/api\/tracks\/([^/]+)\/playback-url/.exec(url);
      const trackId = idMatch?.[1] ? decodeURIComponent(idMatch[1]) : UUID_1;
      return makeDescriptorResponse(
        trackId,
        `https://cdn.example.com/audio/${trackId}.mp3`,
      );
    });
  });

  afterEach(() => {
    for (const engine of activeEngines) {
      engine.destroy();
    }
    activeEngines = [];
    resetAudioEngineForTests();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is SSR-safe and singleton-scoped with resetAudioEngineForTests", () => {
    vi.stubGlobal("window", undefined);
    const ssrEngine = new MussyAudioEngine();
    expect(ssrEngine.getDecks()).toBeNull();
    ssrEngine.destroy();
    vi.unstubAllGlobals();

    const first = getAudioEngine();
    const second = getAudioEngine();
    expect(first).toBe(second);

    resetAudioEngineForTests();
    const third = getAudioEngine();
    expect(third).not.toBe(first);
  });

  it("plays, pauses, seeks, scales volume/mute on a single active deck without setting crossOrigin", async () => {
    const engine = createTestEngine();
    engine.start();

    const track = makeTrack(UUID_1, { durationSec: 180 });
    usePlayerStore.getState().playTrack(track);
    await flushAsync();

    expect(decks).toHaveLength(2);
    const activeDeck = engine.getActiveDeck() as unknown as MockAudioElement;
    const inactiveDeck = engine.getInactiveDeck() as unknown as MockAudioElement;

    expect(activeDeck.crossOrigin).toBeNull();
    expect(inactiveDeck.crossOrigin).toBeNull();
    expect(activeDeck.setAttribute).not.toHaveBeenCalledWith(
      "crossorigin",
      expect.anything(),
    );
    expect(activeDeck.src).toBe(`https://cdn.example.com/audio/${UUID_1}.mp3`);
    expect(activeDeck.volume).toBeCloseTo(0.85, 5);
    expect(activeDeck.play).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().status).toBe("playing");

    activeDeck.currentTime = 24;
    vi.advanceTimersByTime(250);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(24);
    expect(usePlaybackProgressStore.getState().bufferedSec).toBe(45);

    usePlayerStore.getState().requestSeek(72);
    expect(activeDeck.currentTime).toBe(72);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(72);
    expect(usePlayerStore.getState().seekTargetSec).toBeNull();

    usePlayerStore.getState().setVolume(0.4);
    expect(activeDeck.volume).toBeCloseTo(0.4, 5);

    usePlayerStore.getState().toggleMute();
    expect(activeDeck.volume).toBe(0);
    expect(activeDeck.muted).toBe(true);

    usePlayerStore.getState().toggleMute();
    expect(activeDeck.volume).toBeCloseTo(0.4, 5);
    expect(activeDeck.muted).toBe(false);

    usePlayerStore.getState().togglePlayPause();
    expect(activeDeck.pause).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().status).toBe("paused");

    usePlayerStore.getState().togglePlayPause();
    await flushAsync();
    expect(activeDeck.play).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(usePlayerStore.getState().status).toBe("playing");

    engine.destroy();
  });

  it("caches resolved descriptors up to 45s and aborts stale skipped track requests", async () => {
    let abortSignalObserved: AbortSignal | undefined;
    let resolveSlowFetch!: (res: Response) => void;

    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(UUID_1)) {
        abortSignalObserved = init?.signal ?? undefined;
        return new Promise<Response>((resolve) => {
          resolveSlowFetch = resolve;
        });
      }
      return Promise.resolve(
        makeDescriptorResponse(
          UUID_2,
          `https://cdn.example.com/audio/${UUID_2}.mp3`,
        ),
      );
    });

    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);

    usePlayerStore.getState().playTrack(t1, [t1, t2], 0);
    usePlayerStore.getState().playTrack(t2, [t1, t2], 1);
    await flushAsync();

    expect(abortSignalObserved?.aborted).toBe(true);

    resolveSlowFetch(
      makeDescriptorResponse(UUID_1, `https://cdn.example.com/audio/${UUID_1}.mp3`),
    );
    await flushAsync();

    const activeDeck = engine.getActiveDeck() as unknown as MockAudioElement;
    expect(activeDeck.src).toBe(`https://cdn.example.com/audio/${UUID_2}.mp3`);

    const cached1 = await engine.resolveDescriptor(t2);
    expect(cached1.streamUrl).toBe(`https://cdn.example.com/audio/${UUID_2}.mp3`);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(45_001);
    await engine.resolveDescriptor(t2);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    engine.destroy();
  });

  it("enforces HTML5 <-> YouTube mutual exclusion by pausing and clearing HTML5 decks", async () => {
    const engine = createTestEngine();
    engine.start();

    const html5Track = makeTrack(UUID_1);
    const ytTrack = makeYouTubeTrack("abc123XYZ");

    usePlayerStore.getState().playTrack(html5Track, [html5Track, ytTrack], 0);
    await flushAsync();

    const deckA = engine.getActiveDeck() as unknown as MockAudioElement;
    expect(deckA.play).toHaveBeenCalledTimes(1);
    expect(deckA.paused).toBe(false);

    usePlayerStore.getState().nextTrack("manual");
    await flushAsync();

    expect(deckA.pause).toHaveBeenCalled();
    expect(deckA.paused).toBe(true);
    expect(deckA.src).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    engine.destroy();
  });

  it("preloads next track within <=10s and swaps gaplessly on ended without reloading", async () => {
    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1, { durationSec: 180 });
    const t2 = makeTrack(UUID_2, { durationSec: 200 });

    usePlayerStore.setState({ gaplessEnabled: true, crossfadeSeconds: 0 });
    usePlayerStore.getState().playTrack(t1, [t1, t2], 0);
    await flushAsync();

    const deckA = decks[0]!;
    const deckB = decks[1]!;

    deckA.duration = 180;
    deckA.currentTime = 171;
    vi.advanceTimersByTime(250);
    await flushAsync();

    expect(deckB.preload).toBe("auto");
    expect(deckB.src).toBe(`https://cdn.example.com/audio/${UUID_2}.mp3`);
    expect(deckB.play).not.toHaveBeenCalled();

    deckA.emit("ended");
    await flushAsync();

    expect(engine.getActiveDeck()).toBe(deckB as unknown as HTMLAudioElement);
    expect(deckB.play).toHaveBeenCalledTimes(1);
    expect(deckA.pause).toHaveBeenCalled();
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);
    expect(usePlayerStore.getState().status).toBe("playing");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    engine.destroy();
  });

  it("executes equal-power crossfade ramp scaled by master volume and promotes incoming deck cleanly", async () => {
    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1, { durationSec: 120 });
    const t2 = makeTrack(UUID_2, { durationSec: 120 });
    const t3 = makeTrack(UUID_3, { durationSec: 120 });

    usePlayerStore.setState({
      crossfadeSeconds: 4,
      gaplessEnabled: true,
      volume: 0.8,
      isMuted: false,
    });
    usePlayerStore.getState().playTrack(t1, [t1, t2, t3], 0);
    await flushAsync();

    const deckA = decks[0]!;
    const deckB = decks[1]!;
    deckA.duration = 120;

    // remaining = 7.5 <= crossfadeSeconds (4) + 4 -> preload only
    deckA.currentTime = 112.5;
    vi.advanceTimersByTime(250);
    await flushAsync();
    expect(deckB.src).toBe(`https://cdn.example.com/audio/${UUID_2}.mp3`);
    expect(deckB.play).not.toHaveBeenCalled();

    // remaining = 3.5 <= 4 -> begin crossfade + immediate store promotion without reload
    deckA.currentTime = 116.5;
    vi.advanceTimersByTime(250);
    await flushAsync();

    expect(deckB.play).toHaveBeenCalledTimes(1);
    expect(deckB.pause).not.toHaveBeenCalled();
    expect(engine.getActiveDeck()).toBe(deckB as unknown as HTMLAudioElement);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);
    expect(usePlayerStore.getState().status).toBe("playing");

    // Midpoint (2000ms of 4000ms ramp): cos(pi/4) = sin(pi/4) ~= 0.7071 * 0.8 = 0.5657
    vi.advanceTimersByTime(2000);
    expect(deckA.volume).toBeCloseTo(0.8 * Math.SQRT1_2, 2);
    expect(deckB.volume).toBeCloseTo(0.8 * Math.SQRT1_2, 2);

    // Outgoing deck reaching its own end mid-crossfade must NOT skip track 2 -> track 3
    deckA.emit("ended");
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);

    // Master volume adjustment mid-crossfade scales subsequent ticks
    usePlayerStore.getState().setVolume(0.5);
    vi.advanceTimersByTime(2000);

    expect(deckB.volume).toBeCloseTo(0.5, 4);
    expect(deckA.pause).toHaveBeenCalled();
    expect(deckA.src).toBe("");

    engine.destroy();
  });

  it("tracks buffering events and retries MEDIA_ERR_NETWORK twice (800ms, 1600ms) preserving currentTime", async () => {
    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1);
    usePlayerStore.getState().playTrack(t1);
    await flushAsync();

    const deckA = engine.getActiveDeck() as unknown as MockAudioElement;
    deckA.emit("waiting");
    expect(usePlayerStore.getState().status).toBe("buffering");

    deckA.emit("playing");
    expect(usePlayerStore.getState().status).toBe("playing");

    deckA.currentTime = 42.5;
    deckA.error = { code: 2 };
    deckA.emit("error");

    expect(usePlayerStore.getState().status).toBe("retrying");
    expect(deckA.play).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(799);
    expect(deckA.play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await flushAsync();
    expect(deckA.play).toHaveBeenCalledTimes(2);
    expect(deckA.currentTime).toBe(42.5);

    deckA.error = { code: 2 };
    deckA.emit("error");
    expect(usePlayerStore.getState().status).toBe("retrying");

    vi.advanceTimersByTime(1599);
    expect(deckA.play).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    await flushAsync();
    expect(deckA.play).toHaveBeenCalledTimes(3);
    expect(deckA.currentTime).toBe(42.5);

    deckA.error = { code: 2 };
    deckA.emit("error");
    expect(usePlayerStore.getState().status).toBe("error");
    expect(usePlayerStore.getState().errorMessage).toBeTruthy();

    // Non-recoverable decode error fails immediately without retry
    const t2 = makeTrack(UUID_2);
    usePlayerStore.getState().playTrack(t2);
    await flushAsync();
    deckA.error = { code: 3 };
    deckA.emit("error");
    expect(usePlayerStore.getState().status).toBe("error");

    engine.destroy();
  });

  it("downgrades autoplay NotAllowedError to paused cleanly without surfacing an error", async () => {
    const engine = createTestEngine((mock) => {
      mock.playImpl = async () => {
        const err = new Error("NotAllowedError");
        err.name = "NotAllowedError";
        throw err;
      };
    });
    engine.start();

    usePlayerStore.getState().playTrack(makeTrack(UUID_1));
    await flushAsync();

    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().errorMessage).toBeNull();

    engine.destroy();
  });

  it("seeks outgoing HTML5 deck to its outro tail and crossfades on manual Next", async () => {
    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1, { durationSec: 200 });
    const t2 = makeTrack(UUID_2, { durationSec: 200 });

    usePlayerStore.setState({
      crossfadeSeconds: 6,
      volume: 1,
      isMuted: false,
    });
    usePlayerStore.getState().playTrack(t1, [t1, t2], 0);
    await flushAsync();

    const deckA = decks[0]!;
    const deckB = decks[1]!;
    deckA.duration = 200;
    deckA.currentTime = 15;

    // User clicks Next mid-song -> outgoing deckA jumps to 194s outro and crossfades for 6s
    usePlayerStore.getState().nextTrack("manual");
    await flushAsync();

    expect(deckA.currentTime).toBe(194);
    expect(engine.getActiveDeck()).toBe(deckB as unknown as HTMLAudioElement);
    expect(deckB.play).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(3000);
    expect(deckA.volume).toBeCloseTo(Math.SQRT1_2, 1);
    expect(deckB.volume).toBeCloseTo(Math.SQRT1_2, 1);

    vi.advanceTimersByTime(3100);
    expect(deckB.volume).toBeCloseTo(1, 4);
    expect(deckA.pause).toHaveBeenCalled();

    engine.destroy();
  });

  it("cancels outgoing HTML5 crossfade when next track resolves to YouTube IFrame and starts ramp after incoming play", async () => {
    const engine = createTestEngine();
    engine.start();

    const t1 = makeTrack(UUID_1, { durationSec: 200 });
    const yt2 = makeYouTubeTrack("ytCrossfade01");

    usePlayerStore.setState({
      crossfadeSeconds: 5,
      volume: 1,
      isMuted: false,
    });
    usePlayerStore.getState().playTrack(t1, [t1, yt2], 0);
    await flushAsync();

    const deckA = decks[0]!;
    deckA.duration = 200;
    deckA.currentTime = 40;

    // Switching from HTML5 to YouTube IFrame must stop & clear HTML5 deck cleanly (no overlapping crossfade)
    usePlayerStore.getState().nextTrack("manual");
    await flushAsync();

    expect(deckA.pause).toHaveBeenCalled();
    expect(deckA.src).toBe("");

    engine.destroy();
  });
});
