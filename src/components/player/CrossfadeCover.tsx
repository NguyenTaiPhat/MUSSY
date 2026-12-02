"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { PlayerState } from "@/stores/player-store";

export type TrackTransitionDirection = "next" | "prev" | "change";

export function getTrackTransitionDirection(
  source: PlayerState["lastTransitionSource"],
): TrackTransitionDirection {
  if (source === "prev") return "prev";
  if (source === "next" || source === "crossfade" || source === "ended") {
    return "next";
  }
  return "change";
}

export function getTrackMetaMotionClass(
  direction: TrackTransitionDirection,
): string {
  if (direction === "prev") return "animate-track-meta-prev";
  if (direction === "next") return "animate-track-meta-next";
  return "animate-track-meta-change";
}

interface CoverPair {
  current: string | null;
  previous: string | null;
  seq: number;
}

/**
 * Crossfades blurred ambient background images smoothly between tracks
 * instead of abruptly swapping `backgroundImage` in a single frame.
 */
export function AmbientCoverCrossfade({
  coverUrl,
  className,
  fallback,
}: {
  coverUrl: string | null;
  className?: string;
  fallback?: ReactNode;
}) {
  const [pair, setPair] = useState<CoverPair>({
    current: coverUrl,
    previous: null,
    seq: 0,
  });

  if (coverUrl !== pair.current) {
    setPair((prev) => ({
      current: coverUrl,
      previous: prev.current,
      seq: prev.seq + 1,
    }));
  }

  useEffect(() => {
    if (!pair.previous) return;
    const timer = window.setTimeout(() => {
      setPair((prev) =>
        prev.previous ? { ...prev, previous: null } : prev,
      );
    }, 960);
    return () => window.clearTimeout(timer);
  }, [pair.previous, pair.seq]);

  if (!pair.current && !pair.previous) {
    return fallback ?? null;
  }

  return (
    <>
      {pair.previous ? (
        <div
          key={`amb-prev-${pair.seq}-${pair.previous}`}
          aria-hidden="true"
          className={className}
          style={{ backgroundImage: `url("${pair.previous}")` }}
        />
      ) : null}
      {pair.current ? (
        <div
          key={`amb-curr-${pair.seq}-${pair.current}`}
          aria-hidden="true"
          className={cn(
            className,
            pair.seq > 0 && "animate-ambient-crossfade",
          )}
          style={{ backgroundImage: `url("${pair.current}")` }}
        />
      ) : fallback ?? null}
    </>
  );
}

interface PosterEntry {
  trackKey: string;
  coverUrl: string | null;
}

interface PosterPair {
  current: PosterEntry;
  previous: PosterEntry | null;
  direction: TrackTransitionDirection;
  seq: number;
}

/**
 * Directionally slides & crossfades artwork posters when changing songs.
 * Outgoing ghost layer is hidden from assistive tech to keep alt-text queries unique.
 */
export function PosterCrossfade({
  trackKey,
  coverUrl,
  alt,
  direction = "change",
  className,
  cardClassName,
  imgClassName,
  fallback,
  onError,
  onClick,
}: {
  trackKey: string;
  coverUrl: string | null;
  alt: string;
  direction?: TrackTransitionDirection;
  className?: string;
  cardClassName?: string;
  imgClassName?: string;
  fallback: ReactNode;
  onError?: (url: string) => void;
  onClick?: () => void;
}) {
  const [pair, setPair] = useState<PosterPair>({
    current: { trackKey, coverUrl },
    previous: null,
    direction,
    seq: 0,
  });

  if (
    trackKey !== pair.current.trackKey ||
    coverUrl !== pair.current.coverUrl
  ) {
    setPair((prev) => ({
      current: { trackKey, coverUrl },
      previous: prev.current,
      direction,
      seq: prev.seq + 1,
    }));
  }

  useEffect(() => {
    if (!pair.previous) return;
    const timer = window.setTimeout(() => {
      setPair((prev) =>
        prev.previous ? { ...prev, previous: null } : prev,
      );
    }, 680);
    return () => window.clearTimeout(timer);
  }, [pair.previous, pair.seq]);

  const inClass =
    pair.seq === 0
      ? undefined
      : pair.direction === "next"
        ? "animate-poster-in-next"
        : pair.direction === "prev"
          ? "animate-poster-in-prev"
          : "animate-poster-in-change";

  const outClass =
    pair.direction === "next"
      ? "animate-poster-out-next"
      : pair.direction === "prev"
        ? "animate-poster-out-prev"
        : "animate-poster-out-change";

  return (
    <div
      className={cn(
        "relative isolate",
        cardClassName ? "overflow-visible" : "overflow-hidden",
        className,
      )}
    >
      {pair.previous ? (
        <div
          key={`poster-prev-${pair.seq}`}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0",
            cardClassName,
            outClass,
          )}
        >
          {pair.previous.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pair.previous.coverUrl}
              alt=""
              referrerPolicy="no-referrer"
              className={imgClassName}
            />
          ) : (
            fallback
          )}
        </div>
      ) : null}

      <div
        key={`poster-curr-${pair.seq}`}
        className={cn(
          "relative h-full w-full",
          !pair.previous && "z-20",
          cardClassName,
          inClass,
        )}
      >
        {pair.current.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={pair.current.coverUrl}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => onError?.(pair.current.coverUrl!)}
            onClick={onClick}
            className={imgClassName}
          />
        ) : (
          fallback
        )}
      </div>
    </div>
  );
}
