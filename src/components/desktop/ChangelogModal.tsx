import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Cpu,
  History,
  Palette,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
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
  feature:
    "border border-[#ff6b3d]/25 bg-[#ff6b3d]/14 text-[#ff6b3d]",
  ui: "border border-sky-500/25 bg-sky-500/14 text-sky-500 dark:text-sky-400",
  fix: "border border-emerald-500/25 bg-emerald-500/14 text-emerald-600 dark:text-emerald-400",
  system:
    "border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb)/0.95)] text-[var(--text-secondary)]",
};

const CATEGORY_SHORT_LABELS: Record<
  ChangelogCategory,
  { vi: string; en: string }
> = {
  feature: { vi: "Tính năng", en: "Feature" },
  ui: { vi: "Giao diện", en: "UI & UX" },
  fix: { vi: "Sửa lỗi", en: "Fix" },
  system: { vi: "Hệ thống", en: "System" },
};

const FILTER_LABELS: Record<FilterValue, { vi: string; en: string }> = {
  all: { vi: "Tất cả", en: "All" },
  feature: { vi: "Tính năng mới", en: "Features" },
  ui: { vi: "Giao diện", en: "UI & UX" },
  fix: { vi: "Sửa lỗi", en: "Fixes" },
  system: { vi: "Hệ thống", en: "System" },
};

function CategoryIcon({ category }: { category: ChangelogCategory }) {
  switch (category) {
    case "feature":
      return <Sparkles size={11} strokeWidth={2.2} className="shrink-0" />;
    case "ui":
      return <Palette size={11} strokeWidth={2.2} className="shrink-0" />;
    case "fix":
      return <Wrench size={11} strokeWidth={2.2} className="shrink-0" />;
    case "system":
      return <Cpu size={11} strokeWidth={2.2} className="shrink-0" />;
  }
}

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
  const [activeTag, setActiveTag] = useState<string>(
    () => APP_CHANGELOG[0]?.tag ?? CURRENT_APP_TAG,
  );
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const entryRefs = useRef<Map<string, HTMLElement>>(new Map());

  const categoryCounts = useMemo(() => {
    const counts: Record<FilterValue, number> = {
      all: 0,
      feature: 0,
      ui: 0,
      fix: 0,
      system: 0,
    };
    for (const entry of APP_CHANGELOG) {
      for (const change of entry.changes) {
        counts.all += 1;
        counts[change.category] += 1;
      }
    }
    return counts;
  }, []);

  const filteredEntries = useMemo(() => {
    if (filter === "all") return APP_CHANGELOG;
    return APP_CHANGELOG.map((entry) => ({
      ...entry,
      changes: entry.changes.filter((c) => c.category === filter),
    })).filter((entry) => entry.changes.length > 0);
  }, [filter]);

  // Keep activeTag synced with visible filtered entries
  useEffect(() => {
    if (filteredEntries.length === 0) return;
    if (!filteredEntries.some((entry) => entry.tag === activeTag)) {
      setActiveTag(filteredEntries[0]!.tag);
    }
  }, [filteredEntries, activeTag]);

  // Capture-phase Escape handler + body scroll lock while open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onClose]);

  const handleJumpToVersion = (tag: string) => {
    setActiveTag(tag);
    const target = entryRefs.current.get(tag);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleTimelineScroll = () => {
    const container = timelineRef.current;
    if (!container || filteredEntries.length === 0) return;
    const containerTop = container.getBoundingClientRect().top;
    let currentTag = filteredEntries[0]!.tag;
    for (const entry of filteredEntries) {
      const node = entryRefs.current.get(entry.tag);
      if (!node) continue;
      const offset = node.getBoundingClientRect().top - containerTop;
      if (offset <= 48) {
        currentTag = entry.tag;
      } else {
        break;
      }
    }
    setActiveTag(currentTag);
  };

  if (!open) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? "Nhật ký cập nhật Mussy" : "Mussy Changelog"}
      data-testid="changelog-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-fade-in"
    >
      <div
        data-testid="changelog-modal-surface"
        className="relative flex max-h-[84vh] w-full max-w-[780px] flex-col overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb)/0.98)] text-[var(--text-primary)] shadow-[0_32px_90px_-18px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.08)]"
      >
        {/* Subtle warm top editorial accent glaze */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#ff6b3d]/[0.09] via-[#ff6b3d]/[0.025] to-transparent"
        />

        {/* Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-6 pt-5 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[#ff6b3d]/25 bg-[#ff6b3d]/14 text-[#ff6b3d]">
              {justUpdated ? <Sparkles size={19} /> : <History size={19} />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                  {justUpdated
                    ? isVi
                      ? `Mussy vừa cập nhật lên ${CURRENT_APP_TAG}`
                      : `Mussy updated to ${CURRENT_APP_TAG}`
                    : isVi
                      ? "Nhật ký cập nhật Mussy"
                      : "Mussy Release Notes"}
                </h2>
                <span className="rounded-full border border-[#ff6b3d]/30 bg-[#ff6b3d]/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#ff6b3d]">
                  {CURRENT_APP_TAG}
                </span>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb)/0.95)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text-muted)]">
                  {isVi
                    ? `${APP_CHANGELOG.length} phiên bản`
                    : `${APP_CHANGELOG.length} releases`}
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {justUpdated
                  ? isVi
                    ? "Khám phá các nâng cấp hiệu năng, âm thanh và trải nghiệm mới nhất."
                    : "Explore the latest audio, performance, and experience upgrades."
                  : isVi
                    ? "Lịch sử các tính năng mới, cải tiến giao diện, sửa lỗi và tối ưu hệ thống."
                    : "History of new features, UI refinements, fixes, and engine upgrades."}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={isVi ? "Đóng nhật ký cập nhật" : "Close changelog"}
            onClick={onClose}
            className="mussy-focus-ring flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[var(--text-muted)] transition-colors hover:border-[var(--border-hairline)] hover:bg-[rgb(var(--raised-rgb)/0.95)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="relative flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[rgb(var(--rail-rgb)/0.65)] px-6 py-2.5">
          <div
            role="tablist"
            aria-label={isVi ? "Lọc loại thay đổi" : "Filter change categories"}
            className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]"
          >
            {FILTERS.map((val) => {
              const active = filter === val;
              const count = categoryCounts[val];
              return (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(val)}
                  className={cn(
                    "mussy-focus-ring inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors",
                    active
                      ? "bg-[var(--accent)] text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:bg-[rgb(var(--raised-rgb)/0.95)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span>{FILTER_LABELS[val][lang]}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[rgb(var(--raised-rgb)/0.95)] text-[var(--text-muted)]",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body: Left Version Jump Rail (sm+) + Right Editorial Timeline */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <nav
            aria-label={isVi ? "Chọn phiên bản" : "Jump to release"}
            data-testid="changelog-version-rail"
            className="hidden w-[144px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-[var(--border-hairline)] bg-[rgb(var(--rail-rgb)/0.55)] p-2.5 [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin] sm:flex"
          >
            <span className="px-2 pt-0.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isVi ? "Phiên bản" : "Versions"}
            </span>
            {filteredEntries.map((entry) => {
              const isSelected = activeTag === entry.tag;
              const isCurrent = entry.version === CURRENT_APP_VERSION;
              return (
                <button
                  key={`rail-${entry.tag}`}
                  type="button"
                  aria-current={isSelected ? "location" : undefined}
                  onClick={() => handleJumpToVersion(entry.tag)}
                  className={cn(
                    "mussy-focus-ring group flex w-full cursor-pointer flex-col items-start rounded-[10px] px-2.5 py-2 text-left transition-colors",
                    isSelected
                      ? "bg-[#ff6b3d]/14 text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[rgb(var(--raised-rgb)/0.85)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 font-mono text-[12px] font-bold">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-1.5 w-1.5 rounded-full transition-colors",
                          isCurrent
                            ? "bg-[#ff6b3d]"
                            : isSelected
                              ? "bg-[var(--text-primary)]"
                              : "bg-[var(--text-muted)]/45 group-hover:bg-[var(--text-muted)]",
                        )}
                      />
                      <span>{entry.tag}</span>
                    </span>
                  </div>
                  <span className="mt-0.5 pl-3 font-mono text-[10px] text-[var(--text-muted)]">
                    {isCurrent
                      ? isVi
                        ? "Mới nhất"
                        : "Latest"
                      : entry.date}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Scrollable Release Timeline */}
          <div
            ref={timelineRef}
            onScroll={handleTimelineScroll}
            className="flex-1 space-y-5 overflow-y-auto px-5 py-5 [scrollbar-color:var(--border-hairline)_transparent] [scrollbar-width:thin] sm:px-6"
          >
            {filteredEntries.map((entry, idx) => {
              const isLatest =
                entry.version === CURRENT_APP_VERSION && idx === 0;
              return (
                <article
                  key={entry.tag}
                  ref={(node) => {
                    if (node) {
                      entryRefs.current.set(entry.tag, node);
                    } else {
                      entryRefs.current.delete(entry.tag);
                    }
                  }}
                  data-release-tag={entry.tag}
                  className={cn(
                    "scroll-mt-4 rounded-[16px] border p-5 transition-colors",
                    isLatest
                      ? "border-[#ff6b3d]/40 bg-[rgb(var(--raised-rgb)/0.68)] shadow-[inset_0_1px_0_rgba(255,107,61,0.16)]"
                      : "border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb)/0.52)]",
                  )}
                >
                  {/* Release Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[14px] font-bold tracking-tight text-[var(--text-primary)]">
                        {entry.tag}
                      </span>
                      {entry.version === CURRENT_APP_VERSION ? (
                        <span className="rounded-full bg-[#ff6b3d] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                          {isVi ? "Mới nhất" : "Latest"}
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-[11px] font-medium text-[var(--text-muted)]">
                      {entry.date}
                    </span>
                  </div>

                  {/* Editorial Title & Summary */}
                  <h3 className="mt-2.5 text-[15.5px] font-bold leading-snug tracking-tight text-[var(--text-primary)]">
                    {entry.title[lang]}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {entry.summary[lang]}
                  </p>

                  {/* Structured Highlights Callout */}
                  {filter === "all" && entry.highlights.length > 0 ? (
                    <div className="mt-4 rounded-[12px] border border-[var(--border-hairline)] bg-[rgb(var(--card-rgb)/0.92)] p-3.5">
                      <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {isVi ? "Điểm nổi bật" : "Highlights"}
                      </p>
                      <ul className="space-y-2">
                        {entry.highlights.map((hl) => (
                          <li
                            key={hl.en}
                            className="flex items-start gap-2.5 text-[12.5px] leading-snug text-[var(--text-primary)]"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400">
                              <Check size={10} strokeWidth={2.75} />
                            </span>
                            <span>{hl[lang]}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Neatly Aligned Categorized Changes */}
                  <ul className="mt-4 space-y-2.5 border-t border-[var(--border-hairline)] pt-4">
                    {entry.changes.map((item, itemIdx) => (
                      <li
                        key={`${entry.tag}-${itemIdx}`}
                        className="grid grid-cols-1 gap-1.5 text-[12.5px] leading-relaxed sm:grid-cols-[96px_1fr] sm:items-start sm:gap-3"
                      >
                        <span
                          className={cn(
                            "inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold",
                            CATEGORY_BADGE_STYLES[item.category],
                          )}
                        >
                          <CategoryIcon category={item.category} />
                          <span>{CATEGORY_SHORT_LABELS[item.category][lang]}</span>
                        </span>
                        <span className="text-[var(--text-primary)]/92">
                          {item.text[lang]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>

        {/* Compact Footer */}
        <div className="relative flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[rgb(var(--rail-rgb)/0.65)] px-6 py-3">
          <div className="flex items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
            <span className="font-mono">
              {isVi
                ? `${filteredEntries.length} / ${APP_CHANGELOG.length} bản phát hành`
                : `${filteredEntries.length} / ${APP_CHANGELOG.length} releases`}
            </span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <kbd className="rounded border border-[var(--border-hairline)] bg-[rgb(var(--raised-rgb)/0.95)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                Esc
              </kbd>
              <span>{isVi ? "để đóng" : "to close"}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mussy-focus-ring inline-flex h-8.5 cursor-pointer items-center rounded-[10px] bg-[var(--accent)] px-4.5 text-[12.5px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            {isVi ? "Đã hiểu" : "Got it"}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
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
