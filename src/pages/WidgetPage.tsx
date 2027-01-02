import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart,
  LayoutGrid,
  Move,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { MussyWaveLoader } from "@/components/ui/MussyWaveLoader";
import {
  WIDGET_STYLE_STORAGE_KEY,
  emitRemoteCommand,
  emitRequestSync,
  emitWidgetStyleChanged,
  focusMainWindow,
  listenEvent,
  normalizeDesktopWidgetStyle,
  resizeWidgetWindow,
  setWindowAlwaysOnTop,
  toggleWidgetWindow,
  type DesktopWidgetStyle,
  type PlaybackSyncPayload,
} from "@/lib/desktop/tauri-bridge";
import { getAmbientCoverUrl, useResolvedArtwork } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";

export type WidgetStyle = DesktopWidgetStyle;

const DESKTOP_SETTINGS_STORAGE_KEY = "mussy:desktop-settings:v1";

function readWidgetPinnedPreference(): boolean {
  try {
    const raw = localStorage.getItem(DESKTOP_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { widgetAlwaysOnTop?: unknown };
      if (typeof parsed.widgetAlwaysOnTop === "boolean") {
        return parsed.widgetAlwaysOnTop;
      }
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

function writeWidgetPinnedPreference(value: boolean): void {
  try {
    const raw = localStorage.getItem(DESKTOP_SETTINGS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    localStorage.setItem(
      DESKTOP_SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...parsed, widgetAlwaysOnTop: value }),
    );
  } catch {
    // ignore storage errors
  }
}

export const WIDGET_STYLE_PRESETS: Record<
  WidgetStyle,
  { width: number; height: number; label: string }
> = {
  poster: { width: 268, height: 300, label: "Tràn viền" },
  cinema: { width: 372, height: 188, label: "Ngang tràn viền" },
  lyrics: { width: 300, height: 360, label: "Lời nhạc tràn viền" },
  pill: { width: 364, height: 84, label: "Thanh gọn" },
};

const STYLE_ORDER: WidgetStyle[] = ["poster", "cinema", "lyrics", "pill"];

function readInitialWidgetStyle(): WidgetStyle {
  try {
    const raw = localStorage.getItem(WIDGET_STYLE_STORAGE_KEY);
    const normalized = normalizeDesktopWidgetStyle(raw);
    if (raw !== null && raw !== normalized) {
      localStorage.setItem(WIDGET_STYLE_STORAGE_KEY, normalized);
    }
    return normalized;
  } catch {
    return "poster";
  }
}

export function WidgetPage() {
  const [state, setState] = useState<PlaybackSyncPayload>(() => {
    let savedTheme: "dark" | "light" = "dark";
    try {
      const t = localStorage.getItem("mussy:ui-theme");
      if (t === "light" || t === "dark") savedTheme = t;
    } catch {
      // ignore
    }
    return {
      track: null,
      status: "idle",
      currentTimeSec: 0,
      durationSec: 0,
      isLiked: false,
      activeLyricLine: null,
      nextLyricLine: null,
      repeatMode: "off",
      shuffle: false,
      theme: savedTheme,
    };
  });

  // Default pinned on top so clicking elsewhere never buries the widget
  const [pinned, setPinned] = useState<boolean>(() =>
    readWidgetPinnedPreference(),
  );
  const [styleToast, setStyleToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [style, setStyle] = useState<WidgetStyle>(() =>
    readInitialWidgetStyle(),
  );
  const styleRef = useRef<WidgetStyle>(style);
  styleRef.current = style;

  const showStyleToast = useCallback((label: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setStyleToast(label);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setStyleToast((cur) => (cur === label ? null : cur));
    }, 1350);
  }, []);

  const applyWidgetStyle = useCallback(
    async (
      rawNext: string,
      options: { broadcast?: boolean; showToast?: boolean } = {},
    ) => {
      const next = normalizeDesktopWidgetStyle(rawNext);
      styleRef.current = next;
      setStyle(next);
      try {
        localStorage.setItem(WIDGET_STYLE_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      const preset = WIDGET_STYLE_PRESETS[next];
      if (options.showToast) {
        showStyleToast(preset.label);
      }
      if (options.broadcast) {
        void emitWidgetStyleChanged(next);
      }
      await resizeWidgetWindow(preset.width, preset.height);
    },
    [showStyleToast],
  );

  useEffect(() => {
    document.documentElement.classList.add("mussy-transparent-window");
    const initialPinned = readWidgetPinnedPreference();
    void setWindowAlwaysOnTop("widget", initialPinned);

    const savedPreset = WIDGET_STYLE_PRESETS[style];
    if (savedPreset) {
      void resizeWidgetWindow(savedPreset.width, savedPreset.height);
    }

    let disposed = false;
    let unlisten: (() => void) | null = null;
    let unlistenPin: (() => void) | null = null;
    let unlistenStyle: (() => void) | null = null;

    void listenEvent<PlaybackSyncPayload>("mussy:playback-sync", (payload) => {
      setState(payload);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
        void emitRequestSync();
      }
    });

    void listenEvent<boolean>("mussy:widget-pin-changed", (nextPinned) => {
      if (typeof nextPinned === "boolean") {
        setPinned(nextPinned);
        writeWidgetPinnedPreference(nextPinned);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlistenPin = fn;
      }
    });

    void listenEvent<string>("mussy:widget-style-changed", (incomingStyle) => {
      if (typeof incomingStyle !== "string") return;
      const normalized = normalizeDesktopWidgetStyle(incomingStyle);
      if (normalized === styleRef.current) return;
      styleRef.current = normalized;
      setStyle(normalized);
      try {
        localStorage.setItem(WIDGET_STYLE_STORAGE_KEY, normalized);
      } catch {
        // ignore storage errors
      }
      const preset = WIDGET_STYLE_PRESETS[normalized];
      showStyleToast(preset.label);
      void resizeWidgetWindow(preset.width, preset.height);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlistenStyle = fn;
      }
    });

    return () => {
      disposed = true;
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      unlisten?.();
      unlistenPin?.();
      unlistenStyle?.();
    };
    // Sync initial always-on-top + window dimensions once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", state.theme ?? "dark");
  }, [state.theme]);

  const isLight = state.theme === "light";
  const isBuffering =
    state.status === "loading" || state.status === "buffering";
  const isPlaying = state.status === "playing";
  const repeatMode = state.repeatMode ?? "off";
  const isRepeatActive = repeatMode !== "off";
  const isShuffleActive = Boolean(state.shuffle);
  const artwork = useResolvedArtwork(state.track?.coverUrl);
  const ambientBackdropUrl = getAmbientCoverUrl(state.track?.coverUrl);

  const progressPct =
    state.durationSec > 0
      ? Math.min(
          100,
          Math.max(0, (state.currentTimeSec / state.durationSec) * 100),
        )
      : 0;

  const togglePin = async () => {
    const next = !pinned;
    setPinned(next);
    writeWidgetPinnedPreference(next);
    await setWindowAlwaysOnTop("widget", next);
  };

  const cycleStyle = async () => {
    const idx = STYLE_ORDER.indexOf(style);
    const next = STYLE_ORDER[(idx + 1) % STYLE_ORDER.length]!;
    await applyWidgetStyle(next, { broadcast: true, showToast: true });
  };

  const handleOpenApp = () => {
    void focusMainWindow();
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!state.durationSec) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    void emitRemoteCommand({
      action: "seek",
      value: ratio * state.durationSec,
    });
  };

  const repeatTitle =
    repeatMode === "one"
      ? "Đang lặp lại 1 bài (bấm để tắt)"
      : repeatMode === "all"
        ? "Đang lặp danh sách (bấm để lặp 1 bài)"
        : "Nghe lại / Lặp lại";

  const iconBtnOverlayClass =
    "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white";

  const pillActionBtnClass = cn(
    "flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition-colors",
    isLight
      ? "text-black/60 hover:bg-black/10 hover:text-black"
      : "text-white/70 hover:bg-white/15 hover:text-white",
  );

  const pillTransportBtnClass = cn(
    "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors",
    isLight
      ? "text-black/65 hover:bg-black/10 hover:text-black"
      : "text-white/75 hover:bg-white/15 hover:text-white",
  );

  const renderActionButtons = (btnClass: string) => (
    <div className="flex shrink-0 items-center gap-0.5">
      <span
        data-tauri-drag-region
        title="Kéo để di chuyển"
        className={cn(btnClass, "cursor-grab active:cursor-grabbing")}
      >
        <Move size={11} className="pointer-events-none" />
      </span>
      <button
        type="button"
        onClick={() => void cycleStyle()}
        aria-label={`Đổi kiểu Widget (${WIDGET_STYLE_PRESETS[style].label})`}
        title={`Đổi kiểu Widget (${WIDGET_STYLE_PRESETS[style].label})`}
        className={btnClass}
      >
        <LayoutGrid size={12} />
      </button>
      <button
        type="button"
        onClick={() => void togglePin()}
        aria-label={pinned ? "Bỏ ghim trên cùng" : "Ghim luôn nổi trên cùng"}
        title={pinned ? "Bỏ ghim trên cùng" : "Ghim luôn nổi trên cùng"}
        className={cn(
          btnClass,
          pinned && "bg-[#ff6b3d]/22 text-[#ff6b3d] hover:text-[#ff6b3d]",
        )}
      >
        {pinned ? <Pin size={12} fill="currentColor" /> : <PinOff size={12} />}
      </button>
      <button
        type="button"
        onClick={() => void toggleWidgetWindow()}
        aria-label="Ẩn Widget"
        title="Ẩn Widget"
        className={btnClass}
      >
        <X size={13} />
      </button>
    </div>
  );

  const brandLogoStyle =
    "pointer-events-none gap-1.5 [--bg-card:rgba(16,17,22,0.72)] [--border-hairline:rgba(255,255,255,0.18)] [--text-primary:#ffffff] [--text-muted:rgba(255,255,255,0.68)] [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:rounded-[5px] [&_span]:text-[12.5px] [&_span]:font-semibold [&_span]:tracking-tight [&_span]:text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]";

  const fullBleedBackdrop = (
    <>
      {artwork.src ? (
        <img
          src={artwork.src}
          alt={state.track?.title ?? "Cover"}
          referrerPolicy="no-referrer"
          onLoad={artwork.onLoad}
          onError={artwork.onError}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#21232e] via-[#15161d] to-[#0f1015]">
          <Music2 size={style === "cinema" ? 36 : 44} className="text-white/20" />
        </div>
      )}
    </>
  );

  const fullBleedTopChrome = (isPoster: boolean) => (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-black/70 via-black/28 to-transparent opacity-80 transition-opacity duration-200 group-hover:opacity-100"
      />

      {/* Centered Mussy logo & name when idle — fades cleanly on hover */}
      <div
        data-tauri-drag-region
        data-testid={isPoster ? "widget-poster-idle-brand" : "widget-idle-brand"}
        title="Kéo để di chuyển"
        className="pointer-events-auto absolute top-2.5 left-1/2 z-20 -translate-x-1/2 cursor-grab rounded-full px-2 py-0.5 opacity-95 transition-opacity duration-200 active:cursor-grabbing group-hover:pointer-events-none group-hover:opacity-0"
      >
        <MussyLogo className={brandLogoStyle} />
      </div>

      {/* Hover top chrome: drag region + frosted action pill */}
      <div className="pointer-events-none relative z-20 flex items-center justify-between px-3 pt-2.5 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <span
          data-tauri-drag-region
          className="flex flex-1 cursor-grab items-center active:cursor-grabbing"
        >
          <MussyLogo className="pointer-events-none gap-1.5 [--bg-card:rgba(16,17,22,0.72)] [--border-hairline:rgba(255,255,255,0.18)] [--text-primary:#ffffff] [--text-muted:rgba(255,255,255,0.68)] [&_svg]:h-[17px] [&_svg]:w-[17px] [&_svg]:rounded-[5px] [&_span]:text-[11.5px] [&_span]:font-semibold [&_span]:tracking-tight [&_span]:text-white/90" />
        </span>
        <div className="rounded-full border border-white/12 bg-black/50 px-1 py-0.5 text-white shadow-sm backdrop-blur-md">
          {renderActionButtons(iconBtnOverlayClass)}
        </div>
      </div>
    </>
  );

  return (
    <div
      data-testid="desktop-widget-root"
      data-widget-style={style}
      className={cn(
        "group relative flex h-screen w-screen select-none flex-col overflow-hidden rounded-[22px] border transition-colors duration-300",
        style === "pill"
          ? isLight
            ? "border-black/12 bg-[#fafafc]/88 text-[#141417] backdrop-blur-2xl"
            : "border-white/15 bg-[#121318]/88 text-white backdrop-blur-2xl"
          : "border-white/15 bg-[#121318] p-0 text-white shadow-2xl",
      )}
    >
      {/* Non-overlapping centered style-switch toast */}
      {styleToast ? (
        <div
          data-testid="widget-style-toast"
          className={cn(
            "pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/18 bg-black/78 px-3 py-1 text-[11px] font-semibold tracking-tight text-white shadow-lg backdrop-blur-md",
            style === "pill"
              ? "top-1/2 -translate-y-1/2"
              : "top-1/2 -translate-y-1/2",
          )}
        >
          {styleToast}
        </div>
      ) : null}

      {/* === STYLE 1 (DEFAULT): FULL-BLEED POSTER ARTWORK (268 × 300) === */}
      {style === "poster" ? (
        <div className="relative h-full w-full overflow-hidden">
          {fullBleedBackdrop}
          {fullBleedTopChrome(true)}

          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/94 via-black/72 to-transparent px-3.5 pt-12 pb-3 text-white">
            <button
              type="button"
              onClick={handleOpenApp}
              title="Nhấn để mở ứng dụng Mussy"
              className="mb-2 block w-full cursor-pointer text-left transition-opacity hover:opacity-90"
            >
              <p className="truncate text-[14px] font-bold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                {state.track?.title ?? "Mussy"}
              </p>
              <p
                className={cn(
                  "mt-0.5 truncate text-[11.5px] font-medium",
                  state.activeLyricLine ? "text-white/85" : "text-white/72",
                )}
              >
                {state.activeLyricLine ||
                  state.track?.artistName ||
                  "Chưa có bài hát"}
              </p>
            </button>

            {/* Seekable orange progress bar with hover dot */}
            <div
              className="group/seek relative mb-2.5 flex h-2.5 w-full cursor-pointer items-center"
              onClick={handleSeekClick}
            >
              <div className="h-[3.5px] w-full overflow-visible rounded-full bg-white/22 transition-[height] duration-150 group-hover/seek:h-[5px]">
                <div
                  className="relative h-full rounded-full bg-[#ff6b3d] transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                >
                  <span className="absolute top-1/2 right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow ring-2 ring-[#ff6b3d] transition-opacity duration-150 group-hover/seek:opacity-100" />
                </div>
              </div>
            </div>

            {/* Ultra-minimal controls when idle, subtle Like & Repeat on hover */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "toggle_like" })}
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full opacity-0 transition-all duration-200 group-hover:opacity-100",
                  state.isLiked
                    ? "text-[#ff6b3d] hover:bg-white/12"
                    : "text-white/65 hover:bg-white/12 hover:text-white",
                )}
                title={state.isLiked ? "Bỏ thích" : "Thích bài hát"}
              >
                <Heart
                  size={13}
                  fill={state.isLiked ? "currentColor" : "none"}
                />
              </button>

              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                title="Bài trước"
              >
                <SkipBack size={14} />
              </button>

              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_play" })
                }
                className={cn(
                  "flex h-8 w-8 cursor-pointer items-center justify-center bg-white text-[#111114] shadow-md transition-[border-radius,transform] duration-[240ms] hover:scale-105 active:scale-95",
                  isPlaying && !isBuffering ? "rounded-[10px]" : "rounded-full",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isBuffering ? (
                  <MussyWaveLoader size="xs" />
                ) : isPlaying ? (
                  <Pause size={14} fill="currentColor" />
                ) : (
                  <Play
                    size={14}
                    fill="currentColor"
                    className="translate-x-[0.5px]"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                title="Bài tiếp"
              >
                <SkipForward size={14} />
              </button>

              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "cycle_repeat" })
                }
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full opacity-0 transition-all duration-200 group-hover:opacity-100",
                  isRepeatActive
                    ? "text-[#ff6b3d] hover:bg-white/12"
                    : "text-white/65 hover:bg-white/12 hover:text-white",
                )}
                title={repeatTitle}
              >
                {repeatMode === "one" ? (
                  <Repeat1 size={13} />
                ) : (
                  <Repeat size={13} />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : style === "cinema" ? (
        /* === STYLE 2: LANDSCAPE FULL-BLEED CINEMA (372 × 188) === */
        <div className="relative h-full w-full overflow-hidden">
          {fullBleedBackdrop}

          {/* Subtle left + bottom cinema vignette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.12) 34%, rgba(0,0,0,0.72) 72%, rgba(0,0,0,0.92) 100%)",
            }}
          />

          {fullBleedTopChrome(false)}

          <div className="absolute inset-x-0 bottom-0 z-20 px-4 pt-6 pb-3 text-white">
            <div className="mb-2 flex items-end justify-between gap-3">
              <button
                type="button"
                onClick={handleOpenApp}
                title="Nhấn để mở ứng dụng Mussy"
                className="min-w-0 flex-1 cursor-pointer text-left transition-opacity hover:opacity-90"
              >
                <p className="truncate text-[14.5px] font-bold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                  {state.track?.title ?? "Mussy"}
                </p>
                <p
                  className={cn(
                    "mt-0.5 truncate text-[11.5px] font-medium",
                    state.activeLyricLine
                      ? "text-[#ffb094]"
                      : "text-white/75",
                  )}
                >
                  {state.activeLyricLine ||
                    state.track?.artistName ||
                    "Chưa có bài hát"}
                </p>
              </button>
              <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-white/65">
                {formatDuration(state.currentTimeSec)} /{" "}
                {formatDuration(state.durationSec)}
              </span>
            </div>

            {/* Slim seek bar */}
            <div
              className="group/seek relative mb-2.5 flex h-2.5 w-full cursor-pointer items-center"
              onClick={handleSeekClick}
            >
              <div className="h-[3.5px] w-full overflow-visible rounded-full bg-white/22 transition-[height] duration-150 group-hover/seek:h-[5px]">
                <div
                  className="relative h-full rounded-full bg-[#ff6b3d] transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                >
                  <span className="absolute top-1/2 right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow ring-2 ring-[#ff6b3d] transition-opacity duration-150 group-hover/seek:opacity-100" />
                </div>
              </div>
            </div>

            {/* Sleek Shuffle / Prev / Play-Pause / Next / Repeat */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_shuffle" })
                }
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                  isShuffleActive
                    ? "bg-[#ff6b3d]/20 text-[#ff6b3d]"
                    : "text-white/65 hover:bg-white/12 hover:text-white",
                )}
                title={
                  isShuffleActive ? "Tắt phát ngẫu nhiên" : "Phát ngẫu nhiên"
                }
              >
                <Shuffle size={13} />
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void emitRemoteCommand({ action: "prev" })}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                  title="Bài trước"
                >
                  <SkipBack size={14} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void emitRemoteCommand({ action: "toggle_play" })
                  }
                  className={cn(
                    "flex h-8 w-8 cursor-pointer items-center justify-center bg-white text-[#111114] shadow-md transition-[border-radius,transform] duration-[240ms] hover:scale-105 active:scale-95",
                    isPlaying && !isBuffering ? "rounded-[10px]" : "rounded-full",
                  )}
                  title={isPlaying ? "Tạm dừng" : "Phát"}
                >
                  {isBuffering ? (
                    <MussyWaveLoader size="xs" />
                  ) : isPlaying ? (
                    <Pause size={14} fill="currentColor" />
                  ) : (
                    <Play
                      size={14}
                      fill="currentColor"
                      className="translate-x-[0.5px]"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void emitRemoteCommand({ action: "next" })}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                  title="Bài tiếp"
                >
                  <SkipForward size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "cycle_repeat" })
                }
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                  isRepeatActive
                    ? "bg-[#ff6b3d]/20 text-[#ff6b3d]"
                    : "text-white/65 hover:bg-white/12 hover:text-white",
                )}
                title={repeatTitle}
              >
                {repeatMode === "one" ? (
                  <Repeat1 size={13} />
                ) : (
                  <Repeat size={13} />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : style === "lyrics" ? (
        /* === STYLE 3: FULL-BLEED VERTICAL LYRICS POSTER (300 × 360) === */
        <div className="relative h-full w-full overflow-hidden">
          {fullBleedBackdrop}
          {fullBleedTopChrome(false)}

          {/* Dreamy deep scrim stage for 2-line live lyrics */}
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/96 via-black/82 to-transparent px-4 pt-20 pb-3.5 text-white">
            {/* 2-line live lyric focus stage */}
            <div className="mb-3 min-h-[54px] space-y-1">
              {state.activeLyricLine ? (
                <>
                  <p className="line-clamp-2 text-[15px] font-bold leading-snug tracking-tight text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
                    {state.activeLyricLine}
                  </p>
                  {state.nextLyricLine ? (
                    <p className="truncate text-[12px] font-medium text-white/52">
                      {state.nextLyricLine}
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="truncate text-[14.5px] font-bold leading-snug text-white">
                    {state.track?.title ?? "Mussy"}
                  </p>
                  <p className="truncate text-[12px] font-medium text-white/65">
                    {state.track?.artistName ?? "Chưa có bài hát"}
                  </p>
                </>
              )}
            </div>

            {/* Compact track title subtitle when lyrics are active */}
            {state.activeLyricLine ? (
              <button
                type="button"
                onClick={handleOpenApp}
                title="Nhấn để mở ứng dụng Mussy"
                className="mb-2 flex w-full cursor-pointer items-center justify-between gap-2 text-left transition-opacity hover:opacity-90"
              >
                <span className="truncate text-[11.5px] font-semibold text-white/78">
                  {state.track?.title ?? "Mussy"}
                  {state.track?.artistName ? (
                    <span className="font-normal text-white/55">
                      {" "}
                      · {state.track.artistName}
                    </span>
                  ) : null}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenApp}
                title="Nhấn để mở ứng dụng Mussy"
                className="mb-2 block text-left text-[11px] font-medium text-white/45 transition-colors hover:text-white/75"
              >
                Mở Mussy
              </button>
            )}

            {/* Orange seek bar */}
            <div
              className="group/seek relative mb-2.5 flex h-2.5 w-full cursor-pointer items-center"
              onClick={handleSeekClick}
            >
              <div className="h-[3.5px] w-full overflow-visible rounded-full bg-white/22 transition-[height] duration-150 group-hover/seek:h-[5px]">
                <div
                  className="relative h-full rounded-full bg-[#ff6b3d] transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                >
                  <span className="absolute top-1/2 right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow ring-2 ring-[#ff6b3d] transition-opacity duration-150 group-hover/seek:opacity-100" />
                </div>
              </div>
            </div>

            {/* Clean Prev / Play-Pause / Next */}
            <div className="flex items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                title="Bài trước"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_play" })
                }
                className={cn(
                  "flex h-8 w-8 cursor-pointer items-center justify-center bg-white text-[#111114] shadow-md transition-[border-radius,transform] duration-[240ms] hover:scale-105 active:scale-95",
                  isPlaying && !isBuffering ? "rounded-[10px]" : "rounded-full",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isBuffering ? (
                  <MussyWaveLoader size="xs" />
                ) : isPlaying ? (
                  <Pause size={14} fill="currentColor" />
                ) : (
                  <Play
                    size={14}
                    fill="currentColor"
                    className="translate-x-[0.5px]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                title="Bài tiếp"
              >
                <SkipForward size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* === STYLE 4: FLOATING NOW PLAYING PILL (364 × 84) === */
        <div className="relative flex h-full w-full items-center overflow-hidden px-3">
          {/* Subtle full-bleed ambient artwork glow */}
          {ambientBackdropUrl ? (
            <img
              src={ambientBackdropUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover transition-opacity duration-500"
              style={{
                opacity: isLight ? 0.32 : 0.38,
                filter: isLight
                  ? "blur(28px) saturate(1.8) brightness(1.1)"
                  : "blur(28px) saturate(1.9) brightness(0.82)",
              }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: isLight
                ? "linear-gradient(120deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.78) 100%)"
                : "linear-gradient(120deg, rgba(16,17,22,0.52) 0%, rgba(12,13,18,0.78) 100%)",
            }}
          />

          {/* Hover-reveal compact top-right glass action pill (zero overlap with transport controls below) */}
          <div
            className={cn(
              "pointer-events-none absolute top-1 right-2 z-30 rounded-full border px-1 py-0.5 opacity-0 shadow-sm backdrop-blur-md transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100",
              isLight
                ? "border-black/10 bg-white/88"
                : "border-white/15 bg-black/70",
            )}
          >
            {renderActionButtons(pillActionBtnClass)}
          </div>

          <div className="relative z-10 flex w-full items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenApp}
              title="Mở ứng dụng Mussy"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            >
              <div
                className={cn(
                  "h-12 w-12 shrink-0 overflow-hidden rounded-[12px] border shadow-sm",
                  isLight
                    ? "border-black/10 bg-black/5"
                    : "border-white/15 bg-white/8",
                )}
              >
                {artwork.src ? (
                  <img
                    src={artwork.src}
                    alt={state.track?.title ?? "Cover"}
                    referrerPolicy="no-referrer"
                    onLoad={artwork.onLoad}
                    onError={artwork.onError}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center opacity-40">
                    <Music2 size={18} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold leading-tight">
                  {state.track?.title ?? "Mussy"}
                </p>
                <p
                  className={cn(
                    "mt-0.5 truncate text-[11.5px]",
                    state.activeLyricLine
                      ? isLight
                        ? "font-medium text-[#d94d21]"
                        : "font-medium text-[#ff8b66]"
                      : isLight
                        ? "text-black/60"
                        : "text-white/70",
                  )}
                >
                  {state.activeLyricLine ||
                    state.track?.artistName ||
                    "Chưa có bài hát"}
                </p>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1 transition-transform duration-200 group-hover:translate-y-[15px]">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                className={pillTransportBtnClass}
                title="Bài trước"
              >
                <SkipBack size={13} />
              </button>
              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_play" })
                }
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center shadow transition-[border-radius,transform] duration-[240ms] hover:scale-105 active:scale-95",
                  isPlaying && !isBuffering ? "rounded-[9px]" : "rounded-full",
                  isLight
                    ? "bg-[#141417] text-white"
                    : "bg-white text-[#111114]",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isBuffering ? (
                  <MussyWaveLoader size="xs" />
                ) : isPlaying ? (
                  <Pause size={12.5} fill="currentColor" />
                ) : (
                  <Play
                    size={12.5}
                    fill="currentColor"
                    className="translate-x-[0.5px]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                className={pillTransportBtnClass}
                title="Bài tiếp"
              >
                <SkipForward size={13} />
              </button>
            </div>
          </div>

          {/* Razor-thin bottom edge seek bar */}
          <div
            className="absolute inset-x-0 bottom-0 z-20 h-[3.5px] cursor-pointer bg-white/14"
            onClick={handleSeekClick}
          >
            <div
              className="h-full bg-[#ff6b3d] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
