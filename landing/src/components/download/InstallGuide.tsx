import { useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import QRCode from "qrcode";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { AndroidIcon, WindowsIcon } from "@/components/ui/PlatformIcons";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import {
  ANDROID_LATEST_RELEASE,
  GITHUB_RELEASES_URL,
} from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import type { ReleaseAsset, ReleaseEntry } from "@/types/release";

export type InstallGuidePlatform = "windows" | "android";

interface InstallGuideProps {
  platform: InstallGuidePlatform;
  onPlatformChange: (platform: InstallGuidePlatform) => void;
  latest: ReleaseEntry;
  onDownloadAsset: (release: ReleaseEntry, asset: ReleaseAsset) => void;
  onDownloadAndroidApk: () => void;
}

function isFinderZone(r: number, c: number, size: number): boolean {
  return (
    (r < 7 && c < 7) ||
    (r < 7 && c >= size - 7) ||
    (r >= size - 7 && c < 7)
  );
}

function ApkDownloadQr({ url, label }: { url: string; label: string }) {
  const matrix = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    return { size: qr.modules.size, data: qr.modules.data };
  }, [url]);

  const { size, data } = matrix;
  const quiet = 2;
  const total = size + quiet * 2;
  const finderCoords = [
    { x: quiet, y: quiet },
    { x: quiet + size - 7, y: quiet },
    { x: quiet, y: quiet + size - 7 },
  ];

  const dotsPath = useMemo(() => {
    const r = 0.41;
    const d = r * 2;
    const segments: string[] = [];
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (isFinderZone(row, col, size)) continue;
        if (data[row * size + col]) {
          const cx = quiet + col + 0.5;
          const cy = quiet + row + 0.5;
          segments.push(
            `M${(cx - r).toFixed(2)},${cy.toFixed(2)}a${r},${r} 0 1,0 ${d},0a${r},${r} 0 1,0 -${d},0`,
          );
        }
      }
    }
    return segments.join("");
  }, [data, size]);

  return (
    <div className="aspect-square w-[124px] shrink-0 overflow-hidden rounded-xl bg-white p-1.5 shadow-sm sm:w-[132px]">
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="h-full w-full"
        role="img"
        aria-label={label}
      >
        <rect x="0" y="0" width={total} height={total} rx="1.6" fill="#FFFFFF" />
        <path d={dotsPath} fill="#17171B" />
        {finderCoords.map((pos, idx) => (
          <g key={idx}>
            <rect
              x={pos.x + 0.35}
              y={pos.y + 0.35}
              width="6.3"
              height="6.3"
              rx="1.6"
              fill="none"
              stroke="#17171B"
              strokeWidth="0.95"
            />
            <rect
              x={pos.x + 2}
              y={pos.y + 2}
              width="3"
              height="3"
              rx="0.9"
              fill={idx === 1 ? "#FF6B3D" : "#17171B"}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function InstallGuide({
  platform,
  onPlatformChange,
  latest,
  onDownloadAsset,
  onDownloadAndroidApk,
}: InstallGuideProps) {
  const { t } = useLanguage();
  const [openFaqKey, setOpenFaqKey] = useState<string | null>(null);
  const [shaCopied, setShaCopied] = useState(false);
  const [downloadTriggered, setDownloadTriggered] = useState<InstallGuidePlatform | null>(
    null,
  );

  const primaryWindowsAsset = latest.assets.exe ?? latest.assets.msi;
  const winSize = formatBytes(primaryWindowsAsset?.sizeBytes);
  const apkSize = formatBytes(ANDROID_LATEST_RELEASE.asset.sizeBytes);

  const guide = t.installGuide;
  const activeCopy = platform === "windows" ? guide.windows : guide.android;

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next: InstallGuidePlatform = platform === "windows" ? "android" : "windows";
      onPlatformChange(next);
      setOpenFaqKey(null);
      document.getElementById(`install-tab-${next}`)?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      onPlatformChange("windows");
      setOpenFaqKey(null);
      document.getElementById("install-tab-windows")?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      onPlatformChange("android");
      setOpenFaqKey(null);
      document.getElementById("install-tab-android")?.focus();
    }
  };

  const handleCopySha = async () => {
    try {
      await navigator.clipboard.writeText(ANDROID_LATEST_RELEASE.sha256);
      setShaCopied(true);
      window.setTimeout(() => setShaCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleWindowsDownload = () => {
    if (!primaryWindowsAsset) return;
    onDownloadAsset(latest, primaryWindowsAsset);
    setDownloadTriggered("windows");
    window.setTimeout(() => setDownloadTriggered(null), 1800);
  };

  const handleAndroidDownload = () => {
    onDownloadAndroidApk();
    setDownloadTriggered("android");
    window.setTimeout(() => setDownloadTriggered(null), 1800);
  };

  const activeSpecs =
    platform === "android"
      ? guide.android.specs.map((spec, idx) =>
          idx === 2 ? { ...spec, value: `${apkSize} · ${spec.value.split("·")[1]?.trim() ?? "APK"}` } : spec,
        )
      : guide.windows.specs;

  return (
    <section
      id="install-guide"
      className="border-t border-[var(--border-hairline)] px-5 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-6xl">
        {/* Heading & Platform Tabs */}
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.85rem] sm:leading-[1.08]">
              {guide.headingLead}{" "}
              <span className="font-editorial font-normal text-[var(--accent)]">
                {guide.headingAccent}
              </span>
            </h2>
            <p className="mt-4 text-pretty text-[15.5px] leading-[1.7] text-[var(--text-secondary)]">
              {guide.subtitle}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={guide.tablistLabel}
            className="flex items-center gap-5 self-start border-b border-[var(--border-hairline)] sm:gap-7 lg:self-end"
          >
            {(
              [
                {
                  id: "windows" as const,
                  label: guide.tabs.windows.label,
                  version: latest.tag,
                  icon: WindowsIcon,
                },
                {
                  id: "android" as const,
                  label: guide.tabs.android.label,
                  version: ANDROID_LATEST_RELEASE.tag,
                  icon: AndroidIcon,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = platform === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`install-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`install-panel-${tab.id}`}
                  tabIndex={active ? 0 : -1}
                  onKeyDown={handleTabKeyDown}
                  onClick={() => {
                    onPlatformChange(tab.id);
                    setOpenFaqKey(null);
                  }}
                  className={cn(
                    "relative inline-flex cursor-pointer items-center gap-2.5 pb-3.5 text-sm font-semibold transition-colors",
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                  )}
                >
                  <Icon
                    size={15}
                    className={cn(
                      "shrink-0 transition-colors",
                      active && tab.id === "android"
                        ? "text-[var(--status-ready)]"
                        : active
                          ? "text-[var(--accent)]"
                          : "text-current",
                    )}
                  />
                  <span className="whitespace-nowrap">{tab.label}</span>
                  <span className="font-mono-code hidden text-[11px] font-medium text-[var(--text-muted)] sm:inline">
                    {tab.version}
                  </span>
                  {active && (
                    <motion.span
                      layoutId="install-guide-platform-underline"
                      transition={{ type: "spring", stiffness: 460, damping: 36 }}
                      className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Device Walkthrough */}
        <motion.div
          key={platform}
          id={`install-panel-${platform}`}
          role="tabpanel"
          aria-labelledby={`install-tab-${platform}`}
          initial={{ opacity: 0.72, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12"
        >
            {/* Left 7 Columns: Ordered Step-by-Step Editorial Ledger */}
            <div className="lg:col-span-7">
              <ol className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
                {activeCopy.steps.map((step) => (
                  <li key={step.number} className="py-6 first:pt-7 last:pb-7">
                    <div className="flex items-start gap-4 sm:gap-6">
                      <span className="font-mono-code mt-0.5 shrink-0 text-xs font-semibold tracking-wider text-[var(--accent)]">
                        {step.number}
                      </span>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-[16.5px] font-bold tracking-[-0.018em] text-[var(--text-primary)]">
                          {step.title}
                        </h3>
                        <p className="mt-2 max-w-[66ch] text-sm leading-[1.72] text-[var(--text-secondary)]">
                          {step.description}
                        </p>

                        {/* Crisp Inline Action Path Cue */}
                        <div className="mt-3.5 flex flex-wrap items-center gap-y-1.5">
                          <span className="mr-2.5 text-[11px] font-medium text-[var(--text-muted)]">
                            {step.cueLabel}:
                          </span>
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {step.cuePath.map((label, idx) => (
                              <span key={label} className="inline-flex items-center gap-1.5">
                                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--text-primary)]">
                                  {label}
                                </span>
                                {idx < step.cuePath.length - 1 && (
                                  <ChevronRight
                                    size={12}
                                    aria-hidden="true"
                                    className="text-[var(--text-muted)]"
                                  />
                                )}
                              </span>
                            ))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Right 5 Columns: Quick Spec / QR Panel + Troubleshooting Accordion */}
            <div className="space-y-8 lg:col-span-5">
              <SpotlightCard className="p-6 sm:p-7">
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)]",
                          platform === "android"
                            ? "bg-[var(--status-ready-soft)] text-[var(--status-ready)]"
                            : "bg-[var(--bg-raised)] text-[var(--text-primary)]",
                        )}
                      >
                        {platform === "windows" ? (
                          <WindowsIcon size={18} />
                        ) : (
                          <AndroidIcon size={18} />
                        )}
                      </span>
                      <div>
                        <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                          {activeCopy.summaryTitle}
                        </h3>
                        <p className="font-mono-code text-[11.5px] text-[var(--text-muted)]">
                          {platform === "windows"
                            ? `${latest.tag} · ${winSize}`
                            : `${ANDROID_LATEST_RELEASE.tag} · ${apkSize}`}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--status-ready)]">
                      <ShieldCheck size={14} />
                      <span>
                        {platform === "windows"
                          ? t.download.windows.status
                          : t.download.android.status}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs leading-[1.7] text-[var(--text-secondary)]">
                    {activeCopy.summaryNote}
                  </p>

                  {/* Android Desktop-to-Phone Direct APK QR */}
                  {platform === "android" && (
                    <div className="flex flex-col items-start gap-4 border-t border-[var(--border-hairline)] pt-5 sm:flex-row sm:items-center">
                      <ApkDownloadQr
                        url={ANDROID_LATEST_RELEASE.publicDownloadUrl}
                        label={guide.android.qrTitle}
                      />
                      <div className="min-w-0 space-y-1.5">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {guide.android.qrTitle}
                        </p>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          {guide.android.qrHint}
                        </p>
                        <p className="font-mono-code truncate text-[10.5px] text-[var(--text-muted)]">
                          {ANDROID_LATEST_RELEASE.asset.name}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Technical Requirements Grid */}
                  <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-t border-[var(--border-hairline)] pt-5 text-xs">
                    {activeSpecs.map((spec) => (
                      <div key={spec.label} className="min-w-0">
                        <dt className="text-[11px] text-[var(--text-muted)]">{spec.label}</dt>
                        <dd className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {/* Android SHA-256 Integrity Checksum */}
                  {platform === "android" && (
                    <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                      <div className="min-w-0 flex-1">
                        <span className="block text-[10.5px] text-[var(--text-muted)]">
                          {guide.android.shaLabel}
                        </span>
                        <code
                          title={ANDROID_LATEST_RELEASE.sha256}
                          className="font-mono-code block truncate text-[11px] text-[var(--text-secondary)]"
                        >
                          {ANDROID_LATEST_RELEASE.sha256}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopySha()}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                      >
                        {shaCopied ? (
                          <>
                            <Check size={12} className="text-[var(--status-ready)]" />
                            <span>{guide.android.copiedSha}</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>{guide.android.copySha}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Quick Download Action */}
                  <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-5">
                    {platform === "windows" ? (
                      <MagneticButton
                        type="button"
                        onClick={handleWindowsDownload}
                        disabled={!primaryWindowsAsset}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--cta-bg)] px-5 py-3 text-xs font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {downloadTriggered === "windows" ? (
                          <>
                            <Check size={14} strokeWidth={2.2} />
                            <span>{t.download.windows.downloadingCta}</span>
                          </>
                        ) : (
                          <>
                            <Download size={14} strokeWidth={2.2} />
                            <span>{guide.windows.downloadCta}</span>
                          </>
                        )}
                      </MagneticButton>
                    ) : (
                      <MagneticButton
                        type="button"
                        onClick={handleAndroidDownload}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 text-xs font-semibold text-[var(--accent-ink)] transition-all hover:brightness-108"
                      >
                        {downloadTriggered === "android" ? (
                          <>
                            <Check size={14} strokeWidth={2.2} />
                            <span>{t.download.android.downloadingCta}</span>
                          </>
                        ) : (
                          <>
                            <Download size={14} strokeWidth={2.2} />
                            <span>{guide.android.downloadCta}</span>
                          </>
                        )}
                      </MagneticButton>
                    )}

                    <a
                      href={
                        platform === "windows"
                          ? latest.htmlUrl || GITHUB_RELEASES_URL
                          : ANDROID_LATEST_RELEASE.htmlUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1 pt-1 text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
                    >
                      <span>{t.changelog.viewOnGithub}</span>
                      <ArrowUpRight size={12.5} />
                    </a>
                  </div>
                </div>
              </SpotlightCard>

              {/* Flat Hairline Troubleshooting Accordion */}
              <div>
                <h3 className="text-sm font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                  {activeCopy.troubleshootTitle}
                </h3>

                <div className="mt-3 divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
                  {activeCopy.faqs.map((item, index) => {
                    const key = `${platform}-${index}`;
                    const isOpen = openFaqKey === key;
                    const panelId = `install-faq-panel-${key}`;

                    return (
                      <div key={key}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => setOpenFaqKey(isOpen ? null : key)}
                          className="flex w-full cursor-pointer items-start justify-between gap-3 py-3.5 text-left text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
                        >
                          <span className="leading-snug">{item.question}</span>
                          <ChevronDown
                            size={15}
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200",
                              isOpen && "rotate-180 text-[var(--accent)]",
                            )}
                          />
                        </button>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              id={panelId}
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                              className="overflow-hidden"
                            >
                              <p className="pb-4 text-xs leading-[1.7] text-[var(--text-secondary)]">
                                {item.answer}
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>

        {/* Cross-Device Handoff Bridge: Linking Windows & Android with Mussy Connect */}
        <div className="studio-plinth mt-16 rounded-[20px] p-6 sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
                <Wifi size={16} className="shrink-0 text-[var(--accent)]" />
                <h3 className="text-lg font-bold tracking-[-0.02em] sm:text-xl">
                  {guide.connect.title}
                </h3>
              </div>
              <p className="mt-2 text-sm leading-[1.68] text-[var(--text-secondary)]">
                {guide.connect.description}
              </p>
            </div>

            <div className="font-mono-code inline-flex shrink-0 items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
              <span>Windows {latest.tag}</span>
              <span aria-hidden="true">↔</span>
              <span>Android {ANDROID_LATEST_RELEASE.tag}</span>
            </div>
          </div>

          <ol className="mt-7 grid grid-cols-1 gap-6 border-t border-[var(--border-hairline)] pt-7 md:grid-cols-3 md:gap-8">
            {guide.connect.steps.map((item) => (
              <li key={item.step} className="flex items-start gap-3.5">
                <span className="font-mono-code mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[11px] font-semibold text-[var(--text-primary)]">
                  {item.step}
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-xs leading-[1.68] text-[var(--text-secondary)]">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
