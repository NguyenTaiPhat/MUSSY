import { useEffect, useState } from "react";
import {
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
import {
  getAmbientCoverUrl,
  useResolvedArtwork,
} from "@/lib/utils/artwork";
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
  vinyl: { width: 280, height: 320, label: "Đĩa xoay" },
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
      repeatMode: "off",
      shuffle: false,
      theme: savedTheme,
    };
  });

  // Default NOT pinned — user clicks Pin to pin on top
  const [pinned, setPinned] = useState(false);

  const [style, setStyle] = useState<WidgetStyle>(() => {
    try {
      const saved = localStorage.getItem(
        WIDGET_STYLE_KEY,
      ) as WidgetStyle | null;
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

  const repeatTitle =
    repeatMode === "one"
      ? "Đang lặp lại 1 bài (bấm để tắt)"
      : repeatMode === "all"
        ? "Đang lặp danh sách (bấm để lặp 1 bài)"
        : "Nghe lại / Lặp lại";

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
        style === "compact" ? "px-3 py-2.5" : "p-[clamp(12px,4vmin,22px)]",
        isLight
          ? "border-black/12 bg-[#fafafc]/86 text-[#141417]"
          : "border-white/15 bg-[#121318]/88 text-white",
      )}
    >
      {/* Dynamic Ambient Cover Backdrop */}
      {ambientBackdropUrl ? (
        <img
          src={ambientBackdropUrl}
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
                style={{
                  width: "clamp(36px, 46vh, 58px)",
                  height: "clamp(36px, 46vh, 58px)",
                }}
                className={cn(
                  "shrink-0 overflow-hidden rounded-[10px] border",
                  isLight
                    ? "border-black/10 bg-black/5"
                    : "border-white/15 bg-white/5",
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
                    <Music2 size={16} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p
                  style={{ fontSize: "clamp(12px, 14vh, 16px)" }}
                  className="truncate font-semibold leading-tight"
                >
                  {state.track?.title ?? "Mussy"}
                </p>
                <p
                  style={{ fontSize: "clamp(10.5px, 12vh, 13.5px)" }}
                  className={cn(
                    "truncate",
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
                style={{
                  width: "clamp(28px, 34vh, 40px)",
                  height: "clamp(28px, 34vh, 40px)",
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-full shadow transition-transform hover:scale-105 active:scale-95",
                  isLight
                    ? "bg-[#141417] text-white"
                    : "bg-white text-[#111114]",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause size={13} fill="currentColor" />
                ) : (
                  <Play
                    size={13}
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
        /* === STYLE 2: VINYL / ROTATING DISC (HEIGHT-SAFE FLUID SCALING) === */
        <div className="relative z-10 flex h-full min-h-0 flex-col justify-between gap-[clamp(4px,1.8vh,16px)]">
          <div className="flex shrink-0 items-center justify-between">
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

          {/* Rotating Vinyl Disc — fluidly scales to BOTH height and width so buttons never clip */}
          <button
            type="button"
            onClick={handleOpenApp}
            title="Nhấn để mở ứng dụng Mussy"
            className="mx-auto flex min-h-0 w-full flex-1 cursor-pointer flex-col items-center justify-center gap-[clamp(4px,1.8vh,14px)] transition-transform hover:scale-[1.02]"
          >
            <div
              className={cn(
                "relative shrink-0 overflow-hidden rounded-full border-4 shadow-lg",
                isLight
                  ? "border-black/12 bg-black/5"
                  : "border-white/18 bg-white/5",
              )}
              style={{
                width: "clamp(54px, min(36vh, 44vw), 220px)",
                height: "clamp(54px, min(36vh, 44vw), 220px)",
                animation: "spin 18s linear infinite",
                animationPlayState: isPlaying ? "running" : "paused",
              }}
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
                  <Music2 className="h-[30%] w-[30%]" />
                </div>
              )}
              <span
                className={cn(
                  "absolute top-1/2 left-1/2 h-[18%] w-[18%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2",
                  isLight
                    ? "border-white/80 bg-[#f4f4f6]"
                    : "border-white/25 bg-[#141418]",
                )}
              />
            </div>

            <div className="w-full max-w-[92%] shrink-0 text-center">
              <p
                style={{ fontSize: "clamp(11.5px, min(4.2vh, 4.4vw), 20px)" }}
                className="truncate font-semibold leading-tight"
              >
                {state.track?.title ?? "Mussy"}
              </p>
              <p
                style={{ fontSize: "clamp(10px, min(3.2vh, 3.4vw), 14.5px)" }}
                className={cn(
                  "mt-0.5 truncate",
                  isLight ? "text-black/60" : "text-white/70",
                )}
              >
                {state.track?.artistName ?? "Chưa có bài hát"}
              </p>
            </div>
          </button>

          {/* Fluid Playback Controls (Repeat / Prev / Play / Next) */}
          <div className="flex shrink-0 items-center justify-center gap-[clamp(8px,3.5vw,24px)]">
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "cycle_repeat" })}
              style={{
                width: "clamp(24px, min(11vh, 10vw), 40px)",
                height: "clamp(24px, min(11vh, 10vw), 40px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isRepeatActive
                  ? "bg-[#ff6b3d]/18 text-[#ff6b3d]"
                  : isLight
                    ? "text-black/60 hover:bg-black/8 hover:text-black"
                    : "text-white/70 hover:bg-white/12 hover:text-white",
              )}
              title={repeatTitle}
            >
              {repeatMode === "one" ? (
                <Repeat1 className="h-[52%] w-[52%]" />
              ) : (
                <Repeat className="h-[52%] w-[52%]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "prev" })}
              style={{
                width: "clamp(24px, min(11vh, 10vw), 40px)",
                height: "clamp(24px, min(11vh, 10vw), 40px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isLight
                  ? "text-black/75 hover:bg-black/8 hover:text-black"
                  : "text-white/80 hover:bg-white/12 hover:text-white",
              )}
              title="Bài trước"
            >
              <SkipBack className="h-[54%] w-[54%]" />
            </button>

            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_play" })}
              style={{
                width: "clamp(30px, min(14vh, 13vw), 52px)",
                height: "clamp(30px, min(14vh, 13vw), 52px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full shadow-md transition-transform hover:scale-105 active:scale-95",
                isLight
                  ? "bg-[#141417] text-white"
                  : "bg-white text-[#111114]",
              )}
              title={isPlaying ? "Tạm dừng" : "Phát"}
            >
              {isPlaying ? (
                <Pause className="h-[44%] w-[44%]" fill="currentColor" />
              ) : (
                <Play
                  className="h-[44%] w-[44%] translate-x-[1px]"
                  fill="currentColor"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "next" })}
              style={{
                width: "clamp(24px, min(11vh, 10vw), 40px)",
                height: "clamp(24px, min(11vh, 10vw), 40px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isLight
                  ? "text-black/75 hover:bg-black/8 hover:text-black"
                  : "text-white/80 hover:bg-white/12 hover:text-white",
              )}
              title="Bài tiếp"
            >
              <SkipForward className="h-[54%] w-[54%]" />
            </button>

            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_shuffle" })}
              style={{
                width: "clamp(24px, min(11vh, 10vw), 40px)",
                height: "clamp(24px, min(11vh, 10vw), 40px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isShuffleActive
                  ? "bg-[#ff6b3d]/18 text-[#ff6b3d]"
                  : isLight
                    ? "text-black/60 hover:bg-black/8 hover:text-black"
                    : "text-white/70 hover:bg-white/12 hover:text-white",
              )}
              title={isShuffleActive ? "Tắt phát ngẫu nhiên" : "Phát ngẫu nhiên"}
            >
              <Shuffle className="h-[50%] w-[50%]" />
            </button>
          </div>

          {/* Dedicated Synced Lyric Strip at bottom */}
          {state.activeLyricLine ? (
            <div
              className={cn(
                "shrink-0 rounded-[10px] px-3 py-[clamp(4px,1.5vh,9px)] text-center",
                isLight ? "bg-black/[0.04]" : "bg-white/[0.06]",
              )}
            >
              <p
                style={{ fontSize: "clamp(10.5px, min(3.2vh, 3.4vw), 15px)" }}
                className={cn(
                  "truncate font-semibold",
                  isLight ? "text-[#d94d21]" : "text-[#ff8b66]",
                )}
              >
                {state.activeLyricLine}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        /* === STYLE 3 (DEFAULT): FULL CARD WITH FLUID SCALING & LYRICS BELOW === */
        <div className="relative z-10 flex h-full flex-col justify-between gap-[clamp(8px,2.5vmin,16px)]">
          {/* Top Row: Clickable Track Info -> opens Main App + Action Controls */}
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={handleOpenApp}
              title="Nhấn để mở lại ứng dụng Mussy"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-[clamp(10px,3vmin,16px)] text-left transition-opacity hover:opacity-85"
            >
              <div
                style={{
                  width: "clamp(48px, 22vmin, 92px)",
                  height: "clamp(48px, 22vmin, 92px)",
                }}
                className={cn(
                  "relative shrink-0 overflow-hidden rounded-[12px] border shadow-sm",
                  isLight
                    ? "border-black/10 bg-black/5"
                    : "border-white/15 bg-white/5",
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
                  <div
                    className={cn(
                      "flex h-full w-full items-center justify-center",
                      isLight ? "text-black/35" : "text-white/40",
                    )}
                  >
                    <Music2 className="h-[40%] w-[40%]" />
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
                  <p
                    style={{ fontSize: "clamp(13px, 5vmin, 19px)" }}
                    className="truncate font-semibold leading-tight"
                  >
                    {state.track?.title ?? "Mussy"}
                  </p>
                </div>
                <p
                  style={{ fontSize: "clamp(11px, 3.8vmin, 15px)" }}
                  className={cn(
                    "mt-0.5 truncate",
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
                "group relative h-[clamp(5px,1.8vmin,8px)] w-full cursor-pointer rounded-full",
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
                <span className="absolute top-1/2 right-0 h-3 w-3 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff6b3d] opacity-0 shadow transition-opacity group-hover:opacity-100" />
              </div>
            </div>
            <div
              style={{ fontSize: "clamp(10px, 3vmin, 12.5px)" }}
              className={cn(
                "flex justify-between font-mono",
                isLight ? "text-black/45" : "text-white/50",
              )}
            >
              <span>{formatDuration(state.currentTimeSec)}</span>
              <span>{formatDuration(state.durationSec)}</span>
            </div>
          </div>

          {/* Fluid Playback Controls (Repeat + Prev / Play / Next) */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "cycle_repeat" })}
              style={{
                width: "clamp(28px, 11vmin, 42px)",
                height: "clamp(28px, 11vmin, 42px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isRepeatActive
                  ? "bg-[#ff6b3d]/18 text-[#ff6b3d]"
                  : isLight
                    ? "text-black/55 hover:bg-black/8 hover:text-black"
                    : "text-white/70 hover:bg-white/12 hover:text-white",
              )}
              title={repeatTitle}
            >
              {repeatMode === "one" ? (
                <Repeat1 className="h-[52%] w-[52%]" />
              ) : (
                <Repeat className="h-[52%] w-[52%]" />
              )}
            </button>

            <div className="flex items-center gap-[clamp(10px,4vmin,22px)]">
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "prev" })}
                style={{
                  width: "clamp(28px, 11vmin, 42px)",
                  height: "clamp(28px, 11vmin, 42px)",
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                  isLight
                    ? "text-black/75 hover:bg-black/8 hover:text-black"
                    : "text-white/80 hover:bg-white/12 hover:text-white",
                )}
                title="Bài trước"
              >
                <SkipBack className="h-[54%] w-[54%]" />
              </button>
              <button
                type="button"
                onClick={() =>
                  void emitRemoteCommand({ action: "toggle_play" })
                }
                style={{
                  width: "clamp(36px, 15vmin, 54px)",
                  height: "clamp(36px, 15vmin, 54px)",
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-full shadow-md transition-transform hover:scale-105 active:scale-95",
                  isLight
                    ? "bg-[#141417] text-white"
                    : "bg-white text-[#111114]",
                )}
                title={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause className="h-[44%] w-[44%]" fill="currentColor" />
                ) : (
                  <Play
                    className="h-[44%] w-[44%] translate-x-[1px]"
                    fill="currentColor"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => void emitRemoteCommand({ action: "next" })}
                style={{
                  width: "clamp(28px, 11vmin, 42px)",
                  height: "clamp(28px, 11vmin, 42px)",
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                  isLight
                    ? "text-black/75 hover:bg-black/8 hover:text-black"
                    : "text-white/80 hover:bg-white/12 hover:text-white",
                )}
                title="Bài tiếp"
              >
                <SkipForward className="h-[54%] w-[54%]" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void emitRemoteCommand({ action: "toggle_shuffle" })}
              style={{
                width: "clamp(28px, 11vmin, 42px)",
                height: "clamp(28px, 11vmin, 42px)",
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full transition-colors",
                isShuffleActive
                  ? "bg-[#ff6b3d]/18 text-[#ff6b3d]"
                  : isLight
                    ? "text-black/55 hover:bg-black/8 hover:text-black"
                    : "text-white/70 hover:bg-white/12 hover:text-white",
              )}
              title={isShuffleActive ? "Tắt phát ngẫu nhiên" : "Phát ngẫu nhiên"}
            >
              <Shuffle className="h-[50%] w-[50%]" />
            </button>
          </div>

          {/* Dedicated Synced Lyrics Strip right below controls */}
          {state.activeLyricLine ? (
            <div
              className={cn(
                "rounded-[10px] border px-2.5 py-[clamp(5px,1.8vmin,9px)] text-center",
                isLight
                  ? "border-black/6 bg-black/[0.04]"
                  : "border-white/8 bg-white/[0.06]",
              )}
            >
              <p
                style={{ fontSize: "clamp(11px, 3.8vmin, 15px)" }}
                className={cn(
                  "truncate font-semibold leading-snug",
                  isLight ? "text-[#d94d21]" : "text-[#ff8b66]",
                )}
              >
                {state.activeLyricLine}
              </p>
              {state.nextLyricLine ? (
                <p
                  style={{ fontSize: "clamp(10px, 3vmin, 13px)" }}
                  className={cn(
                    "truncate leading-tight",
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
