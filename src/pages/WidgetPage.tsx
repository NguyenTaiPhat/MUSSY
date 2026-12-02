import { useEffect, useState } from "react";
import {
  Heart,
  LayoutGrid,
  Move,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import {
  emitRemoteCommand,
  emitRequestSync,
  focusMainWindow,
  listenEvent,
  resizeWidgetWindow,
  setWindowAlwaysOnTop,
  toggleWidgetWindow,
  type PlaybackSyncPayload,
} from "@/lib/desktop/tauri-bridge";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";

type WidgetStyle = "card" | "compact" | "vinyl";

const WIDGET_STYLE_KEY = "mussy:widget-style:v1";

const STYLE_PRESETS: Record<
  WidgetStyle,
  { width: number; height: number; label: string }
> = {
  card: { width: 348, height: 204, label: "Thẻ đầy đủ" },
  compact: { width: 368, height: 86, label: "Thanh gọn" },
  vinyl: { width: 264, height: 310, label: "Đĩa xoay" },
};

const STYLE_ORDER: WidgetStyle[] = ["card", "compact", "vinyl"];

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
      theme: savedTheme,
    };
  });

  // Default NOT pinned — user clicks Pin to pin on top
  const [pinned, setPinned] = useState(false);

  const [style, setStyle] = useState<WidgetStyle>(() => {
    try {
      const saved = localStorage.getItem(WIDGET_STYLE_KEY) as WidgetStyle | null;
      if (saved && saved in STYLE_PRESETS) return saved;
    } catch {
      // ignore
    }
    return "card";
  });

  useEffect(() => {
    document.documentElement.classList.add("mussy-transparent-window");
    let unlisten: (() => void) | null = null;
    void listenEvent<PlaybackSyncPayload>("mussy:playback-sync", (payload) => {
      setState(payload);
    }).then((fn) => {
      unlisten = fn;
      void emitRequestSync();
    });
    return () => {
      unlisten?.();
    };
  }, []);

  const isLight = state.theme === "light";
  const isPlaying =
    state.status === "playing" ||
    state.status === "loading" ||
    state.status === "buffering";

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
    await setWindowAlwaysOnTop("widget", next);
  };

  const cycleStyle = async () => {
    const idx = STYLE_ORDER.indexOf(style);
    const next = STYLE_ORDER[(idx + 1) % STYLE_ORDER.length]!;
    setStyle(next);
    try {
      localStorage.setItem(WIDGET_STYLE_KEY, next);
    } catch {
      // ignore
    }
    const preset = STYLE_PRESETS[next];
    await resizeWidgetWindow(preset.width, preset.height);
  };

  const handleOpenApp = () => {
    void focusMainWindow();
  };

  const iconBtnClass = cn(
    "flex h-6 w-6 cursor-pointer items-center justify-center rounded-md transition-colors",
    isLight
      ? "text-black/50 hover:bg-black/8 hover:text-black"
      : "text-white/60 hover:bg-white/12 hover:text-white",
  );

  const actionControls = (
    <div className="flex shrink-0 items-center gap-0.5">
      <span
        data-tauri-drag-region
        title="Kéo để di chuyển"
        className={cn(iconBtnClass, "cursor-grab active:cursor-grabbing")}
      >
        <Move size={11} className="pointer-events-none" />
      </span>
      <button
        type="button"
        onClick={() => void cycleStyle()}
        title={`Đổi kiểu Widget (${STYLE_PRESETS[style].label})`}
        className={iconBtnClass}
      >
        <LayoutGrid size={12} />
      </button>
      <button
        type="button"
        onClick={() => void togglePin()}
        title={pinned ? "Bỏ ghim trên cùng" : "Ghim luôn nổi trên cùng"}
        className={cn(
          iconBtnClass,
          pinned && "bg-[#ff6b3d]/18 text-[#ff6b3d] hover:text-[#ff6b3d]",
        )}
      >
        {pinned ? <Pin size={12} fill="currentColor" /> : <PinOff size={12} />}
      </button>
      <button
        type="button"
        onClick={() => void toggleWidgetWindow()}
        title="Ẩn Widget"
        className={iconBtnClass}
      >
        <X size={13} />
      </button>
    </div>
  );

  return (
    <div
      className={cn(
        "relative flex h-screen w-screen select-none flex-col justify-between overflow-hidden rounded-[20px] border backdrop-blur-2xl transition-colors duration-300",
        style === "compact" ? "px-3 py-2.5" : "p-3.5",
        isLight
          ? "border-black/12 bg-[#fafafc]/86 text-[#141417]"
          : "border-white/15 bg-[#121318]/88 text-white",
      )}
    >
      {/* Dynamic Ambient Cover Backdrop */}
      {state.track?.coverUrl ? (
        <img
          src={state.track.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover transition-opacity duration-500"
          style={{
            opacity: isLight ? 0.34 : 0.32,
            filter: isLight
              ? "blur(36px) saturate(1.75) brightness(1.12)"
              : "blur(36px) saturate(1.8) brightness(0.85)",
          }}
        />
      ) : null}

      {/* Soft Gradient Overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLight
            ? "linear-gradient(155deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.7) 100%)"
            : "linear-gradient(155deg, rgba(16,17,22,0.36) 0%, rgba(12,13,17,0.68) 100%)",
        }}
      />

      {/* === STYLE 1: COMPACT HORIZONTAL BAR === */}
      {style === "compact" ? (
        <div className="relative z-10 flex h-full flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenApp}
              title="Mở ứng dụng Mussy"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            >
              <div
                className={cn(
                  "h-10 w-10 shrink-0 overflow-hidden rounded-[10px] border",
                  isLight
                    ? "border-black/10 bg-black/5"
                    : "border-white/15 bg-white/5",
                )}
              >
                {state.track?.coverUrl ? (
                  <img
                    src={state.track.coverUrl}
                    alt={state.track.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center opacity-40">
                    <Music2 size={16} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold leading-tight">
                  {state.track?.title ?? "Mussy"}
                </p>
                <p
                  className={cn(
                    "truncate text-[11px]",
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

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                className={iconBtnClass}
                title="Bài trước"
              >
                <SkipBack size={13} />
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "toggle_play" })}
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full shadow transition-transform hover:scale-105 active:scale-95",
                  isLight
                    ? "bg-[#141417] text-white"
                    : "bg-white text-[#111114]",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause size={12} fill="currentColor" />
                ) : (
                  <Play
                    size={12}
                    fill="currentColor"
                    className="translate-x-[0.5px]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                className={iconBtnClass}
                title="Bài tiếp"
              >
                <SkipForward size={13} />
              </button>
            </div>

            {actionControls}
          </div>

          {/* Slim bottom progress bar */}
          <div
            className={cn(
              "h-1 w-full cursor-pointer overflow-hidden rounded-full",
              isLight ? "bg-black/12" : "bg-white/16",
            )}
            onClick={(e) => {
              if (!state.durationSec) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(
                1,
                Math.max(0, (e.clientX - rect.left) / rect.width),
              );
              void emitRemoteCommand({
                action: "seek",
                value: ratio * state.durationSec,
              });
            }}
          >
            <div
              className="h-full rounded-full bg-[#ff6b3d] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : style === "vinyl" ? (
        /* === STYLE 2: VINYL / ROTATING DISC === */
        <div className="relative z-10 flex h-full flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span
              data-tauri-drag-region
              className={cn(
                "flex-1 cursor-grab text-[11px] font-semibold tracking-tight active:cursor-grabbing",
                isLight ? "text-black/50" : "text-white/55",
              )}
            >
              Mussy
            </span>
            {actionControls}
          </div>

          {/* Rotating Vinyl Disc — click to return to main app */}
          <button
            type="button"
            onClick={handleOpenApp}
            title="Nhấn để mở ứng dụng Mussy"
            className="mx-auto flex flex-col items-center gap-2 cursor-pointer transition-transform hover:scale-[1.02]"
          >
            <div
              className={cn(
                "relative h-28 w-28 overflow-hidden rounded-full border-4 shadow-lg",
                isLight ? "border-black/12 bg-black/5" : "border-white/18 bg-white/5",
              )}
              style={{
                animation: "spin 18s linear infinite",
                animationPlayState: isPlaying ? "running" : "paused",
              }}
            >
              {state.track?.coverUrl ? (
                <img
                  src={state.track.coverUrl}
                  alt={state.track.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center opacity-40">
                  <Music2 size={28} />
                </div>
              )}
              <span
                className={cn(
                  "absolute top-1/2 left-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2",
                  isLight
                    ? "border-white/80 bg-[#f4f4f6]"
                    : "border-white/25 bg-[#141418]",
                )}
              />
            </div>

            <div className="w-full max-w-[225px] text-center">
              <p className="truncate text-[13px] font-semibold leading-tight">
                {state.track?.title ?? "Mussy"}
              </p>
              <p
                className={cn(
                  "truncate text-[11px]",
                  isLight ? "text-black/60" : "text-white/70",
                )}
              >
                {state.track?.artistName ?? "Chưa có bài hát"}
              </p>
            </div>
          </button>

          {/* Controls */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_like" })}
              className={iconBtnClass}
              title="Thích"
            >
              <Heart
                size={14}
                className={state.isLiked ? "fill-[#ff6b3d] text-[#ff6b3d]" : ""}
              />
            </button>
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "prev" })}
              className={iconBtnClass}
              title="Bài trước"
            >
              <SkipBack size={15} />
            </button>
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_play" })}
              className={cn(
                "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-md transition-transform hover:scale-105 active:scale-95",
                isLight
                  ? "bg-[#141417] text-white"
                  : "bg-white text-[#111114]",
              )}
              title={isPlaying ? "Tạm dừng" : "Phát"}
            >
              {isPlaying ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play
                  size={15}
                  fill="currentColor"
                  className="translate-x-[1px]"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "next" })}
              className={iconBtnClass}
              title="Bài tiếp"
            >
              <SkipForward size={15} />
            </button>
          </div>

          {/* Dedicated Synced Lyric Strip at bottom */}
          {state.activeLyricLine ? (
            <div
              className={cn(
                "rounded-[10px] px-2.5 py-1.5 text-center",
                isLight ? "bg-black/[0.04]" : "bg-white/[0.06]",
              )}
            >
              <p
                className={cn(
                  "truncate text-[11px] font-semibold",
                  isLight ? "text-[#d94d21]" : "text-[#ff8b66]",
                )}
              >
                {state.activeLyricLine}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        /* === STYLE 3 (DEFAULT): FULL CARD WITH LYRICS BELOW === */
        <div className="relative z-10 flex h-full flex-col justify-between gap-2">
          {/* Top Row: Clickable Track Info -> opens Main App + Action Controls */}
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={handleOpenApp}
              title="Nhấn để mở lại ứng dụng Mussy"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left transition-opacity hover:opacity-85"
            >
              <div
                className={cn(
                  "relative h-[50px] w-[50px] shrink-0 overflow-hidden rounded-[12px] border shadow-sm",
                  isLight
                    ? "border-black/10 bg-black/5"
                    : "border-white/15 bg-white/5",
                )}
              >
                {state.track?.coverUrl ? (
                  <img
                    src={state.track.coverUrl}
                    alt={state.track.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className={cn(
                      "flex h-full w-full items-center justify-center",
                      isLight ? "text-black/35" : "text-white/40",
                    )}
                  >
                    <Music2 size={20} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {isPlaying ? (
                    <span className="inline-flex h-3 items-end gap-[2px]">
                      <span className="mussy-eq-bar h-2 w-[2.5px] rounded-full bg-[#ff6b3d]" />
                      <span
                        className="mussy-eq-bar h-3 w-[2.5px] rounded-full bg-[#ff6b3d]"
                        style={{ animationDelay: "160ms" }}
                      />
                      <span
                        className="mussy-eq-bar h-1.5 w-[2.5px] rounded-full bg-[#ff6b3d]"
                        style={{ animationDelay: "320ms" }}
                      />
                    </span>
                  ) : null}
                  <p className="truncate text-[13.5px] font-semibold leading-tight">
                    {state.track?.title ?? "Mussy"}
                  </p>
                </div>
                <p
                  className={cn(
                    "mt-0.5 truncate text-[11.5px]",
                    isLight ? "text-black/60" : "text-white/70",
                  )}
                >
                  {state.track?.artistName ?? "Chưa có bài hát đang phát"}
                </p>
              </div>
            </button>

            {actionControls}
          </div>

          {/* Interactive Progress Bar */}
          <div className="space-y-1">
            <div
              className={cn(
                "group relative h-1.5 w-full cursor-pointer rounded-full",
                isLight ? "bg-black/12" : "bg-white/16",
              )}
              onClick={(e) => {
                if (!state.durationSec) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(
                  1,
                  Math.max(0, (e.clientX - rect.left) / rect.width),
                );
                void emitRemoteCommand({
                  action: "seek",
                  value: ratio * state.durationSec,
                });
              }}
            >
              <div
                className="relative h-full rounded-full bg-[#ff6b3d] transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              >
                <span className="absolute top-1/2 right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff6b3d] opacity-0 shadow transition-opacity group-hover:opacity-100" />
              </div>
            </div>
            <div
              className={cn(
                "flex justify-between font-mono text-[10px]",
                isLight ? "text-black/45" : "text-white/50",
              )}
            >
              <span>{formatDuration(state.currentTimeSec)}</span>
              <span>{formatDuration(state.durationSec)}</span>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_like" })}
              className={cn(
                "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                isLight
                  ? "text-black/55 hover:bg-black/8 hover:text-black"
                  : "text-white/70 hover:bg-white/12 hover:text-white",
              )}
              title="Thích"
            >
              <Heart
                size={14}
                className={state.isLiked ? "fill-[#ff6b3d] text-[#ff6b3d]" : ""}
              />
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                  isLight
                    ? "text-black/75 hover:bg-black/8 hover:text-black"
                    : "text-white/80 hover:bg-white/12 hover:text-white",
                )}
                title="Bài trước"
              >
                <SkipBack size={15} />
              </button>
              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_play" })
                }
                className={cn(
                  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-md transition-transform hover:scale-105 active:scale-95",
                  isLight
                    ? "bg-[#141417] text-white"
                    : "bg-white text-[#111114]",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play
                    size={15}
                    fill="currentColor"
                    className="translate-x-[1px]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                className={cn(
                  "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors",
                  isLight
                    ? "text-black/75 hover:bg-black/8 hover:text-black"
                    : "text-white/80 hover:bg-white/12 hover:text-white",
                )}
                title="Bài tiếp"
              >
                <SkipForward size={15} />
              </button>
            </div>

            <div className="w-7" />
          </div>

          {/* Dedicated Synced Lyrics Strip right below controls */}
          {state.activeLyricLine ? (
            <div
              className={cn(
                "rounded-[10px] border px-2.5 py-1.5 text-center",
                isLight
                  ? "border-black/6 bg-black/[0.04]"
                  : "border-white/8 bg-white/[0.06]",
              )}
            >
              <p
                className={cn(
                  "truncate text-[11.5px] font-semibold leading-snug",
                  isLight ? "text-[#d94d21]" : "text-[#ff8b66]",
                )}
              >
                {state.activeLyricLine}
              </p>
              {state.nextLyricLine ? (
                <p
                  className={cn(
                    "truncate text-[10px] leading-tight",
                    isLight ? "text-black/45" : "text-white/50",
                  )}
                >
                  {state.nextLyricLine}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
