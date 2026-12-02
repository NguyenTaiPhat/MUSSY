"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";

interface MussyLogoProps {
  compact?: boolean;
  className?: string;
}

export function MussyLogo({ compact = false, className }: MussyLogoProps) {
  const uid = useId();
  const accentGradId = `mussy-accent-${uid}`;
  const glowGradId = `mussy-glow-${uid}`;

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        {...(compact
          ? { role: "img", "aria-label": "Mussy" }
          : { "aria-hidden": true })}
        viewBox="0 0 32 32"
        fill="none"
        className="h-7 w-7 shrink-0"
      >
        <defs>
          <radialGradient id={glowGradId} cx="42%" cy="34%" r="50%">
            <stop offset="0%" stopColor="#FF6B3D" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#FF6B3D" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={accentGradId} x1="0" y1="6.5" x2="0" y2="25.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF8A5B" />
            <stop offset="100%" stopColor="#FF5C2B" />
          </linearGradient>
        </defs>
        <rect
          width="32"
          height="32"
          rx="8"
          fill="var(--bg-card)"
          stroke="var(--border-hairline)"
        />
        <rect width="32" height="32" rx="8" fill={`url(#${glowGradId})`} />
        <rect x="6.5" y="10.5" width="3.25" height="11.5" rx="1.625" fill="var(--text-primary)" />
        <rect x="11.5" y="7" width="3.5" height="18" rx="1.75" fill={`url(#${accentGradId})`} />
        <rect x="17" y="11.25" width="3.25" height="11.75" rx="1.625" fill="var(--text-primary)" />
        <rect x="22.25" y="9.25" width="3" height="12.25" rx="1.5" fill="var(--text-muted)" />
      </svg>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
          Mussy
        </span>
      )}
    </span>
  );
}
