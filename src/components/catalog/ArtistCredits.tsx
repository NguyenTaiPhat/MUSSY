"use client";

import { Link } from "@/lib/router";
import { Fragment, type MouseEvent } from "react";
import { cn } from "@/lib/utils/cn";
import {
  formatCollabText,
  parseTrackArtistCredits,
  parseTrackTitleWithFeat,
} from "@/lib/utils/artist-credits";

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

export interface TrackTitleWithFeatProps {
  title: string;
  className?: string;
  featLinkClassName?: string;
  separatorClassName?: string;
  stopPropagation?: boolean;
  onNavigate?: () => void;
}

/**
 * Renders a track title while making any featured artists inside `(ft. X, Y)` / `(cùng với X)` / `ft. X`
 * individually clickable to open that featured artist's profile page directly.
 */
export function TrackTitleWithFeat({
  title,
  className,
  featLinkClassName,
  separatorClassName,
  stopPropagation = false,
  onNavigate,
}: TrackTitleWithFeatProps) {
  const parsed = parseTrackTitleWithFeat(title);

  if (parsed.featuredArtists.length === 0) {
    return <span className={className}>{formatCollabText(title)}</span>;
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (stopPropagation) {
      event.stopPropagation();
    }
    onNavigate?.();
  };

  return (
    <span className={className}>
      <span>{parsed.mainTitle}</span>
      <span className={cn("font-normal opacity-80", separatorClassName)}>
        {parsed.wrappedInParens ? " (ft. " : " ft. "}
      </span>
      {parsed.featuredArtists.map((name, idx) => (
        <Fragment key={`${name}-${idx}`}>
          {idx > 0 ? (
            <span className={cn("font-normal opacity-80", separatorClassName)}>
              ,{" "}
            </span>
          ) : null}
          <Link
            href={`/artist/${encodeURIComponent(name)}`}
            onClick={handleClick}
            className={cn(
              "transition-colors hover:text-[var(--accent)] hover:underline underline-offset-2",
              featLinkClassName,
            )}
          >
            {name}
          </Link>
        </Fragment>
      ))}
      {parsed.wrappedInParens ? (
        <span className={cn("font-normal opacity-80", separatorClassName)}>
          )
        </span>
      ) : null}
      {parsed.trailingText ? <span>{parsed.trailingText}</span> : null}
    </span>
  );
}
