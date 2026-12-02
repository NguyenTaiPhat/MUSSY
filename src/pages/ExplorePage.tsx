import { ExploreView } from "@/components/catalog/ExploreView";
import { VIETNAMESE_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { SEED_GENRES } from "@/lib/catalog/genres";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function ExplorePage() {
  const ytmHomeSections = useYtMusicStore((s) => s.homeSections);
  const trending = ytmHomeSections[0]?.tracks ?? VIETNAMESE_CURATED_TRACKS.slice(0, 12);

  return (
    <ExploreView
      trendingTracks={trending}
      vietnameseTrendingTracks={VIETNAMESE_CURATED_TRACKS}
      seedTracks={VIETNAMESE_CURATED_TRACKS}
      genres={SEED_GENRES}
    />
  );
}
