import { useEffect, useState } from "react";
import { Check, Keyboard, PictureInPicture2, RotateCcw } from "lucide-react";
import {
  SettingsControlRow,
  SettingsGroup,
  SettingsToggleRow,
} from "@/components/settings/SettingsSectionPrimitives";
import { DEFAULT_HOTKEYS, type HotkeyBindings } from "@/lib/desktop/tauri-bridge";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

type HotkeyField = keyof HotkeyBindings;

export function SettingsWidgetHotkeysSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const toggleWidget = useDesktopStore((s) => s.toggleWidget);
  const widgetAlwaysOnTop = useDesktopStore((s) => s.widgetAlwaysOnTop);
  const setWidgetAlwaysOnTop = useDesktopStore((s) => s.setWidgetAlwaysOnTop);

  const miniLyricsOpen = useDesktopStore((s) => s.miniLyricsOpen);
  const toggleMiniLyrics = useDesktopStore((s) => s.toggleMiniLyrics);
  const miniLyricsAlwaysOnTop = useDesktopStore((s) => s.miniLyricsAlwaysOnTop);
  const miniLyricsClickThrough = useDesktopStore(
    (s) => s.miniLyricsClickThrough,
  );
  const setMiniLyricsSettings = useDesktopStore(
    (s) => s.setMiniLyricsSettings,
  );

  const hotkeys = useDesktopStore((s) => s.hotkeys);
  const setHotkeys = useDesktopStore((s) => s.setHotkeys);

  const [draftHotkeys, setDraftHotkeys] = useState<HotkeyBindings>(hotkeys);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftHotkeys(hotkeys);
  }, [hotkeys]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(false), 1800);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  const hotkeyRows: Array<{
    key: HotkeyField;
    label: string;
    placeholder: string;
  }> = [
    {
      key: "playPause",
      label: isVi ? "Phát / Tạm dừng" : "Play / Pause",
      placeholder: DEFAULT_HOTKEYS.playPause,
    },
    {
      key: "nextTrack",
      label: isVi ? "Bài kế tiếp" : "Next track",
      placeholder: DEFAULT_HOTKEYS.nextTrack,
    },
    {
      key: "prevTrack",
      label: isVi ? "Bài trước" : "Previous track",
      placeholder: DEFAULT_HOTKEYS.prevTrack,
    },
    {
      key: "toggleWidget",
      label: isVi ? "Hiện / Ẩn Desktop Widget" : "Toggle Desktop Widget",
      placeholder: DEFAULT_HOTKEYS.toggleWidget,
    },
    {
      key: "toggleMiniLyrics",
      label: isVi ? "Hiện / Ẩn Mini Lyrics" : "Toggle Mini Lyrics",
      placeholder: DEFAULT_HOTKEYS.toggleMiniLyrics,
    },
  ];

  const handleApplyHotkeys = async () => {
    await setHotkeys(draftHotkeys);
    setSavedNotice(true);
  };

  const handleResetHotkeys = async () => {
    setDraftHotkeys(DEFAULT_HOTKEYS);
    await setHotkeys(DEFAULT_HOTKEYS);
    setSavedNotice(true);
  };

  return (
    <div className="space-y-6">
      <SettingsGroup
        title="Desktop Widget"
        description={
          isVi
            ? "Trình phát thu gọn ghim trên màn hình chính để điều khiển nhanh khi làm việc."
            : "Compact floating mini player to control playback without switching windows."
        }
      >
        <SettingsControlRow
          label={isVi ? "Cửa sổ Desktop Widget" : "Widget window"}
          description={
            widgetOpen
              ? isVi
                ? "Đang mở trên màn hình desktop"
                : "Currently visible on desktop"
              : isVi
                ? "Đang đóng"
                : "Currently hidden"
          }
        >
          <button
            type="button"
            onClick={() => void toggleWidget()}
            className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-2 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35"
          >
            <PictureInPicture2 size={14} strokeWidth={1.6} />
            <span>
              {widgetOpen
                ? isVi
                  ? "Đóng Widget"
                  : "Close Widget"
                : isVi
                  ? "Mở Widget"
                  : "Open Widget"}
            </span>
          </button>
        </SettingsControlRow>

        <SettingsToggleRow
          label={
            isVi
              ? "Luôn nổi trên các cửa sổ khác"
              : "Always stay on top"
          }
          description={
            isVi
              ? "Giữ Desktop Widget nổi phía trên trình duyệt hoặc game chế độ cửa sổ."
              : "Pin the Desktop Widget above other desktop windows."
          }
          checked={widgetAlwaysOnTop}
          onChange={setWidgetAlwaysOnTop}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Mini Lyrics"
        description={
          isVi
            ? "Dòng lời bài hát đồng bộ gọn gàng nổi ngoài màn hình."
            : "Floating synchronized lyric bar overlaid on your desktop."
        }
      >
        <SettingsControlRow
          label={isVi ? "Cửa sổ Mini Lyrics" : "Mini Lyrics window"}
          description={
            miniLyricsOpen
              ? isVi
                ? "Đang hiển thị lời bài hát nổi"
                : "Floating lyrics visible"
              : isVi
                ? "Đang ẩn"
                : "Currently hidden"
          }
        >
          <button
            type="button"
            onClick={() => void toggleMiniLyrics()}
            className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center gap-2 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-card)] hover:border-[var(--text-muted)]/35"
          >
            <span>
              {miniLyricsOpen
                ? isVi
                  ? "Đóng Mini Lyrics"
                  : "Close Mini Lyrics"
                : isVi
                  ? "Mở Mini Lyrics"
                  : "Open Mini Lyrics"}
            </span>
          </button>
        </SettingsControlRow>

        <SettingsToggleRow
          label={isVi ? "Luôn nổi trên cùng" : "Keep Mini Lyrics on top"}
          description={
            isVi
              ? "Giữ thanh lời bài hát hiển thị phía trên các ứng dụng đang mở."
              : "Keep floating lyrics visible above active windows."
          }
          checked={miniLyricsAlwaysOnTop}
          onChange={(next) =>
            setMiniLyricsSettings({ miniLyricsAlwaysOnTop: next })
          }
        />

        <SettingsToggleRow
          label={isVi ? "Click xuyên qua cửa sổ lời" : "Click-through mode"}
          description={
            isVi
              ? "Chuột đi xuyên qua Mini Lyrics để không cản thao tác phía dưới."
              : "Let pointer clicks pass straight through the floating lyric overlay."
          }
          checked={miniLyricsClickThrough}
          onChange={(next) =>
            setMiniLyricsSettings({ miniLyricsClickThrough: next })
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title={isVi ? "Phím tắt toàn cục" : "Global Hotkeys"}
        description={
          isVi
            ? "Điều khiển nhạc ngay cả khi thu nhỏ Mussy xuống khay hệ thống."
            : "Control playback from anywhere, even when Mussy is minimized."
        }
        headerAction={
          <button
            type="button"
            onClick={() => void handleResetHotkeys()}
            className="mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <RotateCcw size={12} strokeWidth={1.7} />
            <span>{isVi ? "Mặc định" : "Reset defaults"}</span>
          </button>
        }
      >
        {hotkeyRows.map((row) => (
          <div
            key={row.key}
            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <label
              htmlFor={`hotkey-${row.key}`}
              className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--text-primary)]"
            >
              <Keyboard
                size={14}
                strokeWidth={1.5}
                className="text-[var(--text-muted)]"
              />
              <span>{row.label}</span>
            </label>
            <input
              id={`hotkey-${row.key}`}
              type="text"
              value={draftHotkeys[row.key]}
              placeholder={row.placeholder}
              onChange={(e) =>
                setDraftHotkeys((prev) => ({
                  ...prev,
                  [row.key]: e.target.value,
                }))
              }
              className="mussy-focus-ring h-8 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-3 font-mono text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:w-52"
            />
          </div>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-raised)]/40 px-4 py-3">
          <p className="text-[12px] text-[var(--text-secondary)]">
            {isVi
              ? "Phím Media phần cứng (Play/Pause, Next, Prev) luôn hoạt động song song."
              : "Hardware media keys (Play/Pause, Next, Previous) remain active automatically."}
          </p>
          <div className="flex items-center gap-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
                <Check size={13} strokeWidth={2.2} />
                <span>{isVi ? "Đã áp dụng" : "Saved"}</span>
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => void handleApplyHotkeys()}
              className="mussy-focus-ring inline-flex h-8 cursor-pointer items-center rounded-full bg-[var(--accent)] px-4 text-[12.5px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
            >
              {isVi ? "Áp dụng" : "Apply"}
            </button>
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}
