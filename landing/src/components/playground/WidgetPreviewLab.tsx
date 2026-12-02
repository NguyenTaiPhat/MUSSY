import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Pause,
  Pin,
  PinOff,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useDemoPlayer, type WidgetStyle } from "@/hooks/useDemoPlayer";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

const STYLES: WidgetStyle[] = ["card", "compact", "vinyl"];

export function WidgetPreviewLab() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    repeatMode,
    activeLyric,
    widgetStyle,
    setWidgetStyle,
    togglePlay,
    nextTrack,
    prevTrack,
    cycleRepeat,
  } = useDemoPlayer();
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const [pinned, setPinned] = useState(true);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const ambientBg =
    theme === "dark" ? currentTrack.ambientDark : currentTrack.ambientLight;

  return (
    <SpotlightCard className="p-6 sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-md">
          <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            {t.playground.widget.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.playground.widget.description}
          </p>
        </div>

        {/* 3-mode Spring Pill Switcher */}
        <div
          role="tablist"
          aria-label="Desktop widget styles"
          className="relative inline-flex shrink-0 self-start rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1"
        >
          {STYLES.map((mode) => {
            const active = widgetStyle === mode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setWidgetStyle(mode)}
                className={cn(
                  "relative z-10 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "text-[var(--cta-ink)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="widget-mode-pill"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--cta-bg)]"
                  />
                )}
                {t.playground.widget.modes[mode]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Floating Desktop Viewport */}
      <div className="relative mt-6 flex min-h-[268px] items-center justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-void)] px-4 py-7">
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(60% 65% at 50% 45%, ${ambientBg}, transparent 75%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-all duration-700"
        />

        {/* Pin indicator pill */}
        <button
          type="button"
          onClick={() => setPinned((p) => !p)}
          aria-pressed={pinned}
          className={cn(
            "absolute top-3 right-3 z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
            pinned
              ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          {pinned ? <Pin size={11} /> : <PinOff size={11} />}
          <span>{pinned ? t.playground.widget.pinned : t.playground.widget.unpinned}</span>
        </button>

        <AnimatePresence mode="wait">
          {widgetStyle === "card" && (
            <motion.div
              key="widget-card"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-[356px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-4 shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                    {currentTrack.title}
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {currentTrack.artist}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[var(--accent)]">
                    {activeLyric[lang]}
                  </p>
                </div>
              </div>

              {/* Mini Scrubber */}
              <div className="mt-3.5 flex items-center gap-2">
                <span className="font-mono-code text-[10px] text-[var(--text-muted)]">
                  {formatDuration(currentTime)}
                </span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--border-strong)]">
                  <div
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: currentTrack.accentHex,
                    }}
                    className="h-full rounded-full transition-[width] duration-150"
                  />
                </div>
                <span className="font-mono-code text-[10px] text-[var(--text-muted)]">
                  {formatDuration(duration)}
                </span>
              </div>

              {/* Controls */}
              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Toggle repeat"
                  className={cn(
                    "flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors",
                    repeatMode === "off"
                      ? "text-[var(--text-muted)] hover:bg-[var(--bg-raised)]"
                      : "bg-[var(--accent-soft)] text-[var(--accent)]",
                  )}
                >
                  {repeatMode === "one" ? <Repeat1 size={14} /> : <Repeat size={14} />}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Widget previous"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                  >
                    <SkipBack size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label="Widget play pause"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                  >
                    {isPlaying ? <Pause size={15} /> : <Play size={15} className="translate-x-[1px]" />}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Widget next"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                  >
                    <SkipForward size={14} />
                  </button>
                </div>

                <span className="font-mono-code text-[10px] text-[var(--text-muted)]">
                  {t.playground.widget.alwaysOnTop}
                </span>
              </div>
            </motion.div>
          )}

          {widgetStyle === "compact" && (
            <motion.div
              key="widget-compact"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-[390px] overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center gap-3">
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                    {currentTrack.title}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {currentTrack.artist}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Compact previous"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
                  >
                    <SkipBack size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label="Compact play pause"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} className="translate-x-[1px]" />}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Compact next"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
                  >
                    <SkipForward size={13} />
                  </button>
                </div>
              </div>
              <div className="absolute right-6 bottom-0 left-6 h-[2px] overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: currentTrack.accentHex,
                  }}
                  className="h-full transition-[width] duration-150"
                />
              </div>
            </motion.div>
          )}

          {widgetStyle === "vinyl" && (
            <motion.div
              key="widget-vinyl"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex w-[238px] flex-col items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-4 text-center shadow-2xl backdrop-blur-xl"
            >
              {/* Spinning Vinyl Platter */}
              <div className="relative flex h-32 w-32 items-center justify-center rounded-full border border-white/10 bg-[#121214] shadow-inner">
                <div
                  style={{ animationPlayState: isPlaying ? "running" : "paused" }}
                  className="animate-vinyl relative flex h-[116px] w-[116px] items-center justify-center rounded-full border border-white/10 bg-[radial-gradient(circle,#26262a_0%,#141417_48%,#1d1d21_66%,#101012_100%)]"
                >
                  <img
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    className="h-14 w-14 rounded-full border-2 border-[#0F0F10] object-cover"
                  />
                  <span className="absolute h-2.5 w-2.5 rounded-full bg-[#0F0F10] ring-1 ring-white/25" />
                </div>
              </div>

              <p className="mt-3 max-w-full truncate text-xs font-bold text-[var(--text-primary)]">
                {currentTrack.title}
              </p>
              <p className="max-w-full truncate text-[11px] text-[var(--text-secondary)]">
                {currentTrack.artist}
              </p>

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={prevTrack}
                  aria-label="Vinyl previous"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
                >
                  <SkipBack size={13} />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="Vinyl play pause"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-ink)]"
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} className="translate-x-[1px]" />}
                </button>
                <button
                  type="button"
                  onClick={nextTrack}
                  aria-label="Vinyl next"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
                >
                  <SkipForward size={13} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </SpotlightCard>
  );
}
