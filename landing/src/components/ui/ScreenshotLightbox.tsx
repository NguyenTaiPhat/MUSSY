import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Monitor, Smartphone, X } from "lucide-react";
import { PhoneMockup } from "@/components/ui/PhoneMockup";
import { ALL_SCREENS, type AppScreenId } from "@/data/app-screens";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";

interface ScreenshotLightboxProps {
  activeScreenId: AppScreenId | null;
  forceLightHome?: boolean;
  onSelectScreen: (id: AppScreenId) => void;
  onClose: () => void;
}

export function ScreenshotLightbox({
  activeScreenId,
  forceLightHome,
  onSelectScreen,
  onClose,
}: ScreenshotLightboxProps) {
  const { lang, t } = useLanguage();
  const { theme } = useTheme();

  const currentIdx = activeScreenId
    ? ALL_SCREENS.findIndex((s) => s.id === activeScreenId)
    : -1;
  const current = currentIdx >= 0 ? ALL_SCREENS[currentIdx]! : null;

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        const next = ALL_SCREENS[(currentIdx + 1) % ALL_SCREENS.length]!;
        onSelectScreen(next.id);
      } else if (e.key === "ArrowLeft") {
        const prev = ALL_SCREENS[(currentIdx - 1 + ALL_SCREENS.length) % ALL_SCREENS.length]!;
        onSelectScreen(prev.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, currentIdx, onClose, onSelectScreen]);

  const useLight =
    current?.id === "home" && (forceLightHome ?? theme === "light") && Boolean(current.lightImage);
  const imageSrc = current ? (useLight ? current.lightImage! : current.darkImage) : "";
  const isMobile = current?.platform === "mobile";

  return (
    <AnimatePresence>
      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={current.title[lang]}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0A0908]/88 backdrop-blur-xl"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className={cn(
              "relative z-10 flex w-full flex-col overflow-hidden rounded-[20px] border border-white/12 bg-[#121110] shadow-2xl",
              isMobile ? "max-w-lg" : "max-w-6xl",
            )}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#ff6b3d]">
                    {isMobile ? <Smartphone size={12} /> : <Monitor size={12} />}
                    <span>{isMobile ? t.showcase.platformMobile : t.showcase.platformDesktop}</span>
                  </span>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <p className="truncate text-sm font-semibold text-[#f5f2ec]">
                    {current.title[lang]}
                  </p>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#a8a299]">{current.caption[lang]}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const prev =
                      ALL_SCREENS[(currentIdx - 1 + ALL_SCREENS.length) % ALL_SCREENS.length]!;
                    onSelectScreen(prev.id);
                  }}
                  aria-label={t.showcase.prevScreen}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = ALL_SCREENS[(currentIdx + 1) % ALL_SCREENS.length]!;
                    onSelectScreen(next.id);
                  }}
                  aria-label={t.showcase.nextScreen}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.showcase.closePreview}
                  className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Real Full-Resolution App Screenshot */}
            <div
              className={cn(
                "relative flex items-center justify-center bg-[#090807]",
                isMobile ? "px-6 py-7" : "p-3 sm:p-4",
              )}
            >
              {isMobile ? (
                <div className="w-[270px] sm:w-[310px]">
                  <PhoneMockup
                    src={imageSrc}
                    alt={current.title[lang]}
                    screenKey={current.id}
                    size="lg"
                  />
                </div>
              ) : (
                <img
                  src={imageSrc}
                  alt={current.title[lang]}
                  className="mx-auto max-h-[76vh] w-full rounded-[12px] object-contain"
                />
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
