import { useRef, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import {
  Compass,
  Heart,
  Home,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { SpectrumCanvas } from "@/components/hero/SpectrumCanvas";
import { MussyLogo } from "@/components/ui/MussyLogo";
import { useDemoPlayer } from "@/hooks/useDemoPlayer";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

export function InteractiveAppStage() {
  const {
    tracks,
    currentIndex,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    repeatMode,
    activeLyric,
    togglePlay,
    selectTrack,
    nextTrack,
    prevTrack,
    seek,
    cycleRepeat,
    analyserRef,
  } = useDemoPlayer();
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const prefersReduced = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 190, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 190, damping: 24 });

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== "mouse" || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(px * 6);
    rawRotateX.set(py * -5);
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const ambientColor = theme === "dark" ? currentTrack.ambientDark : currentTrack.ambientLight;

  const sidebarItems = [
    { icon: Home, label: t.stage.navHome, active: true },
    { icon: Compass, label: t.stage.navExplore, active: false },
    { icon: Heart, label: t.stage.navLiked, active: false },
    { icon: ListMusic, label: t.stage.navPlaylists, active: false },
  ];

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: "1200px" }}
      className="relative mx-auto mt-12 w-full max-w-5xl"
    >
      {/* Calibrated Track-Synced Ambient Halo */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(62% 58% at 50% 42%, ${ambientColor}, transparent 74%)`,
        }}
        className="pointer-events-none absolute -inset-x-10 -inset-y-12 -z-10 transition-all duration-700"
      />

      <motion.div
        style={
          prefersReduced
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: "preserve-3d",
              }
        }
        className="overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-stage)]"
      >
        {/* Frameless Tauri Desktop Window TitleBar */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-void)] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <MussyLogo size={20} />
            <span className="text-xs font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Mussy Desktop
            </span>
            <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
              · {t.stage.windowSubtitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-code hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10.5px] text-[var(--text-secondary)] sm:inline-flex">
              <span
                style={{ backgroundColor: currentTrack.accentHex }}
                className="h-1.5 w-1.5 rounded-full transition-colors duration-500"
              />
              {isPlaying ? t.stage.playingStatus : t.stage.pausedStatus}
            </span>

            <div aria-hidden="true" className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]/70" />
            </div>
          </div>
        </div>

        {/* Main Simulated Mussy Desktop Body */}
        <div className="relative grid grid-cols-1 lg:grid-cols-[204px_1fr]">
          {/* Dynamic inner tint matching current track */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(75% 75% at 78% 12%, ${ambientColor}, transparent 68%)`,
            }}
            className="pointer-events-none absolute inset-0 transition-all duration-700"
          />

          {/* Sidebar */}
          <aside className="relative z-10 hidden border-r border-[var(--border-hairline)] bg-[var(--bg-void)]/70 p-3.5 lg:flex lg:flex-col lg:justify-between">
            <div className="space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                      item.active
                        ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)]",
                    )}
                  >
                    <Icon size={14} strokeWidth={1.7} />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 p-3">
              <div className="flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                <span>{t.stage.ambientLabel}</span>
                <span
                  style={{ backgroundColor: currentTrack.accentHex }}
                  className="h-2 w-2 rounded-full transition-colors duration-500"
                />
              </div>
              <p className="font-mono-code mt-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                {currentTrack.accentHex} · {currentTrack.bpm} BPM
              </p>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="relative z-10 flex flex-col justify-between p-4 sm:p-6">
            {/* Active Cinema Track Banner */}
            <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[116px_1fr]">
              <div className="relative mx-auto h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-void)] sm:mx-0">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={currentTrack.id}
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full object-cover"
                  />
                </AnimatePresence>
              </div>

              <div className="min-w-0 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span className="font-mono-code rounded-md border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]">
                    0{currentIndex + 1} / 0{tracks.length}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {currentTrack.album}
                  </span>
                </div>

                <h3 className="mt-1.5 truncate text-xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-2xl">
                  {currentTrack.title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)]">{currentTrack.artist}</p>

                {/* Real-time Synced Lyric Line */}
                <div className="mt-3 min-h-[26px]">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={`${currentTrack.id}-${activeLyric.timeSec}-${lang}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="text-xs font-medium text-[var(--text-primary)] sm:text-[13px]"
                    >
                      “{activeLyric[lang]}”
                    </motion.p>
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Live 60fps Audio Spectrum Visualizer */}
            <div className="mt-5 flex items-end gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-void)]/65 px-4 py-3">
              <SpectrumCanvas
                isPlaying={isPlaying}
                accentHex={currentTrack.accentHex}
                analyserRef={analyserRef}
                className="h-11 w-full"
              />
              <div className="hidden shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)] sm:flex">
                <Volume2 size={13} />
                <span>{t.stage.muteHint}</span>
              </div>
            </div>

            {/* Horizontal YouTube Music-Style Track Shelf */}
            <div className="mt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t.stage.shelfTitle}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {t.stage.listenPrompt}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {tracks.map((track, idx) => {
                  const selected = idx === currentIndex;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => selectTrack(idx, true)}
                      aria-pressed={selected}
                      className={cn(
                        "group flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-all duration-200",
                        selected
                          ? "border-[var(--border-strong)] bg-[var(--bg-raised)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)]/70",
                      )}
                    >
                      <img
                        src={track.coverUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {track.title}
                        </p>
                        <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                          {track.artist}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Player Dock (Studio Timecode Strip) */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-void)] px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-center gap-2 sm:justify-start">
              <button
                type="button"
                onClick={prevTrack}
                aria-label="Previous track"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <SkipBack size={15} />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause demo audio" : "Play demo audio"}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-ink)] transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} className="translate-x-[1px]" />}
              </button>

              <button
                type="button"
                onClick={nextTrack}
                aria-label="Next track"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <SkipForward size={15} />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                aria-label={
                  repeatMode === "one"
                    ? t.stage.repeatOne
                    : repeatMode === "all"
                      ? t.stage.repeatAll
                      : t.stage.repeatOff
                }
                title={
                  repeatMode === "one"
                    ? t.stage.repeatOne
                    : repeatMode === "all"
                      ? t.stage.repeatAll
                      : t.stage.repeatOff
                }
                className={cn(
                  "flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors",
                  repeatMode === "off"
                    ? "text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                    : "bg-[var(--accent-soft)] text-[var(--accent)]",
                )}
              >
                {repeatMode === "one" ? <Repeat1 size={15} /> : <Repeat size={15} />}
              </button>
            </div>

            {/* Precision Timecode Scrubber */}
            <div className="flex flex-1 items-center gap-3 sm:max-w-lg">
              <span className="font-mono-code w-10 text-right text-[11px] text-[var(--text-secondary)]">
                {formatDuration(currentTime)}
              </span>

              <div className="relative flex flex-1 items-center">
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seek(Number(e.target.value))}
                  aria-label="Seek demo audio position"
                  style={{
                    background: `linear-gradient(to right, ${currentTrack.accentHex} ${progressPct}%, var(--border-strong) ${progressPct}%)`,
                  }}
                  className="studio-range"
                />
              </div>

              <span className="font-mono-code w-10 text-[11px] text-[var(--text-muted)]">
                {formatDuration(duration)}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
