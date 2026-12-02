import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Keyboard, Layers, Maximize2, PictureInPicture2, Subtitles } from "lucide-react";
import { EfficiencyGauge } from "@/components/playground/EfficiencyGauge";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import type { AppScreenId } from "@/data/app-screens";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";

interface FeatureShowcaseProps {
  onOpenLightbox: (id: AppScreenId, isLightHome?: boolean) => void;
}

export function FeatureShowcase({ onOpenLightbox }: FeatureShowcaseProps) {
  const { t } = useLanguage();
  const [secondaryTab, setSecondaryTab] = useState<"explore" | "settings">("explore");

  const secondaryImage =
    secondaryTab === "explore"
      ? "./screenshots/explore-dark.png"
      : "./screenshots/settings-dark.png";

  const secondaryAlt =
    secondaryTab === "explore"
      ? t.showcase.row2.tabExplore
      : t.showcase.row2.tabSettings;

  return (
    <section
      id="experience"
      className="border-t border-[var(--border-hairline)] px-5 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl"
        >
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.75rem] sm:leading-[1.1]">
            {t.showcase.headingLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.showcase.headingAccent}
            </span>
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
            {t.showcase.subtitle}
          </p>
        </motion.div>

        {/* Row 1: Real Fullscreen Player & Synced Lyrics Screenshot + Editorial Highlights */}
        <div className="mt-14 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <motion.div
            initial={{ opacity: 0.92, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <button
              type="button"
              onClick={() => onOpenLightbox("player")}
              aria-label={`${t.showcase.zoomLabel}: ${t.showcase.row1.title}`}
              className="group relative block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[#0E0E11] text-left shadow-[var(--shadow-stage)]"
            >
              <img
                src="./screenshots/player-dark.png"
                alt={t.showcase.row1.title}
                loading="lazy"
                className="aspect-[1280/820] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
              <span className="pointer-events-none absolute right-3.5 bottom-3.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                <Maximize2 size={11} />
                <span>{t.showcase.zoomLabel}</span>
              </span>
            </button>
          </motion.div>

          <div className="space-y-5 lg:col-span-5">
            <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[1.75rem] sm:leading-tight">
              {t.showcase.row1.title}
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              {t.showcase.row1.description}
            </p>

            <ul className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
              {t.showcase.row1.bullets.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Row 2: Reversed Split — Explore / Settings Real Screenshots + YouTube Music Sync */}
        <div className="mt-20 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="order-2 space-y-5 lg:order-1 lg:col-span-5">
            <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[1.75rem] sm:leading-tight">
              {t.showcase.row2.title}
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              {t.showcase.row2.description}
            </p>

            <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
              {(["explore", "settings"] as const).map((tab) => {
                const active = secondaryTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSecondaryTab(tab)}
                    aria-pressed={active}
                    className={cn(
                      "relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "text-[var(--cta-ink)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="showcase-secondary-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--cta-bg)]"
                      />
                    )}
                    {tab === "explore"
                      ? t.showcase.row2.tabExplore
                      : t.showcase.row2.tabSettings}
                  </button>
                );
              })}
            </div>

            <ul className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
              {t.showcase.row2.bullets.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <motion.div
            initial={{ opacity: 0.92, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="order-1 lg:order-2 lg:col-span-7"
          >
            <button
              type="button"
              onClick={() => onOpenLightbox(secondaryTab)}
              aria-label={`${t.showcase.zoomLabel}: ${secondaryAlt}`}
              className="group relative block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[#0E0E11] text-left shadow-[var(--shadow-stage)]"
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={secondaryTab}
                  src={secondaryImage}
                  alt={secondaryAlt}
                  loading="lazy"
                  initial={{ opacity: 0.25, scale: 1.015 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.25, scale: 0.992 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="aspect-[1280/820] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                />
              </AnimatePresence>
              <span className="pointer-events-none absolute right-3.5 bottom-3.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                <Maximize2 size={11} />
                <span>{t.showcase.zoomLabel}</span>
              </span>
            </button>
          </motion.div>
        </div>

        {/* Row 3: Desktop Suite Specs + Native Tauri v2 Efficiency Gauge */}
        <div className="mt-20 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <SpotlightCard className="p-6 sm:p-7 lg:col-span-5">
            <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              {t.showcase.desktopSuite.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {t.showcase.desktopSuite.description}
            </p>

            <div className="mt-6 divide-y divide-[var(--border-hairline)]">
              <div className="flex items-start gap-3 pb-4">
                <PictureInPicture2 size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.showcase.desktopSuite.widgetTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t.showcase.desktopSuite.widgetBody}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 py-4">
                <Subtitles size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.showcase.desktopSuite.lyricsTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t.showcase.desktopSuite.lyricsBody}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 py-4">
                <Keyboard size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.showcase.desktopSuite.hotkeysTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t.showcase.desktopSuite.hotkeysBody}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["Ctrl+Alt+Space", "Ctrl+Alt+→", "Ctrl+Alt+W", "Ctrl+Alt+L"].map((combo) => (
                      <kbd
                        key={combo}
                        className="font-mono-code rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
                      >
                        {combo}
                      </kbd>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-4">
                <Layers size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.showcase.desktopSuite.lightDarkTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t.showcase.desktopSuite.lightDarkBody}
                  </p>
                </div>
              </div>
            </div>
          </SpotlightCard>

          <div className="lg:col-span-7">
            <EfficiencyGauge />
          </div>
        </div>
      </div>
    </section>
  );
}
