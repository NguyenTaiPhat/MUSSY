import { Check, Layers, Moon, RotateCcw, Sun } from "lucide-react";
import {
  SegmentedControl,
  SettingsControlRow,
  SettingsGroup,
  SettingsSliderRow,
} from "@/components/settings/SettingsSectionPrimitives";
import { cn } from "@/lib/utils/cn";
import {
  useDesktopStore,
  type BackgroundIntensity,
  type BackgroundMode,
  type MotionStyle,
  type SurfaceStyle,
} from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";
import { useUIStore } from "@/stores/ui-store";

export function SettingsAppearanceSection() {
  const { language, setLanguage } = useTranslation();
  const isVi = language === "vi";
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const backgroundMode = useDesktopStore((s) => s.backgroundMode);
  const setBackgroundMode = useDesktopStore((s) => s.setBackgroundMode);
  const backgroundIntensity = useDesktopStore((s) => s.backgroundIntensity);
  const setBackgroundIntensity = useDesktopStore(
    (s) => s.setBackgroundIntensity,
  );

  const surfaceStyle = useDesktopStore((s) => s.surfaceStyle);
  const setSurfaceStyle = useDesktopStore((s) => s.setSurfaceStyle);
  const surfaceOpacity = useDesktopStore((s) => s.surfaceOpacity);
  const setSurfaceOpacity = useDesktopStore((s) => s.setSurfaceOpacity);
  const surfaceBlur = useDesktopStore((s) => s.surfaceBlur);
  const setSurfaceBlur = useDesktopStore((s) => s.setSurfaceBlur);
  const motionStyle = useDesktopStore((s) => s.motionStyle);
  const setMotionStyle = useDesktopStore((s) => s.setMotionStyle);
  const reduceBlur = useDesktopStore((s) => s.reduceBlur);
  const reduceMotion = useDesktopStore((s) => s.reduceMotion);
  const setReduceMotion = useDesktopStore((s) => s.setReduceMotion);
  const resetAppearanceStudio = useDesktopStore(
    (s) => s.resetAppearanceStudio,
  );

  const isDefaultStudio =
    backgroundMode === "dynamic" &&
    backgroundIntensity === "balanced" &&
    surfaceStyle === "glass" &&
    surfaceOpacity === 56 &&
    surfaceBlur === 16 &&
    motionStyle === "smooth";

  const modeCards: Array<{
    id: BackgroundMode;
    title: string;
    desc: string;
    preview: "dynamic" | "static" | "solid";
  }> = [
    {
      id: "dynamic",
      title: isVi ? "Nền động theo nhạc" : "Dynamic cover motion",
      desc: isVi
        ? "Màu ảnh bìa trôi nhẹ khi phát, tự dừng lúc tạm dừng"
        : "Album colors drift gently while playing, auto-pauses when idle",
      preview: "dynamic",
    },
    {
      id: "static",
      title: isVi ? "Ảnh bìa tĩnh" : "Static cover tint",
      desc: isVi
        ? "Giữ ánh màu ấm từ bài đang phát nhưng đứng yên 0% animation"
        : "Keeps subtle album color tint without background animation",
      preview: "static",
    },
    {
      id: "solid",
      title: isVi ? "Nền trơn tối giản" : "Solid matte surface",
      desc: isVi
        ? "Tắt lớp phủ ảnh bìa, độ tương phản chữ cao và nhẹ nhất"
        : "Disables backdrop artwork for clean contrast and minimal GPU load",
      preview: "solid",
    },
  ];

  const frameStyleCards: Array<{
    id: SurfaceStyle;
    title: string;
    desc: string;
  }> = [
    {
      id: "glass",
      title: isVi ? "Kính trong" : "Clear Glass",
      desc: isVi
        ? "Mờ nhẹ cân bằng, viền mảnh"
        : "Balanced translucent blur and hairline border",
    },
    {
      id: "frosted",
      title: isVi ? "Kính mờ nổi" : "Rich Frosted",
      desc: isVi
        ? "Nhòe sâu hơn, ánh viền sáng nổi bật"
        : "Deeper blur with soft top specular rim",
    },
    {
      id: "outline",
      title: isVi ? "Viền nét nhẹ" : "Sheer Outline",
      desc: isVi
        ? "Trong suốt tối đa để lộ màu nền"
        : "Ultra-sheer surface showing artwork behind",
    },
    {
      id: "matte",
      title: isVi ? "Phẳng đặc" : "Solid Matte",
      desc: isVi
        ? "Ít xuyên thấu, tương phản chữ cao nhất"
        : "Minimal bleed for crisp text legibility",
    },
  ];

  const previewBlurPx = reduceBlur
    ? 0
    : surfaceStyle === "matte"
      ? 0
      : surfaceStyle === "frosted"
        ? Math.round(surfaceBlur * 1.35)
        : surfaceStyle === "outline"
          ? Math.round(surfaceBlur * 0.65)
          : surfaceBlur;

  const previewAlpha =
    surfaceStyle === "matte"
      ? Math.max(0.88, Math.min(1, surfaceOpacity / 100 + 0.38))
      : surfaceStyle === "outline"
        ? Math.max(0.06, Math.min(0.46, (surfaceOpacity / 100) * 0.34))
        : surfaceOpacity / 100;

  return (
    <div className="space-y-6">
      <SettingsGroup
        title={isVi ? "Hiển thị & Ngôn ngữ" : "Display & Language"}
        description={
          isVi
            ? "Chọn tông sáng tối và ngôn ngữ giao diện chính."
            : "Choose light/dark appearance and application language."
        }
      >
        <SettingsControlRow
          label={isVi ? "Chủ đề giao diện" : "Theme"}
          description={
            theme === "dark"
              ? isVi
                ? "Chế độ Tối (Graphite)"
                : "Dark mode"
              : isVi
                ? "Chế độ Sáng"
                : "Light mode"
          }
        >
          <SegmentedControl
            ariaLabel={isVi ? "Chuyển chế độ sáng tối" : "Switch theme"}
            value={theme}
            onChange={(next) => setTheme(next)}
            options={[
              {
                id: "light",
                ariaLabel: isVi ? "Chế độ Sáng" : "Light Mode",
                label: (
                  <>
                    <Sun size={14} strokeWidth={1.6} />
                    <span>{isVi ? "Sáng" : "Light"}</span>
                  </>
                ),
              },
              {
                id: "dark",
                ariaLabel: isVi ? "Chế độ Tối" : "Dark Mode",
                label: (
                  <>
                    <Moon size={14} strokeWidth={1.6} />
                    <span>{isVi ? "Tối" : "Dark"}</span>
                  </>
                ),
              },
            ]}
          />
        </SettingsControlRow>

        <SettingsControlRow
          label={isVi ? "Ngôn ngữ" : "Language"}
          description={isVi ? "Tiếng Việt · Đề xuất nhạc Việt" : "English · Global picks"}
        >
          <SegmentedControl
            ariaLabel={isVi ? "Chuyển ngôn ngữ" : "Switch language"}
            value={language}
            onChange={(next) => setLanguage(next)}
            options={[
              { id: "vi", label: "Tiếng Việt" },
              { id: "en", label: "English" },
            ]}
          />
        </SettingsControlRow>
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Tùy chỉnh nền ứng dụng" : "Background Studio"}
        description={
          isVi
            ? "Chọn kiểu nền động, tĩnh hoặc đơn sắc và mức độ đậm màu."
            : "Control whether album backdrop moves, stays static, or uses a solid canvas."
        }
      >
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {modeCards.map((card) => {
            const active = backgroundMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={active}
                onClick={() => setBackgroundMode(card.id)}
                className={cn(
                  "mussy-focus-ring group flex cursor-pointer flex-col rounded-[12px] border p-2.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.985]",
                  active
                    ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/40 hover:bg-[var(--bg-raised)]/60",
                )}
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "relative mb-2.5 h-16 w-full overflow-hidden rounded-[8px] border border-[var(--border-hairline)]",
                    card.preview === "solid"
                      ? "bg-[var(--bg-canvas)]"
                      : "bg-[#15151a]",
                  )}
                >
                  {card.preview === "dynamic" ? (
                    <>
                      <span
                        className="absolute -top-3 -left-2 h-14 w-14 rounded-full opacity-75 blur-md"
                        style={{ backgroundColor: "#ff6b3d" }}
                      />
                      <span
                        className="absolute -right-2 -bottom-4 h-14 w-14 rounded-full opacity-55 blur-md"
                        style={{ backgroundColor: "#6366f1" }}
                      />
                    </>
                  ) : card.preview === "static" ? (
                    <span
                      className="absolute inset-0 opacity-45 blur-md"
                      style={{
                        background:
                          "linear-gradient(135deg, rgba(255,107,61,0.7) 0%, rgba(30,30,36,0.9) 100%)",
                      }}
                    />
                  ) : null}

                  <div className="relative z-10 flex h-full flex-col justify-end p-2">
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "h-1.5 w-10 rounded-full",
                          card.preview === "solid"
                            ? "bg-[var(--text-muted)]/45"
                            : "bg-white/45",
                        )}
                      />
                      {active ? (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                          <Check size={10} strokeWidth={2.5} />
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  {card.title}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>

        <SettingsControlRow
          stackOnMobile
          disabled={backgroundMode === "solid"}
          label={isVi ? "Độ đậm màu nền" : "Backdrop color intensity"}
          description={
            backgroundMode === "solid"
              ? isVi
                ? "Đang tắt vì bạn chọn Nền trơn tối giản."
                : "Unavailable while Solid matte surface is active."
              : isVi
                ? "Điều chỉnh độ nổi màu ảnh bìa phía sau cửa sổ chính."
                : "Controls opacity and saturation of the cover tint behind surfaces."
          }
        >
          <SegmentedControl<BackgroundIntensity>
            ariaLabel={isVi ? "Độ đậm màu nền" : "Backdrop intensity"}
            disabled={backgroundMode === "solid"}
            value={backgroundIntensity}
            onChange={(next) => setBackgroundIntensity(next)}
            options={[
              { id: "subtle", label: isVi ? "Nhẹ" : "Subtle" },
              { id: "balanced", label: isVi ? "Vừa" : "Balanced" },
              { id: "vivid", label: isVi ? "Đậm" : "Vivid" },
            ]}
          />
        </SettingsControlRow>
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Khung giao diện & Độ mờ" : "Frame Style & Glass"}
        description={
          isVi
            ? "Chỉnh phong cách khung thẻ, độ trong suốt và độ nhòe kính mờ cho toàn bộ ứng dụng."
            : "Customize card frame style, translucency, and frosted glass blur across surfaces."
        }
        headerAction={
          !isDefaultStudio ? (
            <button
              type="button"
              onClick={resetAppearanceStudio}
              className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--text-muted)]/35 hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw size={12} strokeWidth={1.7} />
              <span>{isVi ? "Mặc định" : "Reset"}</span>
            </button>
          ) : null
        }
      >
        {/* Live Surface Preview */}
        <div className="p-4">
          <div
            aria-label={isVi ? "Xem trước khung giao diện" : "Live frame preview"}
            className={cn(
              "relative overflow-hidden rounded-[12px] border border-[var(--border-hairline)] p-4",
              theme === "light" ? "bg-[#e7d4cf]" : "bg-[#240a07]",
            )}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full opacity-75 blur-2xl"
              style={{ backgroundColor: "#e14122" }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -bottom-10 h-32 w-32 rounded-full opacity-60 blur-2xl"
              style={{ backgroundColor: "#5a29e4" }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  theme === "light"
                    ? "linear-gradient(125deg, rgba(255,255,255,0.45) 0%, rgba(255,244,240,0.22) 100%)"
                    : "linear-gradient(125deg, rgba(16,12,14,0.35) 0%, rgba(28,12,12,0.52) 100%)",
              }}
            />

            <div className="relative z-10 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              {/* Preview Tab Pill matching user zoomed screenshot */}
              <div
                style={{
                  backgroundColor: `rgb(var(--card-rgb) / ${previewAlpha.toFixed(2)})`,
                  backdropFilter: `blur(${previewBlurPx}px)`,
                  WebkitBackdropFilter: `blur(${previewBlurPx}px)`,
                  boxShadow: "var(--frame-shadow)",
                }}
                className="inline-flex w-fit items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] px-3 py-2 text-[12.5px] font-medium text-[var(--text-primary)]"
              >
                <Layers size={14} strokeWidth={1.6} className="text-[var(--accent)]" />
                <span>{isVi ? "Giao diện & Nền" : "Appearance & Backdrop"}</span>
              </div>

              {/* Preview Mini Surface Card */}
              <div
                style={{
                  backgroundColor: `rgb(var(--card-rgb) / ${previewAlpha.toFixed(2)})`,
                  backdropFilter: `blur(${previewBlurPx}px)`,
                  WebkitBackdropFilter: `blur(${previewBlurPx}px)`,
                  boxShadow: "var(--frame-shadow)",
                }}
                className="flex items-center justify-between gap-4 rounded-[11px] border border-[var(--border-hairline)] px-3.5 py-2 text-[12px]"
              >
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {isVi ? "Khung thẻ xem trước" : "Sample surface card"}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isVi
                      ? `Đục ${surfaceOpacity}% · Blur ${previewBlurPx}px`
                      : `Opacity ${surfaceOpacity}% · Blur ${previewBlurPx}px`}
                  </p>
                </div>
                <span className="h-2.5 w-6 rounded-full bg-[var(--accent)]" />
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {frameStyleCards.map((item) => {
              const active = surfaceStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSurfaceStyle(item.id)}
                  className={cn(
                    "mussy-focus-ring flex cursor-pointer items-start justify-between gap-2 rounded-[11px] border px-3 py-2.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.985]",
                    active
                      ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/35 hover:bg-[var(--bg-raised)]/60",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {item.desc}
                    </p>
                  </div>
                  {active ? (
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                      <Check size={10} strokeWidth={2.5} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <SettingsSliderRow
          label={isVi ? "Độ đậm nền khung" : "Frame opacity"}
          description={
            isVi
              ? "Giảm xuống để nền ảnh bìa xuyên qua khung nhiều hơn; tăng lên để dễ đọc chữ hơn."
              : "Lower lets cover artwork shine through cards; higher increases contrast."
          }
          value={surfaceOpacity}
          min={15}
          max={100}
          step={1}
          unit="%"
          onChange={setSurfaceOpacity}
        />

        <SettingsSliderRow
          label={isVi ? "Độ nhòe kính mờ (Glass blur)" : "Glass blur radius"}
          description={
            reduceBlur
              ? isVi
                ? "Đang tắt vì mục Hiệu năng & Máy yếu đang bật Giảm kính mờ GPU."
                : "Overridden to 0px while Disable frosted glass blur is enabled."
              : surfaceStyle === "matte"
                ? isVi
                  ? "Khung Phẳng đặc không dùng hiệu ứng nhòe nền."
                  : "Solid Matte surface renders without backdrop blur."
                : isVi
                  ? "Điều chỉnh độ mờ nhòe phía sau khung thẻ, thanh phát và panel."
                  : "Controls frosted backdrop blur behind cards, navigation pills, and dock."
          }
          value={surfaceBlur}
          min={0}
          max={32}
          step={1}
          unit="px"
          disabled={reduceBlur || surfaceStyle === "matte"}
          onChange={setSurfaceBlur}
        />
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Chuyển động & Animation" : "Motion & Page Transitions"}
        description={
          isVi
            ? "Điều chỉnh nhịp chuyển trang, chuyển tab và hiệu ứng ẩn hiện khung, popup."
            : "Tune route navigation slides, tab switches, and show/hide overlay animations."
        }
      >
        <SettingsControlRow
          stackOnMobile
          label={
            isVi ? "Hiệu ứng chuyển trang & ẩn hiện" : "Transition animation style"
          }
          description={
            reduceMotion ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>
                  {isVi
                    ? "Đang bị giới hạn bởi chế độ Giảm hoạt ảnh máy yếu."
                    : "Paused while Low-End Reduce Animations is turned on."}
                </span>
                <button
                  type="button"
                  onClick={() => setReduceMotion(false)}
                  className="font-medium text-[var(--accent)] underline-offset-2 hover:underline"
                >
                  {isVi ? "Bật lại" : "Re-enable"}
                </button>
              </span>
            ) : isVi ? (
              "Áp dụng khi chuyển trang, chuyển tab cài đặt, mở bảng điều khiển và thông báo."
            ) : (
              "Applies to page routes, settings tabs, command palette, panels, and toasts."
            )
          }
        >
          <SegmentedControl<MotionStyle>
            ariaLabel={
              isVi ? "Kiểu chuyển động giao diện" : "Interface motion style"
            }
            disabled={reduceMotion}
            value={motionStyle}
            onChange={(next) => setMotionStyle(next)}
            options={[
              { id: "minimal", label: isVi ? "Tối giản" : "Minimal" },
              { id: "smooth", label: isVi ? "Mượt mà" : "Smooth" },
              { id: "expressive", label: isVi ? "Sống động" : "Expressive" },
            ]}
          />
        </SettingsControlRow>
      </SettingsGroup>
    </div>
  );
}
