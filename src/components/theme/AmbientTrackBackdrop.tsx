import { useEffect, useState } from "react";
import { useBakedAmbientBackdrop } from "@/lib/theme/ambient-bake";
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
  const isLight = theme === "light";
  const saturateAmount =
    backgroundIntensity === "subtle"
      ? 1.45
      : backgroundIntensity === "vivid"
        ? isLight
          ? 2.05
          : 2.25
        : isLight
          ? 1.85
          : 2.05;
  const brightnessAmount = isLight ? 1.12 : 1.06;
  const bakedCurrent = useBakedAmbientBackdrop(
    backgroundMode === "solid" ? null : coverUrl,
    { saturate: saturateAmount, brightness: brightnessAmount },
  );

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

  const fallbackFilterStyle = isLight
    ? `blur(${reduceBlur ? 16 : 24}px) saturate(${saturateAmount}) brightness(${brightnessAmount})`
    : `blur(${reduceBlur ? 16 : 24}px) saturate(${saturateAmount}) brightness(${brightnessAmount})`;
  const layerOpacity = isLight
    ? LIGHT_INTENSITY_OPACITY[backgroundIntensity]
    : DARK_INTENSITY_OPACITY[backgroundIntensity];

  const renderAmbientImage = (src: string, isCurrent: boolean) => {
    const useBaked = isCurrent && bakedCurrent.isBaked && bakedCurrent.url;
    return (
      <img
        src={useBaked ? bakedCurrent.url! : src}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full scale-110 object-cover"
        style={useBaked ? undefined : { filter: fallbackFilterStyle }}
      />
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
            {renderAmbientImage(pair.previous, false)}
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
            {renderAmbientImage(pair.current, true)}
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
