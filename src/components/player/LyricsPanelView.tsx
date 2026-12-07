"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ChevronUp,
  Edit3,
  ListFilter,
  Loader2,
  Mic2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import {
  isTauriRuntime,
  searchLyricsCandidates,
  type LyricsCandidateItem,
} from "@/lib/desktop/tauri-bridge";
import { useKaraokeWordSweep } from "@/lib/lyrics/karaoke-clock";
import {
  findActiveLyricIndex,
  hasExactWordTimingTags,
} from "@/lib/lyrics/lrc-parser";
import { useTrackLyrics } from "@/lib/lyrics/use-track-lyrics";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import { useDesktopStore } from "@/stores/desktop-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { SyncedLyricLine } from "@/types/player";

export type LyricsPanelTone = "dark" | "panel" | "theme";

function getLyricsPalette(tone: LyricsPanelTone, large = false) {
  if (tone === "dark") {
    return {
      lineBase:
        "origin-left text-[21px] sm:text-[25px] font-bold leading-[1.35] tracking-[-0.015em]",
      activeLine:
        "scale-[1.04] translate-x-1 text-white opacity-100 blur-0 drop-shadow-[0_2px_18px_rgba(255,255,255,0.28)]",
      activeKaraokeLine:
        "scale-[1.04] translate-x-1 opacity-100 blur-0 drop-shadow-[0_2px_14px_rgba(255,255,255,0.24)]",
      karaokeSung: "#ffffff",
      karaokeUpcoming: "rgba(255, 255, 255, 0.36)",
      inactiveColor: "text-white/85 hover:text-white",
      headerBorder: "border-white/15",
      chip: "border-white/15 bg-white/[0.08]",
      chipBtn: "text-white/85 hover:bg-white/15 hover:text-white",
      chipMuted: "text-white/75",
      chipReset: "text-white/60 hover:bg-white/15",
      offsetNeutral: "text-white",
      actionChip:
        "border-white/15 bg-white/[0.08] text-white/85 hover:bg-white/15 hover:text-white",
      plainText: "text-white/80",
    };
  }
  if (tone === "panel") {
    return {
      lineBase: large
        ? "origin-left text-[21px] sm:text-[25px] font-bold leading-[1.35] tracking-[-0.015em]"
        : "origin-left text-[17px] sm:text-[18px] font-bold leading-[1.38] tracking-[-0.01em]",
      activeLine:
        "scale-[1.04] translate-x-1 text-[var(--rp-text)] opacity-100 blur-0",
      activeKaraokeLine:
        "scale-[1.04] translate-x-1 opacity-100 blur-0",
      karaokeSung: "var(--rp-text)",
      karaokeUpcoming: "var(--rp-text-muted)",
      inactiveColor: "text-[var(--rp-text-secondary)] hover:text-[var(--rp-text)]",
      headerBorder: "border-[var(--rp-border)]",
      chip: "border-[var(--rp-border)] bg-[var(--rp-surface)]",
      chipBtn:
        "text-[var(--rp-text-secondary)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]",
      chipMuted: "text-[var(--rp-text-secondary)]",
      chipReset: "text-[var(--rp-text-muted)] hover:bg-[var(--rp-surface-hover)]",
      offsetNeutral: "text-[var(--rp-text)]",
      actionChip:
        "border-[var(--rp-border)] bg-[var(--rp-surface)] text-[var(--rp-text-secondary)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]",
      plainText: "text-[var(--rp-text)]",
    };
  }
  return {
    lineBase: large
      ? "origin-left text-[21px] sm:text-[25px] font-bold leading-[1.35] tracking-[-0.015em]"
      : "origin-left text-[17px] sm:text-[18px] font-bold leading-[1.38] tracking-[-0.01em]",
    activeLine:
      "scale-[1.04] translate-x-1 text-[var(--text-primary)] opacity-100 blur-0",
    activeKaraokeLine:
      "scale-[1.04] translate-x-1 opacity-100 blur-0",
    karaokeSung: "var(--text-primary)",
    karaokeUpcoming: "var(--text-muted)",
    inactiveColor: "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
    headerBorder: "border-[var(--border-hairline)]",
    chip: "border-[var(--border-hairline)] bg-[var(--bg-card)]",
    chipBtn:
      "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
    chipMuted: "text-[var(--text-secondary)]",
    chipReset: "text-[var(--text-muted)] hover:bg-[var(--bg-raised)]",
    offsetNeutral: "text-[var(--text-primary)]",
    actionChip:
      "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
    plainText: "text-[var(--text-primary)]",
  };
}

function getInactiveDistanceClass(
  distance: number,
  disableBlur = false,
): string {
  if (disableBlur) {
    if (distance <= 1) return "scale-100 opacity-55 hover:opacity-90";
    if (distance === 2) return "scale-100 opacity-38 hover:opacity-80";
    return "scale-100 opacity-24 hover:opacity-70";
  }
  if (distance <= 1) {
    return "scale-100 opacity-50 blur-[0.35px] hover:opacity-85 hover:blur-0";
  }
  if (distance === 2) {
    return "scale-[0.985] opacity-32 blur-[0.8px] hover:opacity-75 hover:blur-0";
  }
  return "scale-[0.97] opacity-18 blur-[1.2px] hover:opacity-65 hover:blur-0";
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  const dedicated = el?.closest<HTMLElement>('[data-lyrics-scroll="true"]');
  if (dedicated) {
    return dedicated;
  }
  let curr = el?.parentElement ?? null;
  while (curr) {
    // Never hijack the outer ExpandedPlayer dialog scroll container
    if (curr.getAttribute("role") === "dialog") {
      return null;
    }
    const style = window.getComputedStyle(curr);
    if (
      (style.overflowY === "auto" || style.overflowY === "scroll") &&
      curr.scrollHeight > curr.clientHeight
    ) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

function SyncedLyricsLines({
  lines,
  offsetSec = 0,
  tone = "dark",
  large = false,
  isVi = false,
  karaokeEnabled = true,
}: {
  lines: SyncedLyricLine[];
  offsetSec?: number;
  tone?: LyricsPanelTone;
  large?: boolean;
  isVi?: boolean;
  karaokeEnabled?: boolean;
}) {
  const palette = getLyricsPalette(tone, large);
  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playbackStatus = usePlayerStore((s) => s.status);
  const requestSeek = usePlayerStore((s) => s.requestSeek);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const reduceBlur = useDesktopStore((s) => s.reduceBlur);
  const disableLyricBlur = reduceMotion || reduceBlur;

  const isTrackMatched = Boolean(
    currentTrack && (!progressTrackId || progressTrackId === currentTrack.id),
  );
  const activeTimeSec = isTrackMatched ? currentTimeSec : 0;
  const effectiveTimeMs = activeTimeSec * 1000 - offsetSec * 1000;
  const activeIndex = findActiveLyricIndex(lines, effectiveTimeMs);
  const activeLine = activeIndex >= 0 ? lines[activeIndex] ?? null : null;
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const karaokeActive = Boolean(
    karaokeEnabled && activeLine?.words && activeLine.words.length > 0,
  );
  const activeLineKey = activeLine
    ? `${currentTrack?.id ?? ""}:${activeIndex}:${activeLine.timeMs}`
    : "";

  useKaraokeWordSweep({
    wordRefs,
    words: activeLine?.words,
    lineKey: activeLineKey,
    currentTimeSec: activeTimeSec,
    offsetSec,
    playbackStatus,
    enabled: karaokeActive,
    reduceMotion,
    sungColor: palette.karaokeSung,
    upcomingColor: palette.karaokeUpcoming,
  });

  const listRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const unlockTimerRef = useRef<number | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);

  const scrollToActiveLine = (instant = false) => {
    const itemEl = activeItemRef.current;
    if (!itemEl) return;
    const scrollParent = findScrollParent(itemEl);
    if (!scrollParent) return;

    const parentRect = scrollParent.getBoundingClientRect();
    const itemRect = itemEl.getBoundingClientRect();
    const anchorOffset = Math.min(120, parentRect.height * 0.22);
    const rawTarget =
      scrollParent.scrollTop + (itemRect.top - parentRect.top) - anchorOffset;
    const maxScroll = Math.max(
      0,
      scrollParent.scrollHeight - scrollParent.clientHeight,
    );
    const targetTop = Math.min(maxScroll, Math.max(0, rawTarget));

    if (
      instant ||
      reduceMotion ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      scrollParent.scrollTop = targetTop;
      return;
    }

    const startTop = scrollParent.scrollTop;
    const delta = targetTop - startTop;
    if (Math.abs(delta) < 1) {
      return;
    }

    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }

    const durationMs = 460;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 4);
      scrollParent.scrollTop = startTop + delta * eased;
      if (t < 1) {
        scrollRafRef.current = requestAnimationFrame(step);
      } else {
        scrollRafRef.current = null;
      }
    };

    scrollRafRef.current = requestAnimationFrame(step);
  };

  // Reset scroll to top & unlock auto-scroll when switching tracks
  useEffect(() => {
    setScrollLocked(false);
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    const scrollParent = findScrollParent(listRef.current);
    if (scrollParent) {
      scrollParent.scrollTop = 0;
    }
  }, [currentTrack?.id]);

  // Pause auto-scroll briefly when user manually wheels/touches the lyrics container
  useEffect(() => {
    const scrollParent = findScrollParent(listRef.current);
    if (!scrollParent) return;

    const handleUserScroll = () => {
      setScrollLocked(true);
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      unlockTimerRef.current = window.setTimeout(() => {
        setScrollLocked(false);
        unlockTimerRef.current = null;
      }, 4500);
    };

    scrollParent.addEventListener("wheel", handleUserScroll, { passive: true });
    scrollParent.addEventListener("touchmove", handleUserScroll, { passive: true });
    return () => {
      scrollParent.removeEventListener("wheel", handleUserScroll);
      scrollParent.removeEventListener("touchmove", handleUserScroll);
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, [currentTrack?.id, lines.length]);

  useEffect(() => {
    if (activeIndex < 0 || scrollLocked) {
      return;
    }
    scrollToActiveLine();
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [activeIndex, scrollLocked]);

  return (
    <div
      ref={listRef}
      className={cn(
        "relative min-w-0 w-full space-y-4 overflow-x-hidden pt-6 pr-5 pl-3",
        large ? "pb-[62%]" : "pb-48",
      )}
    >
      {lines.map((line, index) => {
        const active = index === activeIndex;
        const useKaraokeForRow =
          active && karaokeEnabled && Boolean(line.words && line.words.length > 0);
        const distance = activeIndex >= 0 ? Math.abs(index - activeIndex) : 2;
        const targetSec = Math.max(0, (line.timeMs + offsetSec * 1000) / 1000);

        return (
          <button
            key={`${line.timeMs}-${index}`}
            ref={active ? activeItemRef : undefined}
            type="button"
            aria-current={active ? "true" : undefined}
            onClick={() => {
              setScrollLocked(false);
              requestSeek(targetSec, { fade: true });
            }}
            className={cn(
              "group mussy-focus-ring flex w-full items-baseline justify-between gap-3 rounded-[8px] px-1 py-1 text-left transition-[transform,opacity,color,filter] duration-[460ms] ease-[var(--ease-smooth-out)] active:scale-[0.98] motion-reduce:transition-none",
              palette.lineBase,
              useKaraokeForRow
                ? palette.activeKaraokeLine
                : active
                  ? palette.activeLine
                  : cn(
                      palette.inactiveColor,
                      getInactiveDistanceClass(distance, disableLyricBlur),
                    ),
            )}
          >
            {useKaraokeForRow && line.words ? (
              <span
                data-karaoke-line={line.wordTimingSource ?? "estimated"}
                className="min-w-0 flex-1 leading-[1.42]"
              >
                {line.words.map((word, wordIdx) => (
                  <Fragment key={`${wordIdx}-${word.startMs}`}>
                    <span
                      ref={(node) => {
                        wordRefs.current[wordIdx] = node;
                      }}
                      data-karaoke-word="true"
                      className="inline-block -mx-[0.04em] -my-[0.12em] px-[0.04em] py-[0.12em] will-change-transform transition-transform duration-150 ease-out"
                    >
                      {word.text}
                    </span>
                    {word.suffix ?? null}
                  </Fragment>
                ))}
              </span>
            ) : (
              <span className="min-w-0 flex-1">{line.text}</span>
            )}
            <span
              aria-hidden="true"
              className="font-mono-time shrink-0 text-[11px] font-medium tracking-normal opacity-0 transition-opacity duration-150 group-hover:opacity-65"
            >
              {formatDuration(targetSec)}
            </span>
          </button>
        );
      })}

      {scrollLocked && activeIndex >= 0 ? (
        <div className="pointer-events-none sticky bottom-4 z-20 flex justify-center pt-2">
          <button
            type="button"
            onClick={() => {
              if (unlockTimerRef.current !== null) {
                window.clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = null;
              }
              setScrollLocked(false);
              scrollToActiveLine();
            }}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-xl backdrop-blur-xl transition-transform duration-150 hover:scale-105 active:scale-95"
          >
            <ArrowDown size={13} strokeWidth={2} className="text-[var(--accent)]" />
            <span>{isVi ? "Về câu đang hát" : "Jump to active line"}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function LyricsPanelView({
  masked = false,
  tone = "dark",
}: {
  masked?: boolean;
  tone?: LyricsPanelTone;
} = {}) {
  const palette = getLyricsPalette(tone, masked);
  const { language, t } = useTranslation();
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const setCustomLyrics = useUserLibraryStore((s) => s.setCustomLyrics);
  const setLyricsOffset = useUserLibraryStore((s) => s.setLyricsOffset);
  const karaokeLyricsEnabled = useDesktopStore((s) => s.karaokeLyricsEnabled);
  const setKaraokeLyricsEnabled = useDesktopStore(
    (s) => s.setKaraokeLyricsEnabled,
  );

  const [overrideForTrack, setOverrideForTrack] = useState<{
    trackId: string;
    title: string;
    artist: string;
  } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toolsCollapsed, setToolsCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("mussy:lyrics-tools-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(null);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidates, setCandidates] = useState<LyricsCandidateItem[]>([]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftArtist, setDraftArtist] = useState("");
  const [draftPaste, setDraftPaste] = useState("");

  useEffect(() => {
    setPickerOpen(false);
    setSearchOpen(false);
    setPasteOpen(false);
    setActiveCandidateId(null);
    setCandidates([]);
  }, [currentTrack?.id]);

  const toggleToolsCollapsed = (collapsed: boolean) => {
    setToolsCollapsed(collapsed);
    if (collapsed) {
      setPickerOpen(false);
      setSearchOpen(false);
      setPasteOpen(false);
    }
    try {
      window.localStorage.setItem("mussy:lyrics-tools-collapsed", String(collapsed));
    } catch {
      // ignore
    }
  };

  const trackId = currentTrack?.id ?? null;
  const activeOverride =
    overrideForTrack && overrideForTrack.trackId === trackId
      ? overrideForTrack
      : null;

  const {
    loading,
    payload,
    customLyrics,
    customSynced,
    karaokeLines,
    hasExactWordTiming,
    offsetSec,
    hasSyncedLyrics,
    queryTitle,
    queryArtist,
  } = useTrackLyrics(currentTrack, {
    titleOverride: activeOverride?.title,
    artistOverride: activeOverride?.artist,
  });

  const stateCardClass =
    tone === "dark"
      ? "border-white/15 bg-white/[0.06] backdrop-blur-md"
      : tone === "panel"
        ? "border-[var(--rp-border)] bg-[var(--rp-surface)] backdrop-blur-md"
        : undefined;

  // Keyboard fine-sync shortcuts: `[` / `]` (±0.1s), `Shift+[` / `Shift+]` (±0.5s)
  useEffect(() => {
    if (!trackId || !hasSyncedLyrics) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "[" || event.key === "{") {
        event.preventDefault();
        setLyricsOffset(trackId, offsetSec - (event.shiftKey ? 0.5 : 0.1));
      } else if (event.key === "]" || event.key === "}") {
        event.preventDefault();
        setLyricsOffset(trackId, offsetSec + (event.shiftKey ? 0.5 : 0.1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [trackId, hasSyncedLyrics, offsetSec, setLyricsOffset]);

  if (!trackId) {
    return (
      <StateCard
        icon={Mic2}
        title={t.noSyncedLyrics}
        description={t.noSyncedLyricsEmptyDesc}
        className={stateCardClass}
      />
    );
  }

  const handleManualSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    setOverrideForTrack({
      trackId,
      title: draftTitle.trim(),
      artist: draftArtist.trim() || queryArtist,
    });
    setSearchOpen(false);
  };

  const handleSaveCustomLyrics = (e: FormEvent) => {
    e.preventDefault();
    setCustomLyrics(trackId, draftPaste);
    setPasteOpen(false);
  };

  const hasPlayableLyrics = Boolean(
    customLyrics ||
      (!loading &&
        payload?.found &&
        !payload.isInstrumental &&
        ((payload.format === "lrc" && payload.syncedLines.length > 0) ||
          Boolean(payload.plainText))),
  );

  return (
    <div className={cn("flex min-w-0 w-full flex-col gap-2.5", masked && "h-full min-h-0")}>
      <div
        className={cn(
          "shrink-0 border-b pb-2.5 transition-[padding] duration-200",
          palette.headerBorder,
        )}
      >
        {toolsCollapsed ? (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => toggleToolsCollapsed(false)}
              className={cn(
                "mussy-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,transform] duration-150 active:scale-95",
                palette.actionChip,
              )}
            >
              <SlidersHorizontal size={12} strokeWidth={1.7} />
              <span>{language === "vi" ? "Công cụ lời" : "Lyrics tools"}</span>
              {offsetSec !== 0 ? (
                <span className="font-mono-time font-bold text-[var(--accent)]">
                  {offsetSec > 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
                </span>
              ) : null}
            </button>
          </div>
        ) : null}

        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            toolsCollapsed
              ? "grid-rows-[0fr] opacity-0 pointer-events-none"
              : "grid-rows-[1fr] opacity-100",
          )}
        >
          <div className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {hasSyncedLyrics ? (
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] backdrop-blur-md",
                    palette.chip,
                  )}
                >
                  <span className={cn("mr-0.5 font-medium", palette.chipMuted)}>
                    {t.adjustOffset}
                  </span>
                  <button
                    type="button"
                    title={`${t.offsetSlower} (Shift + [)`}
                    onClick={() => trackId && setLyricsOffset(trackId, offsetSec - 0.5)}
                    className={cn(
                      "mussy-focus-ring font-mono-time rounded-full px-1.5 py-0.5 transition-colors",
                      palette.chipBtn,
                    )}
                  >
                    -0.5
                  </button>
                  <button
                    type="button"
                    title={`${t.offsetSlower} ([)`}
                    onClick={() => trackId && setLyricsOffset(trackId, offsetSec - 0.1)}
                    className={cn(
                      "mussy-focus-ring font-mono-time rounded-full px-1.5 py-0.5 transition-colors",
                      palette.chipBtn,
                    )}
                  >
                    -0.1
                  </button>
                  <span
                    className={cn(
                      "font-mono-time min-w-[38px] text-center font-bold",
                      offsetSec !== 0 ? "text-[var(--accent)]" : palette.offsetNeutral,
                    )}
                  >
                    {offsetSec > 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
                  </span>
                  <button
                    type="button"
                    title={`${t.offsetFaster} (])`}
                    onClick={() => trackId && setLyricsOffset(trackId, offsetSec + 0.1)}
                    className={cn(
                      "mussy-focus-ring font-mono-time rounded-full px-1.5 py-0.5 transition-colors",
                      palette.chipBtn,
                    )}
                  >
                    +0.1
                  </button>
                  <button
                    type="button"
                    title={`${t.offsetFaster} (Shift + ])`}
                    onClick={() => trackId && setLyricsOffset(trackId, offsetSec + 0.5)}
                    className={cn(
                      "mussy-focus-ring font-mono-time rounded-full px-1.5 py-0.5 transition-colors",
                      palette.chipBtn,
                    )}
                  >
                    +0.5
                  </button>
                  {offsetSec !== 0 ? (
                    <button
                      type="button"
                      title={t.offsetReset}
                      onClick={() => trackId && setLyricsOffset(trackId, 0)}
                      className={cn(
                        "mussy-focus-ring ml-0.5 flex h-4 w-4 items-center justify-center rounded-full transition-colors hover:text-[var(--status-negative)]",
                        palette.chipReset,
                      )}
                    >
                      <RotateCcw size={11} strokeWidth={2} />
                    </button>
                  ) : null}
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {hasSyncedLyrics ? (
                  <button
                    type="button"
                    aria-pressed={karaokeLyricsEnabled}
                    title={
                      hasExactWordTiming
                        ? t.karaokeWordExact
                        : t.karaokeWordEstimated
                    }
                    onClick={() =>
                      setKaraokeLyricsEnabled(!karaokeLyricsEnabled)
                    }
                    className={cn(
                      "mussy-focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,color,border-color,transform] duration-150 active:scale-95",
                      karaokeLyricsEnabled
                        ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]"
                        : palette.actionChip,
                    )}
                  >
                    <Sparkles size={12} strokeWidth={1.7} />
                    <span>{t.karaokeMode}</span>
                    {karaokeLyricsEnabled && hasExactWordTiming ? (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                      />
                    ) : null}
                  </button>
                ) : null}
                {isTauriRuntime() ? (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !pickerOpen;
                      setPickerOpen(next);
                      setSearchOpen(false);
                      setPasteOpen(false);
                      if (next && candidates.length === 0) {
                        setCandidatesLoading(true);
                        const dur =
                          usePlaybackProgressStore.getState().durationSec ||
                          currentTrack?.durationSec ||
                          0;
                        void searchLyricsCandidates(queryTitle, queryArtist, dur)
                          .then((list) => setCandidates(list))
                          .finally(() => setCandidatesLoading(false));
                      }
                    }}
                    className={cn(
                      "mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-95",
                      pickerOpen
                        ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]"
                        : palette.actionChip,
                    )}
                  >
                    <ListFilter size={12} strokeWidth={1.6} />
                    <span>{language === "vi" ? "Đổi bản lời" : "Switch version"}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(queryTitle);
                    setDraftArtist(queryArtist);
                    setSearchOpen((prev) => !prev);
                    setPasteOpen(false);
                    setPickerOpen(false);
                  }}
                  className={cn(
                    "mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-95",
                    searchOpen
                      ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]"
                      : palette.actionChip,
                  )}
                >
                  <Search size={12} strokeWidth={1.5} />
                  <span>{t.matchLyrics}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftPaste(customLyrics ?? "");
                    setPasteOpen((prev) => !prev);
                    setSearchOpen(false);
                    setPickerOpen(false);
                  }}
                  className={cn(
                    "mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-95",
                    pasteOpen
                      ? "border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]"
                      : palette.actionChip,
                  )}
                >
                  <Edit3 size={12} strokeWidth={1.5} />
                  <span>{customLyrics ? t.editPasted : t.pasteLyrics}</span>
                </button>
                <button
                  type="button"
                  aria-label={language === "vi" ? "Thu gọn công cụ" : "Collapse tools"}
                  title={language === "vi" ? "Thu gọn" : "Collapse"}
                  onClick={() => toggleToolsCollapsed(true)}
                  className={cn(
                    "mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium backdrop-blur-md transition-[background-color,color,transform] duration-150 active:scale-95",
                    palette.actionChip,
                  )}
                >
                  <ChevronUp size={12} strokeWidth={1.8} />
                  <span>{language === "vi" ? "Thu gọn" : "Hide"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smooth Animated Lyrics Version Picker */}
      <div
        aria-hidden={!pickerOpen || undefined}
        className={cn(
          "grid shrink-0 transition-[grid-template-rows,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          pickerOpen
            ? "grid-rows-[1fr] opacity-100"
            : "grid-rows-[0fr] opacity-0 pointer-events-none",
        )}
      >
        <div className="overflow-hidden">
          <div
            className={cn(
              "space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
              pickerOpen ? "translate-y-0 scale-100" : "-translate-y-1.5 scale-[0.985]",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                {language === "vi"
                  ? "Chọn nhanh bản lời (1, 2, 3, 4...)"
                  : "Quick-switch lyrics version"}
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {language === "vi" ? "Đóng" : t.cancel}
              </button>
            </div>
            {candidatesLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-[12px] text-[var(--text-muted)]">
                <Loader2 size={14} className="animate-spin" />
                <span>{language === "vi" ? "Đang tìm các bản lời..." : "Searching versions..."}</span>
              </div>
            ) : candidates.length === 0 ? (
              <p className="py-3 text-center text-[12px] text-[var(--text-muted)]">
                {language === "vi"
                  ? "Không tìm thấy thêm bản lời nào khác."
                  : "No alternative versions found."}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                  {candidates.map((cand, idx) => {
                    const selected = activeCandidateId === cand.id;
                    return (
                      <button
                        key={`quick-${cand.id}`}
                        type="button"
                        onClick={() => {
                          setActiveCandidateId(cand.id);
                          setCustomLyrics(trackId, cand.content);
                          setLyricsOffset(trackId, 0);
                        }}
                        className={cn(
                          "mussy-focus-ring cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-95",
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50 hover:text-[var(--text-primary)]",
                        )}
                      >
                        {language === "vi" ? `Bản ${idx + 1}` : `#${idx + 1}`}
                      </button>
                    );
                  })}
                </div>
                <ul className="max-h-[195px] space-y-1.5 overflow-y-auto pr-1">
                  {candidates.map((cand, idx) => {
                    const selected = activeCandidateId === cand.id;
                    return (
                      <li key={cand.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCandidateId(cand.id);
                            setCustomLyrics(trackId, cand.content);
                            setLyricsOffset(trackId, 0);
                            setPickerOpen(false);
                          }}
                          className={cn(
                            "mussy-focus-ring flex w-full cursor-pointer flex-col gap-0.5 rounded-[8px] border px-2.5 py-2 text-left transition-colors",
                            selected
                              ? "border-[var(--accent)]/70 bg-[var(--accent)]/10"
                              : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/65 hover:border-[var(--accent)]/50 hover:bg-[var(--bg-raised)]",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="shrink-0 rounded bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent)]">
                                {language === "vi" ? `Bản ${idx + 1}` : `#${idx + 1}`}
                              </span>
                              <span className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                                {cand.album || cand.title}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {cand.durationSec > 0 ? (
                                <span className="font-mono-time text-[10.5px] text-[var(--text-muted)]">
                                  {formatDuration(cand.durationSec)}
                                </span>
                              ) : null}
                              <span className="text-[9.5px] font-medium uppercase text-[var(--text-muted)]">
                                {cand.source === "netease" ? "NetEase" : "LRCLIB"}
                              </span>
                              <span className="rounded-full bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[var(--accent)]">
                                {cand.hasWordTiming || hasExactWordTimingTags(cand.content)
                                  ? "Karaoke"
                                  : cand.format === "lrc"
                                    ? "Sync"
                                    : "Text"}
                              </span>
                            </div>
                          </div>
                          <p className="truncate font-mono text-[10.5px] text-[var(--text-secondary)]">
                            {cand.preview}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Smooth Animated Search Form */}
      <div
        aria-hidden={!searchOpen || undefined}
        className={cn(
          "grid shrink-0 transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          searchOpen
            ? "grid-rows-[1fr] opacity-100"
            : "grid-rows-[0fr] opacity-0 pointer-events-none",
        )}
      >
        <div className="overflow-hidden">
          <form
            onSubmit={handleManualSearchSubmit}
            className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
          >
            <input
              type="text"
              aria-label="Lyrics track title"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={t.songTitlePlaceholder}
              className="mussy-focus-ring h-8 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 text-[12px] text-[var(--text-primary)]"
            />
            <input
              type="text"
              aria-label="Lyrics artist name"
              value={draftArtist}
              onChange={(e) => setDraftArtist(e.target.value)}
              placeholder={t.artistNamePlaceholder}
              className="mussy-focus-ring h-8 w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 text-[12px] text-[var(--text-primary)]"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSearchOpen(false)}
              >
                {t.cancel}
              </Button>
              <Button type="submit" variant="primary" size="sm">
                {t.retryLookup}
              </Button>
            </div>
          </form>
        </div>
      </div>

      {/* Smooth Animated Paste Form */}
      <div
        aria-hidden={!pasteOpen || undefined}
        className={cn(
          "grid shrink-0 transition-[grid-template-rows,opacity] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          pasteOpen
            ? "grid-rows-[1fr] opacity-100"
            : "grid-rows-[0fr] opacity-0 pointer-events-none",
        )}
      >
        <div className="overflow-hidden">
          <form
            onSubmit={handleSaveCustomLyrics}
            className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
          >
            <textarea
              aria-label="Custom lyrics text"
              rows={5}
              value={draftPaste}
              onChange={(e) => setDraftPaste(e.target.value)}
              placeholder={t.pasteLyricsPlaceholder}
              className="mussy-focus-ring w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-2.5 text-[12px] text-[var(--text-primary)]"
            />
            <div className="flex justify-between gap-2">
              {customLyrics ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCustomLyrics(trackId, null);
                    setActiveCandidateId(null);
                    setPasteOpen(false);
                  }}
                >
                  {t.clearCustom}
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" variant="primary" size="sm">
                {t.saveLyrics}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <div
        data-lyrics-scroll={masked ? "true" : undefined}
        className={cn(
          masked
            ? hasPlayableLyrics
              ? "lyrics-mask no-scrollbar flex-1 min-h-0 overflow-y-auto"
              : "no-scrollbar flex-1 min-h-0 overflow-y-auto pt-1"
            : "",
        )}
      >
        {customLyrics ? (
        <div className="space-y-3">
          {customSynced.length > 0 ? (
            <SyncedLyricsLines
              lines={karaokeLines}
              offsetSec={offsetSec}
              tone={tone}
              large={masked}
              isVi={language === "vi"}
              karaokeEnabled={karaokeLyricsEnabled}
            />
          ) : (
            <p
              className={cn(
                "whitespace-pre-line py-4 text-[16px] font-semibold leading-relaxed sm:text-[18px]",
                palette.plainText,
              )}
            >
              {customLyrics}
            </p>
          )}
          <p className="border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-muted)]">
            {t.customUserLyrics}
          </p>
        </div>
      ) : loading ? (
        <div
          aria-label="Loading lyrics"
          className={cn(
            "flex flex-col gap-6 px-2 py-8",
            palette.plainText,
          )}
        >
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="inline-flex items-center gap-1.5">
              <span
                className="animate-lyric-dot h-2 w-2 rounded-full bg-current"
                style={{ animationDelay: "0ms" }}
              />
              <span
                className="animate-lyric-dot h-2 w-2 rounded-full bg-current"
                style={{ animationDelay: "180ms" }}
              />
              <span
                className="animate-lyric-dot h-2 w-2 rounded-full bg-current"
                style={{ animationDelay: "360ms" }}
              />
            </span>
            <span className="text-[13px] font-medium opacity-65">
              {language === "vi" ? "Đang đồng bộ lời bài hát..." : "Syncing lyrics..."}
            </span>
          </div>

          <div aria-hidden="true" className="space-y-4">
            <div className="h-5 w-[72%] rounded-full bg-current opacity-[0.14] animate-pulse" />
            <div
              className="h-5 w-[88%] rounded-full bg-current opacity-[0.1] animate-pulse"
              style={{ animationDelay: "120ms" }}
            />
            <div
              className="h-5 w-[60%] rounded-full bg-current opacity-[0.07] animate-pulse"
              style={{ animationDelay: "240ms" }}
            />
            <div
              className="h-5 w-[78%] rounded-full bg-current opacity-[0.045] animate-pulse"
              style={{ animationDelay: "360ms" }}
            />
          </div>
        </div>
      ) : !payload || !payload.found ? (
        <StateCard
          icon={Mic2}
          title={t.noSyncedLyrics}
          description={t.noSyncedLyricsNotFoundDesc}
          className={stateCardClass}
        />
      ) : payload.isInstrumental ? (
        <StateCard
          icon={Mic2}
          title={t.instrumentalTrack}
          description={t.instrumentalTrackDesc}
          className={stateCardClass}
        />
      ) : (
        <div className="space-y-4">
          {payload.format === "lrc" &&
          karaokeLines.length > 0 ? (
            <SyncedLyricsLines
              lines={karaokeLines}
              offsetSec={offsetSec}
              tone={tone}
              large={masked}
              isVi={language === "vi"}
              karaokeEnabled={karaokeLyricsEnabled}
            />
          ) : payload.plainText ? (
            <p
              className={cn(
                "whitespace-pre-line py-4 text-[16px] font-semibold leading-relaxed sm:text-[18px]",
                palette.plainText,
              )}
            >
              {payload.plainText}
            </p>
          ) : (
            <StateCard
              icon={Mic2}
              title={t.noSyncedLyrics}
              description={t.noSyncedLyricsNotFoundDesc}
              className={stateCardClass}
            />
          )}
        </div>
      )}
      </div>
    </div>
  );
}
