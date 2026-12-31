import { useMemo, useRef, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight, Download, Monitor, Smartphone } from "lucide-react";
import { CURATED_ANDROID_RELEASES } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatBytes, formatReleaseDate } from "@/lib/format";
import type { ChangeCategory, ReleaseAsset, ReleaseEntry } from "@/types/release";

type FilterValue = "all" | ChangeCategory;
type ChangelogPlatform = "windows" | "android";

const FILTERS: FilterValue[] = ["all", "feature", "ui", "fix", "system"];
const INITIAL_VISIBLE_COUNT = 8;

const CATEGORY_STYLES: Record<ChangeCategory, string> = {
  feature: "text-[var(--accent)]",
  ui: "text-sky-600 [data-theme='dark']_&:text-sky-400",
  fix: "text-[var(--status-ready)]",
  system: "text-[var(--text-muted)]",
};

interface ChangelogTimelineProps {
  releases: ReleaseEntry[];
  androidReleases?: ReleaseEntry[];
  onDownloadAsset: (release: ReleaseEntry, asset: ReleaseAsset) => void;
}

export function ChangelogTimeline({
  releases,
  androidReleases = CURATED_ANDROID_RELEASES,
  onDownloadAsset,
}: ChangelogTimelineProps) {
  const { lang, t } = useLanguage();
  const [platform, setPlatform] = useState<ChangelogPlatform>("windows");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [showAll, setShowAll] = useState(false);
  const ledgerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ledgerRef,
    offset: ["start 75%", "end 70%"],
  });
  const railScaleY = useSpring(scrollYProgress, { stiffness: 180, damping: 28 });

  const activeReleases = platform === "windows" ? releases : androidReleases;

  const filteredReleases = useMemo(() => {
    if (filter === "all") return activeReleases;
    return activeReleases
      .map((release) => ({
        ...release,
        changes: release.changes.filter((c) => c.category === filter),
      }))
      .filter((release) => release.changes.length > 0);
  }, [activeReleases, filter]);

  const visibleReleases = useMemo(() => {
    if (filter !== "all" || showAll) return filteredReleases;
    return filteredReleases.slice(0, INITIAL_VISIBLE_COUNT);
  }, [filter, filteredReleases, showAll]);

  const hiddenCount = filteredReleases.length - visibleReleases.length;

  return (
    <section
      id="changelog"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-void)]/55 px-5 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.85rem] sm:leading-[1.08]">
              {t.changelog.headingLead}{" "}
              <span className="font-editorial font-normal text-[var(--accent)]">
                {t.changelog.headingAccent}
              </span>
            </h2>
            <p className="mt-4 text-pretty text-[15.5px] leading-[1.7] text-[var(--text-secondary)]">
              {t.changelog.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5 lg:self-end">
            {/* Editorial Platform Switcher (Windows | Android) */}
            <div
              role="group"
              aria-label="Changelog platform"
              className="inline-flex shrink-0 items-center gap-3.5 border-b border-[var(--border-hairline)] pb-2.5"
            >
              {(
                [
                  { id: "windows" as const, label: t.changelog.platformWindows, icon: Monitor },
                  { id: "android" as const, label: t.changelog.platformAndroid, icon: Smartphone },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = platform === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setPlatform(opt.id);
                      setShowAll(false);
                    }}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold transition-colors",
                      active
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <Icon size={13.5} strokeWidth={2} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Editorial Underline Category Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filter changelog entries"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border-hairline)] sm:flex-nowrap"
            >
              {FILTERS.map((val) => {
                const active = filter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(val)}
                    className={cn(
                      "relative cursor-pointer whitespace-nowrap pb-2.5 text-[13px] font-medium transition-colors",
                      active
                        ? "font-semibold text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                    )}
                  >
                    {t.changelog.filters[val]}
                    {active && (
                      <motion.span
                        layoutId="changelog-filter-underline"
                        transition={{ type: "spring", stiffness: 460, damping: 36 }}
                        className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[var(--accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Studio Ledger Timeline */}
        <div ref={ledgerRef} className="relative mt-14 pl-7 sm:pl-10">
          <div
            aria-hidden="true"
            className="absolute top-2 bottom-2 left-[7px] w-[1px] bg-[var(--border-hairline)] sm:left-[11px]"
          />
          <motion.div
            aria-hidden="true"
            style={{ scaleY: railScaleY, transformOrigin: "50% 0%" }}
            className="absolute top-2 bottom-2 left-[6.5px] w-[2px] rounded-full bg-[var(--accent)] sm:left-[10.5px]"
          />

          {filteredReleases.length === 0 ? (
            <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--text-secondary)]">{t.changelog.emptyFilter}</p>
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-4 cursor-pointer rounded-full bg-[var(--cta-bg)] px-5 py-2 text-xs font-semibold text-[var(--cta-ink)]"
              >
                {t.changelog.showAllVersions}
              </button>
            </div>
          ) : (
            <div className="space-y-7">
              {visibleReleases.map((release) => (
                <article
                  key={release.tag}
                  className="relative rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 transition-colors hover:border-[var(--border-strong)] sm:p-8"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-8 -left-[26px] h-3 w-3 rounded-full border-2 border-[var(--bg-canvas)] sm:-left-[34px]",
                      release.isLatest ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]",
                    )}
                  />

                  <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono-code text-lg font-bold text-[var(--text-primary)]">
                          {release.tag}
                        </span>
                        {release.isLatest && (
                          <span className="font-mono-code text-[11px] font-semibold text-[var(--accent)]">
                            · {t.changelog.latestBadge}
                          </span>
                        )}
                        {release.isLiveAutoDetected && (
                          <span className="font-mono-code text-[11px] font-semibold text-[var(--status-ready)]">
                            · {t.changelog.liveBadge}
                          </span>
                        )}
                        <span className="font-mono-code text-xs text-[var(--text-muted)]">
                          {formatReleaseDate(release.publishedAt, lang)}
                        </span>
                      </div>

                      <h3 className="mt-2 text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        {release.title[lang]}
                      </h3>
                      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                        {release.summary[lang]}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {release.assets.exe && (
                        <button
                          type="button"
                          onClick={() => onDownloadAsset(release, release.assets.exe!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          <Download size={12.5} />
                          <span>{t.changelog.downloadExe}</span>
                          {release.assets.exe.sizeBytes && (
                            <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">
                              {formatBytes(release.assets.exe.sizeBytes)}
                            </span>
                          )}
                        </button>
                      )}

                      {release.assets.msi && (
                        <button
                          type="button"
                          onClick={() => onDownloadAsset(release, release.assets.msi!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          <Download size={12} />
                          <span>{t.changelog.downloadMsi}</span>
                        </button>
                      )}

                      {release.assets.apk && (
                        <button
                          type="button"
                          onClick={() => onDownloadAsset(release, release.assets.apk!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
                        >
                          <Download size={12.5} />
                          <span>{t.changelog.downloadApk}</span>
                          {release.assets.apk.sizeBytes && (
                            <span className="font-mono-code text-[10.5px] opacity-85">
                              {formatBytes(release.assets.apk.sizeBytes)}
                            </span>
                          )}
                        </button>
                      )}

                      <a
                        href={release.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
                      >
                        <span>{t.changelog.viewOnGithub}</span>
                        <ArrowUpRight size={12} />
                      </a>
                    </div>
                  </div>

                  <ul className="mt-5 space-y-2.5">
                    {release.changes.map((change, cIdx) => (
                      <li
                        key={`${release.tag}-${cIdx}`}
                        className="flex flex-col gap-1 text-sm sm:flex-row sm:items-baseline sm:gap-3.5"
                      >
                        <span
                          className={cn(
                            "font-mono-code w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide",
                            CATEGORY_STYLES[change.category],
                          )}
                        >
                          {t.changelog.filters[change.category]}
                        </span>
                        <span className="leading-relaxed text-[var(--text-secondary)]">
                          {change.text[lang]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}

          {hiddenCount > 0 && (
            <div className="mt-9 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {t.changelog.showAllVersions} (+{hiddenCount})
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
