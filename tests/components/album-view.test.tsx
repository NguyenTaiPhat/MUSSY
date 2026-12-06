import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AlbumView } from "@/components/catalog/AlbumView";
import { ArtistView } from "@/components/catalog/ArtistView";
import { LibraryView } from "@/components/catalog/LibraryView";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { buildAlbumHref, getCanonicalAlbumKey } from "@/lib/utils/album-route";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { USER_LIBRARY_STORAGE_KEY, useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

const ALBUM_TRACKS: PlayerTrack[] = [
  {
    id: "ext:youtube_embed:wx01aaaaaaa",
    slug: "youtube-wx01aaaaaaa",
    title: "Ca Khúc Cuối",
    artistId: "UCW76P96SH92v44BsP5N1UAQ",
    artistName: "Wxrdie",
    albumId: "MPREb_wxrdie2024",
    albumTitle: "THE WXRDIES",
    durationSec: 186,
    coverUrl: "https://i.ytimg.com/vi/wx01aaaaaaa/hqdefault.jpg",
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: "Official YouTube Embedded Player",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: "wx01aaaaaaa",
    externalId: "wx01aaaaaaa",
    isDownloadable: false,
  },
  {
    id: "ext:youtube_embed:wx02bbbbbbb",
    slug: "youtube-wx02bbbbbbb",
    title: "Thèn Chóa (ft. KayC)",
    artistId: "UCW76P96SH92v44BsP5N1UAQ",
    artistName: "Wxrdie ft. KayC",
    albumId: "MPREb_wxrdie2024",
    albumTitle: "THE WXRDIES",
    durationSec: 245,
    coverUrl: "https://i.ytimg.com/vi/wx01aaaaaaa/hqdefault.jpg",
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: "Official YouTube Embedded Player",
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: "wx02bbbbbbb",
    externalId: "wx02bbbbbbb",
    isDownloadable: false,
  },
];

describe("Dedicated AlbumView, SavedAlbums store, Library Albums tab, and Artist release links", () => {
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

  it("builds deterministic album hrefs and canonical keys", () => {
    const href = buildAlbumHref({
      browseId: "MPREb_wxrdie2024",
      title: "THE WXRDIES",
      artistName: "Wxrdie",
      year: "2024",
      type: "album",
    });
    expect(href).toContain("/album/MPREb_wxrdie2024?");
    expect(href).toContain("title=THE+WXRDIES");
    expect(href).toContain("artist=Wxrdie");
    expect(
      getCanonicalAlbumKey({
        title: "THE WXRDIES",
        artistName: "Wxrdie",
      }),
    ).toBe("wxrdie--the-wxrdies");
  });

  it("renders dedicated AlbumView, saves whole album + tracks to Library, queues album, and saves playlist", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: { tracks: ALBUM_TRACKS } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const startEntry =
      "/album/MPREb_wxrdie2024?title=THE+WXRDIES&artist=Wxrdie&artistId=UCW76P96SH92v44BsP5N1UAQ&year=2024&type=album&browseId=MPREb_wxrdie2024";

    render(
      <MemoryRouter initialEntries={[startEntry]}>
        <ToastProvider>
          <Routes>
            <Route path="/album/:id" element={<AlbumView albumId="MPREb_wxrdie2024" />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining("/api/artists/release?browseId=MPREb_wxrdie2024"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(screen.getByText("Ca Khúc Cuối")).toBeInTheDocument();
      expect(screen.getByText(/Thèn Chóa/i)).toBeInTheDocument();
    });

    expect(screen.getByRole("heading", { level: 1, name: "THE WXRDIES" })).toBeInTheDocument();
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getAllByText(/2 tracks · 7 min 11 sec/i).length).toBeGreaterThan(0);

    // Save whole album stores both savedAlbums entry AND all tracks in importedTracks
    const saveBtn = screen.getByRole("button", { name: "Save whole album" });
    fireEvent.click(saveBtn);
    expect(screen.getByRole("button", { name: "Album saved" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const lib = useUserLibraryStore.getState();
    expect(lib.savedAlbums).toHaveLength(1);
    expect(lib.savedAlbums[0]?.title).toBe("THE WXRDIES");
    expect(lib.savedAlbums[0]?.tracks).toHaveLength(2);
    expect(lib.importedTracks.map((t) => t.id)).toEqual([
      ALBUM_TRACKS[0]!.id,
      ALBUM_TRACKS[1]!.id,
    ]);

    // Verify localStorage persistence survives hydration
    const rawSaved = window.localStorage.getItem(USER_LIBRARY_STORAGE_KEY);
    expect(rawSaved).toContain("THE WXRDIES");
    useUserLibraryStore.setState({ hydrated: false, savedAlbums: [] });
    useUserLibraryStore.getState().hydrate();
    expect(useUserLibraryStore.getState().savedAlbums).toHaveLength(1);

    // Play all starts full album queue
    fireEvent.click(screen.getByRole("button", { name: "Play all" }));
    expect(usePlayerStore.getState().queue).toHaveLength(2);
    expect(usePlayerStore.getState().currentTrack?.title).toBe("Ca Khúc Cuối");

    // Add album to queue appends tracks
    fireEvent.click(screen.getByRole("button", { name: "Add album to queue" }));
    expect(usePlayerStore.getState().queue).toHaveLength(4);

    // Save as playlist creates playlist with full album tracks
    fireEvent.click(screen.getByRole("button", { name: "Save as playlist" }));
    expect(useUserLibraryStore.getState().playlists).toHaveLength(1);
    expect(useUserLibraryStore.getState().playlists[0]?.title).toBe("THE WXRDIES");
    expect(useUserLibraryStore.getState().playlists[0]?.tracks).toHaveLength(2);
  });

  it("displays Saved Albums tab in LibraryView linking straight to dedicated /album page", () => {
    useUserLibraryStore.getState().toggleSaveAlbum({
      id: "MPREb_wxrdie2024",
      title: "THE WXRDIES",
      artistName: "Wxrdie",
      artistId: "UCW76P96SH92v44BsP5N1UAQ",
      type: "album",
      year: "2024",
      coverUrl: "https://i.ytimg.com/vi/wx01aaaaaaa/hqdefault.jpg",
      browseId: "MPREb_wxrdie2024",
      playlistId: null,
      tracks: ALBUM_TRACKS,
    });

    render(
      <MemoryRouter initialEntries={["/library?tab=albums"]}>
        <LibraryView />
      </MemoryRouter>,
    );

    const albumLink = screen.getByRole("link", { name: "THE WXRDIES" });
    expect(albumLink).toHaveAttribute(
      "href",
      expect.stringContaining("/album/MPREb_wxrdie2024?"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove saved album THE WXRDIES" }));
    expect(useUserLibraryStore.getState().savedAlbums).toHaveLength(0);
    expect(screen.getByText("No saved albums yet")).toBeInTheDocument();
  });

  it("links ArtistView album cards directly to /album/:id instead of an inline drawer", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            artist: {
              id: "UCW76P96SH92v44BsP5N1UAQ",
              name: "Wxrdie",
              avatarUrl: null,
              bannerUrl: null,
              subtitle: null,
              bio: null,
              browseId: "UCW76P96SH92v44BsP5N1UAQ",
            },
            tracks: ALBUM_TRACKS,
            albums: [
              {
                id: "MPREb_wxrdie2024",
                title: "THE WXRDIES",
                type: "album",
                year: "2024",
                subtitle: "2024",
                coverUrl: "https://i.ytimg.com/vi/wx01aaaaaaa/hqdefault.jpg",
                browseId: "MPREb_wxrdie2024",
                playlistId: null,
              },
            ],
            singles: [],
            videos: [],
            relatedArtists: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/artist/UCW76P96SH92v44BsP5N1UAQ"]}>
        <ToastProvider>
          <ArtistView artistId="UCW76P96SH92v44BsP5N1UAQ" />
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 2, name: "Albums" })).toBeInTheDocument();
    });

    const albumsRegion = screen.getByRole("region", { name: "Albums" });
    const albumCardLink = within(albumsRegion).getByRole("link", { name: /THE WXRDIES/i });
    expect(albumCardLink).toHaveAttribute(
      "href",
      expect.stringContaining("/album/MPREb_wxrdie2024?"),
    );
    expect(within(albumsRegion).getByText("Album · 2024")).toBeInTheDocument();
    expect(screen.queryByLabelText("Selected release tracklist")).not.toBeInTheDocument();
  });

  it("infers AlbumView releaseYear from fetched tracks when ?year= is omitted from route", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            tracks: ALBUM_TRACKS.map((t) => ({ ...t, releaseYear: "2024" })),
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/album/MPREb_wxrdie2024?title=THE+WXRDIES&artist=Wxrdie"]}>
        <ToastProvider>
          <Routes>
            <Route path="/album/:id" element={<AlbumView albumId="MPREb_wxrdie2024" />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Album · 2024")).toBeInTheDocument();
    });
  });
});
