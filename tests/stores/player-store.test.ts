import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PLAYER_STORAGE_KEY,
  loadPlayerSnapshot,
  savePlayerSnapshot,
  toServerPlaybackSessionPayload,
  type PersistedPlayerSnapshot,
} from "@/lib/audio/player-persistence";
import { playbackSessionSchema } from "@/lib/validators/auth";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";
const UUID_4 = "44444444-4444-4444-8444-444444444444";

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

function makeExternalTrack(extId = "ext:jamendo:999"): PlayerTrack {
  return makeTrack(extId, {
    slug: "external-track",
    title: "External Track",
    artistId: null,
    albumId: null,
    audioSourceType: "external_licensed",
    sourceProvider: "jamendo",
    licenseType: "cc_by",
    audioPath: null,
    externalStreamUrl: "https://cdn.example.com/stream.mp3",
    externalId: "999",
    isDownloadable: false,
  });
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

describe("usePlaybackProgressStore", () => {
  beforeEach(() => {
    resetStores();
  });

  it("updates and resets progress independently without triggering usePlayerStore subscribers", () => {
    const playerListener = vi.fn();
    const unsubscribe = usePlayerStore.subscribe(playerListener);

    expect(usePlaybackProgressStore.getState()).toMatchObject({
      currentTimeSec: 0,
      durationSec: 0,
      bufferedSec: 0,
    });

    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 42.5,
      durationSec: 210,
      bufferedSec: 90,
    });

    expect(usePlaybackProgressStore.getState()).toMatchObject({
      currentTimeSec: 42.5,
      durationSec: 210,
      bufferedSec: 90,
    });

    usePlaybackProgressStore.getState().setProgress({ currentTimeSec: -10 });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    usePlaybackProgressStore.getState().resetProgress(120);
    expect(usePlaybackProgressStore.getState()).toMatchObject({
      currentTimeSec: 0,
      durationSec: 120,
      bufferedSec: 0,
    });

    expect(playerListener).not.toHaveBeenCalled();
    unsubscribe();
  });
});

describe("usePlayerStore", () => {
  beforeEach(() => {
    resetStores();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("plays a track with a new queue, resolves startIndex for duplicates, and resets progress", () => {
    const t1 = makeTrack(UUID_1, { durationSec: 125 });
    const t2 = makeTrack(UUID_2, { durationSec: 240 });

    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 55,
      bufferedSec: 80,
    });

    usePlayerStore.getState().playTrack(t1, [t1, t2, t1], 2);

    const state = usePlayerStore.getState();
    expect(state.currentTrack?.id).toBe(UUID_1);
    expect(state.queue).toHaveLength(3);
    expect(state.queueIndex).toBe(2);
    expect(state.status).toBe("loading");
    expect(state.errorMessage).toBeNull();
    expect(usePlaybackProgressStore.getState()).toMatchObject({
      currentTimeSec: 0,
      durationSec: 125,
      bufferedSec: 0,
    });

    // Playing a track already in the queue reuses the existing queue
    usePlayerStore.getState().playTrack(t2);
    expect(usePlayerStore.getState().queue).toHaveLength(3);
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);

    // Playing a track not in the queue replaces queue with [track]
    const t3 = makeTrack(UUID_3, { durationSec: 95 });
    usePlayerStore.getState().playTrack(t3);
    expect(usePlayerStore.getState().queue).toEqual([t3]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_3);
  });

  it("handles enqueueNext and addToQueue on empty and active queues (including shuffled)", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);
    const t3 = makeTrack(UUID_3);
    const t4 = makeTrack(UUID_4);

    // Empty queue initializes paused without auto-audio
    usePlayerStore.getState().enqueueNext(t1);
    expect(usePlayerStore.getState().queue).toEqual([t1]);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().status).toBe("paused");

    usePlayerStore.getState().clearQueue();
    usePlayerStore.getState().addToQueue(t1);
    expect(usePlayerStore.getState().queue).toEqual([t1]);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().status).toBe("paused");

    // Active unshuffled queue
    usePlayerStore.getState().playTrack(t1, [t1, t2]);
    usePlayerStore.getState().enqueueNext(t3);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      UUID_1,
      UUID_3,
      UUID_2,
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);

    usePlayerStore.getState().addToQueue(t4);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      UUID_1,
      UUID_3,
      UUID_2,
      UUID_4,
    ]);

    // Shuffled queue updates shuffledOrder accurately
    usePlayerStore.getState().toggleShuffle();
    const t5 = makeTrack("55555555-5555-4555-8555-555555555555");
    usePlayerStore.getState().enqueueNext(t5);
    const state = usePlayerStore.getState();
    expect(state.queue[1]?.id).toBe(t5.id);
    expect(state.shuffledOrder[0]).toBe(state.queueIndex);
    expect(state.shuffledOrder[1]).toBe(1);
    expect(new Set(state.shuffledOrder).size).toBe(state.queue.length);
  });

  it("removes queue items cleanly and handles active item removal and empty queue cleanup", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);
    const t3 = makeTrack(UUID_3);

    usePlayerStore.getState().playTrack(t2, [t1, t2, t3]);
    expect(usePlayerStore.getState().queueIndex).toBe(1);

    // Removing an item before queueIndex shifts queueIndex left
    usePlayerStore.getState().removeFromQueue(0);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      UUID_2,
      UUID_3,
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);

    // Removing the active item loads the next available item
    usePlayerStore.getState().removeFromQueue(0);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([UUID_3]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_3);
    expect(usePlayerStore.getState().status).toBe("loading");

    // Removing the last remaining item resets to idle
    usePlayerStore.getState().removeFromQueue(0);
    expect(usePlayerStore.getState().queue).toEqual([]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack).toBeNull();
    expect(usePlayerStore.getState().status).toBe("idle");
  });

  it("reorders queue items with moveQueueItem while pinning active queueIndex and remapping shuffledOrder", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);
    const t3 = makeTrack(UUID_3);
    const t4 = makeTrack(UUID_4);

    usePlayerStore.getState().playTrack(t2, [t1, t2, t3, t4]);
    usePlayerStore.getState().toggleShuffle();
    const initialNextTrackId = usePlayerStore
      .getState()
      .getNextTrackInfo()?.track.id;

    // Move track before active (0) to after active (2)
    usePlayerStore.getState().moveQueueItem(0, 2);
    let state = usePlayerStore.getState();
    expect(state.queue.map((t) => t.id)).toEqual([
      UUID_2,
      UUID_3,
      UUID_1,
      UUID_4,
    ]);
    expect(state.queueIndex).toBe(0);
    expect(state.currentTrack?.id).toBe(UUID_2);
    expect(state.getNextTrackInfo()?.track.id).toBe(initialNextTrackId);

    // Move active track itself from 0 to 2
    usePlayerStore.getState().moveQueueItem(0, 2);
    state = usePlayerStore.getState();
    expect(state.queue.map((t) => t.id)).toEqual([
      UUID_3,
      UUID_1,
      UUID_2,
      UUID_4,
    ]);
    expect(state.queueIndex).toBe(2);
    expect(state.currentTrack?.id).toBe(UUID_2);
    expect(state.shuffledOrder[0]).toBe(2);
  });

  it("preserves canonical queue when toggling shuffle on and restores canonical order on toggle off", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);
    const t3 = makeTrack(UUID_3);

    usePlayerStore.getState().playTrack(t2, [t1, t2, t3]);
    usePlayerStore.getState().toggleShuffle();

    let state = usePlayerStore.getState();
    expect(state.shuffle).toBe(true);
    expect(state.queue.map((t) => t.id)).toEqual([UUID_1, UUID_2, UUID_3]);
    expect(state.shuffledOrder).toHaveLength(3);
    expect(state.shuffledOrder[0]).toBe(1);
    expect([...state.shuffledOrder].sort((a, b) => a - b)).toEqual([0, 1, 2]);

    usePlayerStore.getState().toggleShuffle();
    state = usePlayerStore.getState();
    expect(state.shuffle).toBe(false);
    expect(state.shuffledOrder).toEqual([]);
    expect(state.queueIndex).toBe(1);
    expect(state.getNextTrackInfo()?.track.id).toBe(UUID_3);
  });

  it("cycles repeatMode (off -> all -> one -> off) and distinguishes ended vs manual for repeatMode one", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);

    usePlayerStore.getState().playTrack(t1, [t1, t2]);
    expect(usePlayerStore.getState().repeatMode).toBe("off");

    usePlayerStore.getState().cycleRepeatMode();
    expect(usePlayerStore.getState().repeatMode).toBe("all");
    usePlayerStore.getState().cycleRepeatMode();
    expect(usePlayerStore.getState().repeatMode).toBe("one");

    // In repeatMode "one", "ended" restarts current track via seek 0 and status "playing"
    expect(usePlayerStore.getState().getNextTrackInfo("ended")).toEqual({
      index: 0,
      track: t1,
    });
    const prevSeq = usePlayerStore.getState().seekRequestSeq;
    usePlayerStore.getState().nextTrack("ended");
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().status).toBe("playing");
    expect(usePlayerStore.getState().seekRequestSeq).toBe(prevSeq + 1);
    expect(usePlayerStore.getState().seekTargetSec).toBe(0);

    // In repeatMode "one", "manual" advances to next track
    expect(usePlayerStore.getState().getNextTrackInfo("manual")).toEqual({
      index: 1,
      track: t2,
    });
    usePlayerStore.getState().nextTrack("manual");
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);

    // Cycle back to "off" and verify end of queue pauses
    usePlayerStore.getState().cycleRepeatMode();
    expect(usePlayerStore.getState().repeatMode).toBe("off");
    expect(usePlayerStore.getState().getNextTrackInfo("ended")).toBeNull();
    usePlayerStore.getState().nextTrack("ended");
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().queueIndex).toBe(1);

    // Repeat "all" wraps around on nextTrack
    usePlayerStore.getState().cycleRepeatMode();
    expect(usePlayerStore.getState().repeatMode).toBe("all");
    usePlayerStore.getState().nextTrack("ended");
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
  });

  it("handles previousTrack (>3s seeks to 0 vs <=3s goes previous or wraps on repeat all)", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);

    usePlayerStore.getState().playTrack(t2, [t1, t2]);

    // > 3s seeks to 0 without changing track
    usePlayerStore.getState().previousTrack(4.2);
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().seekTargetSec).toBe(0);
    expect(usePlayerStore.getState().seekRequestSeq).toBe(1);

    usePlayerStore.getState().clearSeekRequest();
    expect(usePlayerStore.getState().seekTargetSec).toBeNull();

    // <= 3s goes to previous track
    usePlayerStore.getState().previousTrack(3);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);

    // At index 0 with repeatMode "off", restarts 0 via requestSeek(0)
    usePlayerStore.getState().previousTrack(1);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().seekTargetSec).toBe(0);
    expect(usePlayerStore.getState().seekRequestSeq).toBe(2);

    // At index 0 with repeatMode "all", wraps to last track
    usePlayerStore.getState().cycleRepeatMode();
    usePlayerStore.getState().previousTrack(0);
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);
  });

  it("pauses and clears sleepAfterTrack when nextTrack('ended') fires, without advancing", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);

    usePlayerStore.getState().playTrack(t1, [t1, t2]);
    usePlayerStore.getState().setStatus("playing");
    usePlayerStore.getState().setSleepTimer("end-of-track");
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(true);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();

    usePlayerStore.getState().nextTrack("ended");
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);

    // Minute sleep timer and clearing
    vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    usePlayerStore.getState().setSleepTimer(10);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBe(1_600_000);
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);

    usePlayerStore.getState().setSleepTimer(null);
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);
  });

  it("handles jumpToQueueIndex, togglePlayPause, volume/crossfade clamping, and UI toggles", () => {
    const t1 = makeTrack(UUID_1);
    const t2 = makeTrack(UUID_2);
    const t3 = makeTrack(UUID_3);

    // No-op when no current track
    usePlayerStore.getState().togglePlayPause();
    expect(usePlayerStore.getState().status).toBe("idle");

    usePlayerStore.getState().playTrack(t1, [t1, t2, t3]);
    usePlayerStore.getState().toggleShuffle();
    usePlayerStore.getState().jumpToQueueIndex(2);

    expect(usePlayerStore.getState().queueIndex).toBe(2);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_3);
    expect(usePlayerStore.getState().shuffledOrder[0]).toBe(2);
    expect(usePlayerStore.getState().status).toBe("loading");

    usePlayerStore.getState().togglePlayPause();
    expect(usePlayerStore.getState().status).toBe("paused");
    usePlayerStore.getState().togglePlayPause();
    expect(usePlayerStore.getState().status).toBe("playing");

    usePlayerStore.getState().toggleMute();
    expect(usePlayerStore.getState().isMuted).toBe(true);
    usePlayerStore.getState().setVolume(1.5);
    expect(usePlayerStore.getState().volume).toBe(1);
    expect(usePlayerStore.getState().isMuted).toBe(false);
    usePlayerStore.getState().setVolume(-0.2);
    expect(usePlayerStore.getState().volume).toBe(0);

    usePlayerStore.getState().setCrossfadeSeconds(15.6);
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(12);
    usePlayerStore.getState().setCrossfadeSeconds(-3);
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(0);
    usePlayerStore.getState().setCrossfadeSeconds(4.6);
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(5);

    usePlayerStore.getState().setGaplessEnabled(false);
    usePlayerStore.getState().setAutoplayEnabled(false);
    usePlayerStore.getState().setExpandedOpen(true);
    expect(usePlayerStore.getState().gaplessEnabled).toBe(false);
    expect(usePlayerStore.getState().autoplayEnabled).toBe(false);
    expect(usePlayerStore.getState().expandedOpen).toBe(true);
  });
});

describe("player-persistence & hydration", () => {
  beforeEach(() => {
    resetStores();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("persists and sanitizes localStorage snapshots defensively, clamping bounds and truncating queue to 200", () => {
    const oversizedQueue = Array.from({ length: 215 }, (_, idx) =>
      makeTrack(`11111111-1111-4111-8111-${String(idx).padStart(12, "0")}`, {
        coverUrl: idx === 0 ? "javascript:alert(1)" : "/images/seed/cover.svg",
        audioPath: idx === 0 ? "http://insecure.example.com/a.mp3" : "/audio/seed/a.wav",
        externalStreamUrl:
          idx === 0 ? "//evil.example.com/stream.mp3" : "https://cdn.example.com/a.mp3",
      }),
    );

    const dirtySnapshot: PersistedPlayerSnapshot = {
      currentTrack: oversizedQueue[0]!,
      queue: oversizedQueue,
      queueIndex: 250,
      positionSec: -15,
      shuffle: true,
      repeatMode: "all",
      volume: 2.5,
      isMuted: false,
      crossfadeSeconds: 99,
      gaplessEnabled: false,
      updatedAt: 1700000000000,
    };

    window.localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(dirtySnapshot));

    const loaded = loadPlayerSnapshot();
    expect(loaded).not.toBeNull();
    expect(loaded?.queue).toHaveLength(200);
    expect(loaded?.queueIndex).toBe(199);
    expect(loaded?.positionSec).toBe(0);
    expect(loaded?.volume).toBe(1);
    expect(loaded?.crossfadeSeconds).toBe(12);
    expect(loaded?.currentTrack?.coverUrl).toBeNull();
    expect(loaded?.currentTrack?.audioPath).toBeNull();
    expect(loaded?.currentTrack?.externalStreamUrl).toBeNull();
    expect(loaded?.queue[1]?.coverUrl).toBe("/images/seed/cover.svg");
    expect(loaded?.queue[1]?.audioPath).toBe("/audio/seed/a.wav");
    expect(loaded?.queue[1]?.externalStreamUrl).toBe("https://cdn.example.com/a.mp3");

    // Hydrates store safely in paused state
    usePlayerStore.getState().hydrateSavedState({
      ...loaded!,
      positionSec: 45,
    });
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().queue).toHaveLength(200);
    expect(usePlayerStore.getState().volume).toBe(1);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(45);
  });

  it("handles malformed JSON and storage quota errors without throwing", () => {
    window.localStorage.setItem(PLAYER_STORAGE_KEY, "{not-valid-json");
    expect(loadPlayerSnapshot()).toBeNull();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });

    expect(() =>
      savePlayerSnapshot({
        currentTrack: null,
        queue: [],
        queueIndex: 0,
        positionSec: 0,
        shuffle: false,
        repeatMode: "off",
        volume: 0.85,
        isMuted: false,
        crossfadeSeconds: 0,
        gaplessEnabled: true,
        updatedAt: Date.now(),
      }),
    ).not.toThrow();
  });

  it("builds valid playbackSessionSchema payloads for mixed UUID/external and external-only queues", () => {
    const u1 = makeTrack(UUID_1);
    const ext = makeExternalTrack("ext:jamendo:123");
    const u2 = makeTrack(UUID_2);

    // Mixed queue: filters out external IDs and recomputes queue_index
    const mixedPayload = toServerPlaybackSessionPayload({
      currentTrack: u2,
      queue: [u1, ext, u2],
      queueIndex: 2,
      positionSec: 33.5,
      shuffle: true,
      repeatMode: "all",
    });

    expect(mixedPayload).toEqual({
      current_track_id: UUID_2,
      queue_track_ids: [UUID_1, UUID_2],
      queue_index: 1,
      position_sec: 33.5,
      shuffle: true,
      repeat_mode: "all",
    });
    expect(playbackSessionSchema.safeParse(mixedPayload).success).toBe(true);

    // External-only queue: produces valid null-track payload so API never 400s
    const extOnlyPayload = toServerPlaybackSessionPayload({
      currentTrack: ext,
      queue: [ext],
      queueIndex: 0,
      positionSec: 99,
      shuffle: false,
      repeatMode: "off",
    });

    expect(extOnlyPayload).toEqual({
      current_track_id: null,
      queue_track_ids: [],
      queue_index: 0,
      position_sec: 0,
      shuffle: false,
      repeat_mode: "off",
    });
    expect(playbackSessionSchema.safeParse(extOnlyPayload).success).toBe(true);

    // Mixed queue with external currentTrack keeps valid UUID queue_index and zero position
    const mixedWithExtActive = toServerPlaybackSessionPayload({
      currentTrack: ext,
      queue: [u1, ext, u2],
      queueIndex: 1,
      positionSec: 50,
      shuffle: false,
      repeatMode: "one",
    });
    expect(mixedWithExtActive.current_track_id).toBeNull();
    expect(mixedWithExtActive.queue_track_ids).toEqual([UUID_1, UUID_2]);
    expect(mixedWithExtActive.queue_index).toBe(1);
    expect(mixedWithExtActive.position_sec).toBe(0);
    expect(playbackSessionSchema.safeParse(mixedWithExtActive).success).toBe(
      true,
    );
  });

  it("roundtrips savePlayerSnapshot and loadPlayerSnapshot cleanly", () => {
    const t1 = makeTrack(UUID_1);
    const snapshot: PersistedPlayerSnapshot = {
      currentTrack: t1,
      queue: [t1],
      queueIndex: 0,
      positionSec: 12.5,
      shuffle: false,
      repeatMode: "off",
      volume: 0.7,
      isMuted: false,
      crossfadeSeconds: 4,
      gaplessEnabled: true,
      updatedAt: 1700000000000,
    };

    savePlayerSnapshot(snapshot);
    const loaded = loadPlayerSnapshot();
    expect(loaded).toEqual(snapshot);
  });

  it("isolates playback progress by trackId and rejects stale updates from previous track", () => {
    const t1 = makeTrack(UUID_1, { durationSec: 200 });
    const t2 = makeTrack(UUID_2, { durationSec: 350 });

    const player = usePlayerStore.getState();

    // Start playing track 1
    player.playTrack(t1, [t1, t2], 0);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlaybackProgressStore.getState().trackId).toBe(UUID_1);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    // Track 1 ticks progress up to 75 seconds
    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 75,
      trackId: UUID_1,
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(75);

    // Now switch to track 2
    usePlayerStore.getState().nextTrack("manual");
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_2);
    expect(usePlaybackProgressStore.getState().trackId).toBe(UUID_2);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);
    expect(usePlaybackProgressStore.getState().durationSec).toBe(350);

    // Stale tick arriving from track 1's old player/interval must be REJECTED
    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 75.25,
      trackId: UUID_1,
    });
    // Time must STAY at 0, not revert to 75.25!
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    // Progress with matching trackId is accepted
    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 1.5,
      trackId: UUID_2,
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(1.5);
  });

  it("handles repeatMode one and sleepAfterTrack consistently on crossfade and resets progress", () => {
    const t1 = makeTrack(UUID_1, { durationSec: 180 });
    const t2 = makeTrack(UUID_2, { durationSec: 200 });

    usePlayerStore.getState().playTrack(t1, [t1, t2], 0);
    usePlayerStore.setState({ repeatMode: "one" });
    usePlaybackProgressStore.getState().setProgress({
      trackId: UUID_1,
      currentTimeSec: 175,
    });

    expect(usePlayerStore.getState().getNextTrackInfo("crossfade")).toEqual({
      index: 0,
      track: t1,
    });
    usePlayerStore.getState().nextTrack("crossfade");
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(usePlayerStore.getState().status).toBe("playing");
    expect(usePlayerStore.getState().seekTargetSec).toBe(0);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    // Sleep after track pauses cleanly on crossfade trigger too
    usePlayerStore.setState({ repeatMode: "off", sleepAfterTrack: true });
    usePlayerStore.getState().nextTrack("crossfade");
    expect(usePlayerStore.getState().sleepAfterTrack).toBe(false);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
  });
});
