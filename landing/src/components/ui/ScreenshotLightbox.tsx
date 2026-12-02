import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { APP_SCREENS, type AppScreenId } from "@/data/app-screens";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";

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
    ? APP_SCREENS.findIndex((s) => s.id === activeScreenId)
    : -1;
  const current = currentIdx >= 0 ? APP_SCREENS[currentIdx]! : null;

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        const next = APP_SCREENS[(currentIdx + 1) % APP_SCREENS.length]!;
        onSelectScreen(next.id);
      } else if (e.key === "ArrowLeft") {
        const prev = APP_SCREENS[(currentIdx - 1 + APP_SCREENS.length) % APP_SCREENS.length]!;
        onSelectScreen(prev.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, currentIdx, onClose, onSelectScreen]);

  const useLight =
    current?.id === "home" && (forceLightHome ?? theme === "light") && Boolean(current.lightImage);
  const imageSrc = current ? (useLight ? current.lightImage! : current.darkImage) : "";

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
            className="absolute inset-0 bg-black/85 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            className="relative z-10 flex w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0F0F12] shadow-2xl"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {current.title[lang]}
                </p>
                <p className="truncate text-xs text-white/60">{current.caption[lang]}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const prev =
                      APP_SCREENS[(currentIdx - 1 + APP_SCREENS.length) % APP_SCREENS.length]!;
                    onSelectScreen(prev.id);
                  }}
                  aria-label={t.showcase.prevScreen}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = APP_SCREENS[(currentIdx + 1) % APP_SCREENS.length]!;
                    onSelectScreen(next.id);
                  }}
                  aria-label={t.showcase.nextScreen}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.showcase.closePreview}
                  className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Real Full-Resolution App Screenshot */}
            <div className="relative bg-black">
              <img
                src={imageSrc}
                alt={current.title[lang]}
                className="mx-auto max-h-[78vh] w-full object-contain"
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
