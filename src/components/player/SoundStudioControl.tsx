"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import {
  EQ_BAND_LABELS,
  useAudioDspStore,
  type EqPresetId,
} from "@/stores/audio-dsp-store";
import { useTranslation } from "@/stores/language-store";

const PRESET_LIST: Array<{
  id: Exclude<EqPresetId, "custom">;
  vi: string;
  en: string;
}> = [
  { id: "flat", vi: "Mặc định", en: "Flat" },
  { id: "bass_boost", vi: "Bass Boost", en: "Bass Boost" },
  { id: "vocal", vi: "Rõ giọng", en: "Vocal" },
  { id: "acoustic", vi: "Acoustic", en: "Acoustic" },
  { id: "late_night", vi: "Đêm khuya", en: "Late Night" },
];

export function SoundStudioControl({
  tone = "dock",
}: {
  tone?: "dock" | "theme";
}) {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const preset = useAudioDspStore((s) => s.preset);
  const bands = useAudioDspStore((s) => s.bands);
  const loudnessEnabled = useAudioDspStore((s) => s.loudnessEnabled);
  const spatialWidth = useAudioDspStore((s) => s.spatialWidth);
  const stereoBalance = useAudioDspStore((s) => s.stereoBalance);
  const softFadeEnabled = useAudioDspStore((s) => s.softFadeEnabled);
  const dspActive = useAudioDspStore((s) => s.dspActiveForCurrentTrack);
  const hydrate = useAudioDspStore((s) => s.hydrate);
  const setPreset = useAudioDspStore((s) => s.setPreset);
  const setBandGain = useAudioDspStore((s) => s.setBandGain);
  const setLoudnessEnabled = useAudioDspStore((s) => s.setLoudnessEnabled);
  const setSpatialWidth = useAudioDspStore((s) => s.setSpatialWidth);
  const setStereoBalance = useAudioDspStore((s) => s.setStereoBalance);
  const setSoftFadeEnabled = useAudioDspStore((s) => s.setSoftFadeEnabled);
  const resetDsp = useAudioDspStore((s) => s.resetDsp);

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

  const isCustomized =
    preset !== "flat" || spatialWidth > 0 || Math.abs(stereoBalance) > 0.01;

  const balanceLabel =
    Math.abs(stereoBalance) < 0.05
      ? isVi
        ? "Giữa"
        : "Center"
      : stereoBalance < 0
        ? `L ${Math.round(Math.abs(stereoBalance) * 100)}%`
        : `R ${Math.round(stereoBalance * 100)}%`;

  const spatialPct = Math.round(spatialWidth * 100);
  const balancePct = ((stereoBalance + 1) / 2) * 100;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={isVi ? "Chỉnh âm thanh & EQ" : "Sound Studio & EQ"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={isVi ? "Chỉnh âm thanh & EQ" : "Sound Studio & EQ"}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "mussy-focus-ring relative flex h-8 w-8 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-90",
          tone === "dock"
            ? isCustomized || open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--dock-text-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
            : isCustomized || open
              ? "bg-[var(--accent)]/15 text-[var(--accent)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
        )}
      >
        <SlidersHorizontal size={15} strokeWidth={1.85} />
        {isCustomized ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
          />
        ) : null}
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
            "fixed inset-x-3 bottom-20 z-[70] mx-auto max-h-[82dvh] w-auto max-w-[360px] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/96 p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:bottom-11 sm:z-50 sm:mx-0 sm:max-h-none sm:w-[340px] sm:overflow-visible",
            open
              ? "animate-popover-enter"
              : "animate-popover-exit pointer-events-none",
          )}
        >
          {/* Header */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-[var(--accent)]" />
              <h3 className="text-[13.5px] font-semibold">
                {isVi ? "Studio Âm thanh" : "Sound Studio"}
              </h3>
            </div>
            <button
              type="button"
              onClick={resetDsp}
              className="mussy-focus-ring inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-[color,background-color,transform] duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] active:scale-90"
            >
              <RotateCcw size={11} strokeWidth={2} />
              <span>{isVi ? "Đặt lại" : "Reset"}</span>
            </button>
          </div>

          {/* Transparent DSP status notice (borderless & prominent) */}
          <p
            className={cn(
              "mb-3 flex items-start gap-2 text-[12px] font-medium leading-snug",
              dspActive
                ? "text-[var(--status-positive)]"
                : "text-[var(--accent)]",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "mt-1 h-2 w-2 shrink-0 rounded-full",
                dspActive
                  ? "bg-[var(--status-positive)] shadow-[0_0_8px_var(--status-positive)]"
                  : "bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]",
              )}
            />
            <span>
              {dspActive
                ? isVi
                  ? "Hi-Fi DSP đang hoạt động trực tiếp trên bài hát này."
                  : "Hi-Fi DSP is active on the current track."
                : isVi
                  ? "Đang phát YouTube — trình duyệt khóa EQ/Spatial trong iframe YouTube (chỉ chạy trên luồng âm thanh trực tiếp). Chuyển êm Play/Pause áp dụng mọi bài."
                  : "Playing YouTube — browsers lock Web Audio EQ/Spatial inside YouTube iframes (works on direct audio streams). Soft Play/Pause works everywhere."}
            </span>
          </p>

          {/* EQ Presets */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESET_LIST.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={cn(
                    "mussy-focus-ring rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-[background-color,color,transform] duration-200 ease-[var(--ease-spring-snap)] active:scale-90",
                    active
                      ? "bg-[var(--accent)] text-white shadow-sm"
                      : "bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {isVi ? item.vi : item.en}
                </button>
              );
            })}
          </div>

          {/* Animated 5-Band EQ Sliders */}
          <div className="mb-3.5 grid grid-cols-5 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/55 px-2.5 py-3">
            {EQ_BAND_LABELS.map((label, idx) => {
              const bandIdx = idx as 0 | 1 | 2 | 3 | 4;
              const gain = bands[bandIdx];
              const pct = ((gain + 12) / 24) * 100;

              return (
                <div key={label} className="flex flex-col items-center gap-1.5">
                  <span className="font-mono-time text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                    {gain > 0 ? `+${gain}` : gain}
                  </span>

                  <div className="relative flex h-24 w-7 items-center justify-center">
                    {/* Visual Track */}
                    <div className="relative h-20 w-1.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                      {/* Center 0dB tick */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] -translate-y-1/2 bg-[var(--text-muted)]/35"
                      />
                      {/* Animated Fill */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 rounded-full bg-[var(--accent)] transition-[height] duration-300 ease-[var(--ease-spring-snap)]"
                        style={{ height: `${pct}%` }}
                      />
                    </div>

                    {/* Animated Thumb */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent)] ring-2 ring-[var(--bg-card)] transition-[bottom,transform] duration-300 ease-[var(--ease-spring-snap)]"
                      style={{ bottom: `calc(8px + ${(pct / 100) * 80}px)` }}
                    />

                    {/* Native accessible range overlay */}
                    <input
                      type="range"
                      aria-label={`EQ ${label}`}
                      min={-12}
                      max={12}
                      step={0.5}
                      value={gain}
                      onChange={(e) => setBandGain(bandIdx, Number(e.target.value))}
                      className="mussy-focus-ring absolute h-6 w-20 -rotate-90 cursor-pointer opacity-0"
                    />
                  </div>

                  <span className="text-[10px] font-medium text-[var(--text-muted)]">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Animated Spatial Width & Stereo Balance */}
          <div className="mb-3 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  {isVi ? "Mở rộng âm trường (Spatial)" : "Spatial Stereo Width"}
                </span>
                <span className="font-mono-time text-[11px] text-[var(--text-muted)]">
                  {spatialPct}%
                </span>
              </div>
              <div className="relative flex h-4 items-center">
                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300 ease-[var(--ease-spring-snap)]"
                    style={{ width: `${spatialPct}%` }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-card)] transition-[left] duration-300 ease-[var(--ease-spring-snap)]"
                  style={{ left: `${spatialPct}%` }}
                />
                <input
                  type="range"
                  aria-label={isVi ? "Mở rộng âm trường" : "Spatial stereo width"}
                  min={0}
                  max={1}
                  step={0.05}
                  value={spatialWidth}
                  onChange={(e) => setSpatialWidth(Number(e.target.value))}
                  className="mussy-focus-ring absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  {isVi ? "Cân bằng Trái / Phải (L–R)" : "Stereo Balance (L–R)"}
                </span>
                <span className="font-mono-time text-[11px] text-[var(--text-muted)]">
                  {balanceLabel}
                </span>
              </div>
              <div className="relative flex h-4 items-center">
                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[var(--text-muted)]/40"
                  />
                  <div
                    className="absolute inset-y-0 rounded-full bg-[var(--accent)] transition-[left,width] duration-300 ease-[var(--ease-spring-snap)]"
                    style={{
                      left: `${Math.min(50, balancePct)}%`,
                      width: `${Math.abs(balancePct - 50)}%`,
                    }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-card)] transition-[left] duration-300 ease-[var(--ease-spring-snap)]"
                  style={{ left: `${balancePct}%` }}
                />
                <input
                  type="range"
                  aria-label={isVi ? "Cân bằng trái phải" : "Stereo balance"}
                  min={-1}
                  max={1}
                  step={0.05}
                  value={stereoBalance}
                  onChange={(e) => setStereoBalance(Number(e.target.value))}
                  className="mussy-focus-ring absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>
            </div>
          </div>

          {/* Toggles: Loudness Limiter & Soft Play/Pause */}
          <div className="space-y-2 border-t border-[var(--border-hairline)] pt-2.5 text-[12px]">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">
                {isVi
                  ? "Cân bằng âm lượng & Chống vỡ tiếng"
                  : "Loudness & Anti-Clipping Limiter"}
              </span>
              <input
                type="checkbox"
                checked={loudnessEnabled}
                onChange={(e) => setLoudnessEnabled(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">
                {isVi ? "Chuyển êm khi Phát / Tạm dừng" : "Soft Play / Pause Fade"}
              </span>
              <input
                type="checkbox"
                checked={softFadeEnabled}
                onChange={(e) => setSoftFadeEnabled(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[var(--accent)]"
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
