"use client";

import type { CSSProperties } from "react";
import {
  Disc3,
  Headphones,
  Heart,
  ListPlus,
  Mic2,
  Pause,
  Play,
  PlusSquare,
} from "lucide-react";
import { Link } from "@/lib/router";
import {
  ArtistCredits,
  TrackTitleWithFeat,
} from "@/components/catalog/ArtistCredits";
import {
  openTrackContextMenu,
  useTrackContextMenuStore,
} from "@/components/player/TrackContextMenu";
import {
  formatPlayCount,
  getTrackPlayCount,
} from "@/lib/catalog/artist-track-filters";
import { buildAlbumHref } from "@/lib/utils/album-route";
import { parseTrackArtistCredits } from "@/lib/utils/artist-credits";
import { useResolvedArtwork } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface TrackRowProps {
  track: PlayerTrack;
  queue: PlayerTrack[];
  index: number;
  showSourceBadge?: boolean;
  showPlayCount?: boolean;
}

export function TrackRow({
  track,
  queue,
  index,
  showPlayCount = false,
}: TrackRowProps) {
  const { language, t } = useTranslation();
  const lang = language === "en" ? "en" : "vi";
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const enqueueNext = usePlayerStore((s) => s.enqueueNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const openRightPanelTab = useUIStore((s) => s.openRightPanelTab);
  const liked = useUserLibraryStore((s) =>
    s.likedTracks.some((item) => item.id === track.id),
  );
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);

  const isActive = currentTrackId === track.id;
  const isContextTarget = useTrackContextMenuStore(
    (s) => s.target?.track.id === track.id && s.target?.index === index,
  );
  const isPlaying =
    isActive &&
    (status === "playing" ||
      status === "loading" ||
      status === "buffering" ||
      status === "retrying");
  const artwork = useResolvedArtwork(track.coverUrl, {
    mode: "thumb",
    size: 160,
  });
  const { albumIsArtistCredits } = parseTrackArtistCredits({
    artistName: track.artistName,
    albumTitle: track.albumTitle,
    trackTitle: track.title,
  });

  const numericPlayCount = showPlayCount ? getTrackPlayCount(track) : null;
  const compactPlayCount = showPlayCount
    ? formatPlayCount(numericPlayCount, track.playCountText, lang)
    : null;
  const fullPlayCountTooltip =
    compactPlayCount && numericPlayCount !== null
      ? `${numericPlayCount.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")} ${lang === "vi" ? "lượt phát" : "plays"}`
      : track.playCountText ?? compactPlayCount ?? undefined;

  const handlePlayClick = () => {
    if (isActive) {
      togglePlayPause();
      return;
    }
    playTrack(track, queue, index);
  };

  return (
    <div
      onClick={handlePlayClick}
      onContextMenu={(e) => openTrackContextMenu(e, { track, queue, index })}
      style={{ "--stagger-i": index } as CSSProperties}
      className={cn(
        "animate-stagger-item group flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-3 py-2 transition-[background-color,border-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)]",
        isContextTarget
          ? "border-[var(--accent)]/50 bg-[var(--bg-raised)]"
          : isActive
            ? "border-[var(--border-hairline)] bg-[var(--bg-raised)]"
            : "border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-raised)]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          onClick={(e) => {
            e.stopPropagation();
            handlePlayClick();
          }}
          className="mussy-focus-ring relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] transition-transform duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] active:scale-95"
        >
          {artwork.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={artwork.src}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={artwork.onLoad}
              onError={artwork.onError}
              className={cn(
                "h-full w-full object-cover transition-opacity duration-150 ease-[var(--ease-mussy)]",
                isActive ? "opacity-35" : "group-hover:opacity-35",
              )}
            />
          ) : (
            <Disc3
              size={16}
              strokeWidth={1.5}
              className="text-[var(--text-muted)]"
            />
          )}
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-opacity duration-150 ease-[var(--ease-mussy)]",
              isActive
                ? "opacity-100 text-[var(--accent)]"
                : "opacity-0 text-[var(--text-primary)] group-hover:opacity-100 group-focus-within:opacity-100",
            )}
          >
            {isPlaying ? (
              <Pause size={16} strokeWidth={1.5} />
            ) : (
              <Play size={16} strokeWidth={1.5} />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-[14px]",
              isActive
                ? "font-medium text-[var(--accent)]"
                : "font-medium text-[var(--text-primary)]",
            )}
          >
            <TrackTitleWithFeat title={track.title} stopPropagation />
          </p>
          <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
            <ArtistCredits
              artistName={track.artistName}
              albumTitle={track.albumTitle}
              trackTitle={track.title}
              stopPropagation
              className="truncate"
              linkClassName="hover:text-[var(--text-primary)]"
            />
            {track.albumTitle && !albumIsArtistCredits ? (
              <>
                <span aria-hidden="true" className="hidden text-[var(--text-muted)] sm:inline">
                  ·
                </span>
                <Link
                  href={buildAlbumHref({
                    id: track.albumId,
                    title: track.albumTitle,
                    artistName: track.artistName,
                    artistId: track.artistId,
                    coverUrl: track.coverUrl,
                    year: track.releaseYear,
                  })}
                  onClick={(e) => e.stopPropagation()}
                  className="mussy-focus-ring hidden truncate rounded-[4px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] hover:underline sm:inline"
                >
                  {track.albumTitle}
                </Link>
              </>
            ) : null}
            {track.releaseYear ? (
              <>
                <span aria-hidden="true" className="text-[var(--text-muted)]">
                  ·
                </span>
                <span className="font-mono-time shrink-0 text-[11.5px] text-[var(--text-muted)]">
                  {track.releaseYear}
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {compactPlayCount ? (
          <span
            data-testid="track-play-count"
            title={fullPlayCountTooltip}
            className="font-mono-time hidden items-center justify-end gap-1 text-right text-[11.5px] text-[var(--text-muted)] tabular-nums sm:inline-flex"
          >
            <Headphones size={12} strokeWidth={1.75} className="shrink-0 opacity-70" />
            <span>{compactPlayCount}</span>
          </span>
        ) : null}

        <span className="font-mono-time w-12 text-right text-[12px] text-[var(--text-muted)]">
          {track.durationSec > 0 ? formatDuration(track.durationSec) : "--:--"}
        </span>

        <button
          type="button"
          title={liked ? t.unlike : t.like}
          aria-label={liked ? `Remove ${track.title} from liked` : `Like ${track.title}`}
          aria-pressed={liked}
          onClick={(e) => {
            e.stopPropagation();
            toggleLike(track);
          }}
          className={cn(
            "mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] transition-[color,background-color,transform] duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] hover:bg-[var(--bg-card)] active:scale-90",
            liked
              ? "text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          <Heart
            size={15}
            strokeWidth={1.5}
            fill={liked ? "currentColor" : "none"}
            className={liked ? "animate-heart-pop" : undefined}
          />
        </button>

        <button
          type="button"
          title={t.playNext}
          aria-label={`Play ${track.title} next`}
          onClick={(e) => {
            e.stopPropagation();
            enqueueNext(track);
          }}
          className="mussy-focus-ring hidden h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)] sm:flex"
        >
          <PlusSquare size={15} strokeWidth={1.5} />
        </button>

        <button
          type="button"
          title={t.addToQueue}
          aria-label={`Add ${track.title} to queue`}
          onClick={(e) => {
            e.stopPropagation();
            addToQueue(track);
          }}
          className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
        >
          <ListPlus size={15} strokeWidth={1.5} />
        </button>

        <button
          type="button"
          title={t.openLyrics}
          aria-label={`Open lyrics for ${track.title}`}
          onClick={(e) => {
            e.stopPropagation();
            if (!isActive) {
              playTrack(track, queue, index);
            }
            openRightPanelTab("lyrics");
          }}
          className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
        >
          <Mic2 size={15} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
