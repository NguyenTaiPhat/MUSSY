"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useBakedAmbientBackdrop } from "@/lib/theme/ambient-bake";
import {
  getAmbientCoverUrl,
  getArtworkFallbackUrl,
  useResolvedArtwork,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { usePlayerStore, type PlayerState } from "@/stores/player-store";

export type AmbientDriftMode = "none" | "aurora" | "subtle";

/**
 * Tracks whether ambient background drift should be mounted and actively running.
 * Stays gently alive while paused so dynamic backdrops feel responsive; automatically
 * pauses when the window is hidden/minimized to tray, obscured by ExpandedPlayer
 * (when requested), or disabled in Settings.
 */
export function useAmbientMotion(pauseWhenExpanded = false) {
  const ambientMotionEnabled = useDesktopStore((s) => s.ambientMotionEnabled);
  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const enabled =
    backgroundMode === "dynamic" && ambientMotionEnabled && !reduceMotion;
  const expandedOpen = usePlayerStore((s) => s.expandedOpen);
  const [isVisible, setIsVisible] = useState<boolean>(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState === "visible",
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      setIsVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return {
    enabled,
    running: enabled && isVisible && (!pauseWhenExpanded || !expandedOpen),
  };
}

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

const AURORA_FEATHER_MASK =
  "radial-gradient(closest-side, #000 56%, transparent 100%)";

function BakedAmbientCoverLayer({
  url,
  saturate,
  brightness,
  drift,
  motionEnabled,
  pausedClass,
  fallbackClassName,
}: {
  url: string;
  saturate: number;
  brightness: number;
  drift: AmbientDriftMode;
  motionEnabled: boolean;
  pausedClass?: string;
  fallbackClassName?: string;
}) {
  const baked = useBakedAmbientBackdrop(url, { saturate, brightness });
  const usingBaked = baked.isBaked && Boolean(baked.url);
  const resolvedUrl = usingBaked && baked.url ? baked.url : url;
  const bgStyle = { backgroundImage: `url("${resolvedUrl}")` };

  if (drift === "aurora" && motionEnabled) {
    const maskStyle = usingBaked
      ? {
          WebkitMaskImage: AURORA_FEATHER_MASK,
          maskImage: AURORA_FEATHER_MASK,
        }
      : undefined;

    return (
      <>
        {usingBaked ? (
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-55"
            style={bgStyle}
          />
        ) : null}
        <div
          className={cn(
            "absolute top-1/2 left-1/2 -mt-[46vmax] -ml-[46vmax] h-[92vmax] w-[92vmax] max-w-none rounded-full bg-cover bg-center ambient-aurora-a",
            !usingBaked &&
              "blur-[44px] saturate-[215%] brightness-[1.16] md:blur-[54px]",
            pausedClass,
          )}
          style={{ ...bgStyle, ...maskStyle }}
        />
        <div
          className={cn(
            "ambient-aurora-blend absolute top-1/2 left-1/2 -mt-[46vmax] -ml-[46vmax] h-[92vmax] w-[92vmax] max-w-none rounded-full bg-cover bg-center ambient-aurora-b",
            !usingBaked &&
              "blur-[48px] saturate-[225%] brightness-[1.2] md:blur-[58px]",
            pausedClass,
          )}
          style={{ ...bgStyle, ...maskStyle, opacity: 0.78 }}
        />
      </>
    );
  }

  if (drift === "subtle" && motionEnabled) {
    const subtleBase = usingBaked
      ? "absolute -inset-[14%] bg-cover bg-center"
      : (fallbackClassName ??
        "absolute -inset-[14%] bg-cover bg-center blur-[36px] saturate-[185%] brightness-[1.1]");

    return (
      <>
        <div
          className={cn(subtleBase, "ambient-subtle-a", pausedClass)}
          style={bgStyle}
        />
        <div
          className={cn(
            "ambient-aurora-blend",
            subtleBase,
            "ambient-subtle-b",
            pausedClass,
          )}
          style={{ ...bgStyle, opacity: 0.62 }}
        />
      </>
    );
  }

  return (
    <div
      className={
        usingBaked
          ? "absolute inset-0 scale-110 bg-cover bg-center"
          : fallbackClassName
      }
      style={bgStyle}
    />
  );
}

/**
 * Crossfades blurred ambient background images smoothly between tracks
 * instead of abruptly swapping `backgroundImage` in a single frame.
 * Optionally renders dual counter-drifting GPU-composited aurora layers.
 */
export function AmbientCoverCrossfade({
  coverUrl,
  className,
  opacityClassName,
  drift = "none",
  pauseWhenExpanded = false,
  fallback,
}: {
  coverUrl: string | null;
  className?: string;
  opacityClassName?: string;
  drift?: AmbientDriftMode;
  pauseWhenExpanded?: boolean;
  fallback?: ReactNode;
}) {
  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const motion = useAmbientMotion(pauseWhenExpanded);
  const pausedClass = !motion.running ? "ambient-drift-paused" : undefined;
  const ambientUrl = getAmbientCoverUrl(coverUrl);
  const saturate = drift === "aurora" ? 2.1 : 1.85;
  const brightness = drift === "aurora" ? 1.14 : 1.08;
  const [pair, setPair] = useState<CoverPair>({
    current: ambientUrl,
    previous: null,
    seq: 0,
  });

  if (ambientUrl !== pair.current) {
    setPair((prev) => ({
      current: ambientUrl,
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

  if (backgroundMode === "solid" || (!pair.current && !pair.previous)) {
    return fallback ?? null;
  }

  // Render pre-blurred 96x96 atmospheric canvas texture (zero live 60fps blur passes)
  // Both outgoing (pair.previous) and incoming (pair.current) read from the baked texture cache
  // so track switches never flash back to unbaked live CSS blur filters.
  const renderCoverLayers = (url: string) => (
    <BakedAmbientCoverLayer
      url={url}
      saturate={saturate}
      brightness={brightness}
      drift={drift}
      motionEnabled={motion.enabled}
      pausedClass={pausedClass}
      fallbackClassName={className}
    />
  );

  if (drift === "none" && !opacityClassName) {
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

  return (
    <>
      <div
        aria-hidden="true"
        className={cn("absolute inset-0", opacityClassName)}
      >
        {pair.previous ? (
          <div
            key={`amb-prev-${pair.seq}-${pair.previous}`}
            className="absolute inset-0"
          >
            {renderCoverLayers(pair.previous)}
          </div>
        ) : null}
        {pair.current ? (
          <div
            key={`amb-curr-${pair.seq}-${pair.current}`}
            className={cn(
              "absolute inset-0",
              pair.seq > 0 && "animate-ambient-crossfade",
            )}
          >
            {renderCoverLayers(pair.current)}
          </div>
        ) : null}
      </div>
      {!pair.current ? fallback ?? null : null}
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

function PosterImage({
  url,
  alt,
  imgClassName,
  fallback,
  onFinalError,
  onClick,
}: {
  url: string | null;
  alt: string;
  imgClassName?: string;
  fallback: ReactNode;
  onFinalError?: (url: string) => void;
  onClick?: () => void;
}) {
  const artwork = useResolvedArtwork(url);

  if (!artwork.src) {
    return <>{fallback}</>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={artwork.src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={artwork.onLoad}
      onError={() => {
        const hasNext = Boolean(getArtworkFallbackUrl(artwork.src));
        artwork.onError();
        if (!hasNext && url) {
          onFinalError?.(url);
        }
      }}
      onClick={onClick}
      className={imgClassName}
    />
  );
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
          <PosterImage
            url={pair.previous.coverUrl}
            alt=""
            imgClassName={imgClassName}
            fallback={fallback}
          />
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
        <PosterImage
          url={pair.current.coverUrl}
          alt={alt}
          imgClassName={imgClassName}
          fallback={fallback}
          onFinalError={onError}
          onClick={onClick}
        />
      </div>
    </div>
  );
}
