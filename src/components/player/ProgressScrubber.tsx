"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";

export interface ProgressScrubberProps {
  layout?: "dock" | "expanded" | "pill";
  className?: string;
}

/**
 * Interactive seek slider isolated to `usePlaybackProgressStore` so high-frequency
 * playback position ticks do not re-render outer shell components.
 */
export function ProgressScrubber({
  layout = "dock",
  className,
}: ProgressScrubberProps) {
  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackProgressStore((s) => s.durationSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const requestSeek = usePlayerStore((s) => s.requestSeek);

  const [draft, setDraft] = useState<{ trackId: string; value: number } | null>(
    null,
  );
  const [hoverInfo, setHoverInfo] = useState<{ pct: number; sec: number } | null>(
    null,
  );
  const draftRef = useRef<{ trackId: string; value: number } | null>(null);
  const trackBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    draftRef.current = null;
    setDraft(null);
  }, [currentTrack?.id]);

  // Draft is strictly bound to active track; automatically invalidates on track switch
  const draftSec =
    draft && currentTrack && draft.trackId === currentTrack.id
      ? draft.value
      : null;

  const effectiveDuration =
    durationSec > 0
      ? durationSec
      : currentTrack?.durationSec && currentTrack.durationSec > 0
        ? currentTrack.durationSec
        : 0;

  // Never accept progress from an outgoing track if store has not caught up
  const isTrackMatched = Boolean(
    currentTrack && (!progressTrackId || progressTrackId === currentTrack.id),
  );
  const rawTime = isTrackMatched ? currentTimeSec : 0;
  const boundedTime =
    effectiveDuration > 0 ? Math.min(effectiveDuration, rawTime) : rawTime;
  const displayTime = draftSec !== null ? draftSec : boundedTime;

  const clampedMax = Math.max(1, Math.floor(effectiveDuration));
  const clampedValue = Math.min(
    clampedMax,
    Math.max(0, Math.floor(displayTime)),
  );
  const pct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (displayTime / effectiveDuration) * 100))
      : 0;
  const canSeek = Boolean(currentTrack && effectiveDuration > 0);

  const commitDraft = () => {
    const pending = draftRef.current;
    if (pending === null) return;
    draftRef.current = null;
    setDraft(null);
    if (canSeek && currentTrack && pending.trackId === currentTrack.id) {
      requestSeek(pending.value);
    }
  };

  const cancelDraft = () => {
    if (draftRef.current === null) return;
    draftRef.current = null;
    setDraft(null);
  };

  const updateHoverFromClientX = (clientX: number) => {
    if (!canSeek || !trackBarRef.current) return;
    const rect = trackBarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHoverInfo({
      pct: ratio * 100,
      sec: Math.floor(ratio * effectiveDuration),
    });
  };

  const isDragging = draftSec !== null;
  const activeTooltip =
    canSeek && isDragging
      ? { pct, sec: displayTime }
      : canSeek && hoverInfo
        ? hoverInfo
        : null;

  if (layout === "expanded") {
    return (
      <div className={cn("group w-full space-y-2", className)}>
        <div
          ref={trackBarRef}
          onPointerMove={(e) => updateHoverFromClientX(e.clientX)}
          onMouseMove={(e) => updateHoverFromClientX(e.clientX)}
          onPointerLeave={() => setHoverInfo(null)}
          onMouseLeave={() => setHoverInfo(null)}
          className="relative flex h-6 items-center"
        >
          {activeTooltip ? (
            <span
              aria-hidden="true"
              data-testid="scrubber-time-tooltip"
              className="font-mono-time pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded-full border border-[var(--ep-border)] bg-[var(--bg-card)]/95 px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-md"
              style={{
                left: `clamp(22px, ${activeTooltip.pct}%, calc(100% - 22px))`,
              }}
            >
              {formatDuration(activeTooltip.sec)}
            </span>
          ) : null}
          <div
            className={cn(
              "relative w-full overflow-hidden rounded-full bg-[var(--ep-scrubber-track)] transition-[height] duration-200 ease-[var(--ease-spring-snap)]",
              isDragging
                ? "h-[8px]"
                : "h-[4px] group-hover:h-[7px]",
            )}
          >
            {hoverInfo && !isDragging ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/20"
                style={{ width: `${hoverInfo.pct}%` }}
              />
            ) : null}
            <div
              className={cn(
                "relative h-full rounded-full bg-[var(--accent)] transition-[width,filter] duration-100",
                isDragging && "brightness-110",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          {canSeek ? (
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ep-cta-bg)] shadow-[0_0_12px_var(--accent)] ring-2 ring-[var(--accent)]/60 transition-[transform,opacity] duration-200 ease-[var(--ease-spring-snap)]",
                isDragging
                  ? "scale-125 opacity-100"
                  : "scale-0 opacity-0 group-hover:scale-100 group-hover:opacity-100",
              )}
              style={{ left: `${pct}%` }}
            />
          ) : null}
          <input
            type="range"
            aria-label="Seek position"
            min={0}
            max={clampedMax}
            step={1}
            disabled={!canSeek}
            value={canSeek ? clampedValue : 0}
            onChange={(e) => {
              if (!currentTrack) return;
              const next = Number(e.target.value);
              const entry = { trackId: currentTrack.id, value: next };
              draftRef.current = entry;
              setDraft(entry);
            }}
            onPointerUp={commitDraft}
            onPointerCancel={cancelDraft}
            onMouseUp={commitDraft}
            onTouchEnd={commitDraft}
            onKeyUp={commitDraft}
            onBlur={commitDraft}
            className="mussy-focus-ring absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          />
        </div>
        <div
          className={cn(
            "font-mono-time flex items-center justify-between text-[12px] transition-colors duration-200",
            isDragging ? "text-[var(--ep-text)]" : "text-[var(--ep-text-muted)]",
          )}
        >
          <span
            className={cn(
              "inline-block origin-left transition-[color,transform] duration-200",
              isDragging && "scale-105 font-semibold text-[var(--accent)]",
            )}
          >
            {formatDuration(displayTime)}
          </span>
          <span>{formatDuration(effectiveDuration)}</span>
        </div>
      </div>
    );
  }

  if (layout === "pill") {
    return (
      <div className={cn("group flex w-full items-center gap-2", className)}>
        <div
          ref={trackBarRef}
          onPointerMove={(e) => updateHoverFromClientX(e.clientX)}
          onMouseMove={(e) => updateHoverFromClientX(e.clientX)}
          onPointerLeave={() => setHoverInfo(null)}
          onMouseLeave={() => setHoverInfo(null)}
          className="relative flex h-3.5 flex-1 items-center"
        >
          {activeTooltip ? (
            <span
              aria-hidden="true"
              data-testid="scrubber-time-tooltip"
              className="font-mono-time pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-md"
              style={{
                left: `clamp(20px, ${activeTooltip.pct}%, calc(100% - 20px))`,
              }}
            >
              {formatDuration(activeTooltip.sec)}
            </span>
          ) : null}
          <div
            className={cn(
              "relative w-full overflow-hidden rounded-full bg-[var(--dock-scrubber-track)] transition-[height] duration-200 ease-[var(--ease-spring-snap)]",
              isDragging
                ? "h-[5px]"
                : "h-[2.5px] group-hover:h-[4px]",
            )}
          >
            {hoverInfo && !isDragging ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/25"
                style={{ width: `${hoverInfo.pct}%` }}
              />
            ) : null}
            <div
              className={cn(
                "relative h-full rounded-full bg-[var(--dock-scrubber-fill)] transition-[width,filter] duration-100",
                isDragging && "brightness-110",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          <input
            type="range"
            aria-label="Seek position"
            min={0}
            max={clampedMax}
            step={1}
            disabled={!canSeek}
            value={canSeek ? clampedValue : 0}
            onChange={(e) => {
              if (!currentTrack) return;
              const next = Number(e.target.value);
              const entry = { trackId: currentTrack.id, value: next };
              draftRef.current = entry;
              setDraft(entry);
            }}
            onPointerUp={commitDraft}
            onPointerCancel={cancelDraft}
            onMouseUp={commitDraft}
            onTouchEnd={commitDraft}
            onKeyUp={commitDraft}
            onBlur={commitDraft}
            className="mussy-focus-ring absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          />
        </div>
        <span
          className={cn(
            "font-mono-time shrink-0 text-[10px] tracking-tight transition-colors duration-200",
            isDragging
              ? "font-semibold text-[var(--accent)]"
              : "text-[var(--dock-text-muted)]",
          )}
        >
          {formatDuration(displayTime)} / {formatDuration(effectiveDuration)}
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex w-full items-center gap-3", className)}>
      <span className="font-mono-time shrink-0 text-[12px] text-[var(--text-muted)]">
        {formatDuration(displayTime)} / {formatDuration(effectiveDuration)}
      </span>
      <div className="relative flex h-5 flex-1 items-center">
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
          <div
            className="h-full bg-[var(--accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          aria-label="Seek position"
          min={0}
          max={clampedMax}
          step={1}
          disabled={!canSeek}
          value={canSeek ? clampedValue : 0}
          onChange={(e) => {
            if (!currentTrack) return;
            const next = Number(e.target.value);
            const entry = { trackId: currentTrack.id, value: next };
            draftRef.current = entry;
            setDraft(entry);
          }}
          onPointerUp={commitDraft}
          onPointerCancel={cancelDraft}
          onMouseUp={commitDraft}
          onTouchEnd={commitDraft}
          onKeyUp={commitDraft}
          onBlur={commitDraft}
          className="mussy-focus-ring absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>
    </div>
  );
}
