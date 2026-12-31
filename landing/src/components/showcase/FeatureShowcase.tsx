import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Download,
  Keyboard,
  Layers,
  Maximize2,
  PictureInPicture2,
  Subtitles,
} from "lucide-react";
import { EfficiencyGauge } from "@/components/playground/EfficiencyGauge";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { PhoneMockup } from "@/components/ui/PhoneMockup";
import { AndroidIcon } from "@/components/ui/PlatformIcons";
import {
  APP_SCREENS,
  MOBILE_SCREENS,
  getScreenImage,
  type AppScreenId,
  type MobileScreenId,
} from "@/data/app-screens";
import { ANDROID_LATEST_RELEASE } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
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
  const { theme } = useTheme();
  const [secondaryTab, setSecondaryTab] = useState<"explore" | "settings">("explore");
  const [mobileTab, setMobileTab] = useState<MobileScreenId>("mobile-explore");

  const playerScreen = APP_SCREENS.find((s) => s.id === "player") ?? APP_SCREENS[1]!;
  const secondaryScreen =
    APP_SCREENS.find((s) => s.id === secondaryTab) ?? APP_SCREENS[2]!;
  const playerImage = getScreenImage(playerScreen, theme);
  const secondaryImage = getScreenImage(secondaryScreen, theme);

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
  const mobileAmbient =
    theme === "dark" ? activeMobile.ambientDark : activeMobile.ambientLight;

  return (
    <section
      id="experience"
      className="border-t border-[var(--border-hairline)] px-5 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.85rem] sm:leading-[1.08]">
            {t.showcase.headingLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.showcase.headingAccent}
            </span>
          </h2>
          <p className="mt-5 text-pretty text-[15.5px] leading-[1.7] text-[var(--text-secondary)]">
            {t.showcase.subtitle}
          </p>
        </div>

        {/* Spread 1: Desktop Cinema Player & Liquid Aurora */}
        <div className="mt-16 grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <div className="studio-plinth rounded-[20px] p-3 sm:p-5">
              <div className="desktop-chassis group overflow-hidden rounded-[15px] p-[4px]">
                <button
                  type="button"
                  onClick={() => onOpenLightbox("player")}
                  aria-label={`${t.showcase.zoomLabel}: ${t.showcase.row1.title}`}
                  className="relative block w-full cursor-zoom-in overflow-hidden rounded-[11px] bg-[#0B0A09] text-left"
                >
                  <img
                    src={playerImage}
                    alt={t.showcase.row1.title}
                    loading="lazy"
                    className="aspect-[1280/820] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.015]"
                  />
                  <span className="pointer-events-none absolute right-3.5 bottom-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/72 px-3 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                    <Maximize2 size={11} />
                    <span>{t.showcase.zoomLabel}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[1.85rem] sm:leading-[1.18]">
              {t.showcase.row1.title}
            </h3>
            <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)]">
              {t.showcase.row1.description}
            </p>

            <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {t.showcase.row1.bullets.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 py-3.5 text-sm leading-relaxed text-[var(--text-primary)]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Spread 2: Discovery, 4 Full-Bleed Desktop Widgets & Settings */}
        <div className="mt-24 grid grid-cols-1 items-center gap-10 border-t border-[var(--border-hairline)] pt-24 lg:grid-cols-12 lg:gap-12">
          <div className="order-2 space-y-6 lg:order-1 lg:col-span-5">
            <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[1.85rem] sm:leading-[1.18]">
              {t.showcase.row2.title}
            </h3>
            <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)]">
              {t.showcase.row2.description}
            </p>

            {/* Editorial underline tab switch */}
            <div className="flex items-center gap-6 border-b border-[var(--border-hairline)]">
              {(["explore", "settings"] as const).map((tab) => {
                const active = secondaryTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSecondaryTab(tab)}
                    aria-pressed={active}
                    className={cn(
                      "relative cursor-pointer pb-2.5 text-[13px] font-semibold transition-colors",
                      active
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                    )}
                  >
                    {tab === "explore"
                      ? t.showcase.row2.tabExplore
                      : t.showcase.row2.tabSettings}
                    {active && (
                      <motion.span
                        layoutId="showcase-secondary-underline"
                        transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[var(--accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <ul className="divide-y divide-[var(--border-hairline)]">
              {t.showcase.row2.bullets.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 py-3.5 text-sm leading-relaxed text-[var(--text-primary)]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="studio-plinth rounded-[20px] p-3 sm:p-5">
              <div className="desktop-chassis group overflow-hidden rounded-[15px] p-[4px]">
                <button
                  type="button"
                  onClick={() => onOpenLightbox(secondaryTab)}
                  aria-label={`${t.showcase.zoomLabel}: ${secondaryAlt}`}
                  className="relative block w-full cursor-zoom-in overflow-hidden rounded-[11px] bg-[#0B0A09] text-left"
                >
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={`${secondaryTab}-${theme}`}
                      src={secondaryImage}
                      alt={secondaryAlt}
                      loading="lazy"
                      initial={{ opacity: 0.3, scale: 1.012 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0.3, scale: 0.994 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="aspect-[1280/820] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.015]"
                    />
                  </AnimatePresence>
                  <span className="pointer-events-none absolute right-3.5 bottom-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/72 px-3 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                    <Maximize2 size={11} />
                    <span>{t.showcase.zoomLabel}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Spread 3: Mussy Android Flagship Showcase (Architectural Studio Plinth) */}
        <div
          id="mobile-demo"
          className="studio-plinth relative mt-28 overflow-hidden rounded-[24px] px-6 py-12 sm:px-10 sm:py-16 lg:px-14"
        >
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(52% 62% at 28% 50%, ${mobileAmbient}, transparent 72%)`,
            }}
            className="pointer-events-none absolute inset-0 transition-all duration-700"
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Dual Titanium Phone Hardware Display */}
            <div className="relative flex flex-col items-center justify-center py-2 lg:col-span-6">
              <div className="relative flex items-center justify-center">
                <div className="relative z-20 w-[238px] sm:w-[264px]">
                  <PhoneMockup
                    src={getScreenImage(activeMobile, theme)}
                    alt={activeMobile.title[lang]}
                    screenKey={`${activeMobile.id}-${theme}`}
                    size="lg"
                    loading="lazy"
                    ariaLabel={`${t.showcase.zoomLabel}: ${activeMobile.title[lang]}`}
                    onClick={() => onOpenLightbox(activeMobile.id)}
                    className="cursor-zoom-in"
                  />
                </div>

                <div className="relative -ml-10 hidden w-[186px] translate-y-6 rotate-[6deg] opacity-85 transition-all duration-300 hover:translate-y-4 hover:opacity-100 sm:block">
                  <PhoneMockup
                    src={getScreenImage(companionMobile, theme)}
                    alt={companionMobile.title[lang]}
                    screenKey={`${companionMobile.id}-${theme}`}
                    size="md"
                    loading="lazy"
                    ariaLabel={companionMobile.label[lang]}
                    onClick={() => setMobileTab(companionMobile.id as MobileScreenId)}
                    className="cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenLightbox(activeMobile.id)}
                className="mt-7 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <Maximize2 size={12.5} />
                <span>
                  {t.showcase.zoomLabel} · {activeMobile.label[lang]}
                </span>
              </button>
            </div>

            {/* Editorial Copy + Underline 5-Screen Switcher */}
            <div className="space-y-6 lg:col-span-6">
              <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[2rem] sm:leading-[1.15]">
                {t.showcase.mobileRow.title}
              </h3>

              <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)]">
                {t.showcase.mobileRow.description}
              </p>

              {/* Borderless editorial 5-screen tabs */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--border-hairline)]">
                {MOBILE_SCREENS.map((screen) => {
                  const active = mobileTab === screen.id;
                  return (
                    <button
                      key={screen.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMobileTab(screen.id as MobileScreenId)}
                      className={cn(
                        "relative cursor-pointer pb-2.5 text-[13px] font-medium transition-colors",
                        active
                          ? "font-semibold text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                      )}
                    >
                      {screen.label[lang]}
                      {active && (
                        <motion.span
                          layoutId="mobile-feature-underline"
                          transition={{ type: "spring", stiffness: 460, damping: 36 }}
                          className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[var(--accent)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <ul className="divide-y divide-[var(--border-hairline)]">
                {t.showcase.mobileRow.bullets.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 py-3 text-sm leading-relaxed text-[var(--text-primary)]"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-ready)]"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <MagneticButton
                  type="button"
                  onClick={onDownloadAndroidApk}
                  className="inline-flex items-center gap-2.5 rounded-full bg-[var(--cta-bg)] px-6 py-3.5 text-xs font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90 sm:text-sm"
                >
                  <AndroidIcon size={15} className="text-[var(--status-ready)]" />
                  <span>{t.showcase.mobileRow.downloadCta}</span>
                  <span className="font-mono-code text-[11.5px] opacity-65">
                    {ANDROID_LATEST_RELEASE.tag} · {apkSize}
                  </span>
                  <Download size={14} />
                </MagneticButton>
              </div>
            </div>
          </div>
        </div>

        {/* Spread 4: Windows Craft Ledger + Efficiency Benchmark */}
        <div className="mt-24 grid grid-cols-1 gap-10 border-t border-[var(--border-hairline)] pt-20 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <h3 className="text-xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
              {t.showcase.desktopSuite.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {t.showcase.desktopSuite.description}
            </p>

            <div className="mt-7 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              <div className="flex items-start gap-3.5 py-4">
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

              <div className="flex items-start gap-3.5 py-4">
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

              <div className="flex items-start gap-3.5 py-4">
                <Keyboard size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t.showcase.desktopSuite.hotkeysTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t.showcase.desktopSuite.hotkeysBody}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {["Ctrl+Alt+Space", "Ctrl+Alt+→", "Ctrl+Alt+W", "Ctrl+Alt+L"].map((combo) => (
                      <kbd
                        key={combo}
                        className="font-mono-code rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
                      >
                        {combo}
                      </kbd>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 py-4">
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
          </div>

          <div className="lg:col-span-7">
            <EfficiencyGauge />
          </div>
        </div>
      </div>
    </section>
  );
}
