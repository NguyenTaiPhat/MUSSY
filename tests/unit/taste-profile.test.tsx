import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeView } from "@/components/catalog/HomeView";
import { SearchExperience } from "@/components/catalog/SearchExperience";
import { TasteOnboardingModal } from "@/components/catalog/TasteOnboardingModal";
import { ToastProvider } from "@/components/ui/ToastProvider";
import {
  buildPersonalizedQuickPicks,
  DEFAULT_USER_TASTE_PROFILE,
  orderGenresForTaste,
  rankArtistsForTaste,
  TASTE_GENRES,
  type UserTasteProfile,
} from "@/lib/catalog/taste-profile";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import {
  USER_LIBRARY_STORAGE_KEY,
  useUserLibraryStore,
} from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";
import { SEED_GENRES } from "@/lib/catalog/genres";

function makeTrack(
  id: string,
  title: string,
  artistName: string,
  overrides: Partial<PlayerTrack> = {},
): PlayerTrack {
  return {
    id,
    slug: id,
    title,
    artistId: `artist-${artistName.toLowerCase().replace(/\s+/g, "-")}`,
    artistName,
    artistBio: null,
    albumId: null,
    albumTitle: null,
    durationSec: 210,
    coverUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: null,
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: id,
    externalId: id,
    isDownloadable: false,
    mood: null,
    bpm: null,
    ...overrides,
  };
}

describe("Personalized Taste Profile & Quick Play (Desktop)", () => {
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
      tasteProfile: { ...DEFAULT_USER_TASTE_PROFILE },
      tasteModalOpen: false,
      tailoredQuickPickTracks: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("deterministically ranks selected tracks, artists, and genres over unrelated trending tracks with diversity sequencing", () => {
    const unrelated1 = makeTrack("u1", "Random Viral Hit 1", "Unknown Star");
    const unrelated2 = makeTrack("u2", "Random Viral Hit 2", "Other Pop");
    const fav1 = makeTrack("v1", "Lạ Lùng", "Vũ.");
    const fav2 = makeTrack("v2", "Bước Qua Mùa Cô Đơn", "Vũ.");
    const fav3 = makeTrack("s1", "Giá Như", "SOOBIN");
    const artistMatch = makeTrack("s2", "Tháng Năm", "SOOBIN");
    const genreMatch = makeTrack("g1", "Lofi Chill Đêm Mưa", "Chill Maker", {
      albumTitle: "Lofi Chill",
    });

    const profile: UserTasteProfile = {
      completed: true,
      favoriteArtistIds: ["artist-vũ.", "artist-soobin"],
      favoriteArtistNames: ["Vũ.", "SOOBIN"],
      favoriteGenreSlugs: ["lofi"],
      favoriteTrackIds: [fav1.id, fav2.id, fav3.id],
      favoriteTracks: [fav1, fav2, fav3],
      updatedAtMs: 1700000000000,
    };

    const run1 = buildPersonalizedQuickPicks(
      profile,
      [unrelated1, unrelated2, artistMatch, genreMatch],
      { limit: 6 },
    );
    const run2 = buildPersonalizedQuickPicks(
      profile,
      [unrelated1, unrelated2, artistMatch, genreMatch],
      { limit: 6 },
    );

    // Strictly deterministic (never random!)
    expect(run1.map((t) => t.id)).toEqual(run2.map((t) => t.id));

    // All 3 chosen tracks + artistMatch + genreMatch outrank unrelated tracks
    const top5Ids = run1.slice(0, 5).map((t) => t.id);
    expect(top5Ids).toContain("v1");
    expect(top5Ids).toContain("v2");
    expect(top5Ids).toContain("s1");
    expect(top5Ids).toContain("s2");
    expect(top5Ids).toContain("g1");
    expect(run1[5]?.id).toBe("u1");

    // Diversity sequencing avoids placing two Vũ. songs back-to-back at slots 0 and 1
    expect(run1[0]?.artistName).toBe("Vũ.");
    expect(run1[1]?.artistName).not.toBe("Vũ.");
  });

  it("derives personalized Quick Play from liked/recent history when explicit taste profile is empty", () => {
    const trending1 = makeTrack("tr1", "Generic Top 1", "Generic Artist");
    const trending2 = makeTrack("tr2", "Generic Top 2", "Other Artist");
    const likedTrack = makeTrack("lk1", "Nếu Lúc Đó", "tlinh");
    const sameArtistCandidate = makeTrack("tl2", "Gái Độc Thân", "tlinh");

    const picks = buildPersonalizedQuickPicks(
      DEFAULT_USER_TASTE_PROFILE,
      [trending1, trending2, sameArtistCandidate],
      {
        likedTracks: [likedTrack],
        limit: 4,
      },
    );

    expect(picks[0]?.id).toBe("lk1");
    expect(picks.slice(0, 2).map((t) => t.id)).toContain("tl2");
  });

  it("ranks artists and orders genres strictly by chosen taste profile", () => {
    const profile: UserTasteProfile = {
      completed: true,
      favoriteArtistIds: ["b"],
      favoriteArtistNames: ["SOOBIN"],
      favoriteGenreSlugs: ["rap_hiphop", "lofi"],
      favoriteTrackIds: [],
      favoriteTracks: [],
      updatedAtMs: 123,
    };

    const artists = [
      { id: "a", name: "Trúc Nhân" },
      { id: "b", name: "SOOBIN" },
      { id: "c", name: "Vũ." },
    ];
    expect(
      rankArtistsForTaste(profile, artists, (a) => a.id, (a) => a.name)[0]?.name,
    ).toBe("SOOBIN");

    const orderedGenres = orderGenresForTaste(profile, TASTE_GENRES);
    expect(orderedGenres.slice(0, 2).map((g) => g.slug)).toEqual([
      "rap_hiphop",
      "lofi",
    ]);
  });

  it("completes the 3-step TasteOnboardingModal flow, persists taste, and personalizes Search Quick Play & Home", async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <SearchExperience localTracks={[]} />
          <HomeView
            seedTracks={[]}
            trendingTracks={[]}
            genres={SEED_GENRES}
            catalogMode="seed"
          />
          <TasteOnboardingModal />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Click "Chọn gu nhạc" button from Search Quick Play
    const openButtons = screen.getAllByRole("button", { name: /Chọn gu nhạc/i });
    expect(openButtons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(openButtons[0]!);

    // Step 1: Select favorite artists inside modal dialog
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: /Chọn nghệ sĩ yêu thích của bạn/i }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Vũ\./i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /SOOBIN/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Tiếp tục/i }));

    // Step 2: Select genre
    expect(
      within(dialog).getByRole("heading", { name: /Bạn thường nghe thể loại nào/i }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Rap \/ Hip-Hop/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Tiếp tục/i }));

    // Step 3: Pick 3–5 favorite songs (save disabled until 3 chosen, max-5 enforced)
    expect(
      within(dialog).getByRole("heading", { name: /Chọn 3–5 bài hát bạn thích nhất/i }),
    ).toBeInTheDocument();
    const disabledFinish = within(dialog).getByRole("button", { name: /Chọn thêm 3 bài/i });
    expect(disabledFinish).toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: /Lạ Lùng/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Giá Như/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Chìm Sâu/i }));

    const readyFinish = within(dialog).getByRole("button", {
      name: /Hoàn tất & sắp xếp gợi ý/i,
    });
    expect(readyFinish).toBeEnabled();

    // Test max-5 limit guard
    fireEvent.click(within(dialog).getByRole("button", { name: /Từng Quen/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Không Thể Say/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Nhẹ Buông/i }));
    expect(within(dialog).getByText(/Tối đa 5 bài/i)).toBeInTheDocument();

    // Save profile
    fireEvent.click(readyFinish);

    await waitFor(() => {
      expect(useUserLibraryStore.getState().tasteModalOpen).toBe(false);
    });

    const saved = useUserLibraryStore.getState().tasteProfile;
    expect(saved.completed).toBe(true);
    expect(saved.favoriteArtistNames).toEqual(["Vũ.", "SOOBIN"]);
    expect(saved.favoriteGenreSlugs).toEqual(["rap_hiphop"]);
    expect(saved.favoriteTracks).toHaveLength(5);

    // Persisted cleanly in localStorage
    const rawStorage = window.localStorage.getItem(USER_LIBRARY_STORAGE_KEY);
    expect(rawStorage).toBeTruthy();
    const parsed = JSON.parse(rawStorage!) as { tasteProfile?: UserTasteProfile };
    expect(parsed.tasteProfile?.completed).toBe(true);
    expect(parsed.tasteProfile?.favoriteArtistNames).toEqual(["Vũ.", "SOOBIN"]);

    // Both Search & Home update immediately to personalized mode
    expect(
      screen.getAllByRole("button", { name: /Chọn lại gu/i }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Nghệ sĩ hợp gu của bạn/i)).toBeInTheDocument();
    expect(screen.getByText(/Gu bạn/i)).toBeInTheDocument();
  });
});
