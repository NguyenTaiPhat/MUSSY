import { useEffect, useState } from "react";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";

/**
 * Full-app dynamic ambient background that tints the entire window
 * (TitleBar, Sidebar, TopBar, canvas & frosted cards) from the playing track's cover art.
 */
export function AmbientTrackBackdrop() {
  const coverUrl = usePlayerStore((s) => s.currentTrack?.coverUrl ?? null);
  const theme = useUIStore((s) => s.theme);

  const [activeCover, setActiveCover] = useState<string | null>(coverUrl);
  const [prevCover, setPrevCover] = useState<string | null>(null);

  useEffect(() => {
    if (coverUrl === activeCover) return;
    setPrevCover(activeCover);
    setActiveCover(coverUrl);

    const timer = setTimeout(() => {
      setPrevCover(null);
    }, 850);
    return () => clearTimeout(timer);
  }, [coverUrl, activeCover]);

  if (!activeCover && !prevCover) return null;

  const isLight = theme === "light";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]"
    >
      {/* Outgoing cover for smooth crossfade */}
      {prevCover ? (
        <img
          key={`prev-${prevCover}`}
          src={prevCover}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-125 object-cover transition-opacity duration-700"
          style={{
            opacity: 0,
            filter: isLight
              ? "blur(80px) saturate(1.85) brightness(1.12)"
              : "blur(80px) saturate(1.9) brightness(0.86)",
          }}
        />
      ) : null}

      {/* Active cover ambient wash covering the entire app */}
      {activeCover ? (
        <img
          key={`active-${activeCover}`}
          src={activeCover}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-125 object-cover transition-opacity duration-700 ease-out"
          style={{
            opacity: isLight ? 0.52 : 0.48,
            filter: isLight
              ? "blur(80px) saturate(1.85) brightness(1.12)"
              : "blur(80px) saturate(1.9) brightness(0.86)",
          }}
        />
      ) : null}

      {/* Even, contrast-preserving veil across the whole window */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: isLight
            ? "linear-gradient(160deg, rgba(250,250,252,0.42) 0%, rgba(250,250,252,0.52) 55%, rgba(246,246,250,0.62) 100%)"
            : "linear-gradient(160deg, rgba(16,16,20,0.46) 0%, rgba(16,16,20,0.58) 55%, rgba(12,12,15,0.68) 100%)",
        }}
      />
    </div>
  );
}
