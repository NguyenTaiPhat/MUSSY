"use client";

import { Link } from "@/lib/router";
import { useMemo } from "react";
import { Compass } from "lucide-react";
import { GenreCardsGrid } from "@/components/catalog/GenreCardsGrid";
import { TrackCard } from "@/components/catalog/TrackCard";
import { TrackRow } from "@/components/catalog/TrackRow";
import type { GenreItem } from "@/components/catalog/HomeView";
import { StateCard } from "@/components/ui/StateCard";
import { GLOBAL_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { orderGenresForTaste } from "@/lib/catalog/taste-profile";
import { useTranslation } from "@/stores/language-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface ExploreViewProps {
  trendingTracks: PlayerTrack[];
  vietnameseTrendingTracks?: PlayerTrack[];
  seedTracks: PlayerTrack[];
  genres: GenreItem[];
}

export function ExploreView({
  trendingTracks,
  vietnameseTrendingTracks = [],
  seedTracks,
  genres,
}: ExploreViewProps) {
  const { language, t } = useTranslation();
  const tasteProfile = useUserLibraryStore((s) => s.tasteProfile);
  const orderedGenres = useMemo(
    () => orderGenresForTaste(tasteProfile, genres),
    [tasteProfile, genres],
  );

  const activeTrending =
    language === "vi" && vietnameseTrendingTracks.length > 0
      ? vietnameseTrendingTracks.slice(0, 15)
      : trendingTracks;
  const activeFeatured =
    language === "vi"
      ? vietnameseTrendingTracks.length > 15
        ? vietnameseTrendingTracks.slice(15, 30)
        : seedTracks
      : GLOBAL_CURATED_TRACKS;

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          {t.explore}
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          {t.exploreSubtitle}
        </p>
      </header>

      <section aria-label="Browse genres" className="space-y-3">
        <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
          {t.genresAndMoods}
        </h2>
        <GenreCardsGrid
          genres={orderedGenres}
          sampleTracks={[...activeTrending, ...activeFeatured]}
        />
      </section>

      <section aria-label="Trending charts" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
            {t.trendingHits}
          </h2>
          <Link
            href="/search"
            className="mussy-focus-ring rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            {t.searchAll}
          </Link>
        </div>

        {activeTrending.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {activeTrending.map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={activeTrending}
                index={idx}
                className="w-full sm:w-full"
              />
            ))}
          </div>
        ) : (
          <StateCard
            icon={Compass}
            title={t.trendingUnavailable}
            description={t.trendingUnavailableDesc}
          />
        )}
      </section>

      <section aria-label="Featured catalog" className="space-y-3">
        <h2 className="text-[18px] font-medium text-[var(--text-primary)]">
          {t.featuredHits}
        </h2>
        <div className="mussy-frame rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
          {activeFeatured.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              queue={activeFeatured}
              index={idx}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
