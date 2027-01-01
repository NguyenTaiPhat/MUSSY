"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  AppWindow,
  Gauge,
  Headphones,
  Layers,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { SettingsAppearanceSection } from "@/components/settings/SettingsAppearanceSection";
import { SettingsAudioSection } from "@/components/settings/SettingsAudioSection";
import { SettingsPerformanceSection } from "@/components/settings/SettingsPerformanceSection";
import { SettingsSystemAccountSection } from "@/components/settings/SettingsSystemAccountSection";
import { SettingsWidgetHotkeysSection } from "@/components/settings/SettingsWidgetHotkeysSection";
import { useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

export type SettingsCategoryId =
  | "appearance"
  | "performance"
  | "audio"
  | "desktop"
  | "system";

interface SettingsCategoryMeta {
  id: SettingsCategoryId;
  label: string;
  subtitle: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  keywords: string[];
}

const VALID_CATEGORIES = new Set<SettingsCategoryId>([
  "appearance",
  "performance",
  "audio",
  "desktop",
  "system",
]);

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function DesktopSettingsPage() {
  const { language } = useTranslation();
  const isVi = language === "vi";
  const searchParams = useSearchParams();

  const hydrate = useDesktopStore((s) => s.hydrate);
  const performanceProfile = useDesktopStore((s) => s.performanceProfile);
  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const surfaceStyle = useDesktopStore((s) => s.surfaceStyle);
  const surfaceOpacity = useDesktopStore((s) => s.surfaceOpacity);
  const motionStyle = useDesktopStore((s) => s.motionStyle);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const tabParam = searchParams.get("tab") as SettingsCategoryId | null;
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(() =>
    tabParam && VALID_CATEGORIES.has(tabParam) ? tabParam : "appearance",
  );
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (tabParam && VALID_CATEGORIES.has(tabParam)) {
      setActiveCategory(tabParam);
    }
  }, [tabParam]);

  const categories = useMemo<SettingsCategoryMeta[]>(
    () => [
      {
        id: "appearance",
        label: isVi ? "Giao diện & Nền" : "Appearance & Backdrop",
        subtitle: isVi
          ? "Chủ đề sáng tối, nền động/tĩnh/trơn, độ đậm và ngôn ngữ."
          : "Theme mode, dynamic/static/solid backdrop, intensity, and language.",
        icon: Layers,
        keywords: [
          "giao dien",
          "appearance",
          "theme",
          "sang",
          "toi",
          "dark",
          "light",
          "ngon ngu",
          "language",
          "nen",
          "background",
          "backdrop",
          "nen dong",
          "dynamic",
          "nen tinh",
          "static",
          "nen tron",
          "solid",
          "intensity",
          "do dam",
          "anh bia",
          "khung",
          "frame",
          "do mo",
          "blur",
          "opacity",
          "trong suot",
          "glass",
          "kinh",
          "animation",
          "chuyen trang",
          "hieu ung",
          "an hien",
          "motion",
        ],
      },
      {
        id: "performance",
        label: isVi ? "Hiệu năng & Máy yếu" : "Performance & Low-End",
        subtitle: isVi
          ? "Tối ưu cho máy cấu hình yếu, giảm kính mờ GPU, chuyển động và RAM."
          : "Presets for lower-spec PCs, reduced GPU blur, animations, and artwork RAM.",
        icon: Gauge,
        keywords: [
          "hieu nang",
          "performance",
          "may yeu",
          "low end",
          "battery",
          "pin",
          "tiet kiem",
          "blur",
          "kinh mo",
          "reduce blur",
          "reduce motion",
          "chuyen dong",
          "ram",
          "artwork",
          "anh bia",
          "tray",
          "system tray",
          "khay",
        ],
      },
      {
        id: "audio",
        label: isVi ? "Âm thanh & SponsorBlock" : "Audio & SponsorBlock",
        subtitle: isVi
          ? "Chất lượng luồng, crossfade, hiệu ứng DSP và tự động tua đoạn thừa."
          : "Stream quality, crossfade, DSP effects, direct audio, and SponsorBlock.",
        icon: Headphones,
        keywords: [
          "am thanh",
          "audio",
          "chat luong",
          "quality",
          "opus",
          "aac",
          "256k",
          "crossfade",
          "direct audio",
          "wasapi",
          "video",
          "dsp",
          "8d",
          "reverb",
          "echo",
          "delay",
          "eq",
          "equalizer",
          "sponsorblock",
          "skip",
        ],
      },
      {
        id: "desktop",
        label: isVi ? "Widget & Phím tắt" : "Widgets & Hotkeys",
        subtitle: isVi
          ? "Desktop Widget nổi, Mini Lyrics và phím tắt điều khiển toàn cục."
          : "Floating Desktop Widget, Mini Lyrics overlay, and global shortcuts.",
        icon: AppWindow,
        keywords: [
          "widget",
          "desktop widget",
          "always on top",
          "mini lyrics",
          "click through",
          "phim tat",
          "hotkey",
          "shortcut",
          "play",
          "pause",
          "next",
          "prev",
        ],
      },
      {
        id: "system",
        label: isVi ? "Tài khoản & Hệ thống" : "Account & System",
        subtitle: isVi
          ? "Đồng bộ YouTube Music, sao lưu JSON/LAN QR với Android, Windows startup và cập nhật."
          : "YouTube Music sync, JSON/Wi-Fi LAN QR backup with Android, Windows startup, and updates.",
        icon: ShieldCheck,
        keywords: [
          "tai khoan",
          "account",
          "youtube",
          "ytm",
          "sync",
          "dong bo",
          "sao luu",
          "backup",
          "khoi phuc",
          "restore",
          "json",
          "lan",
          "wifi",
          "qr",
          "android",
          "export",
          "import",
          "xuat",
          "nhap",
          "windows",
          "startup",
          "discord",
          "rpc",
          "update",
          "cap nhat",
          "version",
          "phien ban",
          "support",
          "ung ho",
        ],
      },
    ],
    [isVi],
  );

  const normalizedQuery = normalizeSearch(searchQuery);
  const filteredCategories = useMemo(() => {
    if (!normalizedQuery) return [];
    return categories.filter((cat) => {
      const haystack = normalizeSearch(
        `${cat.label} ${cat.subtitle} ${cat.keywords.join(" ")}`,
      );
      return haystack.includes(normalizedQuery);
    });
  }, [categories, normalizedQuery]);

  const activeMeta =
    categories.find((cat) => cat.id === activeCategory) ?? categories[0];

  const renderSection = (id: SettingsCategoryId) => {
    switch (id) {
      case "appearance":
        return <SettingsAppearanceSection />;
      case "performance":
        return <SettingsPerformanceSection />;
      case "audio":
        return <SettingsAudioSection />;
      case "desktop":
        return <SettingsWidgetHotkeysSection />;
      case "system":
        return <SettingsSystemAccountSection />;
    }
  };

  const statusLine = useMemo(() => {
    const modeText =
      backgroundMode === "dynamic"
        ? isVi
          ? "Nền động"
          : "Dynamic"
        : backgroundMode === "static"
          ? isVi
            ? "Nền tĩnh"
            : "Static"
          : isVi
            ? "Nền trơn"
            : "Solid";

    const profileText =
      performanceProfile === "low_end"
        ? isVi
          ? "Máy yếu"
          : "Low-End"
        : performanceProfile === "custom"
          ? isVi
            ? "Tùy chỉnh"
            : "Custom"
          : isVi
            ? "Cân bằng"
            : "Balanced";

    const surfaceLabel =
      surfaceStyle === "frosted"
        ? isVi
          ? "Pha lê"
          : "Frosted"
        : surfaceStyle === "outline"
          ? isVi
            ? "Viền nét"
            : "Outline"
          : surfaceStyle === "matte"
            ? isVi
              ? "Đặc"
              : "Matte"
            : isVi
              ? "Kính"
              : "Glass";

    const effectiveMotion = reduceMotion ? "minimal" : motionStyle;
    const motionLabel =
      effectiveMotion === "expressive"
        ? isVi
          ? "Sống động"
          : "Expressive"
        : effectiveMotion === "minimal"
          ? isVi
            ? "Tối giản"
            : "Minimal"
          : isVi
            ? "Mượt"
            : "Smooth";

    return `${modeText} · ${surfaceLabel} ${surfaceOpacity}% · ${motionLabel} · ${profileText}`;
  }, [
    backgroundMode,
    motionStyle,
    performanceProfile,
    reduceMotion,
    surfaceOpacity,
    surfaceStyle,
    isVi,
  ]);

  const selectCategory = (id: SettingsCategoryId) => {
    setActiveCategory(id);
    if (searchQuery) {
      setSearchQuery("");
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
            {isVi ? "Cài đặt" : "Settings"}
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)]">
            {isVi
              ? "Tùy chỉnh giao diện, hiệu năng cho máy yếu, âm thanh và điều khiển desktop."
              : "Customize appearance, low-end performance, audio engine, and desktop controls."}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={15}
            strokeWidth={1.6}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={isVi ? "Tìm cài đặt" : "Search settings"}
            placeholder={isVi ? "Tìm nhanh cài đặt..." : "Search settings..."}
            className="mussy-pill mussy-focus-ring h-9 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/70 pr-8 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-[background-color,border-color,box-shadow] duration-150"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label={isVi ? "Xóa tìm kiếm" : "Clear search"}
              className="mussy-focus-ring absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <X size={13} strokeWidth={1.8} />
            </button>
          ) : null}
        </div>
      </header>

      {/* Mobile horizontal category tabs */}
      <nav
        aria-label={isVi ? "Danh mục cài đặt" : "Settings categories"}
        className="mt-4 flex gap-1.5 overflow-x-auto pb-1 md:hidden"
        role="tablist"
      >
        {categories.map((cat) => {
          const Icon = cat.icon;
          const isActive = !normalizedQuery && activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectCategory(cat.id)}
              className={cn(
                "mussy-focus-ring inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-[12.5px] font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.985]",
                isActive
                  ? "mussy-pill border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                  : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]/60 hover:text-[var(--text-primary)]",
              )}
            >
              <Icon
                size={15}
                strokeWidth={1.5}
                className={
                  isActive
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-muted)]"
                }
              />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-6 grid gap-7 md:grid-cols-[220px_minmax(0,1fr)] lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* Desktop left rail */}
        <aside className="hidden md:block">
          <div className="space-y-4">
            <nav
              aria-label={isVi ? "Danh mục cài đặt" : "Settings categories"}
              role="tablist"
              aria-orientation="vertical"
              className="space-y-1"
            >
              {categories.map((cat) => {
                const Icon = cat.icon;
                const isActive = !normalizedQuery && activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectCategory(cat.id)}
                    className={cn(
                      "mussy-focus-ring flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-left text-[13.5px] font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.985]",
                      isActive
                        ? "mussy-pill border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]"
                        : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]/55 hover:text-[var(--text-primary)]",
                    )}
                  >
                    <Icon
                      size={16}
                      strokeWidth={1.5}
                      className={cn(
                        "shrink-0",
                        isActive
                          ? "text-[var(--accent)]"
                          : "text-[var(--text-muted)]",
                      )}
                    />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[var(--border-hairline)] pt-3.5 px-1">
              <p className="text-[11.5px] font-medium text-[var(--text-muted)]">
                {isVi ? "Trạng thái hiển thị" : "Display profile"}
              </p>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                {statusLine}
              </p>
            </div>
          </div>
        </aside>

        {/* Main settings panel */}
        <main className="min-w-0">
          {normalizedQuery ? (
            filteredCategories.length > 0 ? (
              <div key={`search-${normalizedQuery}`} className="animate-tab-enter space-y-8">
                {filteredCategories.map((cat) => (
                  <section
                    key={cat.id}
                    aria-labelledby={`settings-heading-${cat.id}`}
                    className="space-y-4"
                  >
                    <div className="border-b border-[var(--border-hairline)] pb-2.5">
                      <h2
                        id={`settings-heading-${cat.id}`}
                        className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]"
                      >
                        {cat.label}
                      </h2>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        {cat.subtitle}
                      </p>
                    </div>
                    {renderSection(cat.id)}
                  </section>
                ))}
              </div>
            ) : (
              <div className="animate-tab-enter mussy-frame rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/60 px-6 py-10 text-center">
                <p className="text-[14px] font-medium text-[var(--text-primary)]">
                  {isVi
                    ? `Không tìm thấy mục cài đặt nào cho "${searchQuery.trim()}".`
                    : `No settings categories match "${searchQuery.trim()}".`}
                </p>
                <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
                  {isVi
                    ? "Thử từ khóa khác như nền, máy yếu, blur, sponsorblock hoặc widget."
                    : "Try keywords like backdrop, low-end, blur, sponsorblock, or widget."}
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mussy-focus-ring mt-4 inline-flex h-8 cursor-pointer items-center rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3.5 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35"
                >
                  {isVi ? "Xóa tìm kiếm" : "Clear search"}
                </button>
              </div>
            )
          ) : activeMeta ? (
            <section
              key={activeMeta.id}
              aria-labelledby={`settings-heading-${activeMeta.id}`}
              className="animate-tab-enter space-y-4"
            >
              <div className="border-b border-[var(--border-hairline)] pb-3">
                <h2
                  id={`settings-heading-${activeMeta.id}`}
                  className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  {activeMeta.label}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                  {activeMeta.subtitle}
                </p>
              </div>
              {renderSection(activeMeta.id)}
            </section>
          ) : null}
        </main>
      </div>
    </div>
  );
}
export default DesktopSettingsPage;
