import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { YouTubeMusicLogo } from "@/components/brand/YouTubeMusicLogo";
import { HomeView } from "@/components/catalog/HomeView";
import { TrackCard } from "@/components/catalog/TrackCard";
import { VIETNAMESE_CURATED_TRACKS } from "@/lib/catalog/curated-youtube-catalog";
import { SEED_GENRES } from "@/lib/catalog/genres";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import type { PlayerTrack } from "@/types/player";

function HorizontalTrackShelf({
  title,
  tracks,
}: {
  title: string;
  tracks: PlayerTrack[];
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(360, el.clientWidth * 0.72),
      behavior: "smooth",
    });
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <YouTubeMusicLogo size={16} />
          <h2 className="truncate text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollByAmount(-1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scrollByAmount(1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-4 overflow-x-auto pb-1.5 scroll-smooth"
      >
        {tracks.slice(0, 14).map((track, idx) => (
          <div key={track.id} className="w-[176px] shrink-0 sm:w-[184px]">
            <TrackCard track={track} queue={tracks} index={idx} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomePage() {
  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmHomeSections = useYtMusicStore((s) => s.homeSections);
  const ytmHistory = useYtMusicStore((s) => s.history);

  const ytTrending =
    ytmHomeSections[0]?.tracks ??
    (ytmHistory.length > 0 ? ytmHistory : VIETNAMESE_CURATED_TRACKS);

  return (
    <div className="space-y-10">
      <HomeView
        seedTracks={VIETNAMESE_CURATED_TRACKS}
        trendingTracks={ytTrending.slice(0, 12)}
        vietnameseTrendingTracks={VIETNAMESE_CURATED_TRACKS}
        genres={SEED_GENRES}
        catalogMode="seed"
      />

      {ytmStatus === "authenticated" && ytmHomeSections.length > 0 ? (
        <div className="space-y-8 border-t border-[var(--border-hairline)] pt-8">
          {ytmHomeSections.slice(0, 3).map((section) => (
            <HorizontalTrackShelf
              key={section.title}
              title={section.title}
              tracks={section.tracks}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
