import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LyricsPanelView } from "@/components/player/LyricsPanelView";
import {
  computeAnchorOffsetSec,
  formatLyricsOffsetSec,
} from "@/lib/lyrics/lrc-parser";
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

  it("computes 1-tap anchor sync offsets with 0.05s precision and [-45, 45] clamp", () => {
    expect(computeAnchorOffsetSec(15_260, 14_000)).toBe(1.25);
    expect(computeAnchorOffsetSec(13_740, 14_000)).toBe(-0.25);
    expect(computeAnchorOffsetSec(14_010, 14_000)).toBe(0);
    expect(computeAnchorOffsetSec(90_000, 10_000)).toBe(45);
    expect(computeAnchorOffsetSec(10_000, 90_000)).toBe(-45);
    expect(formatLyricsOffsetSec(1.25)).toBe("+1.25s");
    expect(formatLyricsOffsetSec(-0.3)).toBe("-0.30s");
    expect(formatLyricsOffsetSec(0)).toBe("0.00s");
  });

  it("locks lyrics beat in 1 tap when holding a lyric line for 420ms without seeking", () => {
    vi.useFakeTimers();
    try {
      const track = makeTrack("ytm-anchor-hold");
      useUserLibraryStore
        .getState()
        .setCustomLyrics(
          track.id,
          "[00:10.00]Câu hát đầu tiên\n[00:14.00]Câu đang hát chuẩn nhịp",
        );
      usePlayerStore.setState({ currentTrack: track, status: "playing" });
      usePlaybackProgressStore.getState().setProgress({
        trackId: track.id,
        currentTimeSec: 15.26,
        durationSec: 210,
      });

      render(<LyricsPanelView tone="dark" masked />);

      const secondLineBtn = screen.getByRole("button", {
        name: /Câu đang hát chuẩn nhịp/i,
      });

      fireEvent.pointerDown(secondLineBtn, {
        pointerType: "mouse",
        button: 0,
        clientX: 40,
        clientY: 80,
      });
      expect(secondLineBtn).toHaveAttribute("data-holding", "true");

      act(() => {
        vi.advanceTimersByTime(430);
      });

      // Trailing pointerUp + click after hold must NOT trigger seek
      fireEvent.pointerUp(secondLineBtn);
      fireEvent.click(secondLineBtn);
      expect(usePlayerStore.getState().seekRequestSeq).toBe(0);

      const lockBtn = screen.getByRole("button", { name: /Khớp ngay|Lock/i });
      expect(lockBtn).toBeInTheDocument();
      expect(screen.getByText(/\+1\.25s/)).toBeInTheDocument();

      fireEvent.click(lockBtn);

      expect(useUserLibraryStore.getState().getLyricsOffset(track.id)).toBe(1.25);
      expect(
        screen.queryByRole("button", { name: /Khớp ngay|Lock/i }),
      ).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps short click seeking intact and supports right-click + Enter/Escape anchor sync", () => {
    const track = makeTrack("ytm-anchor-ctx");
    useUserLibraryStore
      .getState()
      .setCustomLyrics(
        track.id,
        "[00:10.00]Dòng một\n[00:20.00]Dòng hai",
      );
    usePlayerStore.setState({ currentTrack: track, status: "playing" });
    usePlaybackProgressStore.getState().setProgress({
      trackId: track.id,
      currentTimeSec: 18.65,
      durationSec: 210,
    });

    render(<LyricsPanelView tone="panel" />);

    const lineOneBtn = screen.getByRole("button", { name: /Dòng một/i });
    const lineTwoBtn = screen.getByRole("button", { name: /Dòng hai/i });

    // Normal short click seeks immediately
    fireEvent.pointerDown(lineOneBtn, { pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(lineOneBtn);
    fireEvent.click(lineOneBtn);
    expect(usePlayerStore.getState().seekRequestSeq).toBe(1);
    expect(usePlayerStore.getState().seekTargetSec).toBe(10);

    // Right-click opens Anchor Sync card; Escape cancels
    fireEvent.contextMenu(lineTwoBtn);
    expect(screen.getByRole("button", { name: /Khớp ngay|Lock/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("button", { name: /Khớp ngay|Lock/i })).not.toBeInTheDocument();

    // Right-click again; Enter locks to -1.35s
    fireEvent.contextMenu(lineTwoBtn);
    fireEvent.keyDown(window, { key: "Enter" });
    expect(useUserLibraryStore.getState().getLyricsOffset(track.id)).toBe(-1.35);
  });
});
