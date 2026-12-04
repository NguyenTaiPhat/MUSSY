"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import { CircleCheck } from "@/components/ui/CircleCheck";
import { cn } from "@/lib/utils/cn";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useTranslation } from "@/stores/language-store";

export function SoundStudioControl({
  tone = "dock",
}: {
  tone?: "dock" | "theme";
}) {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const loudnessEnabled = useAudioDspStore((s) => s.loudnessEnabled);
  const softFadeEnabled = useAudioDspStore((s) => s.softFadeEnabled);
  const hydrate = useAudioDspStore((s) => s.hydrate);
  const setLoudnessEnabled = useAudioDspStore((s) => s.setLoudnessEnabled);
  const setSoftFadeEnabled = useAudioDspStore((s) => s.setSoftFadeEnabled);

  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), 185);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={isVi ? "Cài đặt âm thanh" : "Audio settings"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={isVi ? "Cài đặt âm thanh" : "Audio settings"}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "mussy-focus-ring relative flex h-8 w-8 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-90",
          tone === "dock"
            ? open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--dock-text-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
            : open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
        )}
      >
        <SlidersHorizontal size={15} strokeWidth={1.85} />
      </button>

      {rendered ? (
        <div
          role={open ? "dialog" : undefined}
          aria-label={open ? (isVi ? "Studio Âm thanh" : "Sound Studio") : undefined}
          aria-hidden={!open || undefined}
          data-state={open ? "open" : "closed"}
          onAnimationEnd={(e) => {
            if (!open && e.target === e.currentTarget) {
              setRendered(false);
            }
          }}
          className={cn(
            "fixed inset-x-3 bottom-20 z-[70] mx-auto w-auto max-w-[320px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:bottom-11 sm:z-50 sm:mx-0 sm:w-[300px]",
            open
              ? "animate-popover-enter"
              : "animate-popover-exit pointer-events-none",
          )}
        >
          <div className="mb-3 flex items-center gap-2 border-b border-[var(--border-hairline)] pb-2.5">
            <Sparkles size={15} className="text-[var(--accent)]" />
            <h3 className="text-[13.5px] font-semibold">
              {isVi ? "Studio Âm thanh" : "Sound Studio"}
            </h3>
          </div>

          <div className="space-y-2.5 text-[12px]">
            <label className="group flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                {isVi
                  ? "Cân bằng âm lượng & Chống vỡ tiếng"
                  : "Loudness & Anti-Clipping Limiter"}
              </span>
              <CircleCheck
                size="sm"
                checked={loudnessEnabled}
                onChange={(checked) => setLoudnessEnabled(checked)}
              />
            </label>
            <label className="group flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                {isVi ? "Chuyển êm khi Phát / Tạm dừng" : "Soft Play / Pause Fade"}
              </span>
              <CircleCheck
                size="sm"
                checked={softFadeEnabled}
                onChange={(checked) => setSoftFadeEnabled(checked)}
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
