import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { PlayerDock } from "@/components/layout/PlayerDock";
import { AmbientCoverCrossfade } from "@/components/player/CrossfadeCover";
import { AmbientTrackBackdrop } from "@/components/theme/AmbientTrackBackdrop";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { clearTrackLyricsCache } from "@/lib/lyrics/use-track-lyrics";
import { clearBakedAmbientCacheForTests } from "@/lib/theme/ambient-bake";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanguageStore } from "@/stores/language-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import type { LyricsPayload, PlayerTrack } from "@/types/player";

function renderWithRouter(ui: React.ReactElement, initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

const TRACK_1: PlayerTrack = {
  id: "44444444-4444-4444-8444-444444444401",
  slug: "tape-horizon-sample",
  title: "Tape Horizon [Sample]",
  artistId: "11111111-1111-4111-8111-111111111101",
  artistName: "Kuro Tape Ensemble",
  artistBio: "Synthesized ambient harmonic studies.",
  albumId: "22222222-2222-4222-8222-222222222201",
  albumTitle: "Midnight Console Vol. 1",
  durationSec: 120,
  coverUrl: "/images/seed/cover-nocturne.svg",
  audioSourceType: "supabase_storage",
  sourceProvider: "cc0_seed",
  licenseType: "cc0",
  licenseAttribution: "CC0 Public Domain",
  audioPath: "seed/tape-horizon.wav",
  externalStreamUrl: null,
  externalVideoId: null,
  externalId: null,
  isDownloadable: true,
  mood: "Calm",
  bpm: 78,
};

const TRACK_2: PlayerTrack = {
  id: "ext:jamendo:998877",
  slug: "solar-wind-jamendo",
  title: "Solar Wind",
  artistId: null,
  artistName: "North Drift",
  albumId: null,
  albumTitle: "Open Skies",
  durationSec: 210,
  coverUrl: "https://usercontent.jamendo.com/cover.jpg",
  audioSourceType: "external_licensed",
  sourceProvider: "jamendo",
  licenseType: "cc_by",
  licenseAttribution: "CC BY 3.0 — Jamendo",
  externalStreamUrl: "https://prod-1.storage.jamendo.com/track.mp3",
  externalVideoId: null,
  externalId: "998877",
  isDownloadable: false,
};

function resetAllStores() {
  clearTrackLyricsCache();
  clearBakedAmbientCacheForTests();
  useLanguageStore.setState({ language: "en", hydrated: true });
  useDesktopStore.setState({
    backgroundMode: "dynamic",
    backgroundIntensity: "balanced",
    ambientMotionEnabled: true,
    reduceMotion: false,
    reduceBlur: false,
  });
  useAudioDspStore.getState().resetAll();
  useUIStore.setState({
    sidebarCollapsed: false,
    rightPanelOpen: false,
    rightPanelTab: "queue",
    theme: "dark",
  });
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
  usePlaybackProgressStore.getState().resetProgress(0);
}

describe("Phase 3 Player UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAllStores();
  });

  afterEach(() => {
    cleanup();
  });

  it("controls playback, shuffle, repeat, volume, scrub, and sleep timer from PlayerDock", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("playing");
    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 15,
      durationSec: 120,
    });

    renderWithRouter(<PlayerDock />);

    expect(screen.getAllByText("Tape Horizon [Sample]").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kuro Tape Ensemble").length).toBeGreaterThan(0);
    expect(screen.getByText("00:15 / 02:00")).toBeInTheDocument();

    // Pause then resume
    fireEvent.click(screen.getAllByRole("button", { name: "Pause" })[0]!);
    expect(usePlayerStore.getState().status).toBe("paused");
    fireEvent.click(screen.getAllByRole("button", { name: "Play" })[0]!);
    expect(usePlayerStore.getState().status).toBe("playing");

    // Next & previous
    fireEvent.click(screen.getAllByRole("button", { name: "Next track" })[0]!);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRACK_2.id);

    // Shuffle & Repeat
    fireEvent.click(screen.getByRole("button", { name: "Toggle shuffle" }));
    expect(usePlayerStore.getState().shuffle).toBe(true);

    const repeatBtn = screen.getByRole("button", { name: /Repeat mode:/i });
    fireEvent.click(repeatBtn);
    expect(usePlayerStore.getState().repeatMode).toBe("all");
    fireEvent.click(repeatBtn);
    expect(usePlayerStore.getState().repeatMode).toBe("one");

    // Scrub slider seeks on commit
    const seekSlider = screen.getByRole("slider", { name: "Seek position" });
    fireEvent.change(seekSlider, { target: { value: "65" } });
    fireEvent.pointerUp(seekSlider);
    expect(usePlayerStore.getState().seekTargetSec).toBe(65);

    // Volume slider & mute
    const volSlider = screen.getByRole("slider", { name: "Volume" });
    fireEvent.change(volSlider, { target: { value: "0.4" } });
    expect(usePlayerStore.getState().volume).toBeCloseTo(0.4, 2);

    fireEvent.click(screen.getByRole("button", { name: "Mute volume" }));
    expect(usePlayerStore.getState().isMuted).toBe(true);

    // Sleep timer popover
    fireEvent.click(screen.getByRole("button", { name: "Sleep timer" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "30 min" }));
    expect(usePlayerStore.getState().sleepTimerEndsAt).not.toBeNull();
  });

  it("opens and collapses ExpandedPlayer dialog via button and Escape key", () => {
    usePlayerStore.getState().playTrack(TRACK_2);
    usePlayerStore.getState().setStatus("playing");

    renderWithRouter(<PlayerDock />);

    expect(
      screen.queryByRole("dialog", { name: "Expanded player" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expand player" }));
    const dialog = screen.getByRole("dialog", { name: "Expanded player" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/CC BY 3.0 — Jamendo/i)).toBeInTheDocument();

    // Queue <-> Lyrics tabs glide horizontally with a sliding underline indicator
    const indicator = within(dialog).getByTestId("expanded-tab-indicator");
    const sliderTrack = within(dialog).getByTestId("expanded-tab-track");
    expect(indicator).toHaveStyle({ transform: "translate3d(100%, 0, 0)" });
    expect(sliderTrack).toHaveStyle({ transform: "translate3d(-50%, 0, 0)" });

    fireEvent.click(within(dialog).getByRole("tab", { name: "Queue" }));
    expect(indicator).toHaveStyle({ transform: "translate3d(0, 0, 0)" });
    expect(sliderTrack).toHaveStyle({ transform: "translate3d(0, 0, 0)" });

    fireEvent.click(within(dialog).getByRole("tab", { name: "Lyrics" }));
    expect(indicator).toHaveStyle({ transform: "translate3d(100%, 0, 0)" });
    expect(sliderTrack).toHaveStyle({ transform: "translate3d(-50%, 0, 0)" });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Expanded player" }),
    ).not.toBeInTheDocument();

    // Open again via mobile trigger & close via Collapse button
    fireEvent.click(screen.getByRole("button", { name: "Open expanded player" }));
    expect(screen.getByRole("dialog", { name: "Expanded player" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Collapse player" }));
    expect(
      screen.queryByRole("dialog", { name: "Expanded player" }),
    ).not.toBeInTheDocument();

    // Closing overlay stays mounted briefly with exit shrink animation before unmounting
    const closingOverlay = document.querySelector('[data-state="closed"]');
    expect(closingOverlay).toHaveClass("animate-sheet-exit");
  });

  it("shows music poster instead of YouTube video slot by default in ExpandedPlayer", () => {
    const ytTrack: PlayerTrack = {
      id: "ext:youtube_embed:dQw4w9WgXcQ",
      slug: "youtube-dQw4w9WgXcQ",
      title: "Poster First Song",
      artistId: null,
      artistName: "Poster Artist",
      albumId: null,
      albumTitle: null,
      durationSec: 215,
      coverUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
      audioSourceType: "youtube_embed",
      sourceProvider: "youtube_embed",
      licenseType: "youtube_official",
      licenseAttribution: "Official YouTube Embedded Player",
      audioPath: null,
      externalStreamUrl: null,
      externalVideoId: "dQw4w9WgXcQ",
      externalId: "dQw4w9WgXcQ",
      isDownloadable: false,
    };

    usePlayerStore.getState().playTrack(ytTrack);
    usePlayerStore.getState().setExpandedOpen(true);

    renderWithRouter(<PlayerDock />);

    expect(screen.queryByTestId("expanded-video-slot")).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Expanded player" });
    expect(within(dialog).getByAltText("Poster First Song")).toBeInTheDocument();
    expect(
      within(dialog).queryByText(/Official YouTube Embedded Player/i),
    ).not.toBeInTheDocument();
  });

  it("wires RightPanel Queue, synced Lyrics with click-to-seek, Now Playing, and Artist views", async () => {
    const lyricsResponse: { data: LyricsPayload; error: null } = {
      data: {
        found: true,
        trackId: TRACK_1.id,
        format: "lrc",
        plainText: "Line one\nLine two",
        syncedLines: [
          { timeMs: 0, text: "First lyric line" },
          { timeMs: 5000, text: "Second active lyric line" },
        ],
        language: "en",
        isInstrumental: false,
        sourceProvider: "manual",
        rightsAttribution: "CC0 Public Domain",
      },
      error: null,
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(lyricsResponse), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("playing");
    usePlaybackProgressStore.getState().setProgress({
      currentTimeSec: 6.2,
      durationSec: 120,
    });
    useUIStore.getState().openRightPanelTab("queue");

    renderWithRouter(
      <>
        <AppShell>
          <div>Main Slot</div>
        </AppShell>
        <PlayerDock />
      </>,
    );

    // Queue tab shows both tracks and supports remove + clear
    expect(screen.getByRole("button", { name: /Remove Solar Wind from queue/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Remove Solar Wind from queue/i }));
    expect(usePlayerStore.getState().queue).toHaveLength(1);

    // Lyrics tab fetches LRCLIB/API lyrics and highlights active line
    fireEvent.click(screen.getByRole("tab", { name: "Lyrics" }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining(`/api/tracks/${TRACK_1.id}/lyrics`),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(
        screen.getByRole("button", { name: /Second active lyric line/i }),
      ).toBeInTheDocument();
    });

    const secondLineBtn = screen.getByRole("button", {
      name: /Second active lyric line/i,
    });
    expect(secondLineBtn).toHaveAttribute("aria-current", "true");

    const firstLineBtn = screen.getByRole("button", {
      name: /First lyric line/i,
    });
    fireEvent.click(firstLineBtn);
    expect(usePlayerStore.getState().seekTargetSec).toBe(0);

    // Now Playing shows ambient album metadata + live 1-line synced lyric ticker
    fireEvent.click(screen.getByRole("tab", { name: "Now playing" }));
    expect(screen.getByText(/Midnight Console Vol. 1/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("Second active lyric line")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Artist" }));
    await waitFor(() => {
      expect(
        screen.getByText("Synthesized ambient harmonic studies."),
      ).toBeInTheDocument();
    });

    // Clear queue returns to canonical empty state string
    fireEvent.click(screen.getByRole("tab", { name: "Queue" }));
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Clear queue" }));
    });
    expect(screen.getByText("Queue is empty")).toBeInTheDocument();
  });

  it("ProgressScrubber immediately resets to 00:00 on track change and never retains previous track minutes", () => {
    renderWithRouter(<PlayerDock />);

    // Play track 1 and advance time to 75 seconds (01:15 / 02:00)
    act(() => {
      usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
      usePlaybackProgressStore.getState().setProgress({
        trackId: TRACK_1.id,
        currentTimeSec: 75,
        durationSec: TRACK_1.durationSec,
      });
    });

    expect(screen.getByText("01:15 / 02:00")).toBeInTheDocument();

    // Switch to track 2 (duration 210s = 03:30)
    act(() => {
      usePlayerStore.getState().nextTrack("manual");
    });

    // Control bar MUST display 00:00 / 03:30, NOT 01:15!
    expect(screen.getByText("00:00 / 03:30")).toBeInTheDocument();
    expect(screen.queryByText(/01:15/)).not.toBeInTheDocument();

    // Even if a stale update attempts to set old time for track 1, it remains 00:00
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        trackId: TRACK_1.id,
        currentTimeSec: 76,
      });
    });
    expect(screen.getByText("00:00 / 03:30")).toBeInTheDocument();
  });

  it("renders Option A mobile mini-player with waveform, cover tint, running timecode, and quick like toggle", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("playing");
    usePlaybackProgressStore.getState().setProgress({
      trackId: TRACK_1.id,
      currentTimeSec: 75,
      durationSec: 120,
    });

    renderWithRouter(<PlayerDock />);

    const waveform = screen.getByTestId("mobile-waveform");
    expect(waveform).toHaveAttribute("data-playing", "true");

    const mobileTime = screen.getByTestId("mobile-playback-time");
    expect(mobileTime).toHaveTextContent("01:15/02:00");

    // Pause stops waveform animation
    fireEvent.click(screen.getAllByRole("button", { name: "Pause" })[0]!);
    expect(waveform).toHaveAttribute("data-playing", "false");

    // Quick like button toggles liked state
    const likeButtons = screen.getAllByRole("button", { name: "Save to liked" });
    expect(likeButtons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(likeButtons[0]!);
    expect(screen.getAllByRole("button", { name: "Remove from liked" }).length).toBeGreaterThanOrEqual(2);

    // Switching tracks resets mobile timecode immediately
    act(() => {
      usePlayerStore.getState().nextTrack("manual");
    });
    expect(screen.getByTestId("mobile-playback-time")).toHaveTextContent("00:00/03:30");
  });

  it("shows near-end pull-to-next handoff preview in PlayerDock and RightPanel and transitions on click", () => {
    useUIStore.setState({ rightPanelOpen: true, rightPanelTab: "now-playing" });
    usePlayerStore.getState().setCrossfadeSeconds(3);
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlaybackProgressStore.getState().setProgress({
      trackId: TRACK_1.id,
      currentTimeSec: 30,
      durationSec: 120,
    });

    renderWithRouter(
      <>
        <AppShell>
          <div>Main</div>
        </AppShell>
        <PlayerDock />
      </>,
    );

    // Far from end of track: handoff preview must stay hidden
    expect(screen.queryByTestId("track-handoff-bridge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("dock-handoff-sweep")).not.toBeInTheDocument();

    // Advance into the 6s pull window before crossfade (120 - 3 = 117s, window = 111..117s)
    act(() => {
      usePlaybackProgressStore.getState().setProgress({
        trackId: TRACK_1.id,
        currentTimeSec: 114,
        durationSec: 120,
      });
    });

    expect(screen.queryByTestId("dock-handoff-sweep")).not.toBeInTheDocument();
    expect(screen.queryByTestId("dock-handoff-chip")).not.toBeInTheDocument();
    expect(screen.queryByTestId("poster-handoff-peek")).not.toBeInTheDocument();
    const bridge = screen.getByTestId("track-handoff-bridge");
    expect(bridge).toHaveTextContent(TRACK_2.title);
    expect(bridge).toHaveTextContent("3s");

    // Sleep-after-track hides the upcoming handoff preview
    act(() => {
      usePlayerStore.getState().setSleepTimer("end-of-track");
    });
    expect(screen.queryByTestId("track-handoff-bridge")).not.toBeInTheDocument();
    act(() => {
      usePlayerStore.getState().setSleepTimer(null);
    });

    // Clicking the bridge completes the handoff immediately
    fireEvent.click(screen.getByTestId("track-handoff-bridge"));
    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRACK_2.id);
    expect(screen.queryByTestId("track-handoff-bridge")).not.toBeInTheDocument();
  });

  it("does not seek the new track when ProgressScrubber drag is released after a track switch", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("playing");
    usePlaybackProgressStore.getState().setProgress({
      trackId: TRACK_1.id,
      currentTimeSec: 10,
      durationSec: TRACK_1.durationSec,
    });

    renderWithRouter(<PlayerDock />);

    const seekSlider = screen.getByRole("slider", { name: "Seek position" });
    fireEvent.change(seekSlider, { target: { value: "90" } });

    // Track auto-advances before pointer is released
    act(() => {
      usePlayerStore.getState().nextTrack("crossfade");
    });
    fireEvent.pointerUp(seekSlider);

    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRACK_2.id);
    expect(usePlayerStore.getState().seekTargetSec).toBeNull();
  });

  it("closes only Sound Studio or Sleep Timer on Escape without dismissing ExpandedPlayer, and adjusts crossfade stepper", () => {
    usePlayerStore.getState().setCrossfadeSeconds(5);
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("playing");
    usePlayerStore.getState().setExpandedOpen(true);

    renderWithRouter(<PlayerDock />);

    const expanded = screen.getByRole("dialog", { name: "Expanded player" });

    // Crossfade - / + stepper
    fireEvent.click(within(expanded).getByRole("button", { name: "Decrease crossfade" }));
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(4);
    fireEvent.click(within(expanded).getByRole("button", { name: "Increase crossfade" }));
    expect(usePlayerStore.getState().crossfadeSeconds).toBe(5);

    // Open Sound Studio inside ExpandedPlayer -> first Escape closes Sound Studio only
    fireEvent.click(within(expanded).getByRole("button", { name: "Audio settings" }));
    expect(screen.getByRole("dialog", { name: "Sound Studio" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Sound Studio" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Expanded player" })).toBeInTheDocument();

    // Open Sleep Timer inside ExpandedPlayer -> first Escape closes Sleep Timer only
    fireEvent.click(within(expanded).getByRole("button", { name: "Sleep timer" }));
    expect(screen.getByRole("menu", { name: "Sleep timer options" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "Sleep timer options" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Expanded player" })).toBeInTheDocument();

    // Second Escape now closes ExpandedPlayer
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Expanded player" })).not.toBeInTheDocument();
  });

  it("animates AmbientTrackBackdrop and AmbientCoverCrossfade in dynamic mode (including while paused) and disables drift in static or reduceMotion", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setStatus("paused");

    const { container } = renderWithRouter(
      <>
        <AmbientTrackBackdrop />
        <div data-testid="aurora-host">
          <AmbientCoverCrossfade
            coverUrl={TRACK_1.coverUrl}
            drift="aurora"
            opacityClassName="opacity-80"
          />
        </div>
        <div data-testid="subtle-host">
          <AmbientCoverCrossfade
            coverUrl={TRACK_1.coverUrl}
            drift="subtle"
            pauseWhenExpanded
            opacityClassName="opacity-70"
          />
        </div>
      </>,
    );

    const backdrop = screen.getByTestId("ambient-track-backdrop");
    const auroraHost = screen.getByTestId("aurora-host");
    const subtleHost = screen.getByTestId("subtle-host");

    // Dynamic mode stays gently animated even when paused
    expect(backdrop.querySelector(".ambient-subtle-a")).toBeInTheDocument();
    expect(backdrop.querySelector(".ambient-subtle-b.ambient-aurora-blend")).toBeInTheDocument();
    expect(backdrop.querySelector(".ambient-drift-paused")).not.toBeInTheDocument();

    expect(auroraHost.querySelector(".ambient-aurora-a")).toBeInTheDocument();
    expect(auroraHost.querySelector(".ambient-aurora-b.ambient-aurora-blend")).toBeInTheDocument();
    expect(auroraHost.querySelector(".ambient-drift-paused")).not.toBeInTheDocument();

    expect(subtleHost.querySelector(".ambient-subtle-a")).toBeInTheDocument();
    expect(subtleHost.querySelector(".ambient-subtle-b.ambient-aurora-blend")).toBeInTheDocument();
    expect(subtleHost.querySelector(".ambient-drift-paused")).not.toBeInTheDocument();

    // Opening ExpandedPlayer pauses backdrop and pauseWhenExpanded layers, keeping aurora active
    act(() => {
      usePlayerStore.getState().setExpandedOpen(true);
    });
    expect(backdrop.querySelectorAll(".ambient-drift-paused")).toHaveLength(2);
    expect(subtleHost.querySelectorAll(".ambient-drift-paused")).toHaveLength(2);
    expect(auroraHost.querySelector(".ambient-drift-paused")).not.toBeInTheDocument();

    // Static background mode removes drift layers and falls back to static rendering
    act(() => {
      usePlayerStore.getState().setExpandedOpen(false);
      useDesktopStore.setState({ backgroundMode: "static", ambientMotionEnabled: false });
    });
    expect(backdrop.querySelector(".ambient-subtle-a")).not.toBeInTheDocument();
    expect(backdrop.querySelector(".ambient-subtle-b")).not.toBeInTheDocument();
    expect(auroraHost.querySelector(".ambient-aurora-a")).not.toBeInTheDocument();
    expect(auroraHost.querySelector(".ambient-aurora-b")).not.toBeInTheDocument();

    // Re-enabling dynamic with reduceMotion=true also disables drift layers
    act(() => {
      useDesktopStore.setState({
        backgroundMode: "dynamic",
        ambientMotionEnabled: true,
        reduceMotion: true,
      });
    });
    expect(container.querySelector(".ambient-subtle-a")).not.toBeInTheDocument();
    expect(container.querySelector(".ambient-aurora-a")).not.toBeInTheDocument();
  });
});
