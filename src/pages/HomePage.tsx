import { HomeView } from "@/components/catalog/HomeView";
import { TrackCard } from "@/components/catalog/TrackCard";
import { VIETNAMESE_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { SEED_GENRES } from "@/lib/catalog/genres";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function HomePage() {
  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmHomeSections = useYtMusicStore((s) => s.homeSections);
  const ytmHistory = useYtMusicStore((s) => s.history);

  const ytTrending =
    ytmHomeSections[0]?.tracks ??
    (ytmHistory.length > 0 ? ytmHistory : VIETNAMESE_CURATED_TRACKS);

  return (
    <div className="space-y-8">
      {ytmStatus === "authenticated" && ytmHomeSections.length > 0 ? (
        <section className="space-y-6">
          {ytmHomeSections.slice(0, 3).map((section) => (
            <div key={section.title} className="space-y-3">
              <h2 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
                {section.title}
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(164px,1fr))] gap-3">
                {section.tracks.slice(0, 12).map((track, idx) => (
                  <TrackCard
                    key={track.id}
                    track={track}
                    queue={section.tracks}
                    index={idx}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <HomeView
        seedTracks={VIETNAMESE_CURATED_TRACKS}
        trendingTracks={ytTrending.slice(0, 12)}
        vietnameseTrendingTracks={VIETNAMESE_CURATED_TRACKS}
        genres={SEED_GENRES}
        catalogMode="seed"
      />
    </div>
  );
}
