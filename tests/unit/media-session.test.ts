import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bindMediaSessionHandlers,
  syncMediaSessionMetadata,
  syncMediaSessionState,
} from "@/lib/audio/media-session";
import type { PlayerTrack } from "@/types/player";

function makeTrack(overrides: Partial<PlayerTrack> = {}): PlayerTrack {
  return {
    id: "44444444-4444-4444-8444-444444444401",
    slug: "tape-horizon-sample",
    title: "Tape Horizon",
    artistId: "11111111-1111-4111-8111-111111111101",
    artistName: "Kuro Tape Ensemble",
    albumId: "22222222-2222-4222-8222-222222222201",
    albumTitle: "Midnight Console Vol. 1",
    durationSec: 180,
    coverUrl: "/images/seed/cover-nocturne.svg",
    audioSourceType: "supabase_storage",
    sourceProvider: "cc0_seed",
    licenseType: "cc0",
    isDownloadable: true,
    ...overrides,
  };
}

describe("media-session helpers", () => {
  const originalMediaSessionDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    "mediaSession",
  );
  const originalMediaMetadata = globalThis.MediaMetadata;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalMediaSessionDescriptor) {
      Object.defineProperty(
        navigator,
        "mediaSession",
        originalMediaSessionDescriptor,
      );
    } else {
      Reflect.deleteProperty(navigator, "mediaSession");
    }

    if (originalMediaMetadata) {
      globalThis.MediaMetadata = originalMediaMetadata;
    } else {
      Reflect.deleteProperty(globalThis, "MediaMetadata");
    }
  });

  it("no-ops safely when navigator.mediaSession is unavailable", () => {
    Reflect.deleteProperty(navigator, "mediaSession");

    expect(() => syncMediaSessionMetadata(makeTrack())).not.toThrow();
    expect(() =>
      syncMediaSessionState({
        status: "playing",
        durationSec: 120,
        positionSec: 10,
      }),
    ).not.toThrow();

    const cleanup = bindMediaSessionHandlers({
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrevious: vi.fn(),
      onNext: vi.fn(),
      onSeekTo: vi.fn(),
      onSeekBackward: vi.fn(),
      onSeekForward: vi.fn(),
    });
    expect(() => cleanup()).not.toThrow();
  });

  it("syncs MediaMetadata with safe origin-resolved artwork and clears metadata on null", () => {
    const mediaSessionMock = {
      metadata: null as MediaMetadata | null,
      playbackState: "none" as MediaSessionPlaybackState,
      setPositionState: vi.fn(),
      setActionHandler: vi.fn(),
    };
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: mediaSessionMock,
    });

    class MockMediaMetadata {
      title: string;
      artist: string;
      album: string;
      artwork: MediaImage[];
      constructor(init: MediaMetadataInit) {
        this.title = init.title ?? "";
        this.artist = init.artist ?? "";
        this.album = init.album ?? "";
        this.artwork = init.artwork ?? [];
      }
    }
    globalThis.MediaMetadata =
      MockMediaMetadata as unknown as typeof MediaMetadata;

    syncMediaSessionMetadata(makeTrack());
    expect(mediaSessionMock.metadata).toMatchObject({
      title: "Tape Horizon",
      artist: "Kuro Tape Ensemble",
      album: "Midnight Console Vol. 1",
      artwork: [
        {
          src: `${window.location.origin}/images/seed/cover-nocturne.svg`,
        },
      ],
    });

    syncMediaSessionMetadata(
      makeTrack({ coverUrl: "https://cdn.example.com/cover.jpg" }),
    );
    expect(mediaSessionMock.metadata?.artwork).toEqual([
      { src: "https://cdn.example.com/cover.jpg" },
    ]);

    syncMediaSessionMetadata(makeTrack({ coverUrl: "javascript:alert(1)" }));
    expect(mediaSessionMock.metadata?.artwork).toEqual([]);

    syncMediaSessionMetadata(null);
    expect(mediaSessionMock.metadata).toBeNull();
  });

  it("maps playback states and clamps position within 0..duration", () => {
    const setPositionState = vi.fn();
    const mediaSessionMock = {
      metadata: null,
      playbackState: "none" as MediaSessionPlaybackState,
      setPositionState,
      setActionHandler: vi.fn(),
    };
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: mediaSessionMock,
    });

    syncMediaSessionState({
      status: "loading",
      durationSec: 120,
      positionSec: 150,
    });
    expect(mediaSessionMock.playbackState).toBe("playing");
    expect(setPositionState).toHaveBeenCalledWith({
      duration: 120,
      playbackRate: 1,
      position: 120,
    });

    syncMediaSessionState({
      status: "buffering",
      durationSec: 100,
      positionSec: 40,
    });
    expect(mediaSessionMock.playbackState).toBe("playing");

    syncMediaSessionState({
      status: "paused",
      durationSec: 100,
      positionSec: -5,
    });
    expect(mediaSessionMock.playbackState).toBe("paused");
    expect(setPositionState).toHaveBeenLastCalledWith({
      duration: 100,
      playbackRate: 1,
      position: 0,
    });

    setPositionState.mockImplementation(() => {
      throw new TypeError("Invalid position state");
    });
    expect(() =>
      syncMediaSessionState({
        status: "idle",
        durationSec: 50,
        positionSec: 10,
      }),
    ).not.toThrow();
    expect(mediaSessionMock.playbackState).toBe("none");
  });

  it("registers all 7 action handlers safely and cleans them up with null", () => {
    const registered = new Map<
      MediaSessionAction,
      MediaSessionActionHandler | null
    >();
    const setActionHandler = vi.fn(
      (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null,
      ) => {
        if (action === "seekbackward") {
          throw new Error("Unsupported action");
        }
        registered.set(action, handler);
      },
    );

    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: {
        metadata: null,
        playbackState: "none",
        setPositionState: vi.fn(),
        setActionHandler,
      },
    });

    const handlers = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrevious: vi.fn(),
      onNext: vi.fn(),
      onSeekTo: vi.fn(),
      onSeekBackward: vi.fn(),
      onSeekForward: vi.fn(),
    };

    const cleanup = bindMediaSessionHandlers(handlers);

    const expectedActions: MediaSessionAction[] = [
      "play",
      "pause",
      "previoustrack",
      "nexttrack",
      "seekto",
      "seekbackward",
      "seekforward",
    ];
    for (const action of expectedActions) {
      expect(setActionHandler).toHaveBeenCalledWith(
        action,
        expect.any(Function),
      );
    }

    registered.get("play")?.({ action: "play" });
    registered.get("pause")?.({ action: "pause" });
    registered.get("previoustrack")?.({ action: "previoustrack" });
    registered.get("nexttrack")?.({ action: "nexttrack" });
    registered.get("seekto")?.({ action: "seekto", seekTime: 45 });
    registered.get("seekforward")?.({ action: "seekforward" });
    registered.get("seekforward")?.({ action: "seekforward", seekOffset: 15 });

    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
    expect(handlers.onPause).toHaveBeenCalledTimes(1);
    expect(handlers.onPrevious).toHaveBeenCalledTimes(1);
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    expect(handlers.onSeekTo).toHaveBeenCalledWith(45);
    expect(handlers.onSeekForward).toHaveBeenNthCalledWith(1, 10);
    expect(handlers.onSeekForward).toHaveBeenNthCalledWith(2, 15);

    cleanup();
    for (const action of expectedActions) {
      expect(setActionHandler).toHaveBeenCalledWith(action, null);
    }
  });
});
