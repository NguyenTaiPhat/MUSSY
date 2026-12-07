import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LyricsPanelView } from "@/components/player/LyricsPanelView";
import { clearTrackLyricsCache } from "@/lib/lyrics/use-track-lyrics";
import type { PlaybackSyncPayload } from "@/lib/desktop/tauri-bridge";
import { MiniLyricsPage } from "@/pages/MiniLyricsPage";
import { useDesktopStore } from "@/stores/desktop-store";
import { usePlaybackProgressStore, usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

let playbackSyncListener: ((payload: PlaybackSyncPayload) => void) | null = null;
let mockIsTauri = false;
const mockSearchLyricsCandidates = vi.fn();

vi.mock("@/lib/desktop/tauri-bridge", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desktop/tauri-bridge")>(
    "@/lib/desktop/tauri-bridge",
  );
  return {
    ...actual,
    isTauriRuntime: () => mockIsTauri,
    searchLyricsCandidates: (...args: unknown[]) => mockSearchLyricsCandidates(...args),
    emitRequestSync: vi.fn().mockResolvedValue(undefined),
    listenEvent: vi.fn(async (eventName: string, cb: (p: PlaybackSyncPayload) => void) => {
      if (eventName === "mussy:playback-sync") {
        playbackSyncListener = cb;
      }
      return () => {
        if (eventName === "mussy:playback-sync") {
          playbackSyncListener = null;
        }
      };
    }),
  };
});

function makeTrack(id = "ytm-karaoke1"): PlayerTrack {
  return {
    id,
    slug: id,
    title: "Giữa Đại Lộ Đông Tây",
    artistId: null,
    artistName: "Uyên Linh",
    albumId: null,
    albumTitle: null,
    durationSec: 210,
    coverUrl: null,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    externalVideoId: "karaoke1",
    externalId: "karaoke1",
    isDownloadable: false,
  };
}

describe("Karaoke Lyrics Hướng A (LyricsPanelView & MiniLyricsPage)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    clearTrackLyricsCache();
    playbackSyncListener = null;
    mockIsTauri = false;
    useDesktopStore.setState({
      karaokeLyricsEnabled: true,
      reduceMotion: false,
      reduceBlur: false,
    });
    useUserLibraryStore.setState({
      customLyricsByTrackId: {},
      lyricsOffsetByTrackId: {},
    });
    usePlayerStore.setState({
      currentTrack: null,
      status: "paused",
      seekRequestSeq: 0,
      seekTargetSec: null,
    });
    usePlaybackProgressStore.getState().resetProgress(210, null);
    usePlaybackProgressStore.setState({ trackId: null });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("sweeps exact word-level YRC lyrics smoothly and allows toggling back to line highlight", () => {
    const track = makeTrack("ytm-yrc");
    const yrcContent = [
      "[1000,2000](1000,500,0)Anh (1500,500,0)yêu (2000,1000,0)em",
      "[5000,2000](5000,1000,0)Rất (6000,1000,0)nhiều",
    ].join("\n");

    useUserLibraryStore.getState().setCustomLyrics(track.id, yrcContent);
    usePlayerStore.setState({ currentTrack: track, status: "playing" });
    usePlaybackProgressStore.getState().setProgress({
      trackId: track.id,
      currentTimeSec: 1.75,
      durationSec: 210,
    });

    const { container } = render(<LyricsPanelView tone="dark" masked />);

    const activeLineContainer = container.querySelector('[data-karaoke-line="exact"]');
    expect(activeLineContainer).not.toBeNull();

    const words = container.querySelectorAll<HTMLElement>('[data-karaoke-word="true"]');
    expect(words).toHaveLength(3);
    expect(words[0]!.textContent).toBe("Anh");
    expect(Number(words[0]!.dataset.karaokeProgress)).toBe(1);
    expect(Number(words[1]!.dataset.karaokeProgress)).toBeCloseTo(0.5, 2);
    expect(Number(words[2]!.dataset.karaokeProgress)).toBe(0);

    // Toggle Karaoke off -> renders standard single text line
    const toggleBtn = screen.getByRole("button", { name: /Karaoke/i });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelectorAll('[data-karaoke-word="true"]')).toHaveLength(0);
    expect(screen.getByText("Anh yêu em")).toBeInTheDocument();
  });

  it("estimates word timings cleanly for line-level LRC and surfaces NetEase Karaoke badge in candidate picker", async () => {
    mockIsTauri = true;
    const track = makeTrack("ytm-lrc-only");
    useUserLibraryStore
      .getState()
      .setCustomLyrics(track.id, "[00:10.00]Từng câu hát vang\n[00:14.00]Còn mãi trong tim");

    mockSearchLyricsCandidates.mockResolvedValue([
      {
        id: "netease-999",
        title: track.title,
        artist: track.artistName,
        album: "Album Test",
        durationSec: 210,
        format: "lrc",
        content: "[10000,2000](10000,500,0)Từng (10500,500,0)câu",
        preview: "Từng câu",
        source: "netease",
        hasWordTiming: true,
      },
    ]);

    usePlayerStore.setState({ currentTrack: track, status: "playing" });
    usePlaybackProgressStore.getState().setProgress({
      trackId: track.id,
      currentTimeSec: 11.2,
      durationSec: 210,
    });

    const { container } = render(<LyricsPanelView tone="dark" masked />);
    expect(container.querySelector('[data-karaoke-line="estimated"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-karaoke-word="true"]').length).toBeGreaterThan(1);

    fireEvent.click(screen.getByRole("button", { name: /Đổi bản lời|Switch version/i }));
    await waitFor(() => {
      expect(screen.getByText("NetEase")).toBeInTheDocument();
    });
    const candidateBtn = screen.getByRole("button", { name: /Album Test/i });
    expect(candidateBtn).toHaveTextContent("Karaoke");
  });

  it("drives MiniLyricsPage word sweep from playback-sync payload and falls back when karaoke is disabled", async () => {
    render(<MiniLyricsPage />);

    await waitFor(() => {
      expect(playbackSyncListener).not.toBeNull();
    });

    act(() => {
      playbackSyncListener!({
        track: {
          id: "ytm-mini",
          title: "Mini Song",
          artistName: "Artist",
          coverUrl: null,
          durationSec: 180,
        },
        status: "playing",
        currentTimeSec: 10.6,
        durationSec: 180,
        isLiked: false,
        activeLyricLine: "Em ơi ở lại",
        nextLyricLine: "Đừng đi nhé",
        activeLyricStartMs: 10_000,
        activeLyricEndMs: 12_000,
        activeLyricWords: [
          { startMs: 10_000, endMs: 10_500, text: "Em", suffix: " " },
          { startMs: 10_500, endMs: 11_000, text: "ơi", suffix: " " },
          { startMs: 11_000, endMs: 12_000, text: "ở lại" },
        ],
        activeLyricOffsetSec: 0,
        karaokeEnabled: true,
        reduceMotion: false,
      });
    });

    const miniWords = document.querySelectorAll<HTMLElement>('[data-karaoke-word="true"]');
    expect(miniWords).toHaveLength(3);
    expect(Number(miniWords[0]!.dataset.karaokeProgress)).toBe(1);
    expect(Number(miniWords[1]!.dataset.karaokeProgress)).toBeCloseTo(0.2, 2);
    expect(Number(miniWords[2]!.dataset.karaokeProgress)).toBe(0);

    // Disable karaoke via sync payload -> falls back cleanly to plain active line text
    act(() => {
      playbackSyncListener!({
        track: {
          id: "ytm-mini",
          title: "Mini Song",
          artistName: "Artist",
          coverUrl: null,
          durationSec: 180,
        },
        status: "playing",
        currentTimeSec: 10.6,
        durationSec: 180,
        isLiked: false,
        activeLyricLine: "Em ơi ở lại",
        nextLyricLine: "Đừng đi nhé",
        activeLyricStartMs: 10_000,
        activeLyricEndMs: 12_000,
        activeLyricWords: [
          { startMs: 10_000, endMs: 10_500, text: "Em", suffix: " " },
        ],
        activeLyricOffsetSec: 0,
        karaokeEnabled: false,
      });
    });

    expect(document.querySelectorAll('[data-karaoke-word="true"]')).toHaveLength(0);
    expect(screen.getByText("Em ơi ở lại")).toBeInTheDocument();
  });
});
