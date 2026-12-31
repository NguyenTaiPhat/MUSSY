import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import { AppShowcaseStage } from "@/components/hero/AppShowcaseStage";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { AndroidIcon, WindowsIcon } from "@/components/ui/PlatformIcons";
import type { AppScreenId } from "@/data/app-screens";
import { ANDROID_LATEST_RELEASE } from "@/data/releases-fallback";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { formatBytes } from "@/lib/format";
import type { ReleaseEntry } from "@/types/release";

interface HeroSectionProps {
  latest: ReleaseEntry;
  onDownloadWindowsExe: () => void;
  onDownloadAndroidApk: () => void;
  onOpenLightbox: (id: AppScreenId, isLightHome?: boolean) => void;
}

export function HeroSection({
  latest,
  onDownloadWindowsExe,
  onDownloadAndroidApk,
  onOpenLightbox,
}: HeroSectionProps) {
  const { t } = useLanguage();
  const { theme } = useTheme();

  const ambientWash =
    theme === "dark" ? "rgba(255, 107, 61, 0.14)" : "rgba(217, 77, 34, 0.085)";
  const exeSize = formatBytes(latest.assets.exe?.sizeBytes);
  const apkSize = formatBytes(ANDROID_LATEST_RELEASE.asset.sizeBytes);

  return (
    <section
      id="overview"
      className="relative overflow-hidden px-5 pt-28 pb-24 sm:px-6 sm:pt-36 sm:pb-32"
    >
      {/* Subtle architectural overhead studio glow */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(56% 42% at 50% 0%, ${ambientWash}, transparent 72%)`,
        }}
        className="pointer-events-none absolute inset-x-0 top-0 h-[540px] transition-all duration-700"
      />

      <div className="relative z-10 mx-auto max-w-6xl">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Editorial Display Headline (leads cleanly without boxed eyebrow clutter) */}
          <motion.h1
            initial={{ opacity: 0.92, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="text-balance text-[2.75rem] leading-[1.03] font-bold tracking-[-0.032em] text-[var(--text-primary)] sm:text-[4.15rem] lg:text-[4.85rem]"
          >
            {t.hero.headlineLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.hero.headlineAccent}
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0.92, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-xl text-pretty text-[15.5px] leading-[1.68] text-[var(--text-secondary)] sm:text-[17px]"
          >
            {t.hero.description}
          </motion.p>

          {/* Refined Dual Platform Action Bar */}
          <motion.div
            initial={{ opacity: 0.92, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3.5"
          >
            <MagneticButton
              type="button"
              onClick={onDownloadWindowsExe}
              className="group inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-6 py-3.5 text-[13.5px] font-semibold text-[var(--cta-ink)] transition-opacity hover:opacity-90 sm:text-sm"
            >
              <WindowsIcon size={15} className="shrink-0" />
              <span>{t.hero.primaryCta}</span>
              <span className="font-mono-code text-[11.5px] opacity-65">
                {latest.tag} · {exeSize}
              </span>
              <Download
                size={14}
                className="shrink-0 transition-transform duration-200 group-hover:translate-y-0.5"
              />
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={onDownloadAndroidApk}
              className="group inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-3.5 text-[13.5px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] sm:text-sm"
            >
              <AndroidIcon size={15} className="shrink-0 text-[var(--status-ready)]" />
              <span>{t.hero.androidCta}</span>
              <span className="font-mono-code text-[11.5px] text-[var(--text-muted)]">
                {ANDROID_LATEST_RELEASE.tag} · {apkSize}
              </span>
            </MagneticButton>
          </motion.div>

          {/* Quiet Editorial Release & Spec Strip */}
          <motion.div
            initial={{ opacity: 0.9 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.18 }}
            className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[var(--text-muted)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-ready)]" />
              <span>{t.hero.metaRequirements}</span>
            </span>
            <span aria-hidden="true" className="hidden text-[var(--border-strong)] sm:inline">
              ·
            </span>
            <a
              href="#changelog"
              className="group inline-flex items-center gap-0.5 font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--accent)]"
            >
              <span>
                {t.hero.latestTagPrefix} {latest.tag}
              </span>
              <ArrowUpRight
                size={12}
                className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </a>
            <span aria-hidden="true" className="hidden text-[var(--border-strong)] sm:inline">
              ·
            </span>
            <a
              href="#experience"
              className="inline-flex items-center gap-0.5 font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
            >
              <span>{t.hero.secondaryCta}</span>
              <ArrowDownRight size={12} />
            </a>
          </motion.div>
        </div>

        {/* Architectural Light/Dark Gallery Stage for Desktop & Mobile */}
        <motion.div
          initial={{ opacity: 0.94, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          <AppShowcaseStage onOpenLightbox={onOpenLightbox} />
        </motion.div>
      </div>
    </section>
  );
}
