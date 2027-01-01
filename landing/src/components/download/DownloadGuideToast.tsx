import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CheckCircle2, X } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";

export interface ActiveDownloadInfo {
  filename: string;
  versionTag: string;
  url: string;
  releasePageUrl: string;
  format?: "exe" | "msi" | "apk";
}

interface DownloadGuideToastProps {
  download: ActiveDownloadInfo | null;
  onDismiss: () => void;
  onOpenInstallGuide?: (platform: "windows" | "android") => void;
}

export function DownloadGuideToast({
  download,
  onDismiss,
  onOpenInstallGuide,
}: DownloadGuideToastProps) {
  const { t } = useLanguage();

  return (
    <AnimatePresence>
      {download && (
        <motion.aside
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className="fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:left-auto sm:mx-0 sm:w-[400px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-[var(--status-ready)]"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {t.download.toast.title} ·{" "}
                  <span className="font-mono-code text-[var(--accent)]">
                    {download.versionTag}
                  </span>
                </p>
                <p className="font-mono-code mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                  {download.filename}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label={t.download.toast.close}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <X size={14} />
            </button>
          </div>

          <ol className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            {download.format === "apk" || download.filename.toLowerCase().endsWith(".apk") ? (
              <>
                <li className="flex gap-2">
                  <span className="font-mono-code font-semibold text-[var(--text-primary)]">1.</span>
                  <span>{t.download.toast.apkStep1}</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-mono-code font-semibold text-[var(--text-primary)]">2.</span>
                  <span>{t.download.toast.apkStep2}</span>
                </li>
              </>
            ) : (
              <>
                <li className="flex gap-2">
                  <span className="font-mono-code font-semibold text-[var(--text-primary)]">1.</span>
                  <span>{t.download.toast.step1}</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-mono-code font-semibold text-[var(--text-primary)]">2.</span>
                  <span>{t.download.toast.step2}</span>
                </li>
              </>
            )}
          </ol>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
            <a
              href={download.releasePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] no-underline hover:underline"
            >
              <span>{t.download.toast.fallbackLink}</span>
              <ArrowUpRight size={13} />
            </a>
            <a
              href="#install-guide"
              onClick={() => {
                const isApk =
                  download.format === "apk" ||
                  download.filename.toLowerCase().endsWith(".apk");
                onOpenInstallGuide?.(isApk ? "android" : "windows");
                onDismiss();
              }}
              className="text-xs font-medium text-[var(--text-secondary)] no-underline transition-colors hover:text-[var(--text-primary)]"
            >
              {t.download.toast.fullGuideLink}
            </a>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
