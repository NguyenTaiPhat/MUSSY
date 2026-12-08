import { useMemo, useRef, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight, Download } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatBytes, formatReleaseDate } from "@/lib/format";
import type { ChangeCategory, ReleaseAsset, ReleaseEntry } from "@/types/release";

type FilterValue = "all" | ChangeCategory;

const FILTERS: FilterValue[] = ["all", "feature", "ui", "fix", "system"];
const INITIAL_VISIBLE_COUNT = 8;

const CATEGORY_STYLES: Record<ChangeCategory, string> = {
  feature: "bg-[var(--accent-soft)] text-[var(--accent)]",
  ui: "bg-sky-500/15 text-sky-400 [data-theme='light']_&:text-sky-700",
  fix: "bg-[var(--status-ready-soft)] text-[var(--status-ready)]",
  system: "bg-[var(--bg-raised)] text-[var(--text-secondary)]",
};

interface ChangelogTimelineProps {
  releases: ReleaseEntry[];
  onDownloadAsset: (release: ReleaseEntry, asset: ReleaseAsset) => void;
}

export function ChangelogTimeline({ releases, onDownloadAsset }: ChangelogTimelineProps) {
  const { lang, t } = useLanguage();
  const [filter, setFilter] = useState<FilterValue>("all");
  const [showAll, setShowAll] = useState(false);
  const ledgerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ledgerRef,
    offset: ["start 75%", "end 70%"],
  });
  const railScaleY = useSpring(scrollYProgress, { stiffness: 180, damping: 28 });

  const filteredReleases = useMemo(() => {
    if (filter === "all") return releases;
    return releases
      .map((release) => ({
        ...release,
        changes: release.changes.filter((c) => c.category === filter),
      }))
      .filter((release) => release.changes.length > 0);
  }, [filter, releases]);

  const visibleReleases = useMemo(() => {
    if (filter !== "all" || showAll) return filteredReleases;
    return filteredReleases.slice(0, INITIAL_VISIBLE_COUNT);
  }, [filter, filteredReleases, showAll]);

  const hiddenCount = filteredReleases.length - visibleReleases.length;

  return (
    <section
      id="changelog"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-void)]/55 px-5 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <motion.div
            initial={{ opacity: 0.92, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <h2 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.75rem] sm:leading-[1.1]">
              {t.changelog.headingLead}{" "}
              <span className="font-editorial font-normal text-[var(--accent)]">
                {t.changelog.headingAccent}
              </span>
            </h2>
            <p className="mt-4 text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
              {t.changelog.subtitle}
            </p>
          </motion.div>

          {/* Animated Category Filter Pills */}
          <div
            role="tablist"
            aria-label="Filter changelog entries"
            className="relative inline-flex flex-wrap gap-1 self-start rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 lg:self-auto"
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
                    "relative z-10 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "text-[var(--cta-ink)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="changelog-filter-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-[var(--cta-bg)]"
                    />
                  )}
                  {t.changelog.filters[val]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Studio Ledger Timeline */}
        <div ref={ledgerRef} className="relative mt-14 pl-7 sm:pl-10">
          {/* Base vertical hairline */}
          <div
            aria-hidden="true"
            className="absolute top-2 bottom-2 left-[7px] w-[1px] bg-[var(--border-hairline)] sm:left-[11px]"
          />
          {/* Scroll-linked active glow rail */}
          <motion.div
            aria-hidden="true"
            style={{ scaleY: railScaleY, transformOrigin: "50% 0%" }}
            className="absolute top-2 bottom-2 left-[6.5px] w-[2px] rounded-full bg-[var(--accent)] sm:left-[10.5px]"
          />

          {filteredReleases.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm text-[var(--text-secondary)]">{t.changelog.emptyFilter}</p>
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-3 cursor-pointer rounded-lg bg-[var(--cta-bg)] px-4 py-2 text-xs font-semibold text-[var(--cta-ink)]"
              >
                {t.changelog.showAllVersions}
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {visibleReleases.map((release, idx) => (
                <motion.article
                  key={release.tag}
                  initial={{ opacity: 0.92, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{
                    duration: 0.4,
                    delay: Math.min(idx * 0.04, 0.16),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="relative rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--border-strong)] sm:p-7"
                >
                  {/* Timeline node marker */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-7 -left-[26px] h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-void)] sm:-left-[34px]",
                      release.isLatest ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]",
                    )}
                  />

                  <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-lg font-bold text-[var(--text-primary)]">
                          {release.tag}
                        </span>
                        {release.isLatest && (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                            {t.changelog.latestBadge}
                          </span>
                        )}
                        {release.isLiveAutoDetected && (
                          <span className="rounded-full bg-[var(--status-ready-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-ready)]">
                            {t.changelog.liveBadge}
                          </span>
                        )}
                        <span className="font-mono-code text-xs text-[var(--text-muted)]">
                          {formatReleaseDate(release.publishedAt, lang)}
                        </span>
                      </div>

                      <h3 className="mt-2 text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        {release.title[lang]}
                      </h3>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                        {release.summary[lang]}
                      </p>
                    </div>

                    {/* Per-version direct downloads */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {release.assets.exe && (
                        <button
                          type="button"
                          onClick={() => onDownloadAsset(release, release.assets.exe!)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-raised)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          <Download size={13} />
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
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        >
                          <Download size={12} />
                          <span>{t.changelog.downloadMsi}</span>
                        </button>
                      )}

                      <a
                        href={release.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      >
                        <span>{t.changelog.viewOnGithub}</span>
                        <ArrowUpRight size={12} />
                      </a>
                    </div>
                  </div>

                  {/* Categorized Change Items */}
                  <ul className="mt-5 space-y-2.5">
                    {release.changes.map((change, cIdx) => (
                      <li
                        key={`${release.tag}-${cIdx}`}
                        className="flex flex-col gap-1.5 text-sm sm:flex-row sm:items-baseline sm:gap-3"
                      >
                        <span
                          className={cn(
                            "inline-flex w-fit shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold",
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
                </motion.article>
              ))}

              {hiddenCount > 0 ? (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    {lang === "vi"
                      ? `Xem thêm ${hiddenCount} phiên bản cũ hơn (tất cả ${filteredReleases.length} bản)`
                      : `Show ${hiddenCount} older releases (all ${filteredReleases.length})`}
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
