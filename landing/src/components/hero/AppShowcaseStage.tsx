import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { Maximize2, Monitor, Moon, Smartphone, Sun } from "lucide-react";
import { PhoneMockup } from "@/components/ui/PhoneMockup";
import {
  APP_SCREENS,
  MOBILE_SCREENS,
  getScreenImage,
  type AppScreenId,
  type DesktopScreenId,
  type MobileScreenId,
} from "@/data/app-screens";
import { ANDROID_LATEST_RELEASE } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";

interface AppShowcaseStageProps {
  onOpenLightbox: (id: AppScreenId, isLightPreview?: boolean) => void;
}

export function AppShowcaseStage({ onOpenLightbox }: AppShowcaseStageProps) {
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const prefersReduced = useReducedMotion();

  const [platform, setPlatform] = useState<"desktop" | "mobile">("desktop");
  const [activeDesktopId, setActiveDesktopId] = useState<DesktopScreenId>("home");
  const [activeMobileId, setActiveMobileId] = useState<MobileScreenId>("mobile-home");
  const [appearanceOverride, setAppearanceOverride] = useState<"dark" | "light" | null>(null);

  // Reset per-stage override whenever the user switches the global website theme so previews stay 100% synced
  useEffect(() => {
    setAppearanceOverride(null);
  }, [theme]);

  const stageRef = useRef<HTMLDivElement>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 170, damping: 26 });
  const rotateY = useSpring(rawRotateY, { stiffness: 170, damping: 26 });

  const activeDesktop = APP_SCREENS.find((s) => s.id === activeDesktopId) ?? APP_SCREENS[0]!;
  const activeMobileIdx = Math.max(
    0,
    MOBILE_SCREENS.findIndex((s) => s.id === activeMobileId),
  );
  const activeMobile = MOBILE_SCREENS[activeMobileIdx] ?? MOBILE_SCREENS[0]!;
  const prevMobile =
    MOBILE_SCREENS[(activeMobileIdx - 1 + MOBILE_SCREENS.length) % MOBILE_SCREENS.length]!;
  const nextMobile = MOBILE_SCREENS[(activeMobileIdx + 1) % MOBILE_SCREENS.length]!;

  const activeScreen = platform === "desktop" ? activeDesktop : activeMobile;
  const effectiveTheme = appearanceOverride ?? theme;
  const isShowingLight = effectiveTheme === "light";

  const desktopImageSrc = getScreenImage(activeDesktop, effectiveTheme);
  const ambientColor =
    theme === "dark" ? activeScreen.ambientDark : activeScreen.ambientLight;

  const companionMobileScreen =
    activeDesktop.id === "explore"
      ? MOBILE_SCREENS[1]!
      : activeDesktop.id === "player"
        ? MOBILE_SCREENS[2]!
        : activeDesktop.id === "settings"
          ? MOBILE_SCREENS[4]!
          : MOBILE_SCREENS[0]!;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== "mouse" || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(px * 3.5);
    rawRotateX.set(py * -2.8);
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  const visibleTabs = platform === "desktop" ? APP_SCREENS : MOBILE_SCREENS;

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: "1400px" }}
      className="relative mx-auto mt-14 w-full max-w-5xl"
    >
      {/* Quiet Architectural Gallery Control Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
          {/* Platform Toggle */}
          <div role="group" aria-label="Preview platform" className="inline-flex items-center gap-4">
            {(
              [
                { id: "desktop" as const, label: t.showcase.platformDesktop, icon: Monitor },
                { id: "mobile" as const, label: t.showcase.platformMobile, icon: Smartphone },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = platform === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPlatform(opt.id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-semibold tracking-wide transition-colors",
                    selected
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <Icon size={13.5} strokeWidth={2} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--border-hairline)] sm:block" />

          {/* Editorial Underline Screen Tabs */}
          <div
            role="tablist"
            aria-label="Mussy real app screenshots"
            className="flex flex-wrap items-center gap-x-5 gap-y-1.5"
          >
            {visibleTabs.map((screen) => {
              const selected =
                platform === "desktop"
                  ? screen.id === activeDesktopId
                  : screen.id === activeMobileId;
              return (
                <button
                  key={screen.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    if (platform === "desktop") {
                      setActiveDesktopId(screen.id as DesktopScreenId);
                    } else {
                      setActiveMobileId(screen.id as MobileScreenId);
                    }
                  }}
                  className={cn(
                    "relative cursor-pointer whitespace-nowrap py-1 text-[13px] font-medium transition-colors",
                    selected
                      ? "font-semibold text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                  )}
                >
                  {screen.label[lang]}
                  {selected && (
                    <motion.span
                      layoutId={`hero-tab-underline-${platform}`}
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute right-0 -bottom-[13px] left-0 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Utility Triggers: Dark/Light Preview Switch (works on ALL screens!) + Zoom */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setAppearanceOverride(isShowingLight ? "dark" : "light")}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            {isShowingLight ? <Moon size={13} /> : <Sun size={13} />}
            <span>{isShowingLight ? t.showcase.previewDark : t.showcase.previewLight}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenLightbox(activeScreen.id, isShowingLight)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <Maximize2 size={12.5} />
            <span>{t.showcase.zoomLabel}</span>
          </button>
        </div>
      </div>

      {/* Harmonized Architectural Studio Plinth */}
      <div className="studio-plinth relative overflow-hidden rounded-[24px] px-4 py-7 sm:px-8 sm:py-10 lg:px-11 lg:py-12">
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(64% 56% at 50% 42%, ${ambientColor}, transparent 74%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-all duration-700"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[var(--border-strong)] to-transparent"
        />

        <AnimatePresence mode="wait">
          {platform === "desktop" ? (
            <motion.div
              key="stage-desktop"
              initial={{ opacity: 0.2, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.2, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 lg:pr-16 lg:pb-10"
            >
              {/* Architectural Desktop Display Frame */}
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
                className="desktop-chassis group relative overflow-hidden rounded-[18px] p-[5px]"
              >
                <button
                  type="button"
                  onClick={() => onOpenLightbox(activeDesktop.id, isShowingLight)}
                  aria-label={`${t.showcase.zoomLabel}: ${activeDesktop.title[lang]}`}
                  className="relative block aspect-[1280/820] w-full cursor-zoom-in overflow-hidden rounded-[13px] bg-[#0B0A09] text-left"
                >
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={`${activeDesktop.id}-${effectiveTheme}`}
                      src={desktopImageSrc}
                      alt={activeDesktop.title[lang]}
                      initial={{ opacity: 0.3, scale: 1.012 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0.3, scale: 0.994 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full w-full object-cover"
                    />
                  </AnimatePresence>

                  <span className="pointer-events-none absolute bottom-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/72 px-3 py-1.5 text-[11.5px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                    <Maximize2 size={12} />
                    <span>{t.showcase.clickToExpand}</span>
                  </span>
                </button>
              </motion.div>

              {/* Floating Titanium Companion Android Phone — fully inside plinth with zero bottom clip & 100% synced Light/Dark */}
              <motion.div
                whileHover={prefersReduced ? undefined : { y: -7, scale: 1.02 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="absolute right-0 bottom-0 z-30 hidden w-[166px] lg:block"
              >
                <PhoneMockup
                  src={getScreenImage(companionMobileScreen, effectiveTheme)}
                  alt={companionMobileScreen.title[lang]}
                  screenKey={`${companionMobileScreen.id}-${effectiveTheme}`}
                  size="sm"
                  badgeText={`Android ${ANDROID_LATEST_RELEASE.tag}`}
                  ariaLabel={t.showcase.mobilePeekBadge}
                  onClick={() => {
                    setActiveMobileId(companionMobileScreen.id as MobileScreenId);
                    setPlatform("mobile");
                  }}
                />
              </motion.div>
            </motion.div>
          ) : (
            <motion.div
              key="stage-mobile"
              initial={{ opacity: 0.2, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.2, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 py-2 sm:py-4"
            >
              <div className="mx-auto flex max-w-4xl items-center justify-center gap-5 sm:gap-9 lg:gap-12">
                {/* Left Flanking Titanium Phone */}
                <motion.div
                  whileHover={prefersReduced ? undefined : { y: -6, rotate: -4 }}
                  transition={{ type: "spring", stiffness: 300, damping: 26 }}
                  className="hidden w-[184px] shrink-0 translate-y-3 -rotate-[5deg] opacity-82 transition-opacity duration-300 hover:opacity-100 md:block lg:w-[208px]"
                >
                  <PhoneMockup
                    src={getScreenImage(prevMobile, effectiveTheme)}
                    alt={prevMobile.title[lang]}
                    screenKey={`${prevMobile.id}-${effectiveTheme}`}
                    size="md"
                    ariaLabel={prevMobile.label[lang]}
                    onClick={() => setActiveMobileId(prevMobile.id as MobileScreenId)}
                    className="cursor-pointer"
                  />
                </motion.div>

                {/* Center Hero Titanium Phone */}
                <div className="relative z-20 w-[238px] shrink-0 sm:w-[268px]">
                  <PhoneMockup
                    src={getScreenImage(activeMobile, effectiveTheme)}
                    alt={activeMobile.title[lang]}
                    screenKey={`${activeMobile.id}-${effectiveTheme}`}
                    size="lg"
                    ariaLabel={`${t.showcase.zoomLabel}: ${activeMobile.title[lang]}`}
                    onClick={() => onOpenLightbox(activeMobile.id, isShowingLight)}
                    className="cursor-zoom-in"
                  />
                </div>

                {/* Right Flanking Titanium Phone */}
                <motion.div
                  whileHover={prefersReduced ? undefined : { y: -6, rotate: 4 }}
                  transition={{ type: "spring", stiffness: 300, damping: 26 }}
                  className="hidden w-[184px] shrink-0 translate-y-3 rotate-[5deg] opacity-82 transition-opacity duration-300 hover:opacity-100 md:block lg:w-[208px]"
                >
                  <PhoneMockup
                    src={getScreenImage(nextMobile, effectiveTheme)}
                    alt={nextMobile.title[lang]}
                    screenKey={`${nextMobile.id}-${effectiveTheme}`}
                    size="md"
                    ariaLabel={nextMobile.label[lang]}
                    onClick={() => setActiveMobileId(nextMobile.id as MobileScreenId)}
                    className="cursor-pointer"
                  />
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Editorial Caption Footer */}
      <div className="mt-5 flex flex-col gap-1.5 px-1 sm:flex-row sm:items-baseline sm:justify-between">
        <p className="text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          {activeScreen.title[lang]}
        </p>
        <p className="font-mono-code text-[11px] text-[var(--text-muted)]">
          {platform === "desktop" ? t.showcase.authenticNote : t.showcase.authenticMobileNote}
        </p>
      </div>
    </div>
  );
}
