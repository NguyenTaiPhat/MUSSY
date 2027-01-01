import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, Clock, Download, Slash } from "lucide-react";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { AndroidIcon, AppleIcon, WindowsIcon } from "@/components/ui/PlatformIcons";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { ANDROID_LATEST_RELEASE, GITHUB_RELEASES_URL } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatBytes, formatCount, formatReleaseDate } from "@/lib/format";
import type { ReleaseAsset, ReleaseEntry, ReleasesResult } from "@/types/release";

interface DownloadHubProps {
  latest: ReleaseEntry;
  source: ReleasesResult["source"];
  onDownloadAsset: (release: ReleaseEntry, asset: ReleaseAsset) => void;
  onDownloadAndroidApk: () => void;
  onOpenInstallGuide?: (platform: "windows" | "android") => void;
}

export function DownloadHub({
  latest,
  source,
  onDownloadAsset,
  onDownloadAndroidApk,
  onOpenInstallGuide,
}: DownloadHubProps) {
  const { lang, t } = useLanguage();
  const [selectedFormat, setSelectedFormat] = useState<"exe" | "msi">("exe");
  const [justTriggered, setJustTriggered] = useState(false);
  const [apkTriggered, setApkTriggered] = useState(false);

  const activeAsset =
    selectedFormat === "exe"
      ? latest.assets.exe ?? latest.assets.msi
      : latest.assets.msi ?? latest.assets.exe;

  const handleDownloadClick = () => {
    if (!activeAsset) return;
    onDownloadAsset(latest, activeAsset);
    setJustTriggered(true);
    window.setTimeout(() => setJustTriggered(false), 1800);
  };

  const handleApkDownloadClick = () => {
    onDownloadAndroidApk();
    setApkTriggered(true);
    window.setTimeout(() => setApkTriggered(false), 1800);
  };

  const apkSize = formatBytes(ANDROID_LATEST_RELEASE.asset.sizeBytes);

  return (
    <section
      id="download"
      className="border-t border-[var(--border-hairline)] bg-[var(--bg-void)]/55 px-5 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.85rem] sm:leading-[1.08]">
              {t.download.headingLead}{" "}
              <span className="font-editorial font-normal text-[var(--accent)]">
                {t.download.headingAccent}
              </span>
            </h2>
            <p className="mt-4 text-pretty text-[15.5px] leading-[1.7] text-[var(--text-secondary)]">
              {t.download.subtitle}
            </p>
          </div>

          <div className="font-mono-code inline-flex shrink-0 items-center gap-2 self-start text-[11.5px] text-[var(--text-muted)] md:self-auto">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                source === "live" || source === "cache"
                  ? "bg-[var(--status-ready)]"
                  : "bg-[var(--accent)]",
              )}
            />
            <span>
              {source === "live" || source === "cache"
                ? t.download.liveSynced
                : t.download.fallbackSynced}
            </span>
          </div>
        </div>

        {/* Two Flagship Live Platforms Side-by-Side (Windows 10/11 + Android APK) */}
        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Flagship 1: Windows 10/11 */}
          <SpotlightCard className="p-7 sm:p-9 lg:col-span-7" data-platform="windows">
            <div className="flex h-full flex-col justify-between gap-7">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-primary)]">
                      <WindowsIcon size={20} />
                    </span>
                    <div>
                      <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                        {t.download.windows.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.download.windows.arch}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-ready)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-ready)]" />
                    <span>{t.download.windows.status}</span>
                  </span>
                </div>

                <p className="mt-5 text-sm leading-[1.7] text-[var(--text-secondary)]">
                  {t.download.windows.description}
                </p>

                {/* Technical Spec Strip */}
                <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[var(--border-hairline)] pt-5 text-xs">
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t.download.windows.versionLabel}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      {latest.tag}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t.download.windows.sizeLabel}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      {formatBytes(activeAsset?.sizeBytes)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t.download.windows.dateLabel}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      {formatReleaseDate(latest.publishedAt, lang)}
                    </span>
                  </div>
                  {latest.totalDownloads > 0 && (
                    <div>
                      <span className="block text-[11px] text-[var(--text-muted)]">GitHub</span>
                      <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                        {formatCount(latest.totalDownloads, lang)} {t.download.windows.downloadsCount}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Clean Flat Installer Selector + Action (zero nested boxes) */}
              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
                <div
                  role="radiogroup"
                  aria-label="Windows installer format"
                  className="grid grid-cols-2 gap-3"
                >
                  {(
                    [
                      {
                        id: "exe" as const,
                        title: t.download.windows.formatExe,
                        sub: t.download.windows.formatExeBadge,
                        asset: latest.assets.exe,
                      },
                      {
                        id: "msi" as const,
                        title: t.download.windows.formatMsi,
                        sub: t.download.windows.formatMsiBadge,
                        asset: latest.assets.msi,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = selectedFormat === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={!opt.asset}
                        onClick={() => setSelectedFormat(opt.id)}
                        className={cn(
                          "cursor-pointer rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border-hairline)] bg-transparent hover:border-[var(--border-strong)]",
                        )}
                      >
                        <span className="block text-xs font-bold text-[var(--text-primary)]">
                          {opt.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                          {opt.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  <MagneticButton
                    type="button"
                    onClick={handleDownloadClick}
                    disabled={!activeAsset}
                    className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[var(--cta-bg)] px-6 py-3.5 text-sm font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {justTriggered ? (
                      <>
                        <Check size={15} strokeWidth={2.2} />
                        <span>{t.download.windows.downloadingCta}</span>
                      </>
                    ) : (
                      <>
                        <Download size={15} strokeWidth={2.2} />
                        <span>
                          {t.download.windows.downloadCta} ({selectedFormat.toUpperCase()})
                        </span>
                      </>
                    )}
                  </MagneticButton>

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
                    <a
                      href="#install-guide"
                      onClick={() => onOpenInstallGuide?.("windows")}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] no-underline transition-colors hover:underline"
                    >
                      <span>{t.download.windows.guideLink}</span>
                    </a>
                    <a
                      href={latest.htmlUrl || GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
                    >
                      <span>{t.download.windows.allReleases}</span>
                      <ArrowUpRight size={13} />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Flagship 2: Android Native APK */}
          <SpotlightCard className="p-7 sm:p-9 lg:col-span-5" data-platform="android">
            <div className="flex h-full flex-col justify-between gap-7">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--status-ready-soft)] text-[var(--status-ready)]">
                      <AndroidIcon size={20} />
                    </span>
                    <div>
                      <h3 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                        {t.download.android.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.download.android.arch}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-ready)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-ready)]" />
                    <span>{t.download.android.status}</span>
                  </span>
                </div>

                <p className="mt-5 text-sm leading-[1.7] text-[var(--text-secondary)]">
                  {t.download.android.description}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[var(--border-hairline)] pt-5 text-xs">
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t.download.android.versionLabel}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      {ANDROID_LATEST_RELEASE.tag}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {t.download.android.sizeLabel}
                    </span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      {apkSize}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[var(--text-muted)]">API</span>
                    <span className="font-mono-code font-semibold text-[var(--text-primary)]">
                      Android 8.0+
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
                <p className="font-mono-code truncate text-[11.5px] text-[var(--text-muted)]">
                  {ANDROID_LATEST_RELEASE.asset.name}
                </p>

                <MagneticButton
                  type="button"
                  onClick={handleApkDownloadClick}
                  className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-[var(--accent-ink)] transition-all hover:brightness-108"
                >
                  {apkTriggered ? (
                    <>
                      <Check size={15} strokeWidth={2.2} />
                      <span>{t.download.android.downloadingCta}</span>
                    </>
                  ) : (
                    <>
                      <Download size={15} strokeWidth={2.2} />
                      <span>{t.download.android.downloadCta}</span>
                    </>
                  )}
                </MagneticButton>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
                  <a
                    href="#install-guide"
                    onClick={() => onOpenInstallGuide?.("android")}
                    className="inline-flex items-center justify-center gap-1 text-xs font-medium text-[var(--accent)] no-underline transition-colors hover:underline"
                  >
                    <span>{t.download.android.guideLink}</span>
                  </a>
                  <a
                    href={ANDROID_LATEST_RELEASE.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
                  >
                    <span>{t.download.android.sourceCta}</span>
                    <ArrowUpRight size={13} />
                  </a>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </div>

        {/* Upcoming & Planned Platforms: Clean Hairline Ledger */}
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* macOS — Coming Soon */}
          <SpotlightCard className="p-6 sm:p-7" data-platform="macos">
            <div className="flex h-full flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-primary)]">
                      <AppleIcon size={17} />
                    </span>
                    <div>
                      <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        {t.download.macos.name}
                      </h3>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        {t.download.macos.arch}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-soon)]">
                    <Clock size={12.5} />
                    <span>{t.download.macos.status}</span>
                  </span>
                </div>

                <p className="mt-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {t.download.macos.description}
                </p>
              </div>

              <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[var(--text-muted)]">
                    {t.download.macos.progressLabel}
                  </span>
                  <span className="font-mono-code font-semibold text-[var(--status-soon)]">
                    {t.download.macos.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      width: `${t.download.macos.progressPct}%`,
                      transformOrigin: "0% 50%",
                    }}
                    className="h-full rounded-full bg-[var(--status-soon)]"
                  />
                </div>
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--accent)]"
                >
                  <span>{t.download.macos.watchCta}</span>
                  <ArrowUpRight size={13} />
                </a>
              </div>
            </div>
          </SpotlightCard>

          {/* iOS — Not Ready Yet */}
          <div
            data-platform="ios"
            className="flex flex-col justify-between gap-5 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 sm:p-7"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                    <AppleIcon size={17} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                      {t.download.ios.name}
                    </h3>
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      {t.download.ios.arch}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-unavailable)]">
                  <Slash size={11.5} />
                  <span>{t.download.ios.status}</span>
                </span>
              </div>

              <p className="mt-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {t.download.ios.description}
              </p>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-4">
              <p className="text-xs text-[var(--text-muted)]">{t.download.ios.statusNote}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
