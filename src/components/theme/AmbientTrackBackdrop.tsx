import { useEffect, useState } from "react";
import { useAmbientMotion } from "@/components/player/CrossfadeCover";
import { getAmbientCoverUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import {
  useDesktopStore,
  type BackgroundIntensity,
} from "@/stores/desktop-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";

interface CoverState {
  current: string | null;
  previous: string | null;
  seq: number;
}

const DARK_INTENSITY_OPACITY: Record<BackgroundIntensity, number> = {
  subtle: 0.3,
  balanced: 0.56,
  vivid: 0.78,
};

const LIGHT_INTENSITY_OPACITY: Record<BackgroundIntensity, number> = {
  subtle: 0.28,
  balanced: 0.54,
  vivid: 0.74,
};

/**
 * Full-app ambient background that tints the window from the playing track's cover art.
 * Honors `backgroundMode` ("dynamic" | "static" | "solid"), `backgroundIntensity`, and
 * low-end PC toggles (`reduceBlur`, `reduceMotion`).
 */
export function AmbientTrackBackdrop() {
  const rawCoverUrl = usePlayerStore((s) => s.currentTrack?.coverUrl ?? null);
  const coverUrl = getAmbientCoverUrl(rawCoverUrl);
  const theme = useUIStore((s) => s.theme);
  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const backgroundIntensity = useDesktopStore((s) => s.backgroundIntensity);
  const reduceBlur = useDesktopStore((s) => s.reduceBlur);
  const motion = useAmbientMotion(true);

  const [pair, setPair] = useState<CoverState>({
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

  if (backgroundMode === "solid" || (!pair.current && !pair.previous)) {
    return null;
  }

  const isLight = theme === "light";
  const blurRadiusPx = reduceBlur ? 22 : 42;
  const saturateAmount =
    backgroundIntensity === "subtle"
      ? 1.45
      : backgroundIntensity === "vivid"
        ? isLight
          ? 2.1
          : 2.35
        : isLight
          ? 1.9
          : 2.15;
  const filterStyle = isLight
    ? `blur(${blurRadiusPx}px) saturate(${saturateAmount}) brightness(1.12)`
    : `blur(${blurRadiusPx}px) saturate(${saturateAmount}) brightness(1.06)`;
  const pausedClass = !motion.running ? "ambient-drift-paused" : undefined;
  const layerOpacity = isLight
    ? LIGHT_INTENSITY_OPACITY[backgroundIntensity]
    : DARK_INTENSITY_OPACITY[backgroundIntensity];

  const renderDriftImages = (src: string) => {
    if (!motion.enabled || backgroundMode === "static" || reduceBlur) {
      return (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-115 object-cover"
          style={{ filter: filterStyle }}
        />
      );
    }

    return (
      <>
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className={cn(
            "absolute -inset-[12%] h-[124%] w-[124%] max-w-none object-cover ambient-subtle-a",
            pausedClass,
          )}
          style={{ filter: filterStyle }}
        />
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className={cn(
            "ambient-aurora-blend absolute -inset-[12%] h-[124%] w-[124%] max-w-none object-cover ambient-subtle-b",
            pausedClass,
          )}
          style={{ filter: filterStyle, opacity: isLight ? 0.38 : 0.5 }}
        />
      </>
    );
  };

  return (
    <div
      aria-hidden="true"
      data-testid="ambient-track-backdrop"
      data-bg-mode={backgroundMode}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]"
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: layerOpacity }}
      >
        {/* Outgoing cover for smooth crossfade */}
        {pair.previous ? (
          <div
            key={`prev-${pair.seq}-${pair.previous}`}
            className="absolute inset-0"
          >
            {renderDriftImages(pair.previous)}
          </div>
        ) : null}

        {/* Active cover ambient wash covering the entire app */}
        {pair.current ? (
          <div
            key={`active-${pair.seq}-${pair.current}`}
            className={cn(
              "absolute inset-0",
              pair.seq > 0 && !reduceBlur && "animate-ambient-crossfade",
            )}
          >
            {renderDriftImages(pair.current)}
          </div>
        ) : null}
      </div>

      {/* Even, contrast-preserving veil across the whole window */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: isLight
            ? "linear-gradient(160deg, rgba(250,250,252,0.40) 0%, rgba(250,250,252,0.50) 55%, rgba(246,246,250,0.60) 100%)"
            : "linear-gradient(160deg, rgba(14,14,18,0.40) 0%, rgba(14,14,18,0.52) 55%, rgba(10,10,14,0.64) 100%)",
        }}
      />
    </div>
  );
}
