import { useEffect } from "react";
import { Heart, Link2, Play, RefreshCw, Shuffle } from "lucide-react";
import { TrackRow } from "@/components/catalog/TrackRow";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import { Link } from "@/lib/router";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

export function LikedPage() {
  const { language, t } = useTranslation();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);

  const ytmStatus = useYtMusicStore((s) => s.status);
  const ytmSyncing = useYtMusicStore((s) => s.syncing);
  const syncAll = useYtMusicStore((s) => s.syncAll);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const handlePlayAll = (shuffleMode: boolean) => {
    const first = likedTracks[0];
    if (!first) return;
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    playTrack(first, likedTracks, 0);
  };

  return (
    <section className="space-y-6">
      <div className="mussy-frame flex flex-wrap items-end justify-between gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent)] text-[var(--accent-ink)]">
            <Heart size={28} strokeWidth={1.5} fill="currentColor" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {t.collection}
            </p>
            <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
              {t.likedSongs}
            </h1>
            <p className="font-mono-time text-[12px] text-[var(--text-secondary)]">
              {likedTracks.length}{" "}
              {language === "vi"
                ? t.songsFullUnit
                : likedTracks.length === 1
                  ? "track"
                  : "tracks"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ytmStatus === "authenticated" ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void syncAll()}
              disabled={ytmSyncing}
            >
              <RefreshCw
                size={13}
                className={ytmSyncing ? "animate-spin" : ""}
              />
              <span>
                {language === "vi" ? "Đồng bộ YT Music" : "Sync YT Music"}
              </span>
            </Button>
          ) : null}
          {likedTracks.length > 0 ? (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handlePlayAll(false)}
              >
                <Play size={14} strokeWidth={1.5} />
                <span>{t.playAll}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePlayAll(true)}
              >
                <Shuffle size={14} strokeWidth={1.5} />
                <span>{t.shuffle}</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {likedTracks.length === 0 ? (
        <div className="space-y-4">
          <StateCard
            icon={Heart}
            title={t.noLikedTracksYet}
            description={t.noLikedTracksDesc}
          />
          <div className="flex flex-wrap gap-2">
            <Link
              href="/search"
              className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[13px] font-medium text-[var(--cta-primary-ink)] hover:opacity-90"
            >
              {t.searchTracks}
            </Link>
            <Link
              href="/import"
              className="mussy-focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
            >
              <Link2
                size={14}
                strokeWidth={1.5}
                className="text-[var(--accent)]"
              />
              <span>{t.addFromLink}</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="mussy-frame rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
          {likedTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              queue={likedTracks}
              index={idx}
            />
          ))}
        </div>
      )}
    </section>
  );
}
