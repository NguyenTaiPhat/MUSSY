import { useEffect, useState } from "react";
import { useAmbientMotion } from "@/components/player/CrossfadeCover";
import { getAmbientCoverUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";

interface CoverState {
  current: string | null;
  previous: string | null;
  seq: number;
}

/**
 * Full-app dynamic ambient background that tints the entire window
 * (TitleBar, Sidebar, TopBar, canvas & frosted cards) from the playing track's cover art.
 * Gently drifts two counter-moving GPU layers while playing, pausing automatically
 * when playback stops, the window is hidden, or ExpandedPlayer covers the canvas.
 */
export function AmbientTrackBackdrop() {
  const rawCoverUrl = usePlayerStore((s) => s.currentTrack?.coverUrl ?? null);
  const coverUrl = getAmbientCoverUrl(rawCoverUrl);
  const theme = useUIStore((s) => s.theme);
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

  if (!pair.current && !pair.previous) return null;

  const isLight = theme === "light";
  const filterStyle = isLight
    ? "blur(42px) saturate(1.9) brightness(1.12)"
    : "blur(42px) saturate(2.15) brightness(1.06)";
  const pausedClass = !motion.running ? "ambient-drift-paused" : undefined;

  const renderDriftImages = (src: string) => {
    if (!motion.enabled) {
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]"
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: isLight ? 0.54 : 0.56 }}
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
              pair.seq > 0 && "animate-ambient-crossfade",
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
