import { useEffect, useState } from "react";
import { Lock, Move, X } from "lucide-react";
import {
  emitRequestSync,
  listenEvent,
  setWindowIgnoreCursor,
  toggleMiniLyricsWindow,
  type PlaybackSyncPayload,
} from "@/lib/desktop/tauri-bridge";

export function MiniLyricsPage() {
  const [state, setState] = useState<PlaybackSyncPayload>({
    track: null,
    status: "idle",
    currentTimeSec: 0,
    durationSec: 0,
    isLiked: false,
    activeLyricLine: null,
    nextLyricLine: null,
    theme: "dark",
  });
  const [fontSize, setFontSize] = useState(20);
  const [opacity, setOpacity] = useState(0.92);

  useEffect(() => {
    document.documentElement.classList.add("mussy-transparent-window");
    try {
      const raw = localStorage.getItem("mussy:desktop-settings:v1");
      if (raw) {
        const parsed = JSON.parse(raw) as {
          miniLyricsFontSize?: number;
          miniLyricsOpacity?: number;
        };
        if (parsed.miniLyricsFontSize) setFontSize(parsed.miniLyricsFontSize);
        if (parsed.miniLyricsOpacity) setOpacity(parsed.miniLyricsOpacity);
      }
    } catch {
      // ignore
    }

    let unlisten: (() => void) | null = null;
    void listenEvent<PlaybackSyncPayload>("mussy:playback-sync", (payload) => {
      setState(payload);
      if (typeof payload.miniLyricsFontSize === "number") {
        setFontSize(payload.miniLyricsFontSize);
      }
      if (typeof payload.miniLyricsOpacity === "number") {
        setOpacity(payload.miniLyricsOpacity);
      }
    }).then((fn) => {
      unlisten = fn;
      void emitRequestSync();
    });
    return () => {
      unlisten?.();
    };
  }, []);

  // Completely hidden (no background, no box, no text) when the current track has no synced lyrics
  const hasLyrics = Boolean(state.activeLyricLine && state.activeLyricLine.trim());
  if (!hasLyrics) {
    return null;
  }

  return (
    <div
      style={{ opacity }}
      className="group relative flex h-screen w-screen select-none flex-col items-center justify-center rounded-[16px] px-5 py-2 text-center transition-colors duration-200 hover:bg-black/40 hover:backdrop-blur-md"
    >
      {/* Drag background layer (sits behind hover buttons) */}
      <div
        data-tauri-drag-region
        className="absolute inset-0 z-0 cursor-move"
      />

      {/* Hover Control Strip */}
      <div className="pointer-events-none absolute top-1.5 right-2 z-20 flex items-center gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100">
        <span
          data-tauri-drag-region
          title="Kéo để di chuyển"
          className="flex h-6 w-6 cursor-move items-center justify-center rounded-md bg-black/50 text-white/80"
        >
          <Move size={11} />
        </span>
        <button
          type="button"
          onClick={() => void setWindowIgnoreCursor("mini-lyrics", true)}
          title="Khóa xuyên chuột (tắt lại trong Cài đặt)"
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-black/50 text-white/80 hover:bg-black/75 hover:text-white"
        >
          <Lock size={11} />
        </button>
        <button
          type="button"
          onClick={() => void toggleMiniLyricsWindow()}
          title="Đóng Mini Lyrics"
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-black/50 text-white/80 hover:bg-red-500/80 hover:text-white"
        >
          <X size={12} />
        </button>
      </div>

      {/* Primary Active Lyric Line */}
      <p
        style={{
          fontSize: `${fontSize}px`,
          textShadow:
            "0 2px 12px rgba(0,0,0,0.92), 0 0 3px rgba(0,0,0,0.95)",
        }}
        className="pointer-events-none relative z-10 max-w-full truncate font-bold tracking-tight text-white"
      >
        {state.activeLyricLine}
      </p>

      {/* Secondary Next Lyric Line */}
      {state.nextLyricLine ? (
        <p
          style={{
            fontSize: `${Math.max(12, Math.round(fontSize * 0.68))}px`,
            textShadow: "0 1px 8px rgba(0,0,0,0.9)",
          }}
          className="pointer-events-none relative z-10 mt-0.5 max-w-full truncate font-medium text-white/75"
        >
          {state.nextLyricLine}
        </p>
      ) : null}
    </div>
  );
}
