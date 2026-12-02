import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EyeOff, Lock, Unlock } from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useDemoPlayer } from "@/hooks/useDemoPlayer";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";

export function MiniLyricsLab() {
  const { activeLyric, nextLyric, currentTrack, miniLyricsVisible, toggleMiniLyrics } =
    useDemoPlayer();
  const { lang, t } = useLanguage();
  const [fontSize, setFontSize] = useState(21);
  const [opacity, setOpacity] = useState(92);
  const [clickThrough, setClickThrough] = useState(true);

  return (
    <SpotlightCard className="p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            {t.playground.lyrics.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.playground.lyrics.description}
          </p>
        </div>
      </div>

      {/* Simulated Wallpaper Stage with Floating Lyrics */}
      <div className="relative mt-5 flex min-h-[156px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[#0B0B0E] px-5 py-6 text-center">
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(80% 90% at 30% 20%, ${currentTrack.ambientDark}, transparent 70%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-all duration-700"
        />

        {/* Subtle status pill */}
        <span className="font-mono-code absolute top-2.5 left-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/8 px-2 py-0.5 text-[10px] text-white/75">
          {clickThrough ? <Lock size={10} /> : <Unlock size={10} />}
          <span>{clickThrough ? t.playground.lyrics.clickThrough : "Drag"}</span>
        </span>

        {miniLyricsVisible ? (
          <div
            style={{ opacity: opacity / 100 }}
            className="relative z-10 max-w-full transition-opacity duration-200"
          >
            <AnimatePresence mode="wait">
              <motion.p
                key={`${currentTrack.id}-${activeLyric.timeSec}-${lang}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  fontSize: `${fontSize}px`,
                  textShadow: "0 2px 14px rgba(0,0,0,0.92)",
                }}
                className="leading-snug font-bold tracking-[-0.02em] text-white"
              >
                {activeLyric[lang]}
              </motion.p>
            </AnimatePresence>
            {nextLyric && (
              <p
                style={{ fontSize: `${Math.max(12, Math.round(fontSize * 0.65))}px` }}
                className="mt-1.5 font-medium text-white/55"
              >
                {nextLyric[lang]}
              </p>
            )}
          </div>
        ) : (
          <div className="relative z-10 flex flex-col items-center gap-2 text-xs text-white/60">
            <EyeOff size={18} />
            <button
              type="button"
              onClick={toggleMiniLyrics}
              className="cursor-pointer rounded-full border border-white/20 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/10"
            >
              {t.playground.hotkeys.actions.lyrics}
            </button>
          </div>
        )}
      </div>

      {/* Interactive Controls */}
      <div className="mt-5 space-y-3.5">
        <div className="grid grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">{t.playground.lyrics.fontSize}</span>
              <span className="font-mono-code text-[11px] text-[var(--text-primary)]">
                {fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={28}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="studio-range"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">{t.playground.lyrics.opacity}</span>
              <span className="font-mono-code text-[11px] text-[var(--text-primary)]">
                {opacity}%
              </span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="studio-range"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setClickThrough((v) => !v)}
          aria-pressed={clickThrough}
          className={cn(
            "flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors",
            clickThrough
              ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--text-primary)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]",
          )}
        >
          <span className="flex items-center gap-2 font-medium">
            {clickThrough ? (
              <Lock size={13} className="text-[var(--accent)]" />
            ) : (
              <Unlock size={13} />
            )}
            <span>
              {clickThrough
                ? t.playground.lyrics.clickThroughOn
                : t.playground.lyrics.clickThroughOff}
            </span>
          </span>
        </button>

        <p className="text-[11.5px] text-[var(--text-muted)]">
          {t.playground.lyrics.autoHideNote}
        </p>
      </div>
    </SpotlightCard>
  );
}
