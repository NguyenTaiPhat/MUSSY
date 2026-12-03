import { cn } from "@/lib/utils/cn";

interface SkeletonProps {
  className?: string;
}

/**
 * Frosted-glass skeleton placeholder with GPU-only diagonal sheen shimmer.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "mussy-shimmer rounded-[8px] border border-[var(--border-hairline)]",
        className,
      )}
    />
  );
}

const TRACK_TITLE_WIDTHS = ["58%", "70%", "48%", "64%", "54%", "74%", "60%", "46%"];
const TRACK_ARTIST_WIDTHS = ["28%", "34%", "24%", "32%", "26%", "36%", "30%", "25%"];

/**
 * 1:1 layout-matched skeleton matching `TrackRow` (40×40 artwork, title + artist lines,
 * duration pill, and subtle action indicators) so swapping to loaded rows never jumps.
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
              <div className="mussy-shimmer h-10 w-10 shrink-0 rounded-[8px] border border-[var(--border-hairline)]" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  style={{ width: titleW }}
                  className="mussy-shimmer h-3.5 max-w-[300px] rounded-full"
                />
                <div
                  style={{ width: artistW }}
                  className="mussy-shimmer h-2.5 max-w-[160px] rounded-full opacity-75"
                />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="mussy-shimmer h-3 w-10 rounded-full opacity-70" />
              <div className="mussy-shimmer h-6 w-6 rounded-[7px] opacity-60" />
              <div className="mussy-shimmer hidden h-6 w-6 rounded-[7px] opacity-60 sm:block" />
              <div className="mussy-shimmer h-6 w-6 rounded-[7px] opacity-60" />
            </div>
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
        "rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/80 p-2 backdrop-blur-md",
        className,
      )}
    >
      {content}
    </div>
  );
}

/**
 * 1:1 layout-matched Frosted Glass Hero + Mussy Equalizer Pulse + Popular TrackRows skeleton
 * for `ArtistView` so there is zero layout jump when artist data arrives.
 */
export function ArtistProfileSkeleton({ label }: { label?: string }) {
  return (
    <div className="space-y-10 pb-8" aria-label={label ?? "Loading artist profile"}>
      {/* Exact matching Cinema Hero Card geometry (rounded-[22px], h-340/400/440) */}
      <div className="mussy-shimmer relative flex h-[340px] flex-col justify-between overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/70 shadow-lg backdrop-blur-xl sm:h-[400px] lg:h-[440px]">
        {/* Top Floating Controls Skeleton */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-4 sm:px-6 lg:px-8">
          <div className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
          <div className="flex items-center gap-2">
            <div className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
            <div className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
            <div className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
          </div>
        </div>

        {/* Center Mussy 4-Bar Equalizer Pulse */}
        <div className="relative z-10 flex flex-col items-center justify-center gap-2.5">
          <div
            className="mussy-eq flex h-7 items-end gap-[4px]"
            data-playing="true"
            aria-hidden="true"
          >
            <span
              className="mussy-eq-bar !w-[3.5px]"
              style={{ background: "var(--accent)", opacity: 0.85 }}
            />
            <span
              className="mussy-eq-bar !w-[3.5px]"
              style={{ background: "var(--accent)", opacity: 0.95 }}
            />
            <span
              className="mussy-eq-bar !w-[3.5px]"
              style={{ background: "var(--accent)", opacity: 0.9 }}
            />
            <span
              className="mussy-eq-bar !w-[3.5px]"
              style={{ background: "var(--accent)", opacity: 0.8 }}
            />
          </div>
          {label ? (
            <span className="text-[12px] font-medium tracking-wide text-[var(--text-muted)]">
              {label}
            </span>
          ) : null}
        </div>

        {/* Bottom-Center Artist Name + 3 Action Pills Skeleton */}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-6">
          <div className="flex flex-col items-center gap-2">
            <div className="h-9 w-48 rounded-full bg-[var(--bg-raised)]/80 sm:h-11 sm:w-64" />
            <div className="h-3.5 w-32 rounded-full bg-[var(--bg-raised)]/60" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <div className="h-11 w-[124px] rounded-full bg-[var(--accent)]/25" />
            <div className="h-11 w-[114px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
            <div className="h-11 w-[114px] rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]/65" />
          </div>
        </div>
      </div>

      {/* Popular Section Header + Filter Pills + Track Rows */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="mussy-shimmer h-6 w-24 rounded-full" />
            <div className="mussy-shimmer h-7 w-16 rounded-full" />
            <div className="mussy-shimmer h-7 w-16 rounded-full opacity-75" />
            <div className="mussy-shimmer h-7 w-16 rounded-full opacity-60" />
          </div>
          <div className="mussy-shimmer h-9 w-44 rounded-full" />
        </div>
        <TrackRowSkeleton count={6} />
      </div>
    </div>
  );
}

/**
 * 1:1 layout-matched skeleton matching `SearchExperience` (Top Result hero + Songs list).
 */
export function SearchResultsSkeleton() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]"
      aria-label="Loading search results"
    >
      {/* Top Result Hero Card Skeleton */}
      <div className="space-y-3">
        <div className="mussy-shimmer h-5 w-36 rounded-full" />
        <div className="flex flex-col justify-between rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/80 p-5 backdrop-blur-md">
          <div className="space-y-4">
            <div className="mussy-shimmer h-24 w-24 rounded-[10px] border border-[var(--border-hairline)]" />
            <div className="space-y-2">
              <div className="mussy-shimmer h-6 w-3/4 rounded-full" />
              <div className="mussy-shimmer h-3.5 w-1/2 rounded-full opacity-75" />
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between">
            <div className="mussy-shimmer h-9 w-9 rounded-[8px]" />
            <div className="h-12 w-12 rounded-full bg-[var(--accent)]/25" />
          </div>
        </div>
      </div>

      {/* Songs List Skeleton */}
      <div className="space-y-3">
        <div className="mussy-shimmer h-5 w-24 rounded-full" />
        <TrackRowSkeleton count={5} />
      </div>
    </div>
  );
}
