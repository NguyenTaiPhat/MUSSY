import { useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { Maximize2, Moon, Sun } from "lucide-react";
import { APP_SCREENS, type AppScreenId } from "@/data/app-screens";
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

  const [activeId, setActiveId] = useState<AppScreenId>("home");
  const [homeAppearanceOverride, setHomeAppearanceOverride] = useState<"dark" | "light" | null>(
    null,
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 180, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 180, damping: 24 });

  const activeScreen = APP_SCREENS.find((s) => s.id === activeId) ?? APP_SCREENS[0]!;
  const effectiveHomeTheme = homeAppearanceOverride ?? theme;
  const isShowingLightHome = activeScreen.id === "home" && effectiveHomeTheme === "light";
  const imageSrc =
    isShowingLightHome && activeScreen.lightImage
      ? activeScreen.lightImage
      : activeScreen.darkImage;
  const ambientColor =
    theme === "dark" ? activeScreen.ambientDark : activeScreen.ambientLight;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== "mouse" || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(px * 5);
    rawRotateX.set(py * -4);
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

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

      {/* Screen Switcher Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Mussy real app screenshots"
          className="relative inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 p-1 backdrop-blur-md"
        >
          {APP_SCREENS.map((screen) => {
            const selected = screen.id === activeId;
            return (
              <button
                key={screen.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveId(screen.id)}
                className={cn(
                  "relative z-10 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  selected
                    ? "text-[var(--cta-ink)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="hero-screen-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--cta-bg)]"
                  />
                )}
                {screen.label[lang]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Dark / Light preview switch when viewing Home screenshot */}
          {activeId === "home" && (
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
        {/* Subtle top specular bezel highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />

        <button
          type="button"
          onClick={() => onOpenLightbox(activeScreen.id, isShowingLightHome)}
          aria-label={`${t.showcase.zoomLabel}: ${activeScreen.title[lang]}`}
          className="relative block aspect-[1280/820] w-full cursor-zoom-in overflow-hidden text-left"
        >
          <AnimatePresence mode="wait">
            <motion.img
              key={`${activeScreen.id}-${isShowingLightHome ? "light" : "dark"}`}
              src={imageSrc}
              alt={activeScreen.title[lang]}
              initial={{ opacity: 0.25, scale: 1.015 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0.25, scale: 0.992 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full object-cover"
            />
          </AnimatePresence>

          {/* Subtle hover zoom pill */}
          <span className="pointer-events-none absolute right-4 bottom-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-[11.5px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
            <Maximize2 size={12} />
            <span>{t.showcase.clickToExpand}</span>
          </span>
        </button>
      </motion.div>

      {/* Authentic Real-App Caption Strip */}
      <div className="mt-4 flex flex-col gap-1 px-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          {activeScreen.title[lang]}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {t.showcase.authenticNote}
        </p>
      </div>
    </div>
  );
}
