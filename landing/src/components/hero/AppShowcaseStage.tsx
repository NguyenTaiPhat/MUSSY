import { useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { Maximize2, Monitor, Moon, Smartphone, Sun } from "lucide-react";
import {
  APP_SCREENS,
  MOBILE_SCREENS,
  type AppScreenId,
  type DesktopScreenId,
  type MobileScreenId,
} from "@/data/app-screens";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";

interface AppShowcaseStageProps {
  onOpenLightbox: (id: AppScreenId, isLightHome?: boolean) => void;
}

export function AppShowcaseStage({ onOpenLightbox }: AppShowcaseStageProps) {
  const { lang, t } = useLanguage();
  const { theme } = useTheme();
  const prefersReduced = useReducedMotion();

  const [platform, setPlatform] = useState<"desktop" | "mobile">("desktop");
  const [activeDesktopId, setActiveDesktopId] = useState<DesktopScreenId>("home");
  const [activeMobileId, setActiveMobileId] = useState<MobileScreenId>("mobile-explore");
  const [homeAppearanceOverride, setHomeAppearanceOverride] = useState<"dark" | "light" | null>(
    null,
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 180, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 180, damping: 24 });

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
  const effectiveHomeTheme = homeAppearanceOverride ?? theme;
  const isShowingLightHome =
    platform === "desktop" && activeDesktop.id === "home" && effectiveHomeTheme === "light";
  const desktopImageSrc =
    isShowingLightHome && activeDesktop.lightImage
      ? activeDesktop.lightImage
      : activeDesktop.darkImage;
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
    rawRotateY.set(px * 4.5);
    rawRotateX.set(py * -3.5);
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
      style={{ perspective: "1300px" }}
      className="relative mx-auto mt-12 w-full max-w-5xl"
    >
      {/* Calibrated Ambient Cinema Glow matching active real screenshot */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(62% 58% at 50% 44%, ${ambientColor}, transparent 74%)`,
        }}
        className="pointer-events-none absolute -inset-x-10 -inset-y-12 -z-10 transition-all duration-700"
      />

      {/* Platform Switcher + Screen Tabs */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop / Mobile Platform Pill */}
          <div
            role="group"
            aria-label="Preview platform"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-1 backdrop-blur-md"
          >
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
                    "relative z-10 inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    selected
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <Icon size={13} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Screen Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Mussy real app screenshots"
            className="relative inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 p-1 backdrop-blur-md"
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
                    "relative z-10 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    selected
                      ? "text-[var(--cta-ink)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId={`hero-screen-pill-${platform}`}
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--cta-bg)]"
                    />
                  )}
                  {screen.label[lang]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Dark / Light preview switch when viewing Desktop Home screenshot */}
          {platform === "desktop" && activeDesktopId === "home" && (
            <button
              type="button"
              onClick={() =>
                setHomeAppearanceOverride(effectiveHomeTheme === "dark" ? "light" : "dark")
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {isShowingLightHome ? <Moon size={13} /> : <Sun size={13} />}
              <span>
                {isShowingLightHome ? t.showcase.previewDark : t.showcase.previewLight}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenLightbox(activeScreen.id, isShowingLightHome)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Maximize2 size={12} />
            <span>{t.showcase.zoomLabel}</span>
          </button>
        </div>
      </div>

      {/* Stage Body: Desktop Frame (+ Companion Android Phone) OR 3-Phone Mobile Studio Stage */}
      <AnimatePresence mode="wait">
        {platform === "desktop" ? (
          <motion.div
            key="stage-desktop"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:pr-10 lg:pb-6"
          >
            {/* Luxury Framed Real Desktop App Screenshot */}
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
              className="group relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[#0E0E11] shadow-[var(--shadow-stage)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />

              <button
                type="button"
                onClick={() => onOpenLightbox(activeDesktop.id, isShowingLightHome)}
                aria-label={`${t.showcase.zoomLabel}: ${activeDesktop.title[lang]}`}
                className="relative block aspect-[1280/820] w-full cursor-zoom-in overflow-hidden text-left"
              >
                <AnimatePresence mode="wait">
                  <motion.img
                    key={`${activeDesktop.id}-${isShowingLightHome ? "light" : "dark"}`}
                    src={desktopImageSrc}
                    alt={activeDesktop.title[lang]}
                    initial={{ opacity: 0.25, scale: 1.015 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.25, scale: 0.992 }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full object-cover"
                  />
                </AnimatePresence>

                <span className="pointer-events-none absolute bottom-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-[11.5px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
                  <Maximize2 size={12} />
                  <span>{t.showcase.clickToExpand}</span>
                </span>
              </button>
            </motion.div>

            {/* Floating Companion Android Phone Demo (visible on lg+ so both Desktop & Phone shine above the fold) */}
            <motion.button
              type="button"
              onClick={() => {
                setActiveMobileId(companionMobileScreen.id as MobileScreenId);
                setPlatform("mobile");
              }}
              whileHover={prefersReduced ? undefined : { y: -6, scale: 1.02 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              aria-label={t.showcase.mobilePeekBadge}
              className="group/phone absolute right-0 bottom-0 z-30 hidden w-[198px] cursor-pointer flex-col overflow-hidden rounded-[28px] border-[3px] border-white/20 bg-[#0B0B0F] p-1.5 shadow-[0_26px_60px_-14px_rgba(0,0,0,0.8)] ring-1 ring-black/60 lg:flex"
            >
              <div className="relative overflow-hidden rounded-[21px] bg-black">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={companionMobileScreen.id}
                    src={companionMobileScreen.darkImage}
                    alt={companionMobileScreen.title[lang]}
                    initial={{ opacity: 0.3 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0.3 }}
                    transition={{ duration: 0.25 }}
                    className="aspect-[9/20] w-full object-cover"
                  />
                </AnimatePresence>
                <span className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-center gap-1 rounded-full border border-white/20 bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md transition-colors group-hover/phone:bg-[var(--accent)] group-hover/phone:text-[var(--accent-ink)]">
                  <Smartphone size={10} />
                  <span className="truncate">Android v1.0.0</span>
                </span>
              </div>
            </motion.button>
          </motion.div>
        ) : (
          <motion.div
            key="stage-mobile"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-gradient-to-b from-[#131319] via-[#0D0D11] to-[#0A0A0E] px-4 py-8 shadow-[var(--shadow-stage)] sm:px-8 sm:py-10"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />

            <div className="relative mx-auto flex max-w-4xl items-center justify-center gap-4 sm:gap-8">
              {/* Left Companion Phone */}
              <button
                type="button"
                onClick={() => setActiveMobileId(prevMobile.id as MobileScreenId)}
                aria-label={prevMobile.label[lang]}
                className="hidden w-[185px] shrink-0 -rotate-6 cursor-pointer overflow-hidden rounded-[26px] border-2 border-white/15 bg-[#09090D] p-1.5 opacity-65 shadow-2xl transition-all duration-300 hover:scale-[1.03] hover:opacity-95 md:block lg:w-[210px]"
              >
                <img
                  src={prevMobile.darkImage}
                  alt={prevMobile.title[lang]}
                  className="aspect-[9/20] w-full rounded-[20px] object-cover"
                />
              </button>

              {/* Center Hero Android Phone */}
              <button
                type="button"
                onClick={() => onOpenLightbox(activeMobile.id)}
                aria-label={`${t.showcase.zoomLabel}: ${activeMobile.title[lang]}`}
                className="group relative z-20 w-[238px] shrink-0 cursor-zoom-in overflow-hidden rounded-[34px] border-[3px] border-white/25 bg-[#09090D] p-2 shadow-[0_32px_70px_-16px_rgba(0,0,0,0.85)] sm:w-[264px]"
              >
                <div className="relative overflow-hidden rounded-[26px] bg-black">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={activeMobile.id}
                      src={activeMobile.darkImage}
                      alt={activeMobile.title[lang]}
                      initial={{ opacity: 0.25, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0.25, x: -16 }}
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

              {/* Right Companion Phone */}
              <button
                type="button"
                onClick={() => setActiveMobileId(nextMobile.id as MobileScreenId)}
                aria-label={nextMobile.label[lang]}
                className="hidden w-[185px] shrink-0 rotate-6 cursor-pointer overflow-hidden rounded-[26px] border-2 border-white/15 bg-[#09090D] p-1.5 opacity-65 shadow-2xl transition-all duration-300 hover:scale-[1.03] hover:opacity-95 md:block lg:w-[210px]"
              >
                <img
                  src={nextMobile.darkImage}
                  alt={nextMobile.title[lang]}
                  className="aspect-[9/20] w-full rounded-[20px] object-cover"
                />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Authentic Real-App Caption Strip */}
      <div className="mt-4 flex flex-col gap-1 px-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          {activeScreen.title[lang]}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {platform === "desktop" ? t.showcase.authenticNote : t.showcase.authenticMobileNote}
        </p>
      </div>
    </div>
  );
}
