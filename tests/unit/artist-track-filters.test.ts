import { describe, expect, it } from "vitest";
import {
  DEFAULT_ARTIST_TRACK_FILTER_STATE,
  countActiveArtistFilters,
  extractAvailableYears,
  filterAndSortArtistTracks,
  formatPlayCount,
  getTrackPlayCount,
  getTrackReleaseTimestamp,
  isCollaborationTrack,
  parsePlayCountText,
  type ArtistTrackFilterState,
} from "@/lib/catalog/artist-track-filters";
import { ytmItemToPlayerTrack } from "@/lib/desktop/tauri-bridge";
import type { PlayerTrack } from "@/types/player";

function makeTrack(
  id: string,
  overrides: Partial<PlayerTrack> = {},
): PlayerTrack {
  return {
    id,
    slug: id,
    title: overrides.title ?? `Track ${id}`,
    artistId: "artist-1",
    artistName: overrides.artistName ?? "Sơn Tùng M-TP",
    albumId: null,
    albumTitle: overrides.albumTitle ?? null,
    releaseYear: overrides.releaseYear ?? null,
    releaseDate: overrides.releaseDate ?? null,
    playCount: overrides.playCount ?? null,
    playCountText: overrides.playCountText ?? null,
    durationSec: overrides.durationSec ?? 210,
    coverUrl: null,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    isDownloadable: false,
    ...overrides,
  };
}

describe("artist-track-filters", () => {
  it("parses English and Vietnamese play/view counts accurately while ignoring bare years", () => {
    expect(parsePlayCountText("1.2B plays")).toBe(1_200_000_000);
    expect(parsePlayCountText("45M views")).toBe(45_000_000);
    expect(parsePlayCountText("820K plays")).toBe(820_000);
    expect(parsePlayCountText("12,345 views")).toBe(12_345);
    expect(parsePlayCountText("1,234,567 plays")).toBe(1_234_567);

    // Vietnamese suffixes & decimal comma vs thousands dot
    expect(parsePlayCountText("1,2 Tr lượt phát")).toBe(1_200_000);
    expect(parsePlayCountText("450 N lượt xem")).toBe(450_000);
    expect(parsePlayCountText("1,5 T lượt xem")).toBe(1_500_000_000);
    expect(parsePlayCountText("12.345 lượt phát")).toBe(12_345);
    expect(parsePlayCountText("2.345.678 lượt xem")).toBe(2_345_678);
    expect(parsePlayCountText("950 lượt phát")).toBe(950);

    // Rejects bare years & non-numeric strings
    expect(parsePlayCountText("2024")).toBeNull();
    expect(parsePlayCountText("Album • 2023")).toBeNull();
    expect(parsePlayCountText("")).toBeNull();
    expect(parsePlayCountText(null)).toBeNull();
  });

  it("formats compact play counts for vi and en locales and falls back cleanly", () => {
    expect(formatPlayCount(1_250_000_000, null, "en")).toBe("1.3B");
    expect(formatPlayCount(1_250_000_000, null, "vi")).toBe("1,3 T");
    expect(formatPlayCount(45_200_000, null, "en")).toBe("45.2M");
    expect(formatPlayCount(45_200_000, null, "vi")).toBe("45,2 Tr");
    expect(formatPlayCount(12_000, null, "en")).toBe("12K");
    expect(formatPlayCount(12_000, null, "vi")).toBe("12 N");
    expect(formatPlayCount(980, null, "vi")).toBe("980");
    expect(formatPlayCount(null, "3,4 Tr lượt phát", "vi")).toBe("3,4 Tr");
    expect(formatPlayCount(null, "3,4 Tr lượt phát", "en")).toBe("3.4M");
    expect(formatPlayCount(null, null, "vi")).toBeNull();
  });

  it("computes playCount from numeric playCount or playCountText fallback", () => {
    expect(
      getTrackPlayCount(
        makeTrack("a", { playCount: 500_000, playCountText: "1M plays" }),
      ),
    ).toBe(500_000);
    expect(
      getTrackPlayCount(
        makeTrack("b", { playCount: null, playCountText: "2,5 Tr lượt phát" }),
      ),
    ).toBe(2_500_000);
    expect(getTrackPlayCount(makeTrack("c"))).toBeNull();
  });

  it("extracts release timestamps and sorted unique years from releaseDate and releaseYear", () => {
    const tDate = makeTrack("1", {
      releaseDate: "2024-06-08",
      releaseYear: "2024",
    });
    const tEarlier = makeTrack("2", {
      releaseDate: "2024-02-14",
      releaseYear: "2024",
    });
    const tYearOnly = makeTrack("3", { releaseYear: "2019" });
    const tUnknown = makeTrack("4");

    expect(getTrackReleaseTimestamp(tDate)).toBe(Date.UTC(2024, 5, 8));
    expect(getTrackReleaseTimestamp(tEarlier)).toBe(Date.UTC(2024, 1, 14));
    expect(getTrackReleaseTimestamp(tYearOnly)).toBe(Date.UTC(2019, 0, 1));
    expect(getTrackReleaseTimestamp(tUnknown)).toBeNull();
    expect(getTrackReleaseTimestamp(tDate)!).toBeGreaterThan(
      getTrackReleaseTimestamp(tEarlier)!,
    );

    expect(
      extractAvailableYears([tYearOnly, tDate, tUnknown, tEarlier]),
    ).toEqual(["2024", "2019"]);
  });

  it("detects collaborations across title, artistName, and albumTitle", () => {
    expect(
      isCollaborationTrack(
        makeTrack("s1", { title: "Lạc Trôi", artistName: "Sơn Tùng M-TP" }),
        "Sơn Tùng M-TP",
      ),
    ).toBe(false);
    expect(
      isCollaborationTrack(
        makeTrack("c1", { title: "Hãy Trao Cho Anh (feat. Snoop Dogg)" }),
        "Sơn Tùng M-TP",
      ),
    ).toBe(true);
    expect(
      isCollaborationTrack(
        makeTrack("c2", {
          title: "Track X",
          artistName: "Sơn Tùng M-TP, Onionn",
        }),
        "Sơn Tùng M-TP",
      ),
    ).toBe(true);
    expect(
      isCollaborationTrack(
        makeTrack("c3", {
          title: "Collab Song",
          albumTitle: "Sơn Tùng M-TP & Kay Trần",
        }),
        "Sơn Tùng M-TP",
      ),
    ).toBe(true);
  });

  it("counts active artist filters excluding category and query", () => {
    expect(countActiveArtistFilters(DEFAULT_ARTIST_TRACK_FILTER_STATE)).toBe(0);
    expect(
      countActiveArtistFilters({
        ...DEFAULT_ARTIST_TRACK_FILTER_STATE,
        category: "solo",
        query: "chay ngay di",
      }),
    ).toBe(0);
    expect(
      countActiveArtistFilters({
        ...DEFAULT_ARTIST_TRACK_FILTER_STATE,
        sortBy: "views_desc",
        year: "2024",
        durationBucket: "medium",
        likedOnly: true,
      }),
    ).toBe(4);
  });

  it("sorts by views, release date/year, duration, and title while keeping missing values at bottom and preserving tie order", () => {
    const t1 = makeTrack("t1", {
      title: "Chạy Ngay Đi",
      playCount: 150_000_000,
      releaseDate: "2018-05-12",
      releaseYear: "2018",
      durationSec: 248,
    });
    const t2 = makeTrack("t2", {
      title: "Chúng Ta Của Tương Lai",
      playCountText: "80 Tr lượt phát",
      releaseDate: "2024-03-08",
      releaseYear: "2024",
      durationSec: 277,
    });
    const t3 = makeTrack("t3", {
      title: "Đừng Làm Trái Tim Anh Đau",
      playCount: 150_000_000, // tie with t1 -> t1 stays ahead of t3
      releaseDate: "2024-06-08",
      releaseYear: "2024",
      durationSec: 170,
    });
    const t4 = makeTrack("t4", {
      title: "Âm Thầm Bên Em",
      playCount: null,
      playCountText: null,
      releaseDate: null,
      releaseYear: null,
      durationSec: 0,
    });
    const t5 = makeTrack("t5", {
      title: "Nơi Này Có Anh",
      playCount: 320_000_000,
      releaseYear: "2017",
      durationSec: 320,
    });

    const list = [t1, t2, t3, t4, t5];

    const run = (patch: Partial<ArtistTrackFilterState>, liked?: Set<string>) =>
      filterAndSortArtistTracks(
        list,
        "Sơn Tùng M-TP",
        { ...DEFAULT_ARTIST_TRACK_FILTER_STATE, ...patch },
        liked,
      ).map((t) => t.id);

    // Popular preserves input order
    expect(run({ sortBy: "popular" })).toEqual(["t1", "t2", "t3", "t4", "t5"]);

    // Views desc/asc: missing (t4) always last; tie t1 vs t3 preserves original order
    expect(run({ sortBy: "views_desc" })).toEqual(["t5", "t1", "t3", "t2", "t4"]);
    expect(run({ sortBy: "views_asc" })).toEqual(["t2", "t1", "t3", "t5", "t4"]);

    // Release desc/asc: exact ISO date breaks same-year ties; missing (t4) always last
    expect(run({ sortBy: "release_desc" })).toEqual(["t3", "t2", "t1", "t5", "t4"]);
    expect(run({ sortBy: "release_asc" })).toEqual(["t5", "t1", "t2", "t3", "t4"]);

    // Duration desc/asc: missing/zero (t4) always last
    expect(run({ sortBy: "duration_desc" })).toEqual(["t5", "t2", "t1", "t3", "t4"]);
    expect(run({ sortBy: "duration_asc" })).toEqual(["t3", "t1", "t2", "t5", "t4"]);

    // Title A-Z (Vietnamese collation)
    expect(run({ sortBy: "title_asc" })).toEqual(["t4", "t1", "t2", "t3", "t5"]);

    // Filters: year, unknown year, duration buckets, likedOnly, accent-insensitive search
    expect(run({ year: "2024" })).toEqual(["t2", "t3"]);
    expect(run({ year: "unknown" })).toEqual(["t4"]);
    expect(run({ durationBucket: "short" })).toEqual(["t3"]);
    expect(run({ durationBucket: "medium" })).toEqual(["t1", "t2"]);
    expect(run({ durationBucket: "long" })).toEqual(["t5"]);
    expect(run({ likedOnly: true }, new Set(["t2", "t5"]))).toEqual(["t2", "t5"]);
    expect(run({ query: "dung lam trai tim" })).toEqual(["t3"]);
    expect(run({ query: "am tham" })).toEqual(["t4"]);
  });

  it("preserves playCount, playCountText, releaseYear, and releaseDate in ytmItemToPlayerTrack", () => {
    const mapped = ytmItemToPlayerTrack({
      videoId: "abc123XYZ00",
      title: "Hit Song",
      artistName: "Artist",
      albumTitle: "Album",
      durationSec: 215,
      coverUrl: "https://example.com/art.jpg",
      releaseYear: "2024",
      releaseDate: "2024-06-08",
      playCount: 12_500_000,
      playCountText: "12,5 Tr lượt phát",
    });

    expect(mapped.releaseYear).toBe("2024");
    expect(mapped.releaseDate).toBe("2024-06-08");
    expect(mapped.playCount).toBe(12_500_000);
    expect(mapped.playCountText).toBe("12,5 Tr lượt phát");
  });
});
