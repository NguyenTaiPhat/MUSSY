"use client";

import { ListMusic } from "lucide-react";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import type { PlayerTrack } from "@/types/player";

export function formatPlaylistTotalDuration(
  tracks: PlayerTrack[],
  isVi: boolean,
): string | null {
  const totalSec = tracks.reduce(
    (sum, tr) => sum + (tr.durationSec > 0 ? tr.durationSec : 0),
    0,
  );
  if (totalSec <= 0) return null;
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return isVi
      ? `${hrs} giờ ${mins} phút`
      : `${hrs} hr ${mins} min`;
  }
  if (mins > 0) {
    return isVi
      ? `${mins} phút${secs > 0 ? ` ${secs} giây` : ""}`
      : `${mins} min${secs > 0 ? ` ${secs} sec` : ""}`;
  }
  return isVi ? `${secs} giây` : `${secs} sec`;
}

export function getPlaylistCovers(
  tracks: PlayerTrack[],
  fallbackCoverUrl?: string | null,
  size = 360,
): string[] {
  const seen = new Set<string>();
  const covers: string[] = [];

  for (const track of tracks) {
    const upgraded = upgradeArtworkUrl(track.coverUrl, { mode: "thumb", size });
    if (!upgraded || seen.has(upgraded)) continue;
    seen.add(upgraded);
    covers.push(upgraded);
    if (covers.length >= 4) break;
  }

  if (covers.length === 0 && fallbackCoverUrl) {
    const fallback = upgradeArtworkUrl(fallbackCoverUrl, {
      mode: "thumb",
      size,
    });
    if (fallback) covers.push(fallback);
  }

  return covers;
}

export interface PlaylistArtworkProps {
  tracks: PlayerTrack[];
  title: string;
  fallbackCoverUrl?: string | null;
  size?: "card" | "hero";
  className?: string;
}

export function PlaylistArtwork({
  tracks,
  title,
  fallbackCoverUrl,
  size = "card",
  className,
}: PlaylistArtworkProps) {
  const targetPx = size === "hero" ? 600 : 360;
  const covers = getPlaylistCovers(tracks, fallbackCoverUrl, targetPx);

  if (covers.length >= 4) {
    return (
      <div
        className={cn(
          "grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden bg-[var(--bg-canvas)]",
          className,
        )}
      >
        {covers.slice(0, 4).map((src, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${src}-${idx}`}
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={handleArtworkImgLoad}
            onError={handleArtworkImgError}
            className="h-full w-full object-cover"
          />
        ))}
      </div>
    );
  }

  if (covers.length >= 1) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={covers[0]}
        alt={title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={handleArtworkImgLoad}
        onError={handleArtworkImgError}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--accent)]/18 via-[var(--bg-raised)] to-[var(--bg-canvas)] text-[var(--accent)]",
        className,
      )}
    >
      <ListMusic size={size === "hero" ? 52 : 34} strokeWidth={1.4} />
    </div>
  );
}
