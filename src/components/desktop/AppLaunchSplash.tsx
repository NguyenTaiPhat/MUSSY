import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { useUIStore } from "@/stores/ui-store";

type SplashCardKind = "blank-1" | "blank-2" | "blank-3" | "logo";

const CARD_SEQUENCE: SplashCardKind[] = [
  "blank-1",
  "blank-2",
  "blank-3",
  "logo",
];

function AnimatedMussyBars({ active }: { active: boolean }) {
  const uid = useId();
  const accentGradId = `splash-accent-${uid}`;
  const glowGradId = `splash-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="h-16 w-16"
    >
      <defs>
        <radialGradient id={glowGradId} cx="42%" cy="35%" r="52%">
          <stop offset="0%" stopColor="#FF6B3D" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF6B3D" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={accentGradId}
          x1="0"
          y1="13"
          x2="0"
          y2="51"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FF8A5B" />
          <stop offset="100%" stopColor="#FF5C2B" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${glowGradId})`} />
      <rect
        x="13"
        y="21"
        width="6.5"
        height="23"
        rx="3.25"
        fill="var(--text-primary)"
        className={active ? "animate-splash-bar" : "opacity-0"}
        style={{ animationDelay: "40ms" }}
      />
      <rect
        x="23"
        y="14"
        width="7"
        height="36"
        rx="3.5"
        fill={`url(#${accentGradId})`}
        className={active ? "animate-splash-bar" : "opacity-0"}
        style={{ animationDelay: "120ms" }}
      />
      <rect
        x="34"
        y="22.5"
        width="6.5"
        height="23.5"
        rx="3.25"
        fill="var(--text-primary)"
        className={active ? "animate-splash-bar" : "opacity-0"}
        style={{ animationDelay: "200ms" }}
      />
      <rect
        x="44.5"
        y="18.5"
        width="6"
        height="24.5"
        rx="3"
        fill="var(--text-muted)"
        className={active ? "animate-splash-bar" : "opacity-0"}
        style={{ animationDelay: "280ms" }}
      />
    </svg>
  );
}

function BlankDeckCard({
  kind,
  isLight,
}: {
  kind: SplashCardKind;
  isLight: boolean;
}) {
  if (kind === "logo") {
    return (
      <div
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden rounded-[26px] border shadow-2xl backdrop-blur-2xl",
          isLight
            ? "border-[#ff6b3d]/30 bg-white/92 shadow-black/10"
            : "border-[#ff6b3d]/35 bg-[#1b1b20]/95 shadow-black/55",
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 46% 36%, rgba(255,107,61,0.22) 0%, transparent 68%)",
          }}
        />
        <AnimatedMussyBars active />
      </div>
    );
  }

  const toneClass =
    kind === "blank-1"
      ? isLight
        ? "border-black/10 bg-white/78 shadow-black/8"
        : "border-white/10 bg-[#1a1a1f]/88 shadow-black/45"
      : kind === "blank-2"
        ? isLight
          ? "border-black/12 bg-[#fff6f2]/84 shadow-black/10"
          : "border-white/14 bg-[#221e21]/90 shadow-black/50"
        : isLight
          ? "border-[#ff6b3d]/25 bg-white/88 shadow-black/10"
          : "border-[#ff6b3d]/25 bg-[#231d1b]/92 shadow-black/50";

  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden rounded-[26px] border shadow-xl backdrop-blur-2xl",
        toneClass,
      )}
    >
      {/* Subtle diagonal glass light sweep across the blank frame */}
      <div
        aria-hidden="true"
        className="animate-splash-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
        style={{
          background: isLight
            ? "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.75) 50%, transparent 100%)"
            : "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.10) 50%, transparent 100%)",
        }}
      />
      {/* Delicate inner frame hairline */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-3 rounded-[18px] border border-dashed",
          isLight ? "border-black/[0.06]" : "border-white/[0.06]",
        )}
      />
    </div>
  );
}

let hasPlayedLaunchSplash = false;

/**
 * Startup launch choreography:
 * 1) 2–3 minimal blank frosted glass cards shuffle using Mussy's signature
 *    PosterCrossfade deck motion (`animate-poster-in-next` / `animate-poster-out-next`).
 * 2) Final card settles into Mussy's 4-bar Equalizer Pulse + concentric soundwave ring.
 * 3) Glass Reveal dissolves smoothly into the live app and unmounts completely.
 */
export function AppLaunchSplash() {
  const theme = useUIStore((s) => s.theme);
  const [mounted, setMounted] = useState(() => {
    if (hasPlayedLaunchSplash) return false;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      hasPlayedLaunchSplash = true;
      return false;
    }
    return true;
  });

  const [stepIndex, setStepIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!mounted) return;
    hasPlayedLaunchSplash = true;

    const t1 = window.setTimeout(() => {
      setPrevIndex(0);
      setStepIndex(1);
    }, 150);

    const t2 = window.setTimeout(() => {
      setPrevIndex(1);
      setStepIndex(2);
    }, 620);

    const t3 = window.setTimeout(() => {
      setPrevIndex(2);
      setStepIndex(3);
    }, 1090);

    const tExit = window.setTimeout(() => {
      setExiting(true);
    }, 1820);

    const tUnmount = window.setTimeout(() => {
      setMounted(false);
    }, 2360);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tExit);
      window.clearTimeout(tUnmount);
    };
  }, [mounted]);

  if (!mounted) return null;

  const isLight = theme === "light";
  const currentKind = CARD_SEQUENCE[stepIndex] ?? "logo";
  const previousKind = prevIndex !== null ? CARD_SEQUENCE[prevIndex] ?? null : null;
  const isLogoPhase = currentKind === "logo";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "fixed inset-0 z-[120] flex select-none flex-col items-center justify-center overflow-hidden transition-[opacity,transform,backdrop-filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        exiting
          ? "pointer-events-none scale-[1.04] opacity-0"
          : "scale-100 opacity-100",
      )}
      style={{
        background: isLight
          ? "radial-gradient(ellipse 80% 70% at 50% 42%, rgba(255,244,239,0.96) 0%, rgba(248,248,250,0.98) 65%, rgba(244,244,247,0.99) 100%)"
          : "radial-gradient(ellipse 80% 70% at 50% 42%, rgba(36,24,20,0.96) 0%, rgba(18,18,21,0.98) 65%, rgba(13,13,16,0.99) 100%)",
        backdropFilter: exiting ? "blur(0px)" : "blur(28px)",
      }}
    >
      {/* Soft coral ambient glow behind the shuffling deck */}
      <div
        className={cn(
          "pointer-events-none absolute h-64 w-64 rounded-full blur-[72px] transition-opacity duration-500",
          isLogoPhase ? "opacity-55" : "opacity-25",
        )}
        style={{
          background:
            "radial-gradient(circle, rgba(255,107,61,0.55) 0%, rgba(255,107,61,0) 70%)",
        }}
      />

      {/* Deck Stage: 2–3 blank frames shuffling with Mussy's PosterCrossfade motion */}
      <div className="relative flex flex-col items-center gap-6">
        <div
          className="relative isolate h-[126px] w-[126px]"
          style={{ ["--deck-spread-x" as string]: "38%" }}
        >
          {/* Ambient back ghost frame for physical card-deck depth */}
          <div
            className={cn(
              "pointer-events-none absolute inset-0 -z-10 translate-y-2.5 scale-[0.86] rounded-[26px] border opacity-45 transition-opacity duration-500",
              isLight
                ? "border-black/8 bg-white/55"
                : "border-white/8 bg-white/[0.04]",
              isLogoPhase && "opacity-0",
            )}
          />

          {/* Concentric pulse ring when Equalizer Logo snaps in */}
          {isLogoPhase ? (
            <span className="animate-splash-ring pointer-events-none absolute inset-0 rounded-[28px] border-2 border-[#ff6b3d]/55" />
          ) : null}

          {/* Outgoing blank frame swinging left behind */}
          {previousKind ? (
            <div
              key={`splash-out-${stepIndex}`}
              className="animate-poster-out-next pointer-events-none absolute inset-0"
            >
              <BlankDeckCard kind={previousKind} isLight={isLight} />
            </div>
          ) : null}

          {/* Incoming frame swinging right into front */}
          <div
            key={`splash-in-${stepIndex}`}
            className={cn(
              "relative h-full w-full",
              stepIndex > 0 ? "animate-poster-in-next" : "z-20",
            )}
          >
            <BlankDeckCard kind={currentKind} isLight={isLight} />
          </div>
        </div>

        {/* App Name & Subtle Sync Pulse Below the Deck */}
        <div className="flex flex-col items-center gap-2 text-center">
          <h1
            className={cn(
              "text-[24px] font-bold tracking-[-0.03em] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
              isLight ? "text-[#141417]" : "text-[#f4f4f6]",
              isLogoPhase ? "translate-y-0 scale-105 opacity-100" : "translate-y-0.5 opacity-80",
            )}
          >
            Mussy
          </h1>

          {/* Minimal loading dots / progress indicator */}
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={cn(
                  "h-1 rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  dot === stepIndex
                    ? "w-5 bg-[#ff6b3d]"
                    : dot < stepIndex
                      ? "w-1.5 bg-[#ff6b3d]/55"
                      : isLight
                        ? "w-1.5 bg-black/15"
                        : "w-1.5 bg-white/15",
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
