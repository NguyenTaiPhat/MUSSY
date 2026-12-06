import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryView } from "@/components/catalog/LibraryView";
import { Sidebar } from "@/components/layout/Sidebar";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import type { PlayerTrack } from "@/types/player";

function makeTrack(id: string, title: string, artistName: string, coverUrl: string | null = null): PlayerTrack {
  return {
    id,
    slug: id,
    title,
    artistId: `artist-${id}`,
    artistName,
    albumId: null,
    albumTitle: `${title} (Single)`,
    releaseYear: "2024",
    durationSec: 205,
    coverUrl,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "licensed",
    licenseAttribution: "YouTube Music",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: id,
    externalId: id,
    isDownloadable: false,
  };
}

const LIKED_1 = makeTrack("tr1", "Dạo Này", "Obito", "https://i.ytimg.com/vi/tr1/hqdefault.jpg");
const LIKED_2 = makeTrack("tr2", "Không Phải Em Đúng Không", "Dương Hoàng Yến", "https://i.ytimg.com/vi/tr2/hqdefault.jpg");
const LIKED_3 = makeTrack("tr3", "Chuyện Tình Từ Cữ Từ Từ Tính", "Trúc Nhân", "https://i.ytimg.com/vi/tr3/hqdefault.jpg");
const LIKED_4 = makeTrack("tr4", "Bắc Bling", "Hòa Minzy", "https://i.ytimg.com/vi/tr4/hqdefault.jpg");
const IMPORTED_1 = makeTrack("imp1", "Lofi Study Mix", "ChilledCow", "https://i.ytimg.com/vi/imp1/hqdefault.jpg");

describe("LibraryView Hướng A redesign, Playlist Detail, and Sidebar Create Playlist placement", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useLanguageStore.setState({ language: "vi", hydrated: true });
    useUIStore.setState({ sidebarCollapsed: false });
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
      likedTracks: [LIKED_1, LIKED_2, LIKED_3, LIKED_4],
      importedTracks: [IMPORTED_1],
      recentlyPlayed: [],
      searchHistory: [],
      playlists: [
        {
          id: "pl-chill",
          title: "Chill Đêm Khuya",
          description: "Nhạc nghe nhẹ nhàng ban đêm",
          tracks: [LIKED_1, LIKED_2, LIKED_3, LIKED_4],
          createdAt: "2026-12-01T10:00:00.000Z",
        },
      ],
      savedAlbums: [],
      customLyricsByTrackId: {},
      lyricsOffsetByTrackId: {},
      followedArtists: ["Dương Hoàng Yến"],
      localFolders: [],
      localTracks: [],
    });
    useYtMusicStore.setState({
      status: "unauthenticated",
      account: null,
      syncing: false,
      lastSyncedAt: null,
      homeSections: [],
      likedSongs: [],
      playlists: [],
      history: [],
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("places Tạo danh sách phát and pinned playlists inside Thư viện của bạn in Sidebar (above Công cụ)", () => {
    render(
      <MemoryRouter initialEntries={["/library"]}>
        <Sidebar />
      </MemoryRouter>,
    );

    const libraryNav = screen.getByRole("navigation", { name: "Library navigation" });
    const createLink = within(libraryNav).getByRole("link", {
      name: "Tạo danh sách phát",
    });
    expect(createLink).toHaveAttribute("href", "/library?tab=playlists&create=1");

    const pinnedPl = within(libraryNav).getByRole("link", {
      name: /Chill Đêm Khuya/i,
    });
    expect(pinnedPl).toHaveAttribute("href", "/library?playlist=pl-chill");

    // Must not appear under Công cụ section
    const settingsLink = screen.getByRole("link", { name: "Cài đặt" });
    const toolsContainer = settingsLink.parentElement!;
    expect(
      within(toolsContainer).queryByRole("link", { name: "Tạo danh sách phát" }),
    ).not.toBeInTheDocument();
  });

  it("renders Library Hub overview, auto-opens create drawer on ?create=1, and creates playlists", () => {
    render(
      <MemoryRouter initialEntries={["/library?tab=playlists&create=1"]}>
        <ToastProvider>
          <Routes>
            <Route path="/library" element={<LibraryView />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    // Create form auto-opened from ?create=1
    const nameInput = screen.getByLabelText("Playlist name");
    expect(nameInput).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: "Nhạc Lofi Code" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo" }));

    // Navigates straight into the newly created playlist detail view
    expect(
      screen.getByRole("heading", { level: 1, name: "Nhạc Lofi Code" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Danh sách phát này chưa có bài hát"),
    ).toBeInTheDocument();
  });

  it("opens Playlist Detail via ?playlist=id, supports rename, quick-add from library, remove track, and delete with confirm", () => {
    render(
      <MemoryRouter initialEntries={["/library?playlist=pl-chill"]}>
        <ToastProvider>
          <Routes>
            <Route path="/library" element={<LibraryView />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    // Hero displays playlist title, 4 tracks, and duration
    expect(
      screen.getByRole("heading", { level: 1, name: "Chill Đêm Khuya" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/4 bài hát/i)).toBeInTheDocument();

    // 4 distinct track covers render 2x2 mosaic collage
    const heroSection = screen
      .getByRole("heading", { level: 1, name: "Chill Đêm Khuya" })
      .closest("section")!;
    expect(heroSection.querySelectorAll("img").length).toBeGreaterThanOrEqual(4);

    // Quick-add imported song from Library Picker into playlist
    const pickerSection = screen.getByRole("region", {
      name: "Thêm bài hát vào danh sách phát",
    });
    expect(within(pickerSection).getByText("Lofi Study Mix")).toBeInTheDocument();
    fireEvent.click(within(pickerSection).getByRole("button", { name: "Thêm" }));
    expect(useUserLibraryStore.getState().playlists[0]?.tracks).toHaveLength(5);

    // Rename playlist inline
    fireEvent.click(
      screen.getByRole("button", { name: "Chỉnh sửa danh sách phát" }),
    );
    fireEvent.change(screen.getByLabelText("Edit playlist title"), {
      target: { value: "Đêm Muộn Chill" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Đêm Muộn Chill" }),
    ).toBeInTheDocument();

    // Remove track from playlist
    fireEvent.click(
      screen.getByRole("button", {
        name: "Gỡ Lofi Study Mix khỏi danh sách phát",
      }),
    );
    expect(useUserLibraryStore.getState().playlists[0]?.tracks).toHaveLength(4);

    // Play all updates player queue
    fireEvent.click(screen.getByRole("button", { name: "Phát toàn bộ" }));
    expect(usePlayerStore.getState().queue).toHaveLength(4);
    expect(usePlayerStore.getState().currentTrack?.id).toBe("tr1");

    // Two-step delete confirmation removes playlist and returns to library
    fireEvent.click(
      screen.getByRole("button", { name: "Delete playlist Đêm Muộn Chill" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận xóa" }));
    expect(useUserLibraryStore.getState().playlists).toHaveLength(0);
    expect(
      screen.getByRole("heading", { level: 1, name: "Thư viện của bạn" }),
    ).toBeInTheDocument();
  });

  it("displays synced YouTube Music playlists and saves a copy into local playlists", async () => {
    const loadPlaylistTracksMock = vi.fn().mockResolvedValue([LIKED_1, LIKED_2]);
    useYtMusicStore.setState({
      status: "authenticated",
      playlists: [
        {
          playlistId: "VL_YTM_1",
          title: "V-Pop Yêu Thích",
          subtitle: "YouTube Music",
          coverUrl: "https://i.ytimg.com/vi/tr2/hqdefault.jpg",
          trackCount: 2,
        },
      ],
      loadPlaylistTracks: loadPlaylistTracksMock,
    });

    render(
      <MemoryRouter initialEntries={["/library?tab=playlists"]}>
        <ToastProvider>
          <Routes>
            <Route path="/library" element={<LibraryView />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    const ytmCard = screen.getByRole("link", { name: /V-Pop Yêu Thích/i });
    expect(ytmCard).toHaveAttribute("href", "/library?ytmPlaylist=VL_YTM_1");

    fireEvent.click(ytmCard);

    await waitFor(() => {
      expect(loadPlaylistTracksMock).toHaveBeenCalledWith("VL_YTM_1");
      expect(screen.getByText("Dạo Này")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Lưu thành playlist" }));

    expect(
      useUserLibraryStore
        .getState()
        .playlists.some((p) => p.title === "V-Pop Yêu Thích" && p.tracks.length === 2),
    ).toBe(true);
  });

  it("supports legacy ?tab=added URL and overview collections", () => {
    render(
      <MemoryRouter initialEntries={["/library?tab=added"]}>
        <LibraryView />
      </MemoryRouter>,
    );

    expect(screen.getByText("Lofi Study Mix")).toBeInTheDocument();
    expect(screen.queryByText("Dạo Này")).not.toBeInTheDocument();
  });
});
