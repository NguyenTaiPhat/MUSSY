import { normalizeArtistSearchText } from "@/lib/catalog/artist-track-filters";
import type { PlayerTrack } from "@/types/player";

export const TASTE_MIN_FAVORITE_TRACKS = 3;
export const TASTE_MAX_FAVORITE_TRACKS = 5;

export interface UserTasteProfile {
  completed: boolean;
  favoriteArtistIds: string[];
  favoriteArtistNames: string[];
  favoriteGenreSlugs: string[];
  favoriteTrackIds: string[];
  favoriteTracks: PlayerTrack[];
  updatedAtMs: number;
}

export const DEFAULT_USER_TASTE_PROFILE: UserTasteProfile = {
  completed: false,
  favoriteArtistIds: [],
  favoriteArtistNames: [],
  favoriteGenreSlugs: [],
  favoriteTrackIds: [],
  favoriteTracks: [],
  updatedAtMs: 0,
};

export interface TasteGenreOption {
  slug: string;
  nameVi: string;
  nameEn: string;
  taglineVi: string;
  taglineEn: string;
  searchQueryVi: string;
  searchQueryEn: string;
  gradient: string;
  accentColor: string;
}

export const TASTE_GENRES: TasteGenreOption[] = [
  {
    slug: "vpop",
    nameVi: "V-Pop Thịnh Hành",
    nameEn: "V-Pop Hits",
    taglineVi: "Top hits Việt mới nhất",
    taglineEn: "Latest Vietnamese hits",
    searchQueryVi: "nhạc trẻ vpop thịnh hành việt nam",
    searchQueryEn: "vietnamese pop hits trending",
    gradient: "from-[#ff6b3d] via-[#e11d48] to-[#7f1d1d]",
    accentColor: "#FF6B3D",
  },
  {
    slug: "rap_hiphop",
    nameVi: "Rap / Hip-Hop",
    nameEn: "Rap / Hip-Hop",
    taglineVi: "Flow chất & beat cuốn",
    taglineEn: "Heavy beats & flows",
    searchQueryVi: "nhạc rap việt hip hop thịnh hành",
    searchQueryEn: "hip hop rap trending hits",
    gradient: "from-[#a855f7] via-[#7e22ce] to-[#3b0764]",
    accentColor: "#A855F7",
  },
  {
    slug: "rnb_soul",
    nameVi: "R&B & Soul",
    nameEn: "R&B & Soul",
    taglineVi: "Mượt mà, cuốn hút",
    taglineEn: "Smooth & late-night grooves",
    searchQueryVi: "nhạc r&b việt nam hiện đại",
    searchQueryEn: "modern r&b soul hits",
    gradient: "from-[#f97316] via-[#ea580c] to-[#7c2d12]",
    accentColor: "#F97316",
  },
  {
    slug: "global_pop",
    nameVi: "Pop Quốc Tế",
    nameEn: "Global Pop",
    taglineVi: "US-UK Billboard hot",
    taglineEn: "Global chart toppers",
    searchQueryVi: "pop hits global trending us uk",
    searchQueryEn: "pop hits global trending",
    gradient: "from-[#38bdf8] via-[#2563eb] to-[#1e3a8a]",
    accentColor: "#38BDF8",
  },
  {
    slug: "ambient",
    nameVi: "Nhạc Thư Giãn",
    nameEn: "Ambient Chill",
    taglineVi: "Không gian tĩnh lặng",
    taglineEn: "Atmospheric calm",
    searchQueryVi: "nhạc chill thư giãn nhẹ nhàng",
    searchQueryEn: "ambient chill music",
    gradient: "from-[#ff6b3d] via-[#e64a19] to-[#87260b]",
    accentColor: "#FF6B3D",
  },
  {
    slug: "lofi",
    nameVi: "Lo-Fi Chill",
    nameEn: "Lo-Fi Chill",
    taglineVi: "Thư giãn nhẹ nhàng",
    taglineEn: "Chill study beats",
    searchQueryVi: "nhạc lofi chill việt nam",
    searchQueryEn: "lofi chill beats",
    gradient: "from-[#f59e0b] via-[#d97706] to-[#78350f]",
    accentColor: "#F59E0B",
  },
  {
    slug: "synthwave",
    nameVi: "Indie & V-Pop",
    nameEn: "Indie & Synth",
    taglineVi: "Giai điệu trẻ trung",
    taglineEn: "Dreamy indie & retro synth",
    searchQueryVi: "nhạc indie việt nam hay nhất",
    searchQueryEn: "indie synthwave music",
    gradient: "from-[#ec4899] via-[#9333ea] to-[#4c1d95]",
    accentColor: "#EC4899",
  },
  {
    slug: "electronic",
    nameVi: "EDM & Remix",
    nameEn: "EDM & Electronic",
    taglineVi: "Nhịp điệu sôi động",
    taglineEn: "High energy dance",
    searchQueryVi: "nhạc edm remix việt nam",
    searchQueryEn: "electronic dance music",
    gradient: "from-[#3b82f6] via-[#2563eb] to-[#1e1b4b]",
    accentColor: "#3B82F6",
  },
  {
    slug: "instrumental",
    nameVi: "Nhạc Không Lời",
    nameEn: "Instrumental",
    taglineVi: "Piano & hòa tấu",
    taglineEn: "Pure melody & piano",
    searchQueryVi: "nhạc không lời piano thư giãn",
    searchQueryEn: "instrumental piano music",
    gradient: "from-[#10b981] via-[#0d9488] to-[#115e59]",
    accentColor: "#10B981",
  },
  {
    slug: "focus",
    nameVi: "Tập Trung",
    nameEn: "Deep Focus",
    taglineVi: "Học bài & làm việc",
    taglineEn: "Flow state study",
    searchQueryVi: "nhạc tập trung học bài lofi",
    searchQueryEn: "deep focus study music",
    gradient: "from-[#06b6d4] via-[#0284c7] to-[#0c4a6e]",
    accentColor: "#06B6D4",
  },
  {
    slug: "downtempo",
    nameVi: "Ballad Tâm Trạng",
    nameEn: "Ballad & Mood",
    taglineVi: "Chậm rãi sâu lắng",
    taglineEn: "Emotional slow groove",
    searchQueryVi: "nhạc ballad buồn việt nam",
    searchQueryEn: "emotional ballad downtempo",
    gradient: "from-[#f43f5e] via-[#e11d48] to-[#881337]",
    accentColor: "#F43F5E",
  },
  {
    slug: "acoustic",
    nameVi: "Acoustic Việt",
    nameEn: "Acoustic",
    taglineVi: "Mộc mạc tự nhiên",
    taglineEn: "Unplugged & warm",
    searchQueryVi: "nhạc acoustic guitar việt nam",
    searchQueryEn: "acoustic unplugged music",
    gradient: "from-[#22c55e] via-[#15803d] to-[#14532d]",
    accentColor: "#22C55E",
  },
];

const GENRE_KEYWORD_MAP: Record<string, string[]> = {
  vpop: [
    "son tung",
    "soobin",
    "hieuthuhai",
    "wren",
    "phuong ly",
    "grey d",
    "v-pop",
    "viet",
    "hoa minzy",
    "truc nhan",
  ],
  rap_hiphop: [
    "hieuthuhai",
    "mck",
    "tlinh",
    "wxrdie",
    "den",
    "low g",
    "kendrick",
    "rap",
    "hip-hop",
    "hip hop",
    "osad",
    "dangrangto",
  ],
  rnb_soul: [
    "soobin",
    "the weeknd",
    "bruno mars",
    "mck",
    "tlinh",
    "wren",
    "r&b",
    "soul",
    "chill",
  ],
  global_pop: [
    "billie eilish",
    "taylor swift",
    "sabrina",
    "bruno mars",
    "lady gaga",
    "the weeknd",
    "pop",
    "espresso",
    "blinding",
  ],
  synthwave: [
    "vu.",
    "vu ",
    "indie",
    "wren",
    "grey d",
    "la lung",
    "v-pop",
    "ngot",
    "ca hoi hoang",
  ],
  downtempo: [
    "ballad",
    "buon",
    "vu.",
    "soobin",
    "gia nhu",
    "nhe buong",
    "tam trang",
    "quoc thien",
    "bolero",
  ],
  lofi: ["lofi", "lo-fi", "chill", "thu gian", "nhe", "acoustic", "mua"],
  electronic: [
    "edm",
    "remix",
    "house",
    "vinahouse",
    "electro",
    "dance",
    "wren",
    "club",
  ],
  acoustic: ["acoustic", "guitar", "vu.", "moc", "cover", "live", "unplugged"],
  ambient: ["ambient", "thu gian", "chill", "piano", "sleep", "ngu", "tinh lang"],
  instrumental: [
    "piano",
    "instrumental",
    "khong loi",
    "hoa tau",
    "violin",
    "orchestra",
  ],
  focus: ["focus", "tap trung", "study", "lofi", "hoc bai", "piano", "work"],
};

export function hasTastePreferences(
  profile: UserTasteProfile | null | undefined,
): boolean {
  if (!profile) return false;
  return (
    profile.favoriteArtistIds.length > 0 ||
    profile.favoriteArtistNames.length > 0 ||
    profile.favoriteGenreSlugs.length > 0 ||
    profile.favoriteTracks.length > 0
  );
}

export function getTrackDedupeKey(track: PlayerTrack): string {
  const vid = track.externalVideoId?.trim();
  if (vid) return `vid:${vid}`;
  return `id:${track.id}`;
}

export function sanitizeTasteProfile(
  raw: unknown,
  sanitizeTrackListFn: (input: unknown, maxLen?: number) => PlayerTrack[],
): UserTasteProfile {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_USER_TASTE_PROFILE };
  const obj = raw as Record<string, unknown>;
  const cleanStrings = (val: unknown, max = 32): string[] =>
    Array.isArray(val)
      ? Array.from(
          new Set(
            val
              .filter(
                (item): item is string =>
                  typeof item === "string" && item.trim().length > 0,
              )
              .map((item) => item.trim()),
          ),
        ).slice(0, max)
      : [];

  const favoriteTracks = sanitizeTrackListFn(
    obj.favoriteTracks,
    TASTE_MAX_FAVORITE_TRACKS,
  );
  const favoriteTrackIds = cleanStrings(
    obj.favoriteTrackIds,
    TASTE_MAX_FAVORITE_TRACKS,
  );

  return {
    completed: Boolean(obj.completed),
    favoriteArtistIds: cleanStrings(obj.favoriteArtistIds, 32),
    favoriteArtistNames: cleanStrings(obj.favoriteArtistNames, 32),
    favoriteGenreSlugs: cleanStrings(obj.favoriteGenreSlugs, 20),
    favoriteTrackIds:
      favoriteTrackIds.length > 0
        ? favoriteTrackIds
        : favoriteTracks.map((t) => t.id),
    favoriteTracks,
    updatedAtMs:
      typeof obj.updatedAtMs === "number" && Number.isFinite(obj.updatedAtMs)
        ? Math.max(0, Math.floor(obj.updatedAtMs))
        : 0,
  };
}

export function findTasteGenreSearchQuery(
  slug: string,
  language: "vi" | "en" = "vi",
): string | null {
  const target = slug.trim().toLowerCase();
  const match = TASTE_GENRES.find((g) => g.slug === target);
  if (!match) return null;
  return language === "en" ? match.searchQueryEn : match.searchQueryVi;
}

export interface BuildQuickPicksOptions {
  likedTracks?: PlayerTrack[];
  recentlyPlayed?: PlayerTrack[];
  limit?: number;
}

/**
 * Deterministic 1:1 port of Android's `TasteQuickPicksRanker.buildQuickPicks`.
 * Never picks randomly: strictly ranks and sequences tracks by the user's explicit
 * taste profile (chosen tracks, artists, genres), or smoothly derives an implicit
 * seed from their liked & recently played history when no taste profile exists yet.
 */
export function buildPersonalizedQuickPicks(
  profileInput: UserTasteProfile | null | undefined,
  candidateTracks: PlayerTrack[],
  options: BuildQuickPicksOptions = {},
): PlayerTrack[] {
  const limit = options.limit ?? 8;
  if (limit <= 0) return [];

  const profile = profileInput ?? DEFAULT_USER_TASTE_PROFILE;
  const likedTracks = options.likedTracks ?? [];
  const recentlyPlayed = options.recentlyPlayed ?? [];

  const explicitTaste = hasTastePreferences(profile);

  // When user hasn't picked their taste profile yet, derive an implicit seed
  // from their liked songs & listening history rather than picking randomly.
  let effectiveProfile: UserTasteProfile = profile;
  if (!explicitTaste) {
    const seedMap = new Map<string, PlayerTrack>();
    for (const track of [...likedTracks.slice(0, 4), ...recentlyPlayed.slice(0, 4)]) {
      const key = getTrackDedupeKey(track);
      if (!seedMap.has(key)) seedMap.set(key, track);
    }
    const seedHistory = Array.from(seedMap.values());
    if (seedHistory.length > 0) {
      const seedArtists = Array.from(
        new Set(seedHistory.map((t) => t.artistName.trim()).filter(Boolean)),
      ).slice(0, 6);
      effectiveProfile = {
        completed: false,
        favoriteArtistIds: [],
        favoriteArtistNames: seedArtists,
        favoriteGenreSlugs: [],
        favoriteTrackIds: seedHistory.slice(0, 5).map((t) => t.id),
        favoriteTracks: seedHistory.slice(0, 5),
        updatedAtMs: 0,
      };
    }
  }

  // Deduplicate keeping favoriteTracks first so their metadata & coverUrls stay intact
  const deduped = new Map<string, PlayerTrack>();
  const addIfAbsent = (track: PlayerTrack) => {
    const key = getTrackDedupeKey(track);
    if (!deduped.has(key)) {
      deduped.set(key, track);
    }
  };

  for (const t of effectiveProfile.favoriteTracks) addIfAbsent(t);
  for (const t of candidateTracks) addIfAbsent(t);
  for (const t of likedTracks.slice(0, 12)) addIfAbsent(t);
  for (const t of recentlyPlayed.slice(0, 12)) addIfAbsent(t);

  const all = Array.from(deduped.values());
  if (all.length === 0) return [];
  if (!hasTastePreferences(effectiveProfile)) {
    return all.slice(0, limit);
  }

  const favTrackOrder = new Map<string, number>();
  effectiveProfile.favoriteTracks.forEach((t, idx) => {
    favTrackOrder.set(t.id, idx);
    const key = getTrackDedupeKey(t);
    if (!favTrackOrder.has(key)) favTrackOrder.set(key, idx);
  });
  effectiveProfile.favoriteTrackIds.forEach((id, idx) => {
    if (!favTrackOrder.has(id)) favTrackOrder.set(id, idx);
  });

  const likedKeys = new Set(likedTracks.map(getTrackDedupeKey));
  const recentKeys = new Set(recentlyPlayed.map(getTrackDedupeKey));

  const favArtistIds = new Set(
    effectiveProfile.favoriteArtistIds.map((id) => id.trim()).filter(Boolean),
  );
  const favArtistNorms = Array.from(
    new Set(
      effectiveProfile.favoriteArtistNames
        .map((n) => normalizeArtistSearchText(n))
        .filter((n) => n.length >= 2),
    ),
  );
  const seedArtistNorms = Array.from(
    new Set(
      effectiveProfile.favoriteTracks
        .map((t) => normalizeArtistSearchText(t.artistName))
        .filter((n) => n.length >= 2),
    ),
  );
  const activeGenreKeywords = Array.from(
    new Set(
      effectiveProfile.favoriteGenreSlugs.flatMap(
        (slug) => GENRE_KEYWORD_MAP[slug.trim().toLowerCase()] ?? [],
      ),
    ),
  );

  interface ScoredTrack {
    track: PlayerTrack;
    score: number;
    isFavoritePick: boolean;
    originalIndex: number;
    normArtist: string;
  }

  const scored: ScoredTrack[] = all.map((track, idx) => {
    const key = getTrackDedupeKey(track);
    const pickIdx = favTrackOrder.get(track.id) ?? favTrackOrder.get(key);
    const normArtist = normalizeArtistSearchText(track.artistName);
    const normSearchBlob = normalizeArtistSearchText(
      `${track.title} ${track.artistName} ${track.albumTitle ?? ""} ${track.mood ?? ""}`,
    );

    let score = 0;
    if (pickIdx !== undefined) {
      score += 125 - pickIdx * 4;
    }

    const matchesFavArtist =
      Boolean(track.artistId && favArtistIds.has(track.artistId)) ||
      (normArtist.length >= 2 &&
        favArtistNorms.some(
          (fav) =>
            normArtist === fav ||
            normArtist.includes(fav) ||
            fav.includes(normArtist),
        ));

    if (matchesFavArtist) {
      score += 82;
    } else if (
      normArtist.length >= 2 &&
      seedArtistNorms.some(
        (seed) => normArtist === seed || normArtist.includes(seed),
      )
    ) {
      score += 42;
    }

    if (
      activeGenreKeywords.length > 0 &&
      activeGenreKeywords.some((kw) => normSearchBlob.includes(kw))
    ) {
      score += 34;
    }

    if (pickIdx === undefined) {
      if (likedKeys.has(key)) score += 14;
      else if (recentKeys.has(key)) score += 8;
    }

    if (track.coverUrl && track.coverUrl.trim().length > 0) score += 4;
    if (track.durationSec > 0) score += 2;

    return {
      track,
      score,
      isFavoritePick: pickIdx !== undefined,
      originalIndex: idx,
      normArtist,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });

  // Diversity-aware greedy arrangement: avoids clustering the exact same artist
  // back-to-back whenever another strongly matched track is available.
  const pool = [...scored];
  const arranged: PlayerTrack[] = [];
  const artistUsage = new Map<string, number>();
  let lastArtist = "";

  while (arranged.length < limit && pool.length > 0) {
    let bestIdx = 0;
    let bestAdjusted = -Infinity;

    for (let i = 0; i < pool.length; i += 1) {
      const cand = pool[i]!;
      let adjusted = cand.score;
      if (cand.normArtist && cand.normArtist === lastArtist) {
        adjusted -= 55;
      }
      const usedCount = artistUsage.get(cand.normArtist) ?? 0;
      if (usedCount >= 2 && !cand.isFavoritePick) {
        adjusted -= usedCount * 28;
      }
      if (
        (arranged.length === 2 || arranged.length === 4) &&
        !cand.isFavoritePick &&
        cand.score >= 70
      ) {
        adjusted += 26;
      }
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }

    const [chosen] = pool.splice(bestIdx, 1);
    if (!chosen) break;
    arranged.push(chosen.track);
    lastArtist = chosen.normArtist;
    if (chosen.normArtist) {
      artistUsage.set(
        chosen.normArtist,
        (artistUsage.get(chosen.normArtist) ?? 0) + 1,
      );
    }
  }

  return arranged;
}

export function rankArtistsForTaste<T>(
  profileInput: UserTasteProfile | null | undefined,
  artists: T[],
  getId: (item: T) => string,
  getName: (item: T) => string,
): T[] {
  const profile = profileInput ?? DEFAULT_USER_TASTE_PROFILE;
  if (!hasTastePreferences(profile) || artists.length <= 1) return artists;

  const favIds = new Set(profile.favoriteArtistIds.filter(Boolean));
  const favNorms = new Set(
    profile.favoriteArtistNames
      .map((n) => normalizeArtistSearchText(n))
      .filter((n) => n.length >= 2),
  );
  const seedNorms = Array.from(
    new Set(
      profile.favoriteTracks
        .map((t) => normalizeArtistSearchText(t.artistName))
        .filter((n) => n.length >= 2),
    ),
  );

  return artists
    .map((item, index) => {
      const id = getId(item);
      const norm = normalizeArtistSearchText(getName(item));
      const rank =
        (id && favIds.has(id)) || (norm && favNorms.has(norm))
          ? 2
          : norm && seedNorms.some((s) => norm === s || s.includes(norm))
            ? 1
            : 0;
      return { item, index, rank };
    })
    .sort((a, b) => (b.rank !== a.rank ? b.rank - a.rank : a.index - b.index))
    .map((entry) => entry.item);
}

export function orderGenresForTaste<T extends { slug: string }>(
  profileInput: UserTasteProfile | null | undefined,
  genres: T[],
): T[] {
  const profile = profileInput ?? DEFAULT_USER_TASTE_PROFILE;
  if (profile.favoriteGenreSlugs.length === 0 || genres.length <= 1) {
    return genres;
  }
  const preferred = new Set(
    profile.favoriteGenreSlugs.map((s) => s.trim().toLowerCase()),
  );
  const matched: T[] = [];
  const rest: T[] = [];
  for (const genre of genres) {
    if (preferred.has(genre.slug.trim().toLowerCase())) {
      matched.push(genre);
    } else {
      rest.push(genre);
    }
  }
  return [...matched, ...rest];
}

/**
 * Fetches live YouTube Music candidates matching the user's chosen favorite artists
 * and genres so Desktop Quick Play stays fresh and strictly tailored to their taste.
 */
export async function fetchDesktopTailoredCandidates(
  profile: UserTasteProfile,
  language: "vi" | "en" = "vi",
  signal?: AbortSignal,
): Promise<PlayerTrack[]> {
  if (!hasTastePreferences(profile)) return [];
  if (typeof fetch !== "function") return [];

  const queries: string[] = [];
  for (const artist of profile.favoriteArtistNames.slice(0, 3)) {
    const clean = artist.trim();
    if (clean) queries.push(clean);
  }
  for (const slug of profile.favoriteGenreSlugs.slice(0, 2)) {
    const q = findTasteGenreSearchQuery(slug, language);
    if (q) queries.push(q);
  }
  if (queries.length === 0 && profile.favoriteTracks.length > 0) {
    for (const track of profile.favoriteTracks.slice(0, 2)) {
      if (track.artistName.trim()) queries.push(track.artistName.trim());
    }
  }

  const uniqueQueries = Array.from(new Set(queries)).slice(0, 4);
  if (uniqueQueries.length === 0) return [];

  const settled = await Promise.allSettled(
    uniqueQueries.map(async (q) => {
      const params = new URLSearchParams({
        q,
        source: "youtube_embed",
        limit: "8",
      });
      const res = await fetch(`/api/external/search?${params.toString()}`, {
        signal,
      });
      if (!res.ok) return [] as PlayerTrack[];
      const json = (await res.json().catch(() => null)) as {
        data?: { tracks?: PlayerTrack[] } | null;
      } | null;
      return Array.isArray(json?.data?.tracks) ? json.data.tracks : [];
    }),
  );

  if (signal?.aborted) return [];

  const deduped = new Map<string, PlayerTrack>();
  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") continue;
    for (const track of outcome.value) {
      const key = getTrackDedupeKey(track);
      if (!deduped.has(key)) deduped.set(key, track);
    }
  }

  return Array.from(deduped.values());
}
