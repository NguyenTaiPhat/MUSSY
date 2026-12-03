import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface SkeletonProps {
  className?: string;
}

/**
 * Minimalist borderless luminous glass placeholder with GPU-only sheen shimmer.
 * Inherits the underlying Aurora hue cleanly in both Dark and Light themes.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("mussy-shimmer rounded-[10px]", className)}
    />
  );
}

const TRACK_TITLE_WIDTHS = ["52%", "64%", "44%", "58%", "48%", "68%", "56%", "42%"];
const TRACK_ARTIST_WIDTHS = ["24%", "30%", "20%", "28%", "22%", "32%", "26%", "21%"];

/**
 * Clean 1:1 skeleton matching `TrackRow` without visual clutter.
 */
export function TrackRowSkeleton({
  count = 6,
  bare = false,
  className,
}: {
  count?: number;
  bare?: boolean;
  className?: string;
}) {
  const content = (
    <div className="space-y-0.5">
      {Array.from({ length: count }).map((_, i) => {
        const titleW = TRACK_TITLE_WIDTHS[i % TRACK_TITLE_WIDTHS.length];
        const artistW = TRACK_ARTIST_WIDTHS[i % TRACK_ARTIST_WIDTHS.length];
        return (
          <div
            key={i}
            className="flex items-center justify-between gap-3 rounded-[8px] px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="mussy-shimmer h-10 w-10 shrink-0 rounded-[8px]" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  style={{ width: titleW }}
                  className="mussy-shimmer h-3.5 max-w-[280px] rounded-full"
                />
                <div
                  style={{ width: artistW }}
                  className="mussy-shimmer h-2.5 max-w-[140px] rounded-full opacity-70"
                />
              </div>
            </div>
            <div className="mussy-shimmer h-3 w-10 shrink-0 rounded-full opacity-60" />
          </div>
        );
      })}
    </div>
  );

  if (bare) {
    return <div className={className}>{content}</div>;
  }

  return (
    <div
      className={cn(
        "rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/65 p-2 backdrop-blur-md",
        className,
      )}
    >
      {content}
    </div>
  );
}

/**
 * Pure Apple Music-style minimalist glass skeleton matching `ArtistView` 1:1.
 * No floating text or spinner clutter — calm translucent glass that inherits the Aurora tint.
 */
export function ArtistProfileSkeleton({
  onBack,
  backLabel,
}: {
  onBack?: () => void;
  backLabel?: string;
}) {
  return (
    <div className="space-y-10 pb-8" aria-label="Loading artist profile">
      {/* Exact matching Cinema Hero geometry (rounded-[22px], h-340/400/440) */}
      <div className="relative flex h-[340px] flex-col justify-between overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/45 shadow-lg backdrop-blur-xl sm:h-[400px] lg:h-[440px]">
        {/* Soft full-card shimmer veil */}
        <div
          aria-hidden="true"
          className="mussy-shimmer pointer-events-none absolute inset-0 opacity-45"
        />
        {/* Subtle bottom scrim matching the real hero gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, transparent 0%, transparent 45%, rgba(0,0,0,0.28) 100%)",
          }}
        />

        {/* Real interactive Back button on top-left so user can navigate back anytime */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-4 sm:px-6 lg:px-8">
          {onBack ? (
            <button
              type="button"
              aria-label={backLabel ?? "Back"}
              onClick={onBack}
              className="mussy-focus-ring flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/60 text-[var(--text-primary)] backdrop-blur-md transition-colors hover:bg-[var(--bg-raised)]"
            >
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
          ) : (
            <div className="mussy-shimmer h-10 w-10 rounded-full" />
          )}
        </div>

        {/* Calm Bottom-Center Identity & Action Pills (uniform borderless glass) */}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-6">
          <div className="flex flex-col items-center gap-2.5">
            <div className="mussy-shimmer h-9 w-48 rounded-full sm:h-11 sm:w-60" />
            <div className="mussy-shimmer h-3 w-28 rounded-full opacity-70" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <div className="mussy-shimmer h-11 w-[118px] rounded-full" />
            <div className="mussy-shimmer h-11 w-[112px] rounded-full opacity-80" />
            <div className="mussy-shimmer h-11 w-[112px] rounded-full opacity-80" />
          </div>
        </div>
      </div>

      {/* Popular Section Header + Track Rows */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="mussy-shimmer h-6 w-24 rounded-full" />
            <div className="mussy-shimmer h-7 w-16 rounded-full opacity-75" />
            <div className="mussy-shimmer h-7 w-16 rounded-full opacity-60" />
          </div>
          <div className="mussy-shimmer h-9 w-40 rounded-full opacity-70" />
        </div>
        <TrackRowSkeleton count={6} />
      </div>
    </div>
  );
}

/**
 * Clean 1:1 skeleton matching `SearchExperience` (Top Result hero + Songs list).
 */
export function SearchResultsSkeleton() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]"
      aria-label="Loading search results"
    >
      {/* Top Result Hero Card Skeleton */}
      <div className="space-y-3">
        <div className="mussy-shimmer h-5 w-32 rounded-full opacity-80" />
        <div className="flex flex-col justify-between rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/65 p-5 backdrop-blur-md">
          <div className="space-y-4">
            <div className="mussy-shimmer h-24 w-24 rounded-[10px]" />
            <div className="space-y-2">
              <div className="mussy-shimmer h-6 w-3/4 rounded-full" />
              <div className="mussy-shimmer h-3.5 w-1/2 rounded-full opacity-70" />
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between">
            <div className="mussy-shimmer h-9 w-9 rounded-[8px] opacity-70" />
            <div className="mussy-shimmer h-12 w-12 rounded-full" />
          </div>
        </div>
      </div>

      {/* Songs List Skeleton */}
      <div className="space-y-3">
        <div className="mussy-shimmer h-5 w-20 rounded-full opacity-80" />
        <TrackRowSkeleton count={5} />
      </div>
    </div>
  );
}
