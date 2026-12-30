import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, RefreshCw, Sparkles, X } from "lucide-react";
import { parseUpdateNotesLines } from "@/data/app-version";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

export function UpdateBanner() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const updateStatus = useDesktopStore((s) => s.updateStatus);
  const availableVersion = useDesktopStore((s) => s.availableVersion);
  const updateNotes = useDesktopStore((s) => s.updateNotes);
  const installAvailableUpdate = useDesktopStore(
    (s) => s.installAvailableUpdate,
  );
  const noteLines = parseUpdateNotesLines(updateNotes).slice(0, 4);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const isVisible =
    (updateStatus === "available" || updateStatus === "downloading") &&
    Boolean(availableVersion) &&
    dismissedVersion !== availableVersion;

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      setDismissedVersion(availableVersion);
      setClosing(false);
    }, 175);
    return () => window.clearTimeout(timer);
  }, [availableVersion, closing]);

  if (!isVisible) return null;

  const isDownloading = updateStatus === "downloading";

  const dismissBanner = () => {
    if (isDownloading) return;
    setClosing(true);
  };

  const bannerNode = (
    <div
      role="status"
      aria-live="polite"
      data-testid="update-banner"
      onAnimationEnd={() => {
        if (closing) {
          setDismissedVersion(availableVersion);
          setClosing(false);
        }
      }}
      className={cn(
        "fixed right-4 bottom-[96px] z-[105] w-[356px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[18px] border border-[#ff6b3d]/35 bg-[rgb(var(--card-rgb)/0.98)] p-4 text-[var(--text-primary)] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] sm:right-5",
        closing
          ? "animate-toast-exit pointer-events-none"
          : "animate-toast-enter",
      )}
    >
      {/* Subtle warm top accent glaze */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#ff6b3d]/[0.11] via-[#ff6b3d]/[0.03] to-transparent"
      />

      <div className="relative flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-[#ff6b3d]/25 bg-[#ff6b3d]/15 text-[#ff6b3d]">
          <Sparkles size={17} />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <p className="text-[13.5px] font-bold tracking-tight text-[var(--text-primary)]">
                {isVi ? "Có bản cập nhật mới" : "New update available"}
              </p>
              <span className="rounded-full border border-[#ff6b3d]/30 bg-[#ff6b3d]/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#ff6b3d]">
                v{availableVersion}
              </span>
            </div>
            {!isDownloading ? (
              <button
                type="button"
                aria-label="Dismiss"
                onClick={dismissBanner}
                className="mussy-focus-ring flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[rgb(var(--raised-rgb)/0.95)] hover:text-[var(--text-primary)]"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>

          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {isDownloading
              ? isVi
                ? "Đang tải và cài đặt, ứng dụng sẽ tự khởi động lại..."
                : "Downloading & installing, Mussy will restart shortly..."
              : isVi
                ? "Cập nhật ngay để nhận các cải tiến và sửa lỗi mới nhất."
                : "Update now for the latest improvements and fixes."}
          </p>

          {!isDownloading && noteLines.length > 0 ? (
            <ul
              data-testid="update-banner-notes"
              className="max-h-[124px] space-y-1.5 overflow-y-auto rounded-[11px] border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb)/0.82)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)] [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin]"
            >
              {noteLines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff6b3d]" />
                  <span className="break-words text-[var(--text-primary)]/95">
                    {line}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => void installAvailableUpdate()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#ff6b3d] px-3.5 text-[12px] font-semibold text-white shadow-sm transition-[opacity,transform] hover:opacity-95 active:scale-95 disabled:opacity-65"
            >
              {isDownloading ? (
                <RefreshCw size={12.5} className="animate-spin" />
              ) : (
                <Download size={12.5} />
              )}
              <span>
                {isDownloading
                  ? isVi
                    ? "Đang cập nhật..."
                    : "Updating..."
                  : isVi
                    ? "Cập nhật ngay"
                    : "Update now"}
              </span>
            </button>
            {!isDownloading ? (
              <button
                type="button"
                onClick={dismissBanner}
                className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center rounded-[9px] px-3 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgb(var(--raised-rgb)/0.95)] hover:text-[var(--text-primary)]"
              >
                {isVi ? "Để sau" : "Later"}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(bannerNode, document.body);
  }
  return bannerNode;
}
