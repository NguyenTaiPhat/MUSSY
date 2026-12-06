import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchExperience } from "@/components/catalog/SearchExperience";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

function makeTrack(index: number, overrides: Partial<PlayerTrack> = {}): PlayerTrack {
  return {
    id: `ytm-track-${index}`,
    slug: `ytm-track-${index}`,
    title: `Bài Hát Số ${index}`,
    artistId: "UC_DHY_12345678901234",
    artistName: "Dương Hoàng Yến",
    albumId: null,
    albumTitle: index % 2 === 0 ? `Album Phát Hành ${index}` : null,
    releaseYear: String(2015 + (index % 10)),
    durationSec: 220,
    coverUrl: null,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    licenseAttribution: "YouTube Music",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: `vid_${index}`,
    externalId: `vid_${index}`,
    isDownloadable: false,
    ...overrides,
  };
}

describe("Search pagination, Tìm thêm, and releaseYear metadata display", () => {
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
      autoplayEnabled: true,
      status: "idle",
      errorMessage: null,
    });
    useUserLibraryStore.setState({
      hydrated: true,
      likedTracks: [],
      importedTracks: [],
      recentlyPlayed: [],
      searchHistory: [],
      playlists: [],
      savedAlbums: [],
      customLyricsByTrackId: {},
      lyricsOffsetByTrackId: {},
      followedArtists: [],
      localFolders: [],
      localTracks: [],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all fetched tracks without the 12-item cap, displays releaseYear, and loads more via Tìm thêm", async () => {
    const page1Tracks = Array.from({ length: 16 }, (_, idx) => makeTrack(idx + 1));
    const page2Tracks = [
      makeTrack(16), // intentional duplicate id to check deduplication
      makeTrack(17, { title: "Bướm Dối Gian (Page 2)", releaseYear: "2023" }),
      makeTrack(18, { title: "Không Phải Em Đúng Không", releaseYear: "2019" }),
    ];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith("/api/artists/search")) {
        return new Response(JSON.stringify({ data: { artist: null } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("/api/external/search")) {
        const parsed = new URL(url, "http://localhost");
        const cont = parsed.searchParams.get("continuation");
        if (cont === "page_2_token") {
          return new Response(
            JSON.stringify({
              data: {
                tracks: page2Tracks,
                continuation: null,
                hasMore: false,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            data: {
              tracks: page1Tracks,
              continuation: "page_2_token",
              hasMore: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    });

    render(
      <MemoryRouter initialEntries={["/search?q=D%C6%B0%C6%A1ng%20Ho%C3%A0ng%20Y%E1%BA%BFn"]}>
        <ToastProvider>
          <Routes>
            <Route path="/search" element={<SearchExperience localTracks={[]} />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    // Wait for page 1 search to resolve
    await waitFor(() => {
      expect(screen.getAllByText("Bài Hát Số 1").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Bài Hát Số 16").length).toBeGreaterThan(0);
    });

    // Top result and rows display releaseYear
    expect(screen.getAllByText(/2016/).length).toBeGreaterThan(0);

    // Switch to dedicated Songs tab and confirm >12 tracks all appear (16 items)
    const categoryGroup = screen.getByRole("group", { name: "Category filters" });
    fireEvent.click(within(categoryGroup).getByRole("button", { name: "Bài hát" }));
    expect(screen.getByRole("heading", { name: /Bài hát \(16\)/i })).toBeInTheDocument();
    expect(screen.getByText("Bài Hát Số 14")).toBeInTheDocument();
    expect(screen.getByText("Bài Hát Số 16")).toBeInTheDocument();

    // Click "Tìm thêm" button to load page 2 via continuation
    const loadMoreBtn = screen.getByRole("button", { name: "Tìm thêm" });
    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(screen.getByText("Bướm Dối Gian (Page 2)")).toBeInTheDocument();
      expect(screen.getByText("Không Phải Em Đúng Không")).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("continuation=page_2_token"),
    );
    expect(screen.getByRole("heading", { name: /Bài hát \(18\)/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tìm thêm" })).not.toBeInTheDocument();

    // Verify Albums tab also displays release years alongside release type
    fireEvent.click(within(categoryGroup).getByRole("button", { name: "Album" }));
    expect(screen.getAllByText(/Dương Hoàng Yến · (Album|Đĩa đơn) · 20\d{2}/i).length).toBeGreaterThan(0);
  });
});
