"use client";

import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import {
  resolveNextTrackInfo,
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const HANDOFF_LEAD_WINDOW_SEC = 5;
const MIN_HANDOFF_DURATION_SEC = 12;

export interface TrackHandoffPreview {
  currentTrack: PlayerTrack;
  nextTrack: PlayerTrack;
  progress: number;
  secondsUntilSwitch: number;
}

/**
 * Computes live proximity to the upcoming track switch so UI components can
 * render a subtle pull/cue during the final seconds of a song.
 */
export function useTrackHandoffPreview(): TrackHandoffPreview | null {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const shuffledOrder = usePlayerStore((s) => s.shuffledOrder);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const crossfadeSeconds = usePlayerStore((s) => s.crossfadeSeconds);
  const sleepAfterTrack = usePlayerStore((s) => s.sleepAfterTrack);

  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackProgressStore((s) => s.durationSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);

  if (!currentTrack || repeatMode === "one" || sleepAfterTrack) {
    return null;
  }

  const isTrackMatched =
    !progressTrackId || progressTrackId === currentTrack.id;
  if (!isTrackMatched || currentTimeSec <= 0) {
    return null;
  }

  const effectiveDuration =
    durationSec > 0 ? durationSec : currentTrack.durationSec;
  if (!effectiveDuration || effectiveDuration <= MIN_HANDOFF_DURATION_SEC) {
    return null;
  }

  const crossfadeEligible =
    crossfadeSeconds > 0 && effectiveDuration > crossfadeSeconds * 2;
  const handoffAtSec = crossfadeEligible
    ? Math.min(crossfadeSeconds, Math.max(1.5, effectiveDuration * 0.25))
    : 0;

  const remainingToSwitch = effectiveDuration - currentTimeSec - handoffAtSec;
  if (remainingToSwitch <= 0 || remainingToSwitch > HANDOFF_LEAD_WINDOW_SEC) {
    return null;
  }

  const nextInfo = resolveNextTrackInfo(
    { queue, queueIndex, shuffle, shuffledOrder, repeatMode },
    crossfadeEligible ? "crossfade" : "ended",
  );
  if (!nextInfo || nextInfo.track.id === currentTrack.id) {
    return null;
  }

  const progress = Math.min(
    1,
    Math.max(0, 1 - remainingToSwitch / HANDOFF_LEAD_WINDOW_SEC),
  );
  const secondsUntilSwitch = Math.max(1, Math.ceil(remainingToSwitch));

  return {
    currentTrack,
    nextTrack: nextInfo.track,
    progress,
    secondsUntilSwitch,
  };
}

/**
 * Keeps the active poster centered and clean while adding a gentle, non-jarring
 * horizontal pull anticipation in the final moment right before the switch.
 */
export function PosterStageWithHandoff({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const handoff = useTrackHandoffPreview();
  // Ease-in anticipation only in the final ~45% of the lead window
  const raw = handoff ? Math.max(0, (handoff.progress - 0.55) / 0.45) : 0;
  const eased = raw * raw;

  return (
    <div
      className={cn(
        "relative transition-transform duration-300 ease-[var(--ease-smooth-out)]",
        className,
      )}
      style={
        eased > 0
          ? {
              transform: `translate3d(${(-eased * 10).toFixed(1)}px, 0, 0) scale(${(1 - eased * 0.025).toFixed(3)})`,
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}

/**
 * Minimal, borderless single-line "Up Next" cue that softly fades in near the
 * end of the song without heavy boxes or overlapping cover clutter.
 */
export function TrackHandoffBridge({
  variant = "panel",
  className,
}: {
  variant?: "panel" | "expanded";
  className?: string;
}) {
  const handoff = useTrackHandoffPreview();
  const triggerNext = usePlayerStore((s) => s.nextTrack);
  const { language } = useTranslation();

  if (!handoff) {
    return null;
  }

  const isPanel = variant === "panel";
  const label = language === "vi" ? "Tiếp theo" : "Up next";

  return (
    <button
      type="button"
      data-testid="track-handoff-bridge"
      onClick={() => triggerNext("manual")}
      title={handoff.nextTrack.title}
      className={cn(
        "animate-handoff-enter mussy-focus-ring group flex w-full items-center justify-between gap-2 rounded-[8px] py-1 text-left transition-opacity duration-[var(--duration-quick)] hover:opacity-100",
        isPanel
          ? "text-[var(--rp-text-secondary)] opacity-90"
          : "text-[var(--ep-text-secondary)] opacity-90 hover:text-[var(--ep-text)]",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-[12px]">
        <ArrowRight
          size={13}
          strokeWidth={2}
          className="shrink-0 text-[var(--accent)] transition-transform duration-200 group-hover:translate-x-0.5"
        />
        <span
          className={cn(
            "shrink-0 font-medium",
            isPanel ? "text-[var(--rp-text-muted)]" : "text-[var(--ep-text-muted)]",
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            "truncate font-semibold",
            isPanel ? "text-[var(--rp-text)]" : "text-[var(--ep-text)]",
          )}
        >
          {handoff.nextTrack.title}
        </span>
      </span>
      <span
        className={cn(
          "font-mono-time shrink-0 text-[11px]",
          isPanel ? "text-[var(--rp-text-muted)]" : "text-[var(--ep-text-muted)]",
        )}
      >
        {handoff.secondsUntilSwitch}s
      </span>
    </button>
  );
}

/**
 * Razor-thin edge sweep across PlayerDock during the final pull window.
 */
export function DockProgressSweep() {
  const handoff = useTrackHandoffPreview();
  if (!handoff) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="dock-handoff-sweep"
      className="pointer-events-none absolute inset-x-4 top-0 z-10 h-[2px] overflow-hidden rounded-full md:inset-x-8"
    >
      <div
        className="h-full origin-left rounded-full bg-gradient-to-r from-[var(--accent)]/50 via-[var(--accent)] to-white/90 transition-transform duration-200 ease-linear"
        style={{ transform: `scaleX(${handoff.progress.toFixed(3)})` }}
      />
    </div>
  );
}

/**
 * Compact desktop dock chip showing the incoming track title being pulled in.
 */
export function DockHandoffChip() {
  const handoff = useTrackHandoffPreview();
  const triggerNext = usePlayerStore((s) => s.nextTrack);

  if (!handoff) {
    return null;
  }

  return (
    <button
      type="button"
      data-testid="dock-handoff-chip"
      onClick={() => triggerNext("manual")}
      title={handoff.nextTrack.title}
      className="animate-handoff-enter mussy-focus-ring relative hidden max-w-[118px] shrink-0 items-center gap-1 overflow-hidden rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--accent)]/20 lg:inline-flex"
    >
      <ArrowRight size={10} strokeWidth={2.2} className="shrink-0" />
      <span className="truncate">{handoff.nextTrack.title}</span>
    </button>
  );
}
