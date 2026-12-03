import { useState } from "react";
import { cn } from "@/lib/utils/cn";

export interface CircleCheckProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  size?: "sm" | "md";
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * Animated frosted-glass circle checkbox with SVG stroke-draw checkmark
 * and spring micro-pop when toggled on.
 */
export function CircleCheck({
  checked,
  onChange,
  size = "md",
  disabled = false,
  ariaLabel,
  className,
}: CircleCheckProps) {
  const [popping, setPopping] = useState(false);

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        disabled && "opacity-50",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => {
          const next = e.target.checked;
          setPopping(next);
          onChange(next);
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        data-checked={checked ? "true" : "false"}
        data-pop={popping ? "true" : "false"}
        onAnimationEnd={() => setPopping(false)}
        className={cn(
          "t-circle-check peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg-card)]",
          size === "sm" ? "h-[19px] w-[19px]" : "h-[22px] w-[22px]",
        )}
      >
        <svg
          viewBox="0 0 14 14"
          fill="none"
          className={size === "sm" ? "h-[11px] w-[11px]" : "h-[13px] w-[13px]"}
        >
          <path
            d="M3.2 7.3L5.9 10.1L10.9 4.2"
            stroke="currentColor"
            strokeWidth="1.95"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}
