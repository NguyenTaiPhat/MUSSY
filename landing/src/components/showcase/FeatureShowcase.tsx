import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Download,
  Keyboard,
  Layers,
  Maximize2,
  PictureInPicture2,
  Smartphone,
  Subtitles,
} from "lucide-react";
import { EfficiencyGauge } from "@/components/playground/EfficiencyGauge";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { AndroidIcon } from "@/components/ui/PlatformIcons";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { MOBILE_SCREENS, type AppScreenId, type MobileScreenId } from "@/data/app-screens";
import { ANDROID_LATEST_RELEASE } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

interface FeatureShowcaseProps {
  onOpenLightbox: (id: AppScreenId, isLightHome?: boolean) => void;
  onDownloadAndroidApk: () => void;
}

export function FeatureShowcase({
  onOpenLightbox,
  onDownloadAndroidApk,
}: FeatureShowcaseProps) {
  const { lang, t } = useLanguage();
  const [secondaryTab, setSecondaryTab] = useState<"explore" | "settings">("explore");
  const [mobileTab, setMobileTab] = useState<MobileScreenId>("mobile-explore");

  const secondaryImage =
    secondaryTab === "explore"
      ? "./screenshots/explore-dark.png"
      : "./screenshots/settings-dark.png";

  const secondaryAlt =
    secondaryTab === "explore"
      ? t.showcase.row2.tabExplore
      : t.showcase.row2.tabSettings;

  const activeMobileIdx = Math.max(
    0,
    MOBILE_SCREENS.findIndex((s) => s.id === mobileTab),
  );
  const activeMobile = MOBILE_SCREENS[activeMobileIdx] ?? MOBILE_SCREENS[0]!;
  const companionMobile =
    MOBILE_SCREENS[(activeMobileIdx + 1) % MOBILE_SCREENS.length] ?? MOBILE_SCREENS[1]!;
  const apkSize = formatBytes(ANDROID_LATEST_RELEASE.asset.sizeBytes);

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

        {/* Row 2: Reversed Split — Explore / Widgets & Settings Real Screenshots */}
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

        {/* Row 3: Native Android Mobile App Showcase (Real Phone Captures) */}
        <div
          id="mobile-demo"
          className="mt-24 grid grid-cols-1 items-center gap-10 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/70 p-6 sm:p-8 lg:grid-cols-12 lg:p-10"
        >
          <div className="relative flex items-center justify-center py-4 lg:col-span-6">
            {/* Soft Studio Coral Glow behind Phone Pair */}
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(60% 60% at 50% 50%, ${activeMobile.ambientDark}, transparent 74%)`,
              }}
              className="pointer-events-none absolute inset-0 transition-all duration-500"
            />

            <div className="relative flex items-center justify-center">
              {/* Primary Interactive Phone Mockup */}
              <button
                type="button"
                onClick={() => onOpenLightbox(activeMobile.id)}
                aria-label={`${t.showcase.zoomLabel}: ${activeMobile.title[lang]}`}
                className="group relative z-20 w-[236px] cursor-zoom-in overflow-hidden rounded-[34px] border-[3px] border-white/25 bg-[#0A0A0E] p-2 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.85)] sm:w-[258px]"
              >
                <div className="relative overflow-hidden rounded-[26px] bg-black">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={activeMobile.id}
                      src={activeMobile.darkImage}
                      alt={activeMobile.title[lang]}
                      loading="lazy"
                      initial={{ opacity: 0.25, x: 14 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0.25, x: -14 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="aspect-[9/20] w-full object-cover"
                    />
                  </AnimatePresence>

                  <span className="pointer-events-none absolute right-2.5 bottom-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/75 px-2.5 py-1 text-[10.5px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                    <Maximize2 size={10} />
                    <span>{t.showcase.zoomLabel}</span>
                  </span>
                </div>
              </button>

              {/* Tilted Companion Phone Behind Right */}
              <button
                type="button"
                onClick={() => setMobileTab(companionMobile.id as MobileScreenId)}
                aria-label={companionMobile.label[lang]}
                className="relative -ml-10 hidden w-[190px] translate-y-6 rotate-6 cursor-pointer overflow-hidden rounded-[28px] border-2 border-white/15 bg-[#0A0A0E] p-1.5 opacity-80 shadow-2xl transition-all duration-300 hover:translate-y-4 hover:opacity-100 sm:block"
              >
                <img
                  src={companionMobile.darkImage}
                  alt={companionMobile.title[lang]}
                  loading="lazy"
                  className="aspect-[9/20] w-full rounded-[21px] object-cover"
                />
              </button>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[var(--status-ready-soft)] px-3 py-1 text-xs font-semibold text-[var(--status-ready)]">
              <Smartphone size={13} />
              <span>{t.showcase.mobileRow.badge}</span>
            </span>

            <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[1.85rem] sm:leading-tight">
              {t.showcase.mobileRow.title}
            </h3>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              {t.showcase.mobileRow.description}
            </p>

            {/* 5-Screen Mobile Demo Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              {MOBILE_SCREENS.map((screen) => {
                const active = mobileTab === screen.id;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMobileTab(screen.id as MobileScreenId)}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {screen.label[lang]}
                  </button>
                );
              })}
            </div>

            <ul className="space-y-3 border-t border-[var(--border-hairline)] pt-5">
              {t.showcase.mobileRow.bullets.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--status-ready-soft)] text-[var(--status-ready)]">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>

            <div className="pt-1">
              <MagneticButton
                type="button"
                onClick={onDownloadAndroidApk}
                className="inline-flex items-center gap-2.5 rounded-full bg-[var(--accent)] px-5 py-3 text-xs font-semibold text-[var(--accent-ink)] transition-all hover:brightness-110 sm:text-sm"
              >
                <AndroidIcon size={16} />
                <span>{t.showcase.mobileRow.downloadCta}</span>
                <span className="font-mono-code rounded-full bg-black/15 px-2 py-0.5 text-[11px]">
                  {ANDROID_LATEST_RELEASE.tag} · {apkSize}
                </span>
                <Download size={14} />
              </MagneticButton>
            </div>
          </div>
        </div>

        {/* Row 4: Desktop Suite Specs + Native Tauri v2 Efficiency Gauge */}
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
