"use client";

import { cn } from "@/lib/utils/cn";

export interface MussyWaveLoaderProps {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  label?: string;
}

const SIZE_PRESETS = {
  xs: { container: "h-3 gap-[2px]", bar: "w-[2px]" },
  sm: { container: "h-3.5 gap-[2.5px]", bar: "w-[2.5px]" },
  md: { container: "h-4 gap-[3px]", bar: "w-[3px]" },
  lg: { container: "h-5 gap-[3.5px]", bar: "w-[3.5px]" },
} as const;

/**
 * 3-bar breathing equalizer wave loader matching Mussy Android's `MussyPulseLoader`.
 * Replaces circular spinning loaders inside Play buttons and player surfaces using
 * GPU-composited `scaleY` transforms (zero layout thrash, honors `reduce-motion`).
 */
export function MussyWaveLoader({
  size = "md",
  className,
  label = "Loading audio",
}: MussyWaveLoaderProps) {
  const preset = SIZE_PRESETS[size];
  return (
    <span
      role="status"
      aria-label={label}
      data-testid="mussy-wave-loader"
      className={cn(
        "inline-flex items-center justify-center",
        preset.container,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "animate-mussy-wave-1 h-full rounded-full bg-current origin-center",
          preset.bar,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "animate-mussy-wave-2 h-full rounded-full bg-current origin-center",
          preset.bar,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "animate-mussy-wave-3 h-full rounded-full bg-current origin-center",
          preset.bar,
        )}
      />
    </span>
  );
}
