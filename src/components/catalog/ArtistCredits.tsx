"use client";

import { Link } from "@/lib/router";
import { Fragment, type MouseEvent } from "react";
import { cn } from "@/lib/utils/cn";
import { parseTrackArtistCredits } from "@/lib/utils/artist-credits";

export interface ArtistCreditsProps {
  artistName: string;
  albumTitle?: string | null;
  trackTitle?: string | null;
  className?: string;
  linkClassName?: string;
  separatorClassName?: string;
  stopPropagation?: boolean;
  onNavigate?: () => void;
}

/**
 * Renders artist collaboration credits in pro "Primary ft. Guest 1, Guest 2" format
 * where every single artist name links directly to their profile page.
 */
export function ArtistCredits({
  artistName,
  albumTitle,
  trackTitle,
  className,
  linkClassName,
  separatorClassName,
  stopPropagation = false,
  onNavigate,
}: ArtistCreditsProps) {
  const { artists } = parseTrackArtistCredits({
    artistName,
    albumTitle,
    trackTitle,
  });

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (stopPropagation) {
      event.stopPropagation();
    }
    onNavigate?.();
  };

  return (
    <span className={cn("inline min-w-0", className)}>
      {artists.map((name, index) => (
        <Fragment key={`${name}-${index}`}>
          {index === 1 ? (
            <span
              className={cn(
                "mx-1 font-normal opacity-75",
                separatorClassName,
              )}
            >
              ft.
            </span>
          ) : index > 1 ? (
            <span className={cn("opacity-75", separatorClassName)}>, </span>
          ) : null}
          <Link
            href={`/artist/${encodeURIComponent(name)}`}
            onClick={handleClick}
            className={cn(
              "transition-colors hover:underline underline-offset-2",
              linkClassName,
            )}
          >
            {name}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}
