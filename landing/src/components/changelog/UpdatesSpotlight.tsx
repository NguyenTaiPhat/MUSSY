import { motion } from "framer-motion";
import { Check, Download, RefreshCw } from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatReleaseDate } from "@/lib/format";
import type { ReleaseAsset, ReleaseEntry } from "@/types/release";

interface UpdatesSpotlightProps {
  latest: ReleaseEntry;
  onDownloadAsset: (release: ReleaseEntry, asset: ReleaseAsset) => void;
}

export function UpdatesSpotlight({ latest, onDownloadAsset }: UpdatesSpotlightProps) {
  const { lang, t } = useLanguage();
  const primaryAsset = latest.assets.exe ?? latest.assets.msi;

  return (
    <section
      id="updates"
      className="border-t border-[var(--border-hairline)] px-5 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl"
        >
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.75rem] sm:leading-[1.1]">
            {t.updates.headingLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.updates.headingAccent}
            </span>
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
            {t.updates.subtitle}
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Latest Release Spotlight */}
          <SpotlightCard className="p-6 sm:p-8 lg:col-span-6">
            <div className="flex h-full flex-col justify-between gap-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                    <span className="font-mono-code">{latest.tag}</span>
                    <span>·</span>
                    <span>{t.updates.spotlightBadge}</span>
                  </span>
                  <span className="font-mono-code text-xs text-[var(--text-muted)]">
                    {formatReleaseDate(latest.publishedAt, lang)}
                  </span>
                </div>

                <h3 className="mt-5 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                  {latest.title[lang]}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {latest.summary[lang]}
                </p>

                <ul className="mt-5 space-y-2.5">
                  {latest.highlights.map((hl) => (
                    <li
                      key={hl.en}
                      className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--status-ready-soft)] text-[var(--status-ready)]">
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                      <span>{hl[lang]}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <RefreshCw size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  <span>{t.updates.autoUpdaterNote}</span>
                </div>

                {primaryAsset && (
                  <button
                    type="button"
                    onClick={() => onDownloadAsset(latest, primaryAsset)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--cta-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90"
                  >
                    <Download size={14} />
                    <span>
                      {t.nav.downloadNow} {latest.tag} ({primaryAsset.format.toUpperCase()})
                    </span>
                  </button>
                )}
              </div>
            </div>
          </SpotlightCard>

          {/* Right: Active Multi-Platform & Feature Roadmap */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-6">
            <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              {t.updates.roadmapTitle}
            </h3>

            <div className="mt-5 divide-y divide-[var(--border-hairline)]">
              {t.updates.roadmapItems.map((item) => (
                <div key={item.title} className="py-4 first:pt-1 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">
                      {item.title}
                    </h4>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        item.tone === "soon" &&
                          "bg-[var(--status-soon-soft)] text-[var(--status-soon)]",
                        item.tone === "ready" &&
                          "bg-[var(--status-ready-soft)] text-[var(--status-ready)]",
                        item.tone === "unavailable" &&
                          "bg-[var(--status-unavailable-soft)] text-[var(--status-unavailable)]",
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
