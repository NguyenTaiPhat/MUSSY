import { useEffect, useMemo, useState } from "react";
import { Check, History, Sparkles, X } from "lucide-react";
import {
  APP_CHANGELOG,
  CHANGELOG_SEEN_STORAGE_KEY,
  CURRENT_APP_TAG,
  CURRENT_APP_VERSION,
  type ChangelogCategory,
} from "@/data/changelog";
import { isTauriRuntime } from "@/lib/desktop/tauri-bridge";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";

type FilterValue = "all" | ChangelogCategory;

const FILTERS: FilterValue[] = ["all", "feature", "ui", "fix", "system"];

const CATEGORY_BADGE_STYLES: Record<ChangelogCategory, string> = {
  feature: "bg-[#ff6b3d]/15 text-[#ff6b3d]",
  ui: "bg-sky-500/15 text-sky-400",
  fix: "bg-emerald-500/15 text-emerald-400",
  system: "bg-white/[0.08] text-[var(--text-secondary)]",
};

const FILTER_LABELS: Record<FilterValue, { vi: string; en: string }> = {
  all: { vi: "Tất cả", en: "All" },
  feature: { vi: "Tính năng mới", en: "Features" },
  ui: { vi: "Giao diện", en: "UI & UX" },
  fix: { vi: "Sửa lỗi", en: "Fixes" },
  system: { vi: "Hệ thống", en: "System" },
};

export interface ChangelogModalProps {
  open: boolean;
  onClose: () => void;
  /** When true, highlights that the app was just updated to the latest version. */
  justUpdated?: boolean;
}

export function ChangelogModal({
  open,
  onClose,
  justUpdated = false,
}: ChangelogModalProps) {
  const { language } = useTranslation();
  const lang = language === "en" ? "en" : "vi";
  const isVi = lang === "vi";

  const [filter, setFilter] = useState<FilterValue>("all");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filteredEntries = useMemo(() => {
    if (filter === "all") return APP_CHANGELOG;
    return APP_CHANGELOG.map((entry) => ({
      ...entry,
      changes: entry.changes.filter((c) => c.category === filter),
    })).filter((entry) => entry.changes.length > 0);
  }, [filter]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? "Nhật ký cập nhật Mussy" : "Mussy Changelog"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-fade-in"
    >
      <div className="mussy-dock-glass mussy-frame flex max-h-[84vh] w-full max-w-[660px] flex-col overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#ff6b3d]/15 text-[#ff6b3d]">
              {justUpdated ? <Sparkles size={18} /> : <History size={18} />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
                  {justUpdated
                    ? isVi
                      ? `Mussy vừa cập nhật lên ${CURRENT_APP_TAG}`
                      : `Mussy updated to ${CURRENT_APP_TAG}`
                    : isVi
                      ? "Nhật ký cập nhật (Changelog)"
                      : "Release Changelog"}
                </h2>
                <span className="rounded-full bg-[#ff6b3d]/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#ff6b3d]">
                  {CURRENT_APP_TAG}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                {justUpdated
                  ? isVi
                    ? "Khám phá các nâng cấp hiệu năng, âm thanh và trải nghiệm mới nhất."
                    : "Explore the latest audio, performance, and experience upgrades."
                  : isVi
                    ? "Lịch sử các tính năng mới, cải tiến giao diện và tối ưu hệ thống."
                    : "History of new features, UI refinements, fixes, and engine upgrades."}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={isVi ? "Đóng nhật ký cập nhật" : "Close changelog"}
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Category filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-hairline)] px-5 py-2.5">
          <div
            role="tablist"
            aria-label={isVi ? "Lọc loại thay đổi" : "Filter change categories"}
            className="inline-flex items-center gap-1"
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
                    "cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                    active
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {FILTER_LABELS[val][lang]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable timeline */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {filteredEntries.map((entry, idx) => {
            const isLatest = entry.version === CURRENT_APP_VERSION && idx === 0;
            return (
              <article
                key={entry.tag}
                className={cn(
                  "rounded-[14px] border p-4 transition-colors",
                  isLatest
                    ? "border-[#ff6b3d]/35 bg-[#ff6b3d]/[0.04]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/40",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px] font-bold text-[var(--text-primary)]">
                      {entry.tag}
                    </span>
                    {entry.version === CURRENT_APP_VERSION ? (
                      <span className="rounded-full bg-[#ff6b3d] px-2 py-0.5 text-[10px] font-semibold text-white">
                        {isVi ? "Mới nhất" : "Latest"}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {entry.date}
                  </span>
                </div>

                <h3 className="mt-2 text-[14px] font-semibold leading-snug text-[var(--text-primary)]">
                  {entry.title[lang]}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  {entry.summary[lang]}
                </p>

                {filter === "all" && entry.highlights.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {entry.highlights.map((hl) => (
                      <li
                        key={hl.en}
                        className="flex items-start gap-2 text-[12px] text-[var(--text-primary)]"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                          <Check size={10} strokeWidth={2.6} />
                        </span>
                        <span>{hl[lang]}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <ul className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  {entry.changes.map((item, itemIdx) => (
                    <li
                      key={`${entry.tag}-${itemIdx}`}
                      className="flex items-start gap-2 text-[12px] leading-relaxed text-[var(--text-secondary)]"
                    >
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold",
                          CATEGORY_BADGE_STYLES[item.category],
                        )}
                      >
                        {FILTER_LABELS[item.category][lang]}
                      </span>
                      <span className="text-[var(--text-primary)]/90">
                        {item.text[lang]}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[var(--border-hairline)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 cursor-pointer items-center rounded-[9px] bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            {isVi ? "Đã hiểu" : "Got it"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Displays the "What's New" modal ONCE inside Tauri desktop right after an existing user
 * upgrades to a newer Mussy version. Never pops up on fresh installs or non-Tauri browsers.
 */
export function WhatsNewAutoModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    try {
      const seenVersion = localStorage.getItem(CHANGELOG_SEEN_STORAGE_KEY);
      if (seenVersion === CURRENT_APP_VERSION) {
        return;
      }
      // Only show automatically for returning users who upgraded from an earlier version
      const hasPriorInstall =
        Boolean(seenVersion) ||
        Boolean(localStorage.getItem("mussy:desktop-settings:v1"));
      if (hasPriorInstall) {
        setOpen(true);
      } else {
        localStorage.setItem(CHANGELOG_SEEN_STORAGE_KEY, CURRENT_APP_VERSION);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleClose = () => {
    setOpen(false);
    try {
      localStorage.setItem(CHANGELOG_SEEN_STORAGE_KEY, CURRENT_APP_VERSION);
    } catch {
      // Ignore storage errors
    }
  };

  if (!open) return null;
  return <ChangelogModal open={open} onClose={handleClose} justUpdated />;
}
