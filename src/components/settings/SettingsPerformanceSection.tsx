import { Check } from "lucide-react";
import {
  SettingsGroup,
  SettingsToggleRow,
} from "@/components/settings/SettingsSectionPrimitives";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

export function SettingsPerformanceSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const performanceProfile = useDesktopStore((s) => s.performanceProfile);
  const setPerformanceProfile = useDesktopStore(
    (s) => s.setPerformanceProfile,
  );
  const reduceBlur = useDesktopStore((s) => s.reduceBlur);
  const setReduceBlur = useDesktopStore((s) => s.setReduceBlur);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const setReduceMotion = useDesktopStore((s) => s.setReduceMotion);
  const lowResArtwork = useDesktopStore((s) => s.lowResArtwork);
  const setLowResArtwork = useDesktopStore((s) => s.setLowResArtwork);
  const closeToTray = useDesktopStore((s) => s.closeToTray);
  const setCloseToTray = useDesktopStore((s) => s.setCloseToTray);

  return (
    <div className="space-y-6">
      <SettingsGroup
        title={isVi ? "Chế độ hiệu năng nhanh" : "Performance Preset"}
        description={
          isVi
            ? "Chọn cấu hình một chạm cho máy cấu hình yếu, laptop pin yếu hoặc hiển thị đầy đủ."
            : "One-click preset for lower-spec PCs, battery life, or full visual effects."
        }
        headerAction={
          performanceProfile === "custom" ? (
            <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              {isVi ? "Tùy chỉnh" : "Custom"}
            </span>
          ) : null
        }
      >
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={performanceProfile === "balanced"}
            onClick={() => setPerformanceProfile("balanced")}
            className={cn(
              "mussy-focus-ring flex cursor-pointer items-start justify-between gap-3 rounded-[12px] border p-3.5 text-left transition-[background-color,border-color] duration-150",
              performanceProfile === "balanced"
                ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/40 hover:bg-[var(--bg-raised)]/60",
            )}
          >
            <div className="space-y-1">
              <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
                {isVi ? "Cân bằng (Mặc định)" : "Balanced (Default)"}
              </p>
              <p className="text-[12px] leading-snug text-[var(--text-secondary)]">
                {isVi
                  ? "Đầy đủ nền động theo nhạc, kính mờ và hiệu ứng chuyển cảnh mượt."
                  : "Enables dynamic backdrop, frosted blur surfaces, and full transitions."}
              </p>
            </div>
            {performanceProfile === "balanced" ? (
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                <Check size={12} strokeWidth={2.5} />
              </span>
            ) : null}
          </button>

          <button
            type="button"
            aria-pressed={performanceProfile === "low_end"}
            onClick={() => setPerformanceProfile("low_end")}
            className={cn(
              "mussy-focus-ring flex cursor-pointer items-start justify-between gap-3 rounded-[12px] border p-3.5 text-left transition-[background-color,border-color] duration-150",
              performanceProfile === "low_end"
                ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/40 hover:bg-[var(--bg-raised)]/60",
            )}
          >
            <div className="space-y-1">
              <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
                {isVi
                  ? "Tối ưu máy yếu / Tiết kiệm Pin"
                  : "Low-End PC / Battery Saver"}
              </p>
              <p className="text-[12px] leading-snug text-[var(--text-secondary)]">
                {isVi
                  ? "Chuyển nền về tĩnh, tắt kính mờ GPU, bỏ blur chuyển cảnh và hạ cỡ ảnh để giảm RAM."
                  : "Uses static backdrop, disables GPU glass blur & transition blurs, and caps artwork size."}
              </p>
            </div>
            {performanceProfile === "low_end" ? (
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                <Check size={12} strokeWidth={2.5} />
              </span>
            ) : null}
          </button>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Tinh chỉnh GPU & Bộ nhớ" : "Fine-Grained GPU & Memory"}
        description={
          isVi
            ? "Điều chỉnh từng thành phần gây tốn GPU/RAM trong WebView2."
            : "Toggle individual rendering optimizations independently."
        }
      >
        <SettingsToggleRow
          label={isVi ? "Tắt hiệu ứng kính mờ (Reduce Blur)" : "Disable frosted glass blur"}
          description={
            isVi
              ? "Tắt backdrop-filter trên thanh phát, panel phải, tìm kiếm và hạ mờ nền. Giảm tải GPU tích hợp rõ rệt."
              : "Turns off backdrop-filter on floating bars and lowers cover blur radius."
          }
          checked={reduceBlur}
          onChange={setReduceBlur}
        />

        <SettingsToggleRow
          label={isVi ? "Giảm hoạt ảnh & làm mờ lời bài hát" : "Reduce animations & lyric blur"}
          description={
            isVi
              ? "Tắt chuyển cảnh làm mờ, xuất hiện tuần tự và bỏ hiệu ứng làm mờ các dòng lời chưa hát tới."
              : "Disables blur page transitions, stagger animations, and inactive lyric blur."
          }
          checked={reduceMotion}
          onChange={setReduceMotion}
        />

        <SettingsToggleRow
          label={isVi ? "Giới hạn độ phân giải ảnh bìa (Tiết kiệm RAM)" : "Cap artwork resolution (Save RAM)"}
          description={
            isVi
              ? "Tải ảnh bìa cỡ gọn (<= 360px thay vì 800px) giúp giảm dung lượng giải mã ảnh trong bộ nhớ."
              : "Caps fetched cover thumbnails at <= 360px to cut WebView2 image memory."
          }
          checked={lowResArtwork}
          onChange={setLowResArtwork}
        />

        <SettingsToggleRow
          label={
            isVi
              ? "Thu gọn xuống System Tray khi đóng cửa sổ"
              : "Minimize to System Tray on close"
          }
          description={
            isVi
              ? "Giữ nhạc phát ngầm và giải phóng tài nguyên hiển thị khi không cần mở giao diện."
              : "Keep playback alive in background while lowering UI memory footprint."
          }
          checked={closeToTray}
          onChange={setCloseToTray}
        />
      </SettingsGroup>
    </div>
  );
}
