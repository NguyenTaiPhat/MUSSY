import { useEffect, useState } from "react";
import { Check, Keyboard, PictureInPicture2, RotateCcw } from "lucide-react";
import {
  SettingsControlRow,
  SettingsGroup,
  SettingsToggleRow,
} from "@/components/settings/SettingsSectionPrimitives";
import {
  DEFAULT_HOTKEYS,
  isTauriRuntime,
  listenEvent,
  normalizeDesktopWidgetStyle,
  type DesktopWidgetStyle,
  type HotkeyBindings,
} from "@/lib/desktop/tauri-bridge";
import { cn } from "@/lib/utils/cn";
import { useDesktopStore } from "@/stores/desktop-store";
import { useTranslation } from "@/stores/language-store";

type HotkeyField = keyof HotkeyBindings;

interface WidgetStyleOption {
  id: DesktopWidgetStyle;
  viLabel: string;
  enLabel: string;
  viDesc: string;
  enDesc: string;
  sizeLabel: string;
}

const WIDGET_STYLE_OPTIONS: WidgetStyleOption[] = [
  {
    id: "poster",
    viLabel: "Tràn viền",
    enLabel: "Full-bleed Poster",
    viDesc: "Ảnh bìa tràn viền tối giản",
    enDesc: "Minimal full-bleed cover card",
    sizeLabel: "268×300",
  },
  {
    id: "cinema",
    viLabel: "Ngang tràn viền",
    enLabel: "Wide Cinema",
    viDesc: "Khung ngang điện ảnh đầy đủ nút",
    enDesc: "Landscape cover & full controls",
    sizeLabel: "372×188",
  },
  {
    id: "lyrics",
    viLabel: "Lời nhạc tràn viền",
    enLabel: "Lyrics Poster",
    viDesc: "2 dòng lời đồng bộ nổi bật",
    enDesc: "2-line live synced lyrics stage",
    sizeLabel: "300×360",
  },
  {
    id: "pill",
    viLabel: "Thanh gọn",
    enLabel: "Compact Pill",
    viDesc: "Thanh nổi gọn nhẹ tiết kiệm chỗ",
    enDesc: "Sleek floating Now Playing bar",
    sizeLabel: "364×84",
  },
];

function WidgetStylePreview({
  id,
  active,
}: {
  id: DesktopWidgetStyle;
  active: boolean;
}) {
  const accent = active ? "bg-[#ff6b3d]" : "bg-[var(--accent)]/80";

  if (id === "poster") {
    return (
      <div className="relative flex h-[62px] w-[54px] flex-col justify-between overflow-hidden rounded-[9px] border border-white/15 bg-gradient-to-br from-[#ff6b3d]/55 via-[#51314b] to-[#12131a] p-1.5 shadow-sm">
        <span className="mx-auto h-1.5 w-6 rounded-full bg-white/65" />
        <div className="space-y-1">
          <span className="block h-1.5 w-8 rounded-full bg-white/90" />
          <span className={cn("block h-[2.5px] w-full rounded-full", accent)} />
          <div className="flex items-center justify-center gap-1 pt-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
          </div>
        </div>
      </div>
    );
  }

  if (id === "cinema") {
    return (
      <div className="relative flex h-[50px] w-[88px] flex-col justify-between overflow-hidden rounded-[9px] border border-white/15 bg-gradient-to-br from-[#3b4f7a] via-[#272038] to-[#101118] p-1.5 shadow-sm">
        <span className="mx-auto h-1.5 w-6 rounded-full bg-white/55" />
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="h-1.5 w-10 rounded-full bg-white/90" />
            <span className="h-1 w-4 rounded-full bg-white/45" />
          </div>
          <span className={cn("block h-[2.5px] w-full rounded-full", accent)} />
          <div className="flex items-center justify-between px-0.5">
            <span className="h-1 w-1 rounded-full bg-white/45" />
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-white/65" />
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/65" />
            </div>
            <span className="h-1 w-1 rounded-full bg-white/45" />
          </div>
        </div>
      </div>
    );
  }

  if (id === "lyrics") {
    return (
      <div className="relative flex h-[66px] w-[54px] flex-col justify-between overflow-hidden rounded-[9px] border border-white/15 bg-gradient-to-b from-[#6e3a4a] via-[#251b2b] to-[#0f1016] p-1.5 shadow-sm">
        <span className="mx-auto h-1.5 w-5 rounded-full bg-white/55" />
        <div className="space-y-1">
          <span className="block h-1.5 w-9 rounded-full bg-white/95" />
          <span className="block h-1 w-7 rounded-full bg-white/45" />
          <span className={cn("block h-[2.5px] w-full rounded-full", accent)} />
          <div className="flex items-center justify-center gap-1 pt-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-[30px] w-[92px] items-center justify-between overflow-hidden rounded-full border border-white/15 bg-gradient-to-r from-[#2c2537] via-[#1c1d28] to-[#14151c] px-2 shadow-sm">
      <div className="flex items-center gap-1.5">
        <span className="h-4 w-4 rounded-[5px] bg-[#ff6b3d]/75" />
        <div className="space-y-0.5">
          <span className="block h-1.5 w-7 rounded-full bg-white/90" />
          <span className="block h-1 w-5 rounded-full bg-white/50" />
        </div>
      </div>
      <div className="flex items-center gap-0.5">
        <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
        <span className="h-2.5 w-2.5 rounded-full bg-white" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
      </div>
      <span
        className={cn(
          "absolute inset-x-0 bottom-0 h-[2px] w-2/3",
          accent,
        )}
      />
    </div>
  );
}

export function SettingsWidgetHotkeysSection() {
  const { language } = useTranslation();
  const isVi = language === "vi";

  const widgetOpen = useDesktopStore((s) => s.widgetOpen);
  const toggleWidget = useDesktopStore((s) => s.toggleWidget);
  const widgetAlwaysOnTop = useDesktopStore((s) => s.widgetAlwaysOnTop);
  const setWidgetAlwaysOnTop = useDesktopStore((s) => s.setWidgetAlwaysOnTop);
  const widgetStyle = useDesktopStore((s) => s.widgetStyle);
  const setWidgetStyle = useDesktopStore((s) => s.setWidgetStyle);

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
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listenEvent<string>("mussy:widget-style-changed", (incoming) => {
      if (typeof incoming === "string") {
        setWidgetStyle(normalizeDesktopWidgetStyle(incoming), false);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [setWidgetStyle]);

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

        <div className="space-y-3 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[13.5px] font-medium text-[var(--text-primary)]">
                {isVi ? "Kiểu Widget" : "Widget style"}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                {isVi
                  ? "Chọn bố cục ảnh bìa tràn viền yêu thích — đồng bộ tức thì với cửa sổ Widget."
                  : "Pick your full-bleed artwork layout — syncs live with the open Widget window."}
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label={isVi ? "Kiểu Widget" : "Widget style"}
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            {WIDGET_STYLE_OPTIONS.map((opt) => {
              const active = widgetStyle === opt.id;
              const label = isVi ? opt.viLabel : opt.enLabel;
              const desc = isVi ? opt.viDesc : opt.enDesc;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setWidgetStyle(opt.id, true)}
                  className={cn(
                    "mussy-focus-ring group flex cursor-pointer flex-col items-center gap-2 rounded-[12px] border p-2.5 text-center transition-all duration-150",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 shadow-[0_0_0_1px_var(--accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-raised)]/45 hover:border-[var(--text-muted)]/40 hover:bg-[var(--bg-raised)]",
                  )}
                >
                  <div className="flex h-[70px] w-full items-center justify-center rounded-[8px] bg-black/15 px-1.5">
                    <WidgetStylePreview id={opt.id} active={active} />
                  </div>
                  <div className="w-full min-w-0">
                    <div className="flex items-center justify-center gap-1">
                      <span
                        className={cn(
                          "truncate text-[12px] font-semibold",
                          active
                            ? "text-[var(--accent)]"
                            : "text-[var(--text-primary)]",
                        )}
                      >
                        {label}
                      </span>
                      {active ? (
                        <Check
                          size={12}
                          strokeWidth={2.5}
                          className="shrink-0 text-[var(--accent)]"
                        />
                      ) : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[var(--text-muted)]">
                      {desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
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
