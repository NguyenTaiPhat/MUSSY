import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImportPage from "@/app/(app)/import/page";
import LikedSongsPage from "@/app/(app)/liked/page";
import { HomeView } from "@/components/catalog/HomeView";
import { LibraryView } from "@/components/catalog/LibraryView";
import { SearchExperience } from "@/components/catalog/SearchExperience";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getAllSeedTracks } from "@/lib/catalog/seed-fallback";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";
import { SEED_GENRES } from "../../supabase/seed/seed-data";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const TRENDING_TRACK: PlayerTrack = {
  id: "ext:audius:trk-trending-1",
  slug: "audius-trk-trending-1",
  title: "Midnight Skyline",
  artistId: null,
  artistName: "Audius Producer",
  albumId: null,
  albumTitle: null,
  durationSec: 195,
  coverUrl: "https://audius.co/cover.jpg",
  audioSourceType: "external_licensed",
  sourceProvider: "audius",
  licenseType: "cc_by",
  licenseAttribution: "Audius Stream",
  audioPath: null,
  externalStreamUrl: "https://api.audius.co/v1/tracks/trk-trending-1/stream",
  externalVideoId: null,
  externalId: "trk-trending-1",
  isDownloadable: false,
};

const YOUTUBE_IMPORTED_TRACK: PlayerTrack = {
  id: "ext:youtube_embed:jfKfPfyJRdk",
  slug: "youtube-jfKfPfyJRdk",
  title: "Lofi Hip Hop Radio",
  artistId: null,
  artistName: "Lofi Girl",
  albumId: null,
  albumTitle: null,
  durationSec: 180,
  coverUrl: "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
  audioSourceType: "youtube_embed",
  sourceProvider: "youtube_embed",
  licenseType: "youtube_official",
  licenseAttribution: "Official YouTube Embedded Player (Link)",
  audioPath: null,
  externalStreamUrl: null,
  externalVideoId: "jfKfPfyJRdk",
  externalId: "jfKfPfyJRdk",
  isDownloadable: false,
};

describe("Spotify-inspired Home, Search, Link Import, Library & Liked UX", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useLanguageStore.setState({ language: "en", hydrated: true });
    useUIStore.setState({ rightPanelOpen: false, rightPanelTab: "queue" });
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
      hydrated: false,
      likedTracks: [],
      importedTracks: [],
      recentlyPlayed: [],
      searchHistory: [],
      playlists: [],
      customLyricsByTrackId: {},
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders HomeView quick-picks, trending cards, studio catalog, and likes", () => {
    const seeds = getAllSeedTracks();
    render(
      <HomeView
        seedTracks={seeds}
        trendingTracks={[TRENDING_TRACK]}
        genres={SEED_GENRES}
        catalogMode="seed"
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Listen now" })).toBeInTheDocument();
    expect(screen.getAllByText("Midnight Skyline").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tape Horizon [Sample]").length).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole("button", { name: "Like Midnight Skyline" }),
    );
    expect(useUserLibraryStore.getState().likedTracks).toHaveLength(1);

    fireEvent.click(
      screen.getAllByRole("button", { name: "Play Midnight Skyline" })[0]!,
    );
    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRENDING_TRACK.id);
  });

  it("shows Vietnamese trending tracks in Vietnamese mode and global trending tracks in English mode", () => {
    const vnTrack: PlayerTrack = {
      ...YOUTUBE_IMPORTED_TRACK,
      id: "ext:youtube_embed:hdG28jrzjmU",
      title: "Chuyện Tình Việt",
      artistName: "Ca Sĩ Việt",
      licenseAttribution: null,
    };

    useLanguageStore.setState({ language: "vi", hydrated: true });
    const { rerender } = render(
      <HomeView
        seedTracks={[]}
        trendingTracks={[TRENDING_TRACK]}
        vietnameseTrendingTracks={[vnTrack]}
        genres={SEED_GENRES}
        catalogMode="seed"
      />,
    );

    expect(screen.getAllByText("Chuyện Tình Việt").length).toBeGreaterThan(0);
    expect(screen.queryByText("Midnight Skyline")).not.toBeInTheDocument();

    useLanguageStore.setState({ language: "en", hydrated: true });
    rerender(
      <HomeView
        seedTracks={[]}
        trendingTracks={[TRENDING_TRACK]}
        vietnameseTrendingTracks={[vnTrack]}
        genres={SEED_GENRES}
        catalogMode="seed"
      />,
    );

    expect(screen.getAllByText("Midnight Skyline").length).toBeGreaterThan(0);
    expect(screen.queryByText("Chuyện Tình Việt")).not.toBeInTheDocument();
  });

  it("executes live SearchExperience with Deezer/Audius/YouTube filters and Top Result hero", async () => {
    const seeds = getAllSeedTracks();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const urlStr = typeof input === "string" ? input : (input as Request).url;
      if (urlStr.includes("/api/artists/search")) {
        return new Response(
          JSON.stringify({ data: { artist: null }, error: null }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            tracks: [TRENDING_TRACK],
            providers: [{ provider: "audius", status: "ok", count: 1 }],
          },
          error: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    render(<SearchExperience localTracks={seeds} />);

    fireEvent.click(screen.getByRole("button", { name: "Audius (Full)" }));
    fireEvent.change(screen.getByLabelText("Search music"), {
      target: { value: "skyline" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining("/api/external/search?q=skyline&source=audius"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(screen.getByText("Top result")).toBeInTheDocument();
      expect(screen.getAllByText("Midnight Skyline").length).toBeGreaterThan(0);
    });

    expect(useUserLibraryStore.getState().searchHistory).toContain("skyline");

    // Verify Spotify Category Filters in English (default test language)
    expect(screen.getByRole("button", { name: "All" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Songs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Artists" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Albums" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Playlists" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Songs" }));
    expect(screen.getByText(/Songs \(1\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    expect(screen.getByText(/Audius Producer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Albums" }));
    expect(screen.getByText(/Albums & Releases/i)).toBeInTheDocument();

    // Switch to Vietnamese and verify 100% localized Vietnamese labels
    useLanguageStore.getState().setLanguage("vi");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Tất cả" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Bài hát" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Nghệ sĩ" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Album" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Danh sách phát" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Bài hát" }));
    expect(screen.getByText(/Bài hát \(1\)/i)).toBeInTheDocument();
  });

  it("imports a YouTube link via dedicated ImportPage, saves it, lists it below, and starts playback", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: { track: YOUTUBE_IMPORTED_TRACK },
          error: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <ToastProvider>
        <ImportPage />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Music URL"), {
      target: { value: "https://www.youtube.com/watch?v=jfKfPfyJRdk" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add & Play/i }));

    await waitFor(() => {
      expect(useUserLibraryStore.getState().importedTracks).toHaveLength(1);
      expect(usePlayerStore.getState().currentTrack?.id).toBe(
        YOUTUBE_IMPORTED_TRACK.id,
      );
      expect(screen.getByText(YOUTUBE_IMPORTED_TRACK.title)).toBeInTheDocument();
    });
  });

  it("renders LibraryView playlists/added links and LikedSongsPage actions", () => {
    useUserLibraryStore.setState({
      hydrated: true,
      likedTracks: [TRENDING_TRACK],
      importedTracks: [YOUTUBE_IMPORTED_TRACK],
      playlists: [],
    });

    const { unmount } = render(<LibraryView />);
    expect(screen.getByText("Lofi Hip Hop Radio")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New playlist" }));
    fireEvent.change(screen.getByLabelText("Playlist name"), {
      target: { value: "Midnight Coding" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByText("Midnight Coding")).toBeInTheDocument();
    unmount();

    render(<LikedSongsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Liked songs" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play all" }));
    expect(usePlayerStore.getState().currentTrack?.id).toBe(TRENDING_TRACK.id);
  });
});
