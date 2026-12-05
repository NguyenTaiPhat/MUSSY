import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { RecapPage } from "@/pages/RecapPage";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useLanguageStore } from "@/stores/language-store";
import {
  LISTENING_STATS_STORAGE_KEY,
  computeRecapSummary,
  useListeningStatsStore,
  type ListeningEvent,
} from "@/stores/listening-stats-store";
import { usePlayerStore } from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

function makeTrack(
  idx: number,
  overrides: Partial<PlayerTrack> = {},
): PlayerTrack {
  return {
    id: `ext:youtube_embed:vid-${idx}`,
    slug: `track-${idx}`,
    title: `Night Drive ${idx}`,
    artistId: `art-${idx}`,
    artistName: `Artist ${idx % 3 === 0 ? "Core" : idx}`,
    albumId: null,
    durationSec: 210,
    coverUrl: `https://i.ytimg.com/vi/vid-${idx}/hqdefault.jpg`,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube",
    licenseType: "youtube",
    externalVideoId: `vid-${idx}`,
    isDownloadable: false,
    ...overrides,
  };
}

function localDayIso(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

describe("listening-stats-store & Listening Stats summary", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useListeningStatsStore.getState().clearStats();
    useListeningStatsStore.setState({ hydrated: false });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("accumulates telemetry, filters <15s mis-taps from play counts, and tracks sponsor skips", () => {
    const store = useListeningStatsStore.getState();
    const trackA = makeTrack(1);
    const trackB = makeTrack(2);

    store.recordListeningTick(trackA, 30, {
      dspActive: true,
      eightD: true,
      eqEnabled: true,
      eqPreset: "bass_boost",
      bands: [4, 3, 1, 0, 0, 1, 2, 2, 1, 0],
      autoEqName: "Sony WH-1000XM4",
      codec: "opus",
    });
    store.recordListeningTick(trackA, 30, {
      dspActive: true,
      eightD: true,
      eqEnabled: true,
      eqPreset: "bass_boost",
      bands: [4, 3, 1, 0, 0, 1, 2, 2, 1, 0],
      autoEqName: "Sony WH-1000XM4",
      codec: "opus",
    });

    store.recordListeningTick(trackB, 10, {
      dspActive: false,
      eightD: false,
      codec: "aac",
    });

    store.recordSponsorSkip(18.4, "sponsor");
    store.recordSponsorSkip(6.2, "intro");

    const state = useListeningStatsStore.getState();
    expect(state.dailyRollups.length).toBe(2);
    const rollupB = state.dailyRollups.find((r) => r.trackId === trackB.id);
    expect(rollupB?.seconds).toBe(10);
    expect(rollupB?.plays).toBe(0);

    const summary = computeRecapSummary(state.events, "30d", [], {
      dailyRollups: state.dailyRollups,
      sponsorSkips: state.sponsorSkips,
    });

    expect(summary.isEstimated).toBe(false);
    expect(summary.totalSeconds).toBe(70);
    expect(summary.topTracks[0]?.trackId).toBe(trackA.id);
    expect(summary.soundDna.eightDPct).toBeGreaterThan(80);
    expect(summary.soundDna.topEqPreset).toBe("bass_boost");
    expect(summary.soundDna.topAutoEqHeadphone).toBe("Sony WH-1000XM4");
    expect(summary.soundDna.topCodec).toBe("OPUS");
    expect(summary.soundDna.sponsorSavedSec).toBe(25);
  });

  it("migrates legacy v1 events payload into dailyRollups on hydrate", () => {
    const legacyEvents: ListeningEvent[] = [
      {
        trackId: "legacy-1",
        title: "Old Song",
        artistName: "Old Artist",
        coverUrl: null,
        seconds: 180,
        timestamp: Date.now() - 2 * 24 * 60 * 60 * 1000,
      },
    ];
    window.localStorage.setItem(
      LISTENING_STATS_STORAGE_KEY,
      JSON.stringify({ version: 1, events: legacyEvents }),
    );

    useListeningStatsStore.getState().hydrate();
    const state = useListeningStatsStore.getState();
    expect(state.events.length).toBe(1);
    expect(state.dailyRollups.length).toBe(1);
    expect(state.dailyRollups[0]?.trackId).toBe("legacy-1");
    expect(state.dailyRollups[0]?.plays).toBe(1);
  });

  it("computes consecutive streaks, single-day obsession, and up to 10 tracks", () => {
    const events: ListeningEvent[] = [];
    const now = Date.now();
    const dailyRollups = [];
    for (let i = 1; i <= 11; i++) {
      const daysAgo = (i - 1) % 3;
      const sec = i === 1 ? 900 : (12 - i) * 60;
      const plays = i === 1 ? 5 : 2;
      events.push({
        trackId: `t-${i}`,
        title: `Track ${i}`,
        artistName: `Artist ${i}`,
        coverUrl: null,
        seconds: sec,
        timestamp: now - daysAgo * 24 * 60 * 60 * 1000,
        dspActive: true,
        eightD: i <= 5,
        codec: "aac",
      });
      dailyRollups.push({
        dayIso: localDayIso(daysAgo),
        trackId: `t-${i}`,
        title: `Track ${i}`,
        artistName: `Artist ${i}`,
        coverUrl: null,
        seconds: sec,
        plays,
        eightDSeconds: i <= 5 ? sec : 0,
        dspSeconds: sec,
        codec: "aac",
      });
    }

    const summary = computeRecapSummary(events, "all", [], { dailyRollups });
    expect(summary.streakDays).toBe(3);
    expect(summary.longestStreakDays).toBeGreaterThanOrEqual(3);
    expect(summary.obsession?.trackId).toBe("t-1");
    expect(summary.obsession?.dayPlays).toBe(5);
    expect(summary.topTracks.length).toBe(10);
  });

  it("sorts fallback topArtists descending by total seconds in preview mode", () => {
    const fallback = [
      makeTrack(1, { artistName: "Solo Artist A", durationSec: 200 }),
      makeTrack(2, { artistName: "Popular Artist B", durationSec: 200 }),
      makeTrack(3, { artistName: "Popular Artist B", durationSec: 200 }),
      makeTrack(4, { artistName: "Popular Artist B", durationSec: 200 }),
    ];
    const summary = computeRecapSummary([], "30d", fallback);
    expect(summary.isEstimated).toBe(true);
    expect(summary.topArtists[0]?.artistName).toBe("Popular Artist B");
    expect(summary.topArtists[0]?.sharePct).toBeGreaterThan(
      summary.topArtists[1]?.sharePct ?? 0,
    );
  });
});

describe("Spotify-style Listening Stats UI (/recap)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useLanguageStore.setState({ language: "vi" });
    useAudioDspStore.setState({ hydrated: false });
    useAudioDspStore.getState().resetAll();
    useListeningStatsStore.getState().clearStats();
    useListeningStatsStore.setState({ hydrated: false });

    const stats = useListeningStatsStore.getState();
    for (let i = 1; i <= 7; i++) {
      stats.recordListeningTick(makeTrack(i), 150 + i * 30, {
        dspActive: true,
        eightD: i % 2 === 0,
        eqEnabled: true,
        eqPreset: "vocal",
        bands: [-1, 0, 1, 2, 4, 3, 2, 1, 0, -1],
        autoEqName: "AirPods Pro 2",
        codec: "opus",
      });
    }
    stats.recordSponsorSkip(14, "sponsor");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders clean Spotify-style Listening Stats, plays top track on click, expands Top 7, and toggles Hourly/Weekday chart", () => {
    const playTrackSpy = vi.fn();
    usePlayerStore.setState({
      playTrack: playTrackSpy,
      currentTrack: null,
      status: "idle",
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <RecapPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: "Thống kê nghe nhạc" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Night Drive 7").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Night Drive 1")).toBeNull();

    // Clicking Top #1 spotlight plays it directly in Mussy player
    fireEvent.click(
      screen.getByRole("button", { name: /Nghe nhiều nhất \(#1\)/i }),
    );
    expect(playTrackSpy).toHaveBeenCalledTimes(1);

    // Expand Top 5 -> Top 7 shows rank #7 (Night Drive 1)
    fireEvent.click(screen.getByRole("button", { name: /Xem cả Top 7/i }));
    expect(screen.getByText("Night Drive 1")).toBeInTheDocument();

    // Switch time range -> 7 ngày / Tất cả
    fireEvent.click(screen.getByRole("button", { name: "Tất cả" }));
    expect(
      screen.getByRole("button", { name: "Tất cả" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Toggle Hourly (24h) -> Weekday (Trong tuần)
    fireEvent.click(screen.getByRole("button", { name: "Trong tuần" }));
    expect(screen.getByRole("button", { name: "T2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CN" })).toBeInTheDocument();

    // Verifies factual Sound Studio & SponsorBlock telemetry rows
    expect(screen.getByText(/OPUS/i)).toBeInTheDocument();
    expect(screen.getByText(/AirPods Pro 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Đã bỏ qua 14 giây/i)).toBeInTheDocument();
  });
});
