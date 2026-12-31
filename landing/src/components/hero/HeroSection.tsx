import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Check, Download } from "lucide-react";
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

  const ambientBackdrop =
    theme === "dark" ? "rgba(255, 107, 61, 0.18)" : "rgba(232, 85, 39, 0.11)";
  const exeSize = formatBytes(latest.assets.exe?.sizeBytes);
  const apkSize = formatBytes(ANDROID_LATEST_RELEASE.asset.sizeBytes);

  return (
    <section
      id="overview"
      className="relative overflow-hidden px-5 pt-28 pb-20 sm:px-6 sm:pt-36 sm:pb-28"
    >
      {/* Subtle Studio Top Glow */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(58% 48% at 50% 6%, ${ambientBackdrop}, transparent 72%)`,
        }}
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] transition-all duration-700"
      />

      <div className="relative z-10 mx-auto max-w-6xl">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Actionable latest release pill */}
          <motion.a
            href="#changelog"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="group inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] no-underline transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-ready)]" />
            <span>{t.hero.latestTagPrefix}</span>
            <span className="font-mono-code font-semibold text-[var(--text-primary)]">
              Windows {latest.tag}
            </span>
            <span className="text-[var(--border-strong)]">·</span>
            <span className="font-mono-code font-semibold text-[var(--status-ready)]">
              Android {ANDROID_LATEST_RELEASE.tag}
            </span>
            <span className="text-[var(--border-strong)]">·</span>
            <span className="inline-flex items-center gap-0.5 font-medium text-[var(--accent)]">
              {t.hero.seeChanges}
              <ArrowUpRight
                size={13}
                className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </span>
          </motion.a>

          {/* Editorial Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 text-balance text-[2.5rem] leading-[1.06] font-extrabold tracking-[-0.035em] text-[var(--text-primary)] sm:text-[3.75rem] lg:text-[4.5rem]"
          >
            {t.hero.headlineLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.hero.headlineAccent}
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-2xl text-pretty text-base leading-relaxed text-[var(--text-secondary)] sm:text-[17.5px]"
          >
            {t.hero.description}
          </motion.p>

          {/* Primary Actions: Windows + Android APK */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <MagneticButton
              type="button"
              onClick={onDownloadWindowsExe}
              className="group inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-5 py-3 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[0_14px_34px_-14px_rgba(255,107,61,0.35)] transition-all hover:opacity-95 sm:gap-3 sm:px-6 sm:py-3.5 sm:text-sm"
            >
              <WindowsIcon size={16} className="shrink-0" />
              <span>{t.hero.primaryCta}</span>
              <span className="font-mono-code shrink-0 whitespace-nowrap rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-medium">
                {latest.tag} · {exeSize}
              </span>
              <Download
                size={15}
                className="shrink-0 transition-transform duration-200 group-hover:translate-y-0.5"
              />
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={onDownloadAndroidApk}
              className="group inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[var(--status-ready)]/40 bg-[var(--status-ready-soft)] px-5 py-3 text-[13.5px] font-semibold text-[var(--text-primary)] transition-all hover:border-[var(--status-ready)] sm:py-3.5 sm:text-sm"
            >
              <AndroidIcon size={16} className="shrink-0 text-[var(--status-ready)]" />
              <span>{t.hero.androidCta}</span>
              <span className="font-mono-code shrink-0 whitespace-nowrap rounded-full bg-[var(--bg-canvas)]/70 px-2 py-0.5 text-[11px] font-medium text-[var(--status-ready)]">
                {ANDROID_LATEST_RELEASE.tag} · {apkSize}
              </span>
            </MagneticButton>

            <a
              href="#experience"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-[13.5px] font-semibold text-[var(--text-primary)] no-underline transition-colors hover:bg-[var(--bg-raised)] sm:py-3.5 sm:text-sm"
            >
              <span>{t.hero.secondaryCta}</span>
              <ArrowDownRight size={15} />
            </a>
          </motion.div>

          {/* Requirements & Key Highlights */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.25 }}
            className="mt-6 flex flex-col items-center gap-3"
          >
            <p className="font-mono-code text-[11.5px] text-[var(--text-muted)]">
              {t.hero.metaFormat} · {t.hero.metaRequirements}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[var(--text-secondary)]">
              {t.hero.highlights.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-[var(--accent)]" strokeWidth={2.2} />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Authentic Mussy Desktop + Android Real Screenshot Showcase */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <AppShowcaseStage onOpenLightbox={onOpenLightbox} />
        </motion.div>
      </div>
    </section>
  );
}
