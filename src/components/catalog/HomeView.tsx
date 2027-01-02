"use client";

import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import {
  Disc3,
  Link2,
  Pause,
  Play,
  Search,
  Shuffle,
  Sparkles,
  User,
} from "lucide-react";
import { GenreCardsGrid } from "@/components/catalog/GenreCardsGrid";
import { TrackCard } from "@/components/catalog/TrackCard";
import { TrackRow } from "@/components/catalog/TrackRow";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { Button } from "@/components/ui/Button";
import {
  GLOBAL_CURATED_TRACKS,
  GLOBAL_FEATURED_ARTISTS,
  VIETNAMESE_CURATED_TRACKS,
  VIETNAMESE_FEATURED_ARTISTS,
  type CuratedArtist,
} from "@/lib/catalog/curated-youtube-catalog";
import {
  buildPersonalizedQuickPicks,
  hasTastePreferences,
  orderGenresForTaste,
  rankArtistsForTaste,
} from "@/lib/catalog/taste-profile";
import {
  upgradeArtworkUrl,
  useResolvedArtwork,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface GenreItem {
  id: string;
  slug: string;
  name: string;
  color_hex: string;
}

export interface HomeViewProps {
  seedTracks: PlayerTrack[];
  trendingTracks: PlayerTrack[];
  vietnameseTrendingTracks?: PlayerTrack[];
  genres: GenreItem[];
  catalogMode: "seed" | "database";
}

function QuickPlayTile({
  track,
  queue,
  index,
}: {
  track: PlayerTrack;
  queue: PlayerTrack[];
  index: number;
}) {
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);

  const artwork = useResolvedArtwork(track.coverUrl, {
    mode: "thumb",
    size: 160,
  });

  const isActive = currentTrackId === track.id;
  const isPlaying =
    isActive &&
    (status === "playing" ||
      status === "loading" ||
      status === "buffering" ||
      status === "retrying");

  const handleClick = () => {
    if (isActive) {
      togglePlayPause();
      return;
    }
    playTrack(track, queue, index);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onContextMenu={(e) => openTrackContextMenu(e, { track, queue, index })}
      style={{ "--stagger-i": index } as CSSProperties}
      className={cn(
        "animate-stagger-item group mussy-focus-ring flex h-14 w-full items-center gap-3 overflow-hidden rounded-[8px] border text-left transition-[background-color,border-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] active:scale-[0.985]",
        isActive
          ? "border-[var(--accent)]/50 bg-[var(--bg-raised)]"
          : "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)]",
      )}
    >
      <div className="h-14 w-14 shrink-0 overflow-hidden bg-[var(--bg-canvas)]">
        {artwork.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artwork.src}
            alt=""
            referrerPolicy="no-referrer"
            onLoad={artwork.onLoad}
            onError={artwork.onError}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Disc3 size={20} strokeWidth={1.5} className="text-[var(--text-muted)]" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 pr-1">
        <p
          className={cn(
            "truncate text-[13px] font-medium",
            isActive ? "text-[var(--accent)]" : "text-[var(--text-primary)]",
          )}
        >
          {track.title}
        </p>
        <p className="truncate text-[11px] text-[var(--text-muted)]">
          {track.artistName}
        </p>
      </div>

      <span
        aria-hidden="true"
        className={cn(
          "mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] transition-opacity duration-150 ease-[var(--ease-mussy)]",
          isActive
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
        )}
      >
        {isPlaying ? (
          <Pause size={14} strokeWidth={1.5} />
        ) : (
          <Play size={14} strokeWidth={1.5} />
        )}
      </span>
    </button>
  );
}

function ArtistAvatar({
  name,
  initialUrl,
}: {
  name: string;
  initialUrl: string;
}) {
  const safeInitial = upgradeArtworkUrl(initialUrl, { mode: "avatar" });
  const [override, setOverride] = useState<{
    forUrl: string | null;
    src: string | null;
  } | null>(null);
  const [retriedFor, setRetriedFor] = useState<string | null>(null);

  const src =
    override && override.forUrl === safeInitial ? override.src : safeInitial;

  const handleError = async () => {
    if (retriedFor !== safeInitial) {
      setRetriedFor(safeInitial);
      try {
        const res = await fetch(
          `/api/artists/search?q=${encodeURIComponent(name)}`,
        );
        if (res.ok) {
          const json = (await res.json()) as {
            data?: { artist?: { avatarUrl?: string | null } | null } | null;
          };
          const fresh = upgradeArtworkUrl(
            json?.data?.artist?.avatarUrl ?? null,
            { mode: "avatar" },
          );
          if (fresh && fresh !== src) {
            setOverride({ forUrl: safeInitial, src: fresh });
            return;
          }
        }
      } catch {
        // Fall through to fallback icon
      }
    }
    setOverride({ forUrl: safeInitial, src: null });
  };

  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <User size={32} className="text-[var(--text-muted)]" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => {
        void handleError();
      }}
      className="h-full w-full object-cover"
    />
  );
}

export function HomeView({
  seedTracks,
  trendingTracks,
  vietnameseTrendingTracks = [],
  genres,
}: HomeViewProps) {
  const router = useRouter();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const { language, t } = useTranslation();
  const isVi = language !== "en";

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const tasteProfile = useUserLibraryStore((s) => s.tasteProfile);
  const tailoredQuickPickTracks = useUserLibraryStore(
    (s) => s.tailoredQuickPickTracks,
  );
  const setTasteModalOpen = useUserLibraryStore((s) => s.setTasteModalOpen);

  const [quickSearch, setQuickSearch] = useState("");
  const [filterChip, setFilterChip] = useState<"all" | "trending" | "artists">(
    "all",
  );

  const hasPersonalTaste = hasTastePreferences(tasteProfile);

  const activeTrendingTracks = useMemo(
    () =>
      language === "vi" && vietnameseTrendingTracks.length > 0
        ? vietnameseTrendingTracks.slice(0, 12)
        : trendingTracks,
    [language, vietnameseTrendingTracks, trendingTracks],
  );
  const curatedTracks = useMemo(
    () =>
      language === "vi"
        ? vietnameseTrendingTracks.length > 12
          ? vietnameseTrendingTracks.slice(12, 32)
          : vietnameseTrendingTracks.length > 0
            ? vietnameseTrendingTracks
            : VIETNAMESE_CURATED_TRACKS
        : GLOBAL_CURATED_TRACKS,
    [language, vietnameseTrendingTracks],
  );
  const activeTracks =
    process.env.NODE_ENV === "test" && seedTracks.length > 0
      ? seedTracks
      : curatedTracks;

  const featuredArtists = useMemo(() => {
    const base =
      language === "vi" ? VIETNAMESE_FEATURED_ARTISTS : GLOBAL_FEATURED_ARTISTS;
    if (!hasPersonalTaste) return base;

    const allKnown = [
      ...VIETNAMESE_FEATURED_ARTISTS,
      ...GLOBAL_FEATURED_ARTISTS,
    ];
    const knownByName = new Map(
      allKnown.map((a) => [a.name.toLowerCase(), a]),
    );
    const knownById = new Map(
      allKnown.filter((a) => a.browseId).map((a) => [a.browseId!, a]),
    );

    const customChosen: CuratedArtist[] = [];
    const seenNames = new Set(base.map((a) => a.name.toLowerCase()));
    const total = Math.max(
      tasteProfile.favoriteArtistIds.length,
      tasteProfile.favoriteArtistNames.length,
    );
    for (let i = 0; i < total; i += 1) {
      const id = tasteProfile.favoriteArtistIds[i] ?? "";
      const name = tasteProfile.favoriteArtistNames[i] ?? id;
      if (!name) continue;
      const lower = name.toLowerCase();
      if (seenNames.has(lower)) continue;
      seenNames.add(lower);
      const known = knownById.get(id) ?? knownByName.get(lower);
      customChosen.push(
        known ?? {
          name,
          browseId: id || name,
          avatarUrl: "",
          subtitle: isVi ? "Nghệ sĩ bạn chọn" : "Your pick",
        },
      );
    }

    return rankArtistsForTaste(
      tasteProfile,
      [...customChosen, ...base],
      (a) => a.browseId || a.name,
      (a) => a.name,
    );
  }, [language, hasPersonalTaste, tasteProfile, isVi]);

  const orderedGenres = useMemo(
    () => orderGenresForTaste(tasteProfile, genres),
    [tasteProfile, genres],
  );

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const quickPicksPool = useMemo(
    () =>
      buildPersonalizedQuickPicks(
        tasteProfile,
        [
          ...tailoredQuickPickTracks,
          ...importedTracks,
          ...activeTrendingTracks,
          ...curatedTracks,
        ],
        {
          likedTracks,
          recentlyPlayed,
          limit: 6,
        },
      ),
    [
      tasteProfile,
      tailoredQuickPickTracks,
      importedTracks,
      activeTrendingTracks,
      curatedTracks,
      likedTracks,
      recentlyPlayed,
    ],
  );

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickSearch.trim();
    if (!trimmed) {
      router.push("/search");
      return;
    }
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handlePlayCollection = (tracks: PlayerTrack[], shuffleMode: boolean) => {
    const first = tracks[0];
    if (!first) return;
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    playTrack(first, tracks, 0);
  };

  const filterChips: Array<{ id: "all" | "trending" | "artists"; label: string }> = [
    { id: "all", label: t.filterAll },
    { id: "trending", label: t.filterTrending },
    { id: "artists", label: t.filterArtists },
  ];

  return (
    <div className="space-y-8">
      {/* Top Bar Greeting + Mobile Quick Search / Add Link */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            {t.listenNow}
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {language === "vi" ? t.homeSubtitleVi : t.homeSubtitleEn}
          </p>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <form onSubmit={handleQuickSearch} className="relative min-w-0 flex-1">
            <Search
              size={14}
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              aria-label="Quick search music"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="mussy-focus-ring h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pr-3 pl-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </form>

          <Link
            href="/import"
            className="mussy-focus-ring inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--accent)] px-3 text-[13px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90"
          >
            <Link2 size={14} strokeWidth={1.5} />
            <span>{t.addLink}</span>
          </Link>
        </div>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {filterChips.map((chip) => {
          const active = filterChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilterChip(chip.id)}
              className={cn(
                "mussy-focus-ring rounded-full border px-3.5 py-1 text-[13px] font-medium transition-[color,background-color,border-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-95",
                active
                  ? "border-[var(--cta-primary-bg)] bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Quick-Play Grid */}
      {filterChip === "all" && quickPicksPool.length > 0 ? (
        <section aria-label="Jump back in" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                {isVi ? "Nghe nhanh" : "Quick picks"}
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                {hasPersonalTaste
                  ? isVi
                    ? "Tự sắp xếp theo gu âm nhạc bạn đã chọn"
                    : "Sequenced from your personal taste"
                  : likedTracks.length > 0 || recentlyPlayed.length > 0
                    ? isVi
                      ? "Dựa trên nhạc bạn thích & đã nghe — chọn gu để chuẩn xác hơn"
                      : "Based on your likes & history — pick your taste to refine"
                    : isVi
                      ? "Chọn nghệ sĩ & 3–5 bài tủ để gợi ý đúng sở thích của bạn"
                      : "Pick your favorite artists & 3–5 songs to personalize"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setTasteModalOpen(true)}
              className="mussy-focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-3 text-[12.5px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/18"
            >
              <Sparkles size={13} strokeWidth={2} />
              <span>
                {hasPersonalTaste
                  ? isVi
                    ? "Chọn lại gu"
                    : "Edit taste"
                  : isVi
                    ? "Chọn gu nhạc"
                    : "Pick your taste"}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {quickPicksPool.map((track, idx) => (
              <QuickPlayTile
                key={track.id}
                track={track}
                queue={quickPicksPool}
                index={idx}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Featured Artists (Vietnamese or Global based on language) */}
      {(filterChip === "all" || filterChip === "artists") && (
        <section aria-label="Featured artists" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
              {language === "vi" ? t.vietnameseArtists : t.globalArtists}
            </h2>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(144px,1fr))] gap-3">
            {featuredArtists.map((artist, idx) => (
              <Link
                key={artist.name}
                href={`/artist/${encodeURIComponent(artist.browseId || artist.name)}`}
                style={{ "--stagger-i": idx } as CSSProperties}
                className="animate-stagger-item group mussy-focus-ring flex flex-col items-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3.5 text-center transition-[background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)] active:scale-[0.98]"
              >
                <div className="relative mb-3 h-24 w-24 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-sm transition-transform duration-200 group-hover:scale-105">
                  <ArtistAvatar name={artist.name} initialUrl={artist.avatarUrl} />
                </div>
                <p className="w-full truncate text-[14px] font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent)]">
                  {artist.name}
                </p>
                <p className="w-full truncate text-[11px] text-[var(--text-muted)] mt-0.5">
                  {artist.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently Played */}
      {filterChip === "all" && recentlyPlayed.length > 0 ? (
        <section aria-label="Recently played" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
              {t.recentlyPlayed}
            </h2>
            <Link
              href="/library?tab=recent"
              className="mussy-focus-ring rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {t.showAll}
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recentlyPlayed.slice(0, 10).map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={recentlyPlayed}
                index={idx}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Added from Link */}
      {filterChip === "all" && importedTracks.length > 0 ? (
        <section aria-label="Added from links" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
              {t.addedByYou}
            </h2>
            <Link
              href="/library?tab=imported"
              className="mussy-focus-ring rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {t.manageLinks}
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {importedTracks.slice(0, 10).map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={importedTracks}
                index={idx}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Trending Tracks */}
      {(filterChip === "all" || filterChip === "trending") &&
      activeTrendingTracks.length > 0 ? (
        <section aria-label="Trending tracks" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                {t.trendingTracks}
              </h2>
            </div>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {activeTrendingTracks.map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={activeTrendingTracks}
                index={idx}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Trending Curated Hits (Vietnamese or Global based on language) */}
      {(filterChip === "all" || filterChip === "trending") && (
        <section aria-label="Curated hits" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
                {language === "vi" ? t.vietnameseHits : t.globalHits}
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                {language === "vi" ? t.trendingSubtitleVi : t.trendingSubtitleEn}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => handlePlayCollection(activeTracks, false)}
              >
                <Play size={14} strokeWidth={1.5} />
                <span>{t.playAll}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePlayCollection(activeTracks, true)}
              >
                <Shuffle size={14} strokeWidth={1.5} />
                <span>{t.shuffleAll}</span>
              </Button>
            </div>
          </div>

          <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 md:p-3">
            {activeTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                queue={activeTracks}
                index={idx}
              />
            ))}
          </div>
        </section>
      )}

      {/* Browse Genres */}
      {filterChip === "all" && orderedGenres.length > 0 ? (
        <section aria-label="Browse by genre" className="space-y-3">
          <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
            {t.genresAndMoods}
          </h2>
          <GenreCardsGrid
            genres={orderedGenres}
            sampleTracks={[...activeTrendingTracks, ...seedTracks]}
          />
        </section>
      ) : null}
    </div>
  );
}
