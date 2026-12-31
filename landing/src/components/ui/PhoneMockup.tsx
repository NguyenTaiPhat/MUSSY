import { AnimatePresence, motion } from "framer-motion";
import { Maximize2 } from "lucide-react";
import { cn } from "@/lib/cn";

interface PhoneMockupProps {
  src: string;
  alt: string;
  screenKey?: string;
  onClick?: () => void;
  ariaLabel?: string;
  zoomLabel?: string;
  badgeText?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  loading?: "eager" | "lazy";
}

export function PhoneMockup({
  src,
  alt,
  screenKey,
  onClick,
  ariaLabel,
  zoomLabel,
  badgeText,
  size = "lg",
  className,
  loading = "eager",
}: PhoneMockupProps) {
  const outerRadius =
    size === "sm" ? "rounded-[26px] p-[5px]" : size === "md" ? "rounded-[30px] p-[6px]" : "rounded-[38px] p-[7px]";
  const screenRadius =
    size === "sm" ? "rounded-[21px]" : size === "md" ? "rounded-[24px]" : "rounded-[31px]";

  const content = (
    <div className={cn("phone-chassis relative select-none", outerRadius)}>
      {/* Tactile anodized side buttons */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[22%] -right-[2.5px] h-10 w-[2.5px] rounded-r-sm bg-gradient-to-b from-white/30 via-white/15 to-white/25"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[35%] -right-[2.5px] h-7 w-[2.5px] rounded-r-sm bg-gradient-to-b from-white/25 via-white/12 to-white/20"
      />

      {/* Inner display aperture */}
      <div className={cn("relative overflow-hidden bg-black ring-1 ring-black/80", screenRadius)}>
        {/* Subtle top-left glass specular sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-br from-white/[0.09] via-transparent to-transparent"
        />

        <AnimatePresence mode="wait">
          <motion.img
            key={screenKey ?? src}
            src={src}
            alt={alt}
            loading={loading}
            initial={{ opacity: 0.35, scale: 1.01 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.35, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="block aspect-[9/20] w-full object-cover"
          />
        </AnimatePresence>

        {zoomLabel && (
          <span className="pointer-events-none absolute top-3 right-3 z-30 inline-flex items-center gap-1 rounded-full bg-black/72 px-2.5 py-1 text-[10.5px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100">
            <Maximize2 size={10} />
            <span>{zoomLabel}</span>
          </span>
        )}

        {badgeText && (
          <span className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-30 flex items-center justify-center rounded-full bg-black/76 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/95 backdrop-blur-md transition-colors group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-ink)]">
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? alt}
        className={cn("group block text-left focus-visible:rounded-[38px]", className)}
      >
        {content}
      </button>
    );
  }

  return <div className={className}>{content}</div>;
}
