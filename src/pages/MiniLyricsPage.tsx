import { Fragment, useEffect, useRef, useState } from "react";
import { Lock, Move, X } from "lucide-react";
import {
  emitRequestSync,
  listenEvent,
  setWindowIgnoreCursor,
  toggleMiniLyricsWindow,
  type PlaybackSyncPayload,
} from "@/lib/desktop/tauri-bridge";
import { useKaraokeWordSweep } from "@/lib/lyrics/karaoke-clock";
import type { PlaybackStatus } from "@/types/player";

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
  const [localKaraokeEnabled, setLocalKaraokeEnabled] = useState(true);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    document.documentElement.classList.add("mussy-transparent-window");
    try {
      const raw = localStorage.getItem("mussy:desktop-settings:v1");
      if (raw) {
        const parsed = JSON.parse(raw) as {
          miniLyricsFontSize?: number;
          miniLyricsOpacity?: number;
          karaokeLyricsEnabled?: boolean;
        };
        if (parsed.miniLyricsFontSize) setFontSize(parsed.miniLyricsFontSize);
        if (parsed.miniLyricsOpacity) setOpacity(parsed.miniLyricsOpacity);
        if (typeof parsed.karaokeLyricsEnabled === "boolean") {
          setLocalKaraokeEnabled(parsed.karaokeLyricsEnabled);
        }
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
      if (typeof payload.karaokeEnabled === "boolean") {
        setLocalKaraokeEnabled(payload.karaokeEnabled);
      }
    }).then((fn) => {
      unlisten = fn;
      void emitRequestSync();
    });
    return () => {
      unlisten?.();
    };
  }, []);

  const hasLyrics = Boolean(state.activeLyricLine && state.activeLyricLine.trim());
  const activeWords = state.activeLyricWords ?? null;
  const karaokeActive = Boolean(
    hasLyrics &&
      (state.karaokeEnabled ?? localKaraokeEnabled) &&
      activeWords &&
      activeWords.length > 0,
  );
  const activeLineKey = `${state.track?.id ?? ""}:${state.activeLyricStartMs ?? 0}:${state.activeLyricLine ?? ""}`;

  useKaraokeWordSweep({
    wordRefs,
    words: activeWords,
    lineKey: activeLineKey,
    currentTimeSec: state.currentTimeSec,
    offsetSec: state.activeLyricOffsetSec ?? 0,
    playbackStatus: (state.status || "idle") as PlaybackStatus,
    enabled: karaokeActive,
    reduceMotion: Boolean(state.reduceMotion),
    sungColor: "#ffffff",
    upcomingColor: "rgba(255, 255, 255, 0.42)",
  });

  // Completely hidden (no background, no box, no text) when the current track has no synced lyrics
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
          ...(karaokeActive
            ? {
                filter:
                  "drop-shadow(0 2px 10px rgba(0,0,0,0.92)) drop-shadow(0 0 2px rgba(0,0,0,0.95))",
              }
            : {
                textShadow:
                  "0 2px 12px rgba(0,0,0,0.92), 0 0 3px rgba(0,0,0,0.95)",
              }),
        }}
        className="pointer-events-none relative z-10 max-w-full truncate leading-[1.35] font-bold tracking-tight text-white"
      >
        {karaokeActive && activeWords ? (
          activeWords.map((word, wordIdx) => (
            <Fragment key={`${wordIdx}-${word.startMs}`}>
              <span
                ref={(node) => {
                  wordRefs.current[wordIdx] = node;
                }}
                data-karaoke-word="true"
                className="inline-block -mx-[0.04em] -my-[0.12em] px-[0.04em] py-[0.12em] will-change-transform transition-transform duration-150 ease-out"
              >
                {word.text}
              </span>
              {word.suffix ?? null}
            </Fragment>
          ))
        ) : (
          state.activeLyricLine
        )}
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
