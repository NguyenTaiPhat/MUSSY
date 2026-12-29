import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopSyncBridge } from "@/components/desktop/DesktopSyncBridge";
import { AudioEngineProvider } from "@/components/player/AudioEngineProvider";
import { YouTubeEmbedDeck } from "@/components/player/YouTubeEmbedDeck";
import { ToastProvider } from "@/components/ui/ToastProvider";
import {
  getAudioEngine,
  resetAudioEngineForTests,
} from "@/lib/audio/audio-engine";
import * as mediaSession from "@/lib/audio/media-session";
import {
  PLAYER_STORAGE_KEY,
  loadPlayerSnapshot,
  savePlayerSnapshot,
} from "@/lib/audio/player-persistence";
import * as nativeBridge from "@/lib/desktop/native-audio-bridge";
import * as tauriBridge from "@/lib/desktop/tauri-bridge";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useAuthStore } from "@/stores/auth-store";
import { usePlaybackProgressStore, usePlayerStore } from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const UUID_1 = "11111111-1111-4111-8111-111111111111";

function makeYouTubeTrack(
  videoId = "dQw4w9WgXcQ",
  overrides: Partial<PlayerTrack> = {},
): PlayerTrack {
  return {
    id: `ext:youtube_embed:${videoId}`,
    slug: `youtube-${videoId}`,
    title: "Official Music Video",
    artistId: null,
    artistName: "Official Artist",
    albumId: null,
    albumTitle: null,
    durationSec: 215,
    coverUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: "Official YouTube Embedded Player",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: videoId,
    externalId: videoId,
    isDownloadable: false,
    ...overrides,
  };
}

function makeHtml5Track(id = UUID_1): PlayerTrack {
  return {
    id,
    slug: "local-track",
    title: "Local Track",
    artistId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    artistName: "Local Artist",
    albumId: null,
    durationSec: 180,
    coverUrl: "/images/seed/cover-nocturne.svg",
    audioSourceType: "supabase_storage",
    sourceProvider: "cc0_seed",
    licenseType: "cc0",
    audioPath: "/audio/seed/tape-horizon.wav",
    isDownloadable: true,
  };
}

interface MockYTPlayerInstance {
  playVideo: ReturnType<typeof vi.fn>;
  pauseVideo: ReturnType<typeof vi.fn>;
  seekTo: ReturnType<typeof vi.fn>;
  setVolume: ReturnType<typeof vi.fn>;
  mute: ReturnType<typeof vi.fn>;
  unMute: ReturnType<typeof vi.fn>;
  getCurrentTime: ReturnType<typeof vi.fn>;
  getDuration: ReturnType<typeof vi.fn>;
  getVideoLoadedFraction: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  events: {
    onReady?: (e: { target: MockYTPlayerInstance }) => void;
    onStateChange?: (e: { data: number; target: MockYTPlayerInstance }) => void;
    onError?: (e: { data: number; target: MockYTPlayerInstance }) => void;
  };
  hostEl: HTMLElement;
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
  useAuthStore.setState({
    status: "unauthenticated",
    user: null,
    profile: null,
    preferences: null,
  });
}

describe("YouTubeEmbedDeck & AudioEngineProvider", () => {
  let createdPlayers: MockYTPlayerInstance[];
  let ytConstructorSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    resetAudioEngineForTests();
    resetStores();

    createdPlayers = [];
    ytConstructorSpy = vi.fn(function MockYTPlayer(
      hostEl: HTMLElement,
      config: {
        videoId: string;
        playerVars?: Record<string, unknown>;
        events?: MockYTPlayerInstance["events"];
      },
    ) {
      const instance: MockYTPlayerInstance = {
        playVideo: vi.fn(),
        pauseVideo: vi.fn(),
        seekTo: vi.fn(),
        setVolume: vi.fn(),
        mute: vi.fn(),
        unMute: vi.fn(),
        getCurrentTime: vi.fn(() => 12.5),
        getDuration: vi.fn(() => 215),
        getVideoLoadedFraction: vi.fn(() => 0.4),
        destroy: vi.fn(),
        events: config.events ?? {},
        hostEl,
      };
      createdPlayers.push(instance);
      return instance;
    });

    Object.defineProperty(window, "YT", {
      configurable: true,
      writable: true,
      value: {
        Player: ytConstructorSpy,
        PlayerState: {
          UNSTARTED: -1,
          ENDED: 0,
          PLAYING: 1,
          PAUSED: 2,
          BUFFERING: 3,
          CUED: 5,
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
    resetAudioEngineForTests();
    delete (window as { YT?: unknown }).YT;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders nothing for HTML5 tracks and mounts a >=200x200 visible YT.Player stage for YouTube tracks", async () => {
    const { container } = render(<YouTubeEmbedDeck />);
    expect(container.firstChild).toBeNull();

    const ytTrack = makeYouTubeTrack("vid123456");
    act(() => {
      usePlayerStore.getState().playTrack(ytTrack);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(ytConstructorSpy).toHaveBeenCalledTimes(1);
    expect(ytConstructorSpy).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        videoId: "vid123456",
        playerVars: expect.objectContaining({
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          controls: 0,
        }),
      }),
    );

    const stage = screen.getByTestId("youtube-embed-stage");
    const viewport = screen.getByTestId("youtube-embed-viewport");
    expect(stage).not.toHaveClass("hidden");
    expect(stage.style.display).not.toBe("none");
    expect(stage).toHaveClass("min-w-[260px]", "min-h-[200px]", "pointer-events-none");
    expect(stage).toHaveStyle({ opacity: "0.002" });
    expect(viewport).toHaveClass("min-w-[260px]", "min-h-[200px]", "h-full");

    const player = createdPlayers[0]!;
    act(() => {
      player.events.onReady?.({ target: player });
    });
    expect(player.setVolume).toHaveBeenCalledWith(85);
    expect(player.playVideo).toHaveBeenCalledTimes(1);

    act(() => {
      player.events.onStateChange?.({ data: 1, target: player });
    });
    expect(usePlayerStore.getState().status).toBe("playing");

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(12.5);
    expect(usePlaybackProgressStore.getState().durationSec).toBe(215);
  });

  it("keeps the same player DOM node when expanding/collapsing and handles ENDED, repeat-one, seek, and unmount cleanup", async () => {
    const yt1 = makeYouTubeTrack("vidOne111");
    const html5 = makeHtml5Track(UUID_1);

    const { unmount } = render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, html5], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player = createdPlayers[0]!;
    act(() => {
      player.events.onReady?.({ target: player });
      player.events.onStateChange?.({ data: 1, target: player });
    });

    const stageBefore = screen.getByTestId("youtube-embed-stage");
    expect(stageBefore).toHaveClass("pointer-events-none");

    act(() => {
      usePlayerStore.getState().setExpandedOpen(true);
    });

    const stageAfter = screen.getByTestId("youtube-embed-stage");
    expect(stageAfter).toBe(stageBefore);
    expect(stageAfter).toHaveClass("pointer-events-none");
    expect(player.destroy).not.toHaveBeenCalled();

    act(() => {
      usePlayerStore.getState().requestSeek(95);
    });
    expect(player.seekTo).toHaveBeenCalledWith(95, true);
    expect(usePlayerStore.getState().seekTargetSec).toBeNull();

    // Repeat-one replays without advancing queue
    act(() => {
      usePlayerStore.setState({ repeatMode: "one" });
      player.events.onStateChange?.({ data: 0, target: player });
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt1.id);
    expect(player.seekTo).toHaveBeenLastCalledWith(0, true);

    // Repeat off advances queue on ENDED and destroys YT player when switching to HTML5
    act(() => {
      usePlayerStore.setState({ repeatMode: "off" });
      player.events.onStateChange?.({ data: 0, target: player });
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(html5.id);
    expect(player.destroy).toHaveBeenCalledTimes(1);

    unmount();
  });

  it("destroys YT.Player on unmount", async () => {
    const yt1 = makeYouTubeTrack("vidUnmount");
    const { unmount } = render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player = createdPlayers[0]!;
    unmount();
    expect(player.destroy).toHaveBeenCalledTimes(1);
  });

  it("resets progress and currentTimeSec to 0 when switching between YouTube tracks", async () => {
    const yt1 = makeYouTubeTrack("vidAlpha");
    const yt2 = makeYouTubeTrack("vidBeta");
    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, yt2], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player1 = createdPlayers[0]!;
    act(() => {
      player1.events.onReady?.({ target: player1 });
      player1.events.onStateChange?.({ data: 1, target: player1 });
    });

    // Advance time on first track so it reaches 12.5s
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(12.5);

    // Switch to track 2
    act(() => {
      usePlayerStore.getState().nextTrack("manual");
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt2.id);
    expect(usePlaybackProgressStore.getState().trackId).toBe(yt2.id);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    // Stale tick from outgoing player 1 must be ignored
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        currentTimeSec: 12.5,
        trackId: yt1.id,
      });
    });
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);

    const player2 = createdPlayers[1]!;
    expect(player2).toBeDefined();

    act(() => {
      player2.events.onReady?.({ target: player2 });
    });

    // Track 2 must seek to 0 and start from 0, NOT the 12.5s from track 1
    expect(player2.seekTo).toHaveBeenCalledWith(0, true);
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(0);
  });

  it("keeps fixed A/B decks during crossfade and runs equal-power ramp only once incoming audio plays", async () => {
    const yt1 = makeYouTubeTrack("vidDeckOne", { durationSec: 200 });
    const yt2 = makeYouTubeTrack("vidDeckTwo", { durationSec: 200 });

    usePlayerStore.setState({ crossfadeSeconds: 4, volume: 1 });
    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, yt2], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player1 = createdPlayers[0]!;
    act(() => {
      player1.events.onReady?.({ target: player1 });
      player1.events.onStateChange?.({ data: 1, target: player1 });
    });

    // Simulate pre-load window: 193s of 200s (remaining = 7s <= crossfade(4) + 3.5s)
    player1.getCurrentTime.mockReturnValue(193);
    player1.getDuration.mockReturnValue(200);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    await act(async () => {
      await Promise.resolve();
    });

    // Standby deck silently preloads track 2 without destroying player1
    expect(createdPlayers).toHaveLength(2);
    const player2 = createdPlayers[1]!;
    expect(player1.destroy).not.toHaveBeenCalled();

    act(() => {
      player2.events.onReady?.({ target: player2 });
    });
    expect(player2.mute).toHaveBeenCalled();
    expect(player2.pauseVideo).toHaveBeenCalled();

    // Advance into outro crossfade window: 196.5s (remaining = 3.5s <= 4s)
    player1.getCurrentTime.mockReturnValue(196.5);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    // Promoted track 2 using existing preloaded player2 (no 3rd YT.Player instance created!)
    expect(createdPlayers).toHaveLength(2);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt2.id);
    expect(player1.destroy).not.toHaveBeenCalled();
    expect(player2.unMute).toHaveBeenCalled();
    expect(player2.playVideo).toHaveBeenCalled();

    // Equal-power fade begins once player2 enters PLAYING
    act(() => {
      player2.events.onStateChange?.({ data: 1, target: player2 });
    });

    // Halfway through 4s crossfade (t = 2000ms): both gains are around ~70-75% (equal-power)
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    const outMidCall = player1.setVolume.mock.calls.at(-1)?.[0] as number;
    const inMidCall = player2.setVolume.mock.calls.at(-1)?.[0] as number;
    expect(outMidCall).toBeGreaterThan(55);
    expect(outMidCall).toBeLessThan(80);
    expect(inMidCall).toBeGreaterThan(60);
    expect(inMidCall).toBeLessThan(85);

    // Finish remaining 2s of crossfade -> outgoing player1 pauses & destroys cleanly
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(player1.pauseVideo).toHaveBeenCalled();
    expect(player1.destroy).toHaveBeenCalledTimes(1);
    expect(player2.setVolume.mock.calls.at(-1)?.[0]).toBe(100);
  });

  it("seeks outgoing YouTube track to its outro tail and blends equal-power crossfade on manual Next", async () => {
    const yt1 = makeYouTubeTrack("vidManualA", { durationSec: 200 });
    const yt2 = makeYouTubeTrack("vidManualB", { durationSec: 200 });

    usePlayerStore.setState({ crossfadeSeconds: 6, volume: 1 });
    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, yt2], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player1 = createdPlayers[0]!;
    player1.getCurrentTime.mockReturnValue(20);
    player1.getDuration.mockReturnValue(200);
    act(() => {
      player1.events.onReady?.({ target: player1 });
      player1.events.onStateChange?.({ data: 1, target: player1 });
    });

    // User manually clicks Next mid-song (at 20s of 200s): outgoing player seeks to 194s outro
    act(() => {
      usePlayerStore.getState().nextTrack("manual");
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(player1.seekTo).toHaveBeenCalledWith(194, true);

    const player2 = createdPlayers[1]!;
    expect(player1.destroy).not.toHaveBeenCalled();

    act(() => {
      player2.events.onReady?.({ target: player2 });
      player2.events.onStateChange?.({ data: 1, target: player2 });
    });

    // Mid-crossfade (after 3000ms of 6000ms outro blend), outgoing track is still fading out
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(player1.destroy).not.toHaveBeenCalled();

    // Completes full 6000ms outro crossfade cleanly
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(player1.destroy).toHaveBeenCalledTimes(1);
    expect(player2.setVolume.mock.calls.at(-1)?.[0]).toBe(100);
  });

  it("AudioEngineProvider hydrates snapshot, runs sleep timer toast, syncs auth preferences once per updated_at, and persists session", async () => {
    const savedTrack = makeHtml5Track(UUID_1);
    savePlayerSnapshot({
      currentTrack: savedTrack,
      queue: [savedTrack],
      queueIndex: 0,
      positionSec: 54,
      shuffle: false,
      repeatMode: "off",
      volume: 0.6,
      isMuted: false,
      crossfadeSeconds: 2,
      gaplessEnabled: true,
      updatedAt: Date.now() - 1000,
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 200 }));

    render(
      <ToastProvider>
        <AudioEngineProvider />
      </ToastProvider>,
    );

    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(54);

    // Authenticated preferences sync guarded by updated_at
    act(() => {
      useAuthStore.setState({
        status: "authenticated",
        user: {
          id: "user-1",
          email: "u@example.com",
          role: "user",
          status: "active",
          emailVerifiedAt: "2026-01-01T00:00:00Z",
        },
        profile: null,
        preferences: {
          user_id: "user-1",
          theme: "dark",
          crossfade_seconds: 6,
          gapless_enabled: false,
          autoplay_enabled: false,
          volume: 0.45,
          is_muted: true,
          preferred_genre_ids: [],
          updated_at: "2026-11-30T10:00:00Z",
        },
      });
    });

    expect(usePlayerStore.getState().crossfadeSeconds).toBe(6);
    expect(usePlayerStore.getState().gaplessEnabled).toBe(false);
    expect(usePlayerStore.getState().autoplayEnabled).toBe(false);
    expect(usePlayerStore.getState().volume).toBe(0.45);
    expect(usePlayerStore.getState().isMuted).toBe(true);

    // Local volume change should NOT be clobbered if preferences reference changes with same updated_at
    act(() => {
      usePlayerStore.getState().setVolume(0.75);
      useAuthStore.setState({
        preferences: {
          ...useAuthStore.getState().preferences!,
        },
      });
    });
    expect(usePlayerStore.getState().volume).toBe(0.75);

    // Sleep timer countdown pauses playback & shows neutral toast
    act(() => {
      usePlayerStore.setState({ status: "playing" });
      usePlayerStore.getState().setSleepTimer(1);
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlayerStore.getState().sleepTimerEndsAt).toBeNull();
    expect(screen.getByText("Sleep timer paused playback")).toBeInTheDocument();

    // Debounced server persistence + localStorage snapshot
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(window.localStorage.getItem(PLAYER_STORAGE_KEY)).toContain(UUID_1);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/me/playback-session",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  it("toggles play/pause on Spacebar globally while ignoring text inputs", () => {
    const track = makeYouTubeTrack("vidSpace01");
    usePlayerStore.getState().playTrack(track);
    usePlayerStore.getState().setStatus("playing");

    render(
      <ToastProvider>
        <input aria-label="Search input" type="text" />
        <AudioEngineProvider />
      </ToastProvider>,
    );

    // Space inside text input must NOT pause playback
    const input = screen.getByLabelText("Search input");
    fireEvent.keyDown(input, { key: " ", code: "Space" });
    expect(usePlayerStore.getState().status).toBe("playing");

    // Space outside inputs toggles pause -> play
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(usePlayerStore.getState().status).toBe("paused");

    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(usePlayerStore.getState().status).toBe("playing");
  });

  it("debounces brief YouTube buffering and never re-calls playVideo or setVolume(0) mid-buffer", async () => {
    const track = makeYouTubeTrack("vidBuf001");
    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(track);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const player = createdPlayers[0]!;
    act(() => {
      player.events.onReady?.({ target: player });
      player.events.onStateChange?.({ data: 1, target: player }); // PLAYING
    });
    expect(usePlayerStore.getState().status).toBe("playing");

    player.playVideo.mockClear();
    player.setVolume.mockClear();

    // Brief 200ms chunk buffer should stay "playing" without touching player controls
    act(() => {
      player.events.onStateChange?.({ data: 3, target: player }); // BUFFERING
      vi.advanceTimersByTime(200);
      player.events.onStateChange?.({ data: 1, target: player }); // back to PLAYING
    });
    expect(usePlayerStore.getState().status).toBe("playing");
    expect(player.playVideo).not.toHaveBeenCalled();
    expect(player.setVolume).not.toHaveBeenCalled();

    // Prolonged >500ms buffering transitions UI to "buffering" without re-kicking playVideo/setVolume(0)
    act(() => {
      player.events.onStateChange?.({ data: 3, target: player }); // BUFFERING
      vi.advanceTimersByTime(550);
    });
    expect(usePlayerStore.getState().status).toBe("buffering");
    expect(player.playVideo).not.toHaveBeenCalled();
    expect(player.setVolume).not.toHaveBeenCalled();

    // Recovering back to PLAYING also never kicks playVideo or zeroes volume
    act(() => {
      player.events.onStateChange?.({ data: 1, target: player });
    });
    expect(usePlayerStore.getState().status).toBe("playing");
    expect(player.playVideo).not.toHaveBeenCalled();
    expect(player.setVolume).not.toHaveBeenCalled();
  });

  it("preserves hydrated YouTube timestamp across mount/onReady and resumes from saved position on Play", async () => {
    const ytTrack = makeYouTubeTrack("vidResume54", { durationSec: 215 });
    savePlayerSnapshot({
      currentTrack: ytTrack,
      queue: [ytTrack],
      queueIndex: 0,
      positionSec: 54.4,
      shuffle: false,
      repeatMode: "off",
      volume: 0.85,
      isMuted: false,
      crossfadeSeconds: 0,
      gaplessEnabled: true,
      updatedAt: Date.now(),
    });

    render(
      <ToastProvider>
        <AudioEngineProvider />
        <YouTubeEmbedDeck />
      </ToastProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(usePlayerStore.getState().currentTrack?.id).toBe(ytTrack.id);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(54.4);
    expect(ytConstructorSpy).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        videoId: "vidResume54",
        playerVars: expect.objectContaining({ start: 54 }),
      }),
    );

    const player = createdPlayers[0]!;
    act(() => {
      player.events.onReady?.({ target: player });
    });

    // Ready while paused must NOT reset restored progress back to 0 or autoplay
    expect(player.seekTo).not.toHaveBeenCalledWith(0, true);
    expect(player.playVideo).not.toHaveBeenCalled();
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(54.4);

    // Pressing Play seeks to the exact restored second and starts playing
    act(() => {
      usePlayerStore.getState().togglePlayPause();
    });
    expect(player.seekTo).toHaveBeenCalledWith(54.4, true);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
  });

  it("preserves hydrated HTML5/local timestamp and resumes loadAndPlayTrack from saved positionSec", () => {
    const savedTrack = makeHtml5Track(UUID_1);
    savePlayerSnapshot({
      currentTrack: savedTrack,
      queue: [savedTrack],
      queueIndex: 0,
      positionSec: 73.5,
      shuffle: false,
      repeatMode: "off",
      volume: 0.75,
      isMuted: false,
      crossfadeSeconds: 0,
      gaplessEnabled: true,
      updatedAt: Date.now(),
    });

    const engine = getAudioEngine();
    const loadSpy = vi
      .spyOn(
        engine as unknown as {
          loadAndPlayTrack: (track: PlayerTrack, pos?: number) => Promise<void>;
        },
        "loadAndPlayTrack",
      )
      .mockResolvedValue();

    render(
      <ToastProvider>
        <AudioEngineProvider />
      </ToastProvider>,
    );

    expect(usePlayerStore.getState().currentTrack?.id).toBe(UUID_1);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(usePlaybackProgressStore.getState().currentTimeSec).toBe(73.5);

    act(() => {
      usePlayerStore.getState().togglePlayPause();
    });

    expect(loadSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: UUID_1 }),
      73.5,
      expect.objectContaining({ queueIndex: 0, useCrossfade: false }),
    );
  });

  it("flushes playback position immediately on seek, blur, visibilitychange, pagehide, and 2s playing ticks", () => {
    const ytTrack = makeYouTubeTrack("vidFlush01", { durationSec: 240 });
    render(
      <ToastProvider>
        <AudioEngineProvider />
      </ToastProvider>,
    );

    act(() => {
      usePlayerStore.getState().playTrack(ytTrack);
      usePlayerStore.getState().setStatus("playing");
      usePlaybackProgressStore.getState().setProgress({
        trackId: ytTrack.id,
        currentTimeSec: 31.2,
      });
    });

    // Periodic 2s persist saves current position even without an explicit close event
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(loadPlayerSnapshot()?.positionSec).toBe(31.2);

    // Window blur (Alt+F4 / focus loss) flushes immediately
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        trackId: ytTrack.id,
        currentTimeSec: 44.8,
      });
      window.dispatchEvent(new Event("blur"));
    });
    expect(loadPlayerSnapshot()?.positionSec).toBe(44.8);

    // Hidden visibility (minimize / hide to tray) flushes immediately
    const origVisibility = document.visibilityState;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        trackId: ytTrack.id,
        currentTimeSec: 67.1,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(loadPlayerSnapshot()?.positionSec).toBe(67.1);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: origVisibility,
    });

    // Seeking while paused updates persisted snapshot immediately via seekRequestSeq
    act(() => {
      usePlayerStore.getState().setStatus("paused");
      usePlaybackProgressStore.getState().setProgress({
        trackId: ytTrack.id,
        currentTimeSec: 109.5,
      });
      usePlayerStore.getState().requestSeek(109.5);
    });
    expect(loadPlayerSnapshot()?.positionSec).toBe(109.5);

    // pagehide flushes immediately
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        trackId: ytTrack.id,
        currentTimeSec: 121.4,
      });
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(loadPlayerSnapshot()?.positionSec).toBe(121.4);
  });

  it("recovers from same-track restart (loading while already playing) and resets autoCrossfade trigger on revisit", async () => {
    const yt1 = makeYouTubeTrack("vidLoopOne", { durationSec: 200 });
    const yt2 = makeYouTubeTrack("vidLoopTwo", { durationSec: 200 });
    usePlayerStore.setState({ crossfadeSeconds: 5, volume: 1 });

    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, yt2], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const p1 = createdPlayers[0]!;
    act(() => {
      p1.events.onReady?.({ target: p1 });
      p1.events.onStateChange?.({ data: 1, target: p1 });
    });
    expect(usePlayerStore.getState().status).toBe("playing");

    // Re-calling jumpToQueueIndex(0) while already playing must NOT freeze in "loading"
    p1.seekTo.mockClear();
    p1.playVideo.mockClear();
    act(() => {
      usePlayerStore.getState().jumpToQueueIndex(0);
    });
    expect(p1.seekTo).toHaveBeenCalledWith(0, true);
    expect(p1.playVideo).toHaveBeenCalled();
    expect(usePlayerStore.getState().status).toBe("playing");

    // Trigger auto-crossfade from yt1 -> yt2
    p1.getCurrentTime.mockReturnValue(196);
    p1.getDuration.mockReturnValue(200);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt2.id);

    const p2 = createdPlayers[1]!;
    act(() => {
      p2.events.onReady?.({ target: p2 });
      p2.events.onStateChange?.({ data: 1, target: p2 });
    });

    // Manually go back to yt1 -> yt1 must be able to auto-crossfade again
    act(() => {
      usePlayerStore.getState().previousTrack(1);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt1.id);

    const p1Again = createdPlayers.at(-1)!;
    p1Again.getCurrentTime.mockReturnValue(196);
    p1Again.getDuration.mockReturnValue(200);
    act(() => {
      p1Again.events.onReady?.({ target: p1Again });
      p1Again.events.onStateChange?.({ data: 1, target: p1Again });
    });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt2.id);
  });

  it("does not autoplay promoted preloaded YouTube deck when store status is paused", async () => {
    const yt1 = makeYouTubeTrack("vidPausePreA", { durationSec: 200 });
    const yt2 = makeYouTubeTrack("vidPausePreB", { durationSec: 200 });
    usePlayerStore.setState({ crossfadeSeconds: 4, volume: 1 });

    render(<YouTubeEmbedDeck />);

    act(() => {
      usePlayerStore.getState().playTrack(yt1, [yt1, yt2], 0);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const p1 = createdPlayers[0]!;
    act(() => {
      p1.events.onReady?.({ target: p1 });
      p1.events.onStateChange?.({ data: 1, target: p1 });
    });

    // Preload yt2 on standby deck
    p1.getCurrentTime.mockReturnValue(193);
    p1.getDuration.mockReturnValue(200);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    await act(async () => {
      await Promise.resolve();
    });
    const p2 = createdPlayers[1]!;
    act(() => {
      p2.events.onReady?.({ target: p2 });
    });
    p2.playVideo.mockClear();

    // Pause, then remove active track -> queue advances to yt2 in "paused" status
    act(() => {
      usePlayerStore.getState().setStatus("paused");
      usePlayerStore.getState().removeFromQueue(0);
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(yt2.id);
    expect(usePlayerStore.getState().status).toBe("paused");
    expect(p2.playVideo).not.toHaveBeenCalled();
  });

  it("skips navigator.mediaSession in Tauri runtime and uses ref-counted webview media source for iframe", async () => {
    const isTauriSpy = vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);
    const bindSpy = vi.spyOn(mediaSession, "bindMediaSessionHandlers");
    const sourceActiveSpy = vi
      .spyOn(nativeBridge, "setWebviewMediaSourceActive")
      .mockResolvedValue();
    useAudioDspStore.setState({
      directAudioEnabled: false,
      preferVideoPlayback: true,
    });

    const yt1 = makeYouTubeTrack("vidTauriGate");
    const { unmount } = render(
      <ToastProvider>
        <AudioEngineProvider />
      </ToastProvider>,
    );

    expect(bindSpy).not.toHaveBeenCalled();

    act(() => {
      usePlayerStore.getState().playTrack(yt1);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(sourceActiveSpy).toHaveBeenCalledWith("iframe", true);

    unmount();
    expect(sourceActiveSpy).toHaveBeenCalledWith("iframe", false);
    isTauriSpy.mockRestore();
  });

  it("DesktopSyncBridge yields OS media updates when nativeAudioActive is true and handles explicit play/pause/stop/previous commands", async () => {
    vi.spyOn(tauriBridge, "isTauriRuntime").mockReturnValue(true);
    const updateMediaSpy = vi
      .spyOn(tauriBridge, "updateNativeMediaState")
      .mockResolvedValue();
    const tooltipSpy = vi
      .spyOn(tauriBridge, "updateTrayTooltip")
      .mockResolvedValue();

    let remoteHandler: ((cmd: tauriBridge.RemoteCommandPayload) => void) | null =
      null;
    vi.spyOn(tauriBridge, "listenEvent").mockImplementation(
      async (eventName, handler) => {
        if (eventName === "mussy:remote-command") {
          remoteHandler = handler as (cmd: tauriBridge.RemoteCommandPayload) => void;
        }
        return () => {};
      },
    );

    const t1 = makeHtml5Track(UUID_1);
    const t2 = makeHtml5Track("22222222-2222-4222-8222-222222222222");
    useAudioDspStore.setState({ nativeAudioActive: true });
    usePlayerStore.getState().playTrack(t2, [t1, t2], 1);
    usePlayerStore.getState().setStatus("playing");

    render(<DesktopSyncBridge />);
    await act(async () => {
      await Promise.resolve();
    });

    // Yields SMTC/Discord/tray tooltip updates to Rust while nativeAudioActive is true
    expect(updateMediaSpy).not.toHaveBeenCalled();
    expect(tooltipSpy).not.toHaveBeenCalled();

    // Explicit pause when already paused is a no-op; explicit play starts playback
    expect(remoteHandler).not.toBeNull();
    act(() => {
      remoteHandler!({ action: "pause" as tauriBridge.RemoteCommandPayload["action"] });
    });
    expect(usePlayerStore.getState().status).toBe("paused");
    act(() => {
      remoteHandler!({ action: "pause" as tauriBridge.RemoteCommandPayload["action"] });
    });
    expect(usePlayerStore.getState().status).toBe("paused");

    act(() => {
      remoteHandler!({ action: "play" as tauriBridge.RemoteCommandPayload["action"] });
    });
    expect(usePlayerStore.getState().status).toBe("playing");

    act(() => {
      remoteHandler!({ action: "stop" as tauriBridge.RemoteCommandPayload["action"] });
    });
    expect(usePlayerStore.getState().status).toBe("paused");

    // Explicit "previous" navigates to previous track
    usePlaybackProgressStore.getState().setProgress({ currentTimeSec: 0 });
    act(() => {
      remoteHandler!({
        action: "previous" as tauriBridge.RemoteCommandPayload["action"],
      });
    });
    expect(usePlayerStore.getState().currentTrack?.id).toBe(t1.id);
  });
});
