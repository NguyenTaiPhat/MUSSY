import { Download, RefreshCw } from "lucide-react";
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
      className="border-t border-[var(--border-hairline)] px-5 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.85rem] sm:leading-[1.08]">
            {t.updates.headingLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.updates.headingAccent}
            </span>
          </h2>
          <p className="mt-4 text-pretty text-[15.5px] leading-[1.7] text-[var(--text-secondary)]">
            {t.updates.subtitle}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Latest Release Editorial Spotlight */}
          <SpotlightCard className="p-7 sm:p-9 lg:col-span-6">
            <div className="flex h-full flex-col justify-between gap-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                    <span className="font-mono-code">{latest.tag}</span>
                    <span aria-hidden="true" className="opacity-45">
                      ·
                    </span>
                    <span>{t.updates.spotlightBadge}</span>
                  </div>
                  <span className="font-mono-code text-xs text-[var(--text-muted)]">
                    {formatReleaseDate(latest.publishedAt, lang)}
                  </span>
                </div>

                <h3 className="mt-6 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                  {latest.title[lang]}
                </h3>
                <p className="mt-3 text-sm leading-[1.7] text-[var(--text-secondary)]">
                  {latest.summary[lang]}
                </p>

                <ul className="mt-6 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {latest.highlights.map((hl) => (
                    <li
                      key={hl.en}
                      className="flex items-start gap-3 py-3 text-sm leading-relaxed text-[var(--text-primary)]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-ready)]"
                      />
                      <span>{hl[lang]}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
                <p className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <RefreshCw size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  <span>{t.updates.autoUpdaterNote}</span>
                </p>

                {primaryAsset && (
                  <button
                    type="button"
                    onClick={() => onDownloadAsset(latest, primaryAsset)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--cta-bg)] px-5 py-2.5 text-xs font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90"
                  >
                    <Download size={13.5} />
                    <span>
                      {t.nav.downloadNow} {latest.tag} ({primaryAsset.format.toUpperCase()})
                    </span>
                  </button>
                )}
              </div>
            </div>
          </SpotlightCard>

          {/* Right: Architectural Multi-Platform Roadmap Ledger */}
          <div className="flex flex-col justify-between lg:col-span-6 lg:pl-4">
            <div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {t.updates.roadmapTitle}
              </h3>

              <div className="mt-5 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
                {t.updates.roadmapItems.map((item) => (
                  <div key={item.title} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                        {item.title}
                      </h4>
                      <span
                        className={cn(
                          "font-mono-code text-[11.5px] font-semibold",
                          item.tone === "soon" && "text-[var(--status-soon)]",
                          item.tone === "ready" && "text-[var(--status-ready)]",
                          item.tone === "unavailable" && "text-[var(--status-unavailable)]",
                        )}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
