import { useEffect, useRef, type MutableRefObject } from "react";
import { computeKaraokeWordProgress } from "@/lib/lyrics/lrc-parser";
import type { PlaybackStatus, SyncedLyricWord } from "@/types/player";

export const MAX_CLOCK_DRIFT_MS = 360;

/**
 * Builds an Apple-Music-style smooth left-to-right gradient mask for `-webkit-background-clip: text`.
 * Handles boundary states (`<= 0` pure upcoming, `>= 1` pure sung) without edge bleed.
 */
export function buildKaraokeWordGradient(
  progress: number,
  sungColor: string,
  upcomingColor: string,
): string {
  if (progress <= 0) {
    return `linear-gradient(90deg, ${upcomingColor} 0%, ${upcomingColor} 100%)`;
  }
  if (progress >= 1) {
    return `linear-gradient(90deg, ${sungColor} 0%, ${sungColor} 100%)`;
  }
  const clamped = Math.max(0, Math.min(1, progress));
  const right = Math.min(100, clamped * 116);
  const left = Math.max(0, clamped * 116 - 16);
  return `linear-gradient(90deg, ${sungColor} 0%, ${sungColor} ${left.toFixed(2)}%, ${upcomingColor} ${right.toFixed(2)}%, ${upcomingColor} 100%)`;
}

/**
 * Directly paints karaoke progress onto active line word `<span>` nodes without triggering React re-renders.
 */
export function paintKaraokeWordSpans(
  wordNodes: Array<HTMLSpanElement | null>,
  words: SyncedLyricWord[],
  effectiveTimeMs: number,
  options: {
    sungColor: string;
    upcomingColor: string;
    reduceMotion?: boolean;
  },
): void {
  const { sungColor, upcomingColor, reduceMotion = false } = options;

  for (let i = 0; i < words.length; i++) {
    const el = wordNodes[i];
    const word = words[i];
    if (!el || !word) continue;

    const p = computeKaraokeWordProgress(word, effectiveTimeMs);
    el.dataset.karaokeProgress = p.toFixed(3);
    el.style.backgroundImage = buildKaraokeWordGradient(
      p,
      sungColor,
      upcomingColor,
    );
    el.style.backgroundClip = "text";
    el.style.webkitBackgroundClip = "text";
    el.style.color = "transparent";
    el.style.webkitTextFillColor = "transparent";

    if (!reduceMotion && p > 0.01 && p < 0.995) {
      el.style.transform = "translateY(-1px)";
    } else {
      el.style.transform = "translateY(0px)";
    }
  }
}

export interface KaraokeClockAnchor {
  baseMs: number;
  capturedAtPerf: number;
  lastPaintedEffectiveMs: number | null;
  status: PlaybackStatus;
  lineKey: string;
}

/**
 * Computes smoothly interpolated playback timestamp (ms) between periodic store updates.
 * Clamps monotonic jitter backwards during active playback while snapping immediately on seeks.
 */
export function resolveInterpolatedEffectiveMs(
  anchor: KaraokeClockAnchor,
  offsetMs: number,
  nowPerf: number,
): number {
  const drift =
    anchor.status === "playing"
      ? Math.max(0, Math.min(MAX_CLOCK_DRIFT_MS, nowPerf - anchor.capturedAtPerf))
      : 0;
  const rawEffectiveMs = anchor.baseMs + drift - offsetMs;

  if (
    anchor.lastPaintedEffectiveMs !== null &&
    rawEffectiveMs < anchor.lastPaintedEffectiveMs &&
    anchor.lastPaintedEffectiveMs - rawEffectiveMs < 300
  ) {
    return anchor.lastPaintedEffectiveMs;
  }

  return rawEffectiveMs;
}

/**
 * Shared 60fps karaoke clock interpolation + direct DOM gradient painter.
 * Drives both in-app LyricsPanelView and floating MiniLyricsPage cleanly without
 * triggering 60fps React state reconciliation.
 */
export function useKaraokeWordSweep(params: {
  wordRefs: MutableRefObject<Array<HTMLSpanElement | null>>;
  words: SyncedLyricWord[] | null | undefined;
  lineKey: string;
  currentTimeSec: number;
  offsetSec: number;
  playbackStatus: PlaybackStatus;
  enabled: boolean;
  reduceMotion: boolean;
  sungColor: string;
  upcomingColor: string;
}): void {
  const {
    wordRefs,
    words,
    lineKey,
    currentTimeSec,
    offsetSec,
    playbackStatus,
    enabled,
    reduceMotion,
    sungColor,
    upcomingColor,
  } = params;

  const anchorRef = useRef<KaraokeClockAnchor>({
    baseMs: 0,
    capturedAtPerf: 0,
    lastPaintedEffectiveMs: null,
    status: "idle",
    lineKey: "",
  });

  useEffect(() => {
    if (!enabled || !words || words.length === 0) {
      return;
    }

    wordRefs.current.length = words.length;
    const incomingBaseMs = currentTimeSec * 1000;
    const offsetMs = offsetSec * 1000;
    const isLineChanged = anchorRef.current.lineKey !== lineKey;
    const isLargeJump =
      Math.abs(incomingBaseMs - anchorRef.current.baseMs) > 450;

    if (isLineChanged || isLargeJump) {
      anchorRef.current.lastPaintedEffectiveMs = null;
    }

    anchorRef.current.baseMs = incomingBaseMs;
    anchorRef.current.capturedAtPerf = performance.now();
    anchorRef.current.status = playbackStatus;
    anchorRef.current.lineKey = lineKey;

    const paintFrame = (nowPerf: number) => {
      const effectiveMs = resolveInterpolatedEffectiveMs(
        anchorRef.current,
        offsetMs,
        nowPerf,
      );
      anchorRef.current.lastPaintedEffectiveMs = effectiveMs;
      paintKaraokeWordSpans(wordRefs.current, words, effectiveMs, {
        sungColor,
        upcomingColor,
        reduceMotion,
      });
    };

    paintFrame(anchorRef.current.capturedAtPerf);

    if (
      playbackStatus !== "playing" ||
      reduceMotion ||
      typeof requestAnimationFrame !== "function"
    ) {
      return;
    }

    let rafId: number | null = null;
    const tick = (nowPerf: number) => {
      paintFrame(nowPerf);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
    };
  }, [
    wordRefs,
    words,
    lineKey,
    currentTimeSec,
    offsetSec,
    playbackStatus,
    enabled,
    reduceMotion,
    sungColor,
    upcomingColor,
  ]);
}
