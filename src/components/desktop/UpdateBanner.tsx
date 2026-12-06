import { useEffect, useState } from "react";
import { Download, RefreshCw, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

export function UpdateBanner() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const updateStatus = useDesktopStore((s) => s.updateStatus);
  const availableVersion = useDesktopStore((s) => s.availableVersion);
  const installAvailableUpdate = useDesktopStore(
    (s) => s.installAvailableUpdate,
  );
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

  return (
    <div
      role="status"
      aria-live="polite"
      onAnimationEnd={() => {
        if (closing) {
          setDismissedVersion(availableVersion);
          setClosing(false);
        }
      }}
      className={cn(
        "mussy-dock-glass mussy-frame fixed top-12 right-4 z-[70] w-[320px] overflow-hidden rounded-[16px] border border-[#ff6b3d]/35 bg-[var(--bg-card)]/95 p-3.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)]",
        closing
          ? "animate-toast-exit pointer-events-none"
          : "animate-toast-enter",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#ff6b3d]/15 text-[#ff6b3d]">
          <Sparkles size={17} />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-[var(--text-primary)]">
              {isVi
                ? `Có bản cập nhật mới v${availableVersion}`
                : `New update v${availableVersion} available`}
            </p>
            {!isDownloading ? (
              <button
                type="button"
                aria-label="Dismiss"
                onClick={dismissBanner}
                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
          <p className="text-[11.5px] leading-snug text-[var(--text-secondary)]">
            {isDownloading
              ? isVi
                ? "Đang tải và cài đặt, ứng dụng sẽ tự khởi động lại..."
                : "Downloading & installing, Mussy will restart shortly..."
              : isVi
                ? "Cập nhật ngay để nhận các cải tiến và sửa lỗi mới nhất."
                : "Update now for the latest improvements and fixes."}
          </p>

          <div className="flex items-center gap-2 pt-1.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => void installAvailableUpdate()}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#ff6b3d] px-3 text-[12px] font-semibold text-white transition-transform hover:opacity-95 active:scale-95 disabled:opacity-65"
            >
              {isDownloading ? (
                <RefreshCw size={12} className="animate-spin" />
              ) : (
                <Download size={12} />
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
                className="inline-flex h-7 cursor-pointer items-center rounded-[8px] px-2.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                {isVi ? "Để sau" : "Later"}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
