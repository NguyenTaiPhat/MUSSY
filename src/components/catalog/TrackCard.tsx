"use client";

import { Link } from "@/lib/router";
import type { CSSProperties } from "react";
import { Disc3, Heart, Pause, Play } from "lucide-react";
import {
  openTrackContextMenu,
  useTrackContextMenuStore,
} from "@/components/player/TrackContextMenu";
import { useResolvedArtwork } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { usePlayerStore } from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface TrackCardProps {
  track: PlayerTrack;
  queue: PlayerTrack[];
  index: number;
  className?: string;
}

export function TrackCard({
  track,
  queue,
  index,
  className,
}: TrackCardProps) {
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);

  const liked = useUserLibraryStore((s) =>
    s.likedTracks.some((item) => item.id === track.id),
  );
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);

  const artwork = useResolvedArtwork(track.coverUrl, { mode: "thumb" });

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

  const handlePlay = () => {
    if (isActive) {
      togglePlayPause();
      return;
    }
    playTrack(track, queue, index);
  };

  return (
    <article
      onClick={handlePlay}
      onContextMenu={(e) => openTrackContextMenu(e, { track, queue, index })}
      style={{ "--stagger-i": index } as CSSProperties}
      className={cn(
        "animate-stagger-item mussy-frame group flex w-[164px] shrink-0 cursor-pointer flex-col rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-[background-color,border-color,transform,box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] hover:-translate-y-0.5 hover:bg-[var(--bg-raised)] sm:w-[184px]",
        (isActive || isContextTarget) && "border-[var(--accent)]/50 bg-[var(--bg-raised)]",
        className,
      )}
    >
      <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        {artwork.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artwork.src}
            alt={track.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={artwork.onLoad}
            onError={artwork.onError}
            className="h-full w-full object-cover transition-transform duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)] group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Disc3
              size={32}
              strokeWidth={1.5}
              className="text-[var(--text-muted)]"
            />
          </div>
        )}

        <button
          type="button"
          aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          onClick={(e) => {
            e.stopPropagation();
            handlePlay();
          }}
          className={cn(
            "mussy-focus-ring absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-[opacity,transform] duration-150 ease-[var(--ease-mussy)]",
            isActive
              ? "translate-y-0 bg-[var(--accent)] text-[var(--accent-ink)] opacity-100"
              : "translate-y-1 bg-[var(--accent)] text-[var(--accent-ink)] opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100",
          )}
        >
          {isPlaying ? (
            <Pause size={16} strokeWidth={1.5} />
          ) : (
            <Play size={16} strokeWidth={1.5} />
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handlePlay();
        }}
        className="mussy-focus-ring truncate rounded-[4px] text-left text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
      >
        {track.title}
      </button>
      <Link
        href={`/artist/${encodeURIComponent(track.artistName)}`}
        onClick={(e) => e.stopPropagation()}
        className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
      >
        {track.artistName}
      </Link>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="font-mono-time text-[11px] text-[var(--text-muted)]">
          {track.durationSec > 0 ? formatDuration(track.durationSec) : "--:--"}
          {track.releaseYear ? ` · ${track.releaseYear}` : ""}
        </span>
        <button
          type="button"
          aria-label={liked ? `Remove ${track.title} from liked` : `Like ${track.title}`}
          aria-pressed={liked}
          onClick={(e) => {
            e.stopPropagation();
            toggleLike(track);
          }}
          className={cn(
            "mussy-focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] transition-[color,transform] duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] active:scale-90",
            liked
              ? "text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          <Heart
            size={14}
            strokeWidth={1.5}
            fill={liked ? "currentColor" : "none"}
            className={liked ? "animate-heart-pop" : undefined}
          />
        </button>
      </div>
    </article>
  );
}
