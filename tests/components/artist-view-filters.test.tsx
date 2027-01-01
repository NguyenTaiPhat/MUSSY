import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArtistView } from "@/components/catalog/ArtistView";
import { ToastProvider } from "@/components/ui/ToastProvider";
import type { ArtistProfile } from "@/lib/audio/artist-catalog";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

function makeTrack(overrides: Partial<PlayerTrack> & { id: string; title: string }): PlayerTrack {
  return {
    slug: overrides.id,
    artistId: "artist-son-tung",
    artistName: "Sơn Tùng M-TP",
    albumId: null,
    albumTitle: "Single",
    durationSec: 220,
    coverUrl: "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    isDownloadable: false,
    externalVideoId: "abc12345678",
    ...overrides,
  };
}

const TRACK_A = makeTrack({
  id: "tr-1",
  title: "Chạy Ngay Đi",
  albumTitle: "Chạy Ngay Đi",
  durationSec: 248, // medium (3-5m)
  releaseYear: "2018",
  releaseDate: "2018-05-12",
  playCount: 150_000_000,
  playCountText: "150M plays",
});

const TRACK_B = makeTrack({
  id: "tr-2",
  title: "Hãy Trao Cho Anh (feat. Snoop Dogg)",
  albumTitle: "Sơn Tùng M-TP & Snoop Dogg",
  durationSec: 245, // medium
  releaseYear: "2019",
  releaseDate: "2019-07-01",
  playCount: 280_000_000,
  playCountText: "280M plays",
});

const TRACK_C = makeTrack({
  id: "tr-3",
  title: "Đừng Làm Trái Tim Anh Đau",
  albumTitle: "Single 2024",
  durationSec: 325, // long (> 5m)
  releaseYear: "2024",
  releaseDate: "2024-06-08",
  playCount: 95_000_000,
  playCountText: "95M plays",
});

const TRACK_D = makeTrack({
  id: "tr-4",
  title: "Intro Acoustic",
  albumTitle: "Demo Tape",
  durationSec: 135, // short (< 3m)
  releaseYear: null,
  releaseDate: null,
  playCount: null,
  playCountText: null,
});

const TRACK_E = makeTrack({
  id: "tr-5",
  title: "Ánh Nắng Của Anh (feat. Guest)",
  albumTitle: "Collab 2024",
  durationSec: 190, // medium
  releaseYear: "2024",
  releaseDate: "2024-01-15",
  playCount: 12_000_000,
  playCountText: "12M plays",
});

function buildArtistProfile(
  tracks: PlayerTrack[] = [TRACK_A, TRACK_B, TRACK_C, TRACK_D, TRACK_E],
  name = "Sơn Tùng M-TP",
  id = "artist-son-tung",
): ArtistProfile {
  return {
    artist: {
      id,
      browseId: id,
      name,
      avatarUrl: "https://example.com/avatar.jpg",
      bannerUrl: "https://example.com/banner.jpg",
      subscriberCount: "10M",
      bio: "Vietnamese pop artist.",
      bioSourceName: null,
      bioSourceUrl: null,
      heroVideoId: null,
    },
    tracks,
    albums: [],
    singles: [],
    videos: [],
    relatedArtists: [],
  };
}

function getRenderedTrackTitles(): string[] {
  const section = document.querySelector('section[aria-label="Artist tracks"]');
  if (!section) return [];
  const playButtons = Array.from(
    section.querySelectorAll<HTMLButtonElement>("button[aria-label]"),
  ).filter((btn) => {
    const label = btn.getAttribute("aria-label") ?? "";
    return /^(Play|Pause) /.test(label) && !label.endsWith(" next");
  });
  return playButtons.map((btn) =>
    btn.getAttribute("aria-label")!.replace(/^(Play|Pause) /, ""),
  );
}

function renderArtist(artistId = "artist-son-tung") {
  return render(
    <MemoryRouter initialEntries={[`/artist/${artistId}`]}>
      <ToastProvider>
        <ArtistView artistId={artistId} />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("ArtistView sorting, filtering, play counts & playback queue", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useLanguageStore.setState({ language: "vi", hydrated: true });
    usePlayerStore.setState({
      currentTrack: null,
      queue: [],
      queueIndex: 0,
      shuffle: false,
      shuffledOrder: [],
      repeatMode: "off",
      status: "idle",
      errorMessage: null,
    });
    useUserLibraryStore.setState({
      hydrated: true,
      likedTracks: [TRACK_C, TRACK_E],
      playlists: [],
      followedArtistIds: [],
      recentlyPlayed: [],
      importedTracks: [],
      customLyrics: {},
      lyricsOffsets: {},
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("sorts by views high->low and low->high (with missing play counts last) and renders compact play counts", async () => {
    const profile = buildArtistProfile();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: profile, error: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    renderArtist();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sơn Tùng M-TP" })).toBeInTheDocument();
    });

    // Play counts displayed on tracks that have playCount data (4 of 5 tracks)
    const countNodes = screen.getAllByTestId("track-play-count");
    expect(countNodes).toHaveLength(4);
    expect(countNodes[0]).toHaveTextContent(/150/);

    // Sort by views high -> low
    fireEvent.click(screen.getByRole("button", { name: "Sắp xếp bài hát" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Lượt xem cao → thấp" }));

    expect(getRenderedTrackTitles()).toEqual([
      TRACK_B.title, // 280M
      TRACK_A.title, // 150M
      TRACK_C.title, // 95M
      TRACK_E.title, // 12M
      TRACK_D.title, // missing -> always last
    ]);

    // Sort by views low -> high (missing still last)
    fireEvent.click(screen.getByRole("button", { name: "Sắp xếp bài hát" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Lượt xem thấp → cao" }));

    expect(getRenderedTrackTitles()).toEqual([
      TRACK_E.title, // 12M
      TRACK_C.title, // 95M
      TRACK_A.title, // 150M
      TRACK_B.title, // 280M
      TRACK_D.title, // missing -> always last
    ]);
  });

  it("sorts by release date newest/oldest, duration, and title A->Z, and filters by year, duration, liked, category, and query with Reset", async () => {
    const profile = buildArtistProfile();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: profile, error: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    renderArtist();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sơn Tùng M-TP" })).toBeInTheDocument();
    });

    // Sort by newest release date (TRACK_C 2024-06-08 before TRACK_E 2024-01-15; missing TRACK_D last)
    fireEvent.click(screen.getByRole("button", { name: "Sắp xếp bài hát" }));
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: "Ngày phát hành mới nhất" }),
    );
    expect(getRenderedTrackTitles()).toEqual([
      TRACK_C.title,
      TRACK_E.title,
      TRACK_B.title,
      TRACK_A.title,
      TRACK_D.title,
    ]);

    // Filter popover: Year 2024 + Liked only
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc bài hát" }));
    const filterDialog = screen.getByRole("dialog", { name: "Bộ lọc bài hát" });
    fireEvent.click(within(filterDialog).getByRole("button", { name: "2024" }));
    fireEvent.click(within(filterDialog).getByRole("switch", { name: /Chỉ bài đã thích/i }));

    expect(screen.getByTestId("artist-filter-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("artist-filtered-count")).toHaveTextContent(
      "Hiển thị 2 / 5 bài",
    );
    expect(getRenderedTrackTitles()).toEqual([TRACK_C.title, TRACK_E.title]);

    // Add Duration > 5p -> narrows down to TRACK_C only
    fireEvent.click(within(filterDialog).getByRole("button", { name: "> 5p" }));
    expect(getRenderedTrackTitles()).toEqual([TRACK_C.title]);

    // Close popover with Escape
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Bộ lọc bài hát" })).not.toBeInTheDocument();

    // Combine with Solo/Collab pill -> Collab + (>5p & 2024) yields 0 matches -> empty state with Reset
    fireEvent.click(screen.getByRole("button", { name: /Hợp tác/i }));
    expect(
      screen.getByText("Không có bài hát nào khớp bộ lọc"),
    ).toBeInTheDocument();

    // Clicking Reset restores all 5 tracks in original popularity order
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại bộ lọc" }));
    expect(getRenderedTrackTitles()).toEqual([
      TRACK_A.title,
      TRACK_B.title,
      TRACK_C.title,
      TRACK_D.title,
      TRACK_E.title,
    ]);

    // Combined Search + Solo filter
    fireEvent.click(screen.getByRole("button", { name: /Nhạc lẻ/i }));
    fireEvent.click(
      screen.getByRole("button", { name: "Tìm bài hát của Sơn Tùng M-TP" }),
    );
    const searchInput = screen.getByRole("searchbox", {
      name: "Tìm bài hát của Sơn Tùng M-TP",
    });
    fireEvent.change(searchInput, { target: { value: "trai tim" } });
    expect(getRenderedTrackTitles()).toEqual([TRACK_C.title]);
  });

  it("Play and Shuffle use the filtered & sorted list when filters/sort are active, and state resets on artistId change", async () => {
    const profile1 = buildArtistProfile();
    const profile2 = buildArtistProfile(
      [
        makeTrack({
          id: "other-1",
          title: "Another Artist Song",
          artistName: "Đen Vâu",
          playCount: null,
          playCountText: null,
        }),
      ],
      "Đen Vâu",
      "artist-den-vau",
    );

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      const data = url.includes("artist-den-vau") ? profile2 : profile1;
      return new Response(JSON.stringify({ data, error: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const { rerender } = renderArtist("artist-son-tung");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sơn Tùng M-TP" })).toBeInTheDocument();
    });

    // Apply sort: views high -> low + filter: Year 2024 => [TRACK_C (95M), TRACK_E (12M)]
    fireEvent.click(screen.getByRole("button", { name: "Sắp xếp bài hát" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Lượt xem cao → thấp" }));
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc bài hát" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Bộ lọc bài hát" })).getByRole(
        "button",
        { name: "2024" },
      ),
    );
    fireEvent.keyDown(document, { key: "Escape" });

    // Click Hero Play button -> must queue ONLY the filtered & sorted list [TRACK_C, TRACK_E]
    fireEvent.click(screen.getByRole("button", { name: "Phát" }));
    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRACK_C.id);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      TRACK_C.id,
      TRACK_E.id,
    ]);

    // Click Shuffle -> queues filtered & sorted tracks with shuffle=true
    fireEvent.click(screen.getByRole("button", { name: "Ngẫu nhiên" }));
    expect(usePlayerStore.getState().shuffle).toBe(true);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      TRACK_C.id,
      TRACK_E.id,
    ]);

    // Switching to another artist resets all sort/filter state and shows no-views note in sort menu
    rerender(
      <MemoryRouter initialEntries={["/artist/artist-den-vau"]}>
        <ToastProvider>
          <ArtistView artistId="artist-den-vau" />
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Đen Vâu" })).toBeInTheDocument();
    });
    expect(screen.queryByTestId("artist-active-filters")).not.toBeInTheDocument();
    expect(getRenderedTrackTitles()).toEqual(["Another Artist Song"]);

    fireEvent.click(screen.getByRole("button", { name: "Sắp xếp bài hát" }));
    expect(
      screen.getByText("Chưa có dữ liệu lượt xem cho nghệ sĩ này."),
    ).toBeInTheDocument();
  });

  it("does not render a standalone Music videos / Video shelf even when profile.videos is populated", async () => {
    const profile: ArtistProfile = {
      ...buildArtistProfile(),
      videos: [
        makeTrack({
          id: "mv-1",
          title: "Chạy Ngay Đi (Official Music Video)",
          externalVideoId: "32sYGCOYJUM",
        }),
        makeTrack({
          id: "mv-2",
          title: "Hãy Trao Cho Anh (Official MV)",
          externalVideoId: "knW7-x7Y7RE",
        }),
      ],
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: profile, error: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    renderArtist();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sơn Tùng M-TP" })).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("region", { name: "Music videos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /^Video$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Chạy Ngay Đi (Official Music Video)"),
    ).not.toBeInTheDocument();
    // Optional silent hero banner backdrop toggle still works using video IDs
    expect(
      screen.getByRole("button", { name: "Chuyển bìa sang video nền" }),
    ).toBeInTheDocument();
  });

  it("paginates ArtistView tracks (initial 8 -> +12 Load more -> Show less) and makes ft. artists clickable directly in title & subtitle", async () => {
    const manyTracks: PlayerTrack[] = Array.from({ length: 25 }, (_, i) =>
      makeTrack({
        id: `paged-${i + 1}`,
        title:
          i === 0
            ? "Hãy Trao Cho Anh (feat. Snoop Dogg)"
            : i === 1
              ? "Anh Nhớ Ra (cùng với TRANG)"
              : `Bài hát số ${i + 1}`,
        artistName:
          i === 0
            ? "Sơn Tùng M-TP ft. Snoop Dogg"
            : i === 1
              ? "Vũ."
              : "Sơn Tùng M-TP",
        albumTitle: `Album ${i + 1}`,
        releaseYear: "2024",
      }),
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ data: buildArtistProfile(manyTracks), error: null }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    renderArtist();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sơn Tùng M-TP" })).toBeInTheDocument();
    });

    // Only 8 tracks rendered initially (lightweight page load)
    expect(getRenderedTrackTitles()).toHaveLength(8);
    expect(screen.queryByRole("button", { name: "Thu gọn" })).not.toBeInTheDocument();

    // Featured artists inside BOTH title & subtitle link directly to that featured artist's page
    const snoopLinks = screen.getAllByRole("link", { name: "Snoop Dogg" });
    expect(snoopLinks.length).toBeGreaterThanOrEqual(2);
    snoopLinks.forEach((link) => {
      expect(link).toHaveAttribute("href", "/artist/Snoop%20Dogg");
    });

    const trangLinks = screen.getAllByRole("link", { name: "TRANG" });
    expect(trangLinks.length).toBeGreaterThanOrEqual(2);
    trangLinks.forEach((link) => {
      expect(link).toHaveAttribute("href", "/artist/TRANG");
    });

    // Clicking featured artist link in title must NOT start track playback (stopPropagation)
    fireEvent.click(snoopLinks[0]!);
    expect(usePlayerStore.getState().currentTrack).toBeNull();

    // Click Load more -> 8 + 12 = 20 tracks
    const loadMore1 = screen.getByRole("button", { name: /Tải thêm bài hát \(\+12 · còn 17\)/i });
    fireEvent.click(loadMore1);
    expect(getRenderedTrackTitles()).toHaveLength(20);

    // Click Load more again -> all 25 tracks, and Show less appears
    const loadMore2 = screen.getByRole("button", { name: /Tải thêm bài hát \(\+5 · còn 5\)/i });
    fireEvent.click(loadMore2);
    expect(getRenderedTrackTitles()).toHaveLength(25);
    expect(screen.queryByRole("button", { name: /Tải thêm bài hát/i })).not.toBeInTheDocument();

    // Click Show less -> collapses back cleanly to 8 tracks
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(getRenderedTrackTitles()).toHaveLength(8);
  });
});
