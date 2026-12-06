import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpandedPlayer } from "@/components/player/ExpandedPlayer";
import { QueuePanelView } from "@/components/player/QueuePanelView";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const TRACK_1: PlayerTrack = {
  id: "44444444-4444-4444-8444-444444444401",
  slug: "tape-horizon-sample",
  title: "Tape Horizon",
  artistId: "11111111-1111-4111-8111-111111111101",
  artistName: "Kuro Tape Ensemble",
  albumId: null,
  albumTitle: "Midnight Console",
  durationSec: 120,
  coverUrl: "/images/seed/cover-nocturne.svg",
  audioSourceType: "supabase_storage",
  sourceProvider: "cc0_seed",
  licenseType: "cc0",
  licenseAttribution: "CC0",
  audioPath: "seed/tape-horizon.wav",
  externalStreamUrl: null,
  externalVideoId: null,
  externalId: null,
  isDownloadable: true,
};

const TRACK_2: PlayerTrack = {
  ...TRACK_1,
  id: "ext:jamendo:998877",
  slug: "solar-wind",
  title: "Solar Wind",
  artistName: "North Drift",
  durationSec: 210,
  audioSourceType: "jamendo_stream",
  sourceProvider: "jamendo",
  audioPath: null,
  externalStreamUrl: "https://example.com/solar.mp3",
};

const FOUND_TRACK: PlayerTrack = {
  ...TRACK_1,
  id: "ext:youtube_embed:abc12345678",
  slug: "youtube-abc12345678",
  title: "Midnight Walk",
  artistName: "WXRDie",
  durationSec: 185,
  coverUrl: "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
  audioSourceType: "youtube_embed",
  sourceProvider: "youtube_embed",
  licenseType: "youtube_official",
  licenseAttribution: "Official YouTube Embedded Player",
  audioPath: null,
  externalVideoId: "abc12345678",
  externalId: "abc12345678",
};

describe("QueuePanelView & ExpandedPlayer queue tab", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useLanguageStore.setState({ language: "en", hydrated: true });
    usePlayerStore.setState({
      currentTrack: null,
      queue: [],
      queueIndex: 0,
      shuffle: false,
      shuffledOrder: [],
      repeatMode: "off",
      autoplayEnabled: true,
      status: "idle",
      errorMessage: null,
      expandedOpen: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders quiet search rows with Play next, Add to queue, non-destructive play, and Escape clearing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: { tracks: [FOUND_TRACK] }, error: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    render(<QueuePanelView tone="panel" />);

    const searchInput = screen.getByPlaceholderText("Find a track to add");
    fireEvent.change(searchInput, { target: { value: "wrxdie" } });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining("/api/external/search?source=youtube_embed&limit=8&q=wrxdie"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(screen.getByText("Midnight Walk")).toBeInTheDocument();
    });

    expect(screen.getByText("Search results")).toBeInTheDocument();
    expect(screen.getByText("1 track")).toBeInTheDocument();
    expect(screen.getByText("03:05")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Play next: Midnight Walk" }));
    expect(screen.getByText("Queued next")).toBeInTheDocument();
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      TRACK_1.id,
      FOUND_TRACK.id,
      TRACK_2.id,
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Add to queue: Midnight Walk" }));
    expect(screen.getByText("Added")).toBeInTheDocument();
    expect(usePlayerStore.getState().queue).toHaveLength(4);

    // Playing from search keeps the user's queue intact instead of overwriting it
    fireEvent.click(screen.getByRole("button", { name: "Play Midnight Walk" }));
    expect(usePlayerStore.getState().currentTrack?.id).toBe(FOUND_TRACK.id);
    expect(usePlayerStore.getState().queue).toHaveLength(4);

    // Pressing Escape inside active search clears query back to queue list
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(screen.queryByText("Search results")).not.toBeInTheDocument();
    expect(screen.getByText("4 tracks in queue")).toBeInTheDocument();
  });

  it("supports queue reorder, Auto Radio toggle, and Clear queue", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    render(<QueuePanelView tone="panel" />);

    expect(screen.getByText("2 tracks in queue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move Solar Wind up" }));
    expect(usePlayerStore.getState().queue[0]?.id).toBe(TRACK_2.id);

    const autoRadioBtn = screen.getByRole("button", { name: "Auto Radio" });
    expect(autoRadioBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(autoRadioBtn);
    expect(usePlayerStore.getState().autoplayEnabled).toBe(false);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Clear queue" }));
    });
    expect(screen.getByText("Queue is empty")).toBeInTheDocument();
  });

  it("switches to ExpandedPlayer Queue tab and clears active search on Escape without closing dialog", () => {
    usePlayerStore.getState().playTrack(TRACK_1, [TRACK_1, TRACK_2], 0);
    usePlayerStore.getState().setExpandedOpen(true);

    render(
      <MemoryRouter>
        <ExpandedPlayer />
      </MemoryRouter>,
    );

    const dialog = screen.getByRole("dialog", { name: "Expanded player" });
    const queueTab = within(dialog).getByRole("tab", { name: "Queue" });
    fireEvent.click(queueTab);

    const searchInput = within(dialog).getByPlaceholderText("Find a track to add");
    fireEvent.change(searchInput, { target: { value: "wrxdie" } });

    // First Escape clears the search field while keeping ExpandedPlayer open
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput).toHaveValue("");
    expect(screen.getByRole("dialog", { name: "Expanded player" })).toBeInTheDocument();
  });
});
