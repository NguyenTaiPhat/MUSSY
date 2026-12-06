import { Check, Moon, Sun } from "lucide-react";
import {
  SegmentedControl,
  SettingsControlRow,
  SettingsGroup,
} from "@/components/settings/SettingsSectionPrimitives";
import { cn } from "@/lib/utils/cn";
import {
  useDesktopStore,
  type BackgroundIntensity,
  type BackgroundMode,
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
                  "mussy-focus-ring group flex cursor-pointer flex-col rounded-[12px] border p-2.5 text-left transition-[background-color,border-color] duration-150",
                  active
                    ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]/40 hover:bg-[var(--bg-raised)]/60",
                )}
              >
                {/* Miniature Visual Swatch */}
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
          <SegmentedControl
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
    </div>
  );
}
