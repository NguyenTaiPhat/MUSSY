import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { DEMO_TRACKS, type DemoTrack, type SyncedLyricLine } from "@/data/demo-tracks";

export type WidgetStyle = "card" | "compact" | "vinyl";
export type RepeatMode = "off" | "all" | "one";

const WIDGET_ORDER: WidgetStyle[] = ["card", "compact", "vinyl"];

interface DemoPlayerContextValue {
  tracks: DemoTrack[];
  currentIndex: number;
  currentTrack: DemoTrack;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  repeatMode: RepeatMode;
  activeLyric: SyncedLyricLine;
  nextLyric: SyncedLyricLine | null;
  widgetStyle: WidgetStyle;
  miniLyricsVisible: boolean;
  setWidgetStyle: (style: WidgetStyle) => void;
  cycleWidgetStyle: () => void;
  toggleMiniLyrics: () => void;
  togglePlay: () => void;
  selectTrack: (index: number, autoplay?: boolean) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (timeSec: number) => void;
  cycleRepeat: () => void;
  analyserRef: MutableRefObject<AnalyserNode | null>;
}

const DemoPlayerContext = createContext<DemoPlayerContextValue | null>(null);

export function DemoPlayerProvider({ children }: { children: ReactNode }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(2.8);
  const [duration, setDuration] = useState(DEMO_TRACKS[0]!.durationSec);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("all");
  const [widgetStyle, setWidgetStyle] = useState<WidgetStyle>("card");
  const [miniLyricsVisible, setMiniLyricsVisible] = useState(true);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioWiredRef = useRef(false);
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const currentIndexRef = useRef(currentIndex);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const currentTrack = DEMO_TRACKS[currentIndex] ?? DEMO_TRACKS[0]!;

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      return null;
    }
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "none";
      audio.volume = 0.42;
      audio.src = DEMO_TRACKS[currentIndexRef.current]?.audioUrl ?? "";
      audioRef.current = audio;

      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      });

      audio.addEventListener("timeupdate", () => {
        setCurrentTime(audio.currentTime);
      });

      audio.addEventListener("ended", () => {
        if (repeatModeRef.current === "one") {
          audio.currentTime = 0;
          void audio.play().catch(() => {});
          return;
        }
        const nextIdx = (currentIndexRef.current + 1) % DEMO_TRACKS.length;
        if (repeatModeRef.current === "all" || nextIdx !== 0) {
          setCurrentIndex(nextIdx);
          setCurrentTime(0);
          const nextTrackObj = DEMO_TRACKS[nextIdx]!;
          setDuration(nextTrackObj.durationSec);
          audio.src = nextTrackObj.audioUrl;
          void audio.play().catch(() => {});
        } else {
          setIsPlaying(false);
        }
      });
    }
    return audioRef.current;
  }, []);

  const ensureAnalyser = useCallback((audio: HTMLAudioElement) => {
    if (audioWiredRef.current) {
      if (audioCtxRef.current?.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      audioWiredRef.current = true;
    } catch {
      // Fallback to procedural spectrum visualizer when Web Audio is restricted
    }
  }, []);

  // Synthetic clock fallback when running in environments without playable media (e.g. jsdom)
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused && audio.readyState >= 2) {
        setCurrentTime(audio.currentTime);
        return;
      }
      setCurrentTime((prev) => {
        const next = prev + 0.1;
        if (next >= duration) {
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying, duration]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      const audio = ensureAudioElement();
      if (audio) {
        if (next) {
          if (!audio.src || !audio.src.endsWith(currentTrack.audioUrl.replace("./", ""))) {
            audio.src = currentTrack.audioUrl;
          }
          ensureAnalyser(audio);
          void audio.play().catch(() => {
            // Keep visual playback running cleanly even if autoplay/audio fails
          });
        } else {
          audio.pause();
        }
      }
      return next;
    });
  }, [currentTrack.audioUrl, ensureAnalyser, ensureAudioElement]);

  const selectTrack = useCallback(
    (index: number, autoplay?: boolean) => {
      const safeIdx = ((index % DEMO_TRACKS.length) + DEMO_TRACKS.length) % DEMO_TRACKS.length;
      const track = DEMO_TRACKS[safeIdx]!;
      setCurrentIndex(safeIdx);
      setCurrentTime(0);
      setDuration(track.durationSec);

      const shouldPlay = autoplay ?? isPlaying;
      const audio = ensureAudioElement();
      if (audio) {
        audio.src = track.audioUrl;
        audio.currentTime = 0;
        if (shouldPlay) {
          ensureAnalyser(audio);
          void audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      }
      if (autoplay !== undefined) {
        setIsPlaying(autoplay);
      }
    },
    [ensureAnalyser, ensureAudioElement, isPlaying],
  );

  const nextTrack = useCallback(() => {
    selectTrack(currentIndex + 1);
  }, [currentIndex, selectTrack]);

  const prevTrack = useCallback(() => {
    selectTrack(currentIndex - 1);
  }, [currentIndex, selectTrack]);

  const seek = useCallback((timeSec: number) => {
    const clamped = Math.max(0, Math.min(duration, timeSec));
    setCurrentTime(clamped);
    if (audioRef.current && audioRef.current.readyState >= 1) {
      audioRef.current.currentTime = clamped;
    }
  }, [duration]);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => {
      if (prev === "off") return "all";
      if (prev === "all") return "one";
      return "off";
    });
  }, []);

  const cycleWidgetStyle = useCallback(() => {
    setWidgetStyle((prev) => {
      const idx = WIDGET_ORDER.indexOf(prev);
      return WIDGET_ORDER[(idx + 1) % WIDGET_ORDER.length]!;
    });
  }, []);

  const toggleMiniLyrics = useCallback(() => {
    setMiniLyricsVisible((prev) => !prev);
  }, []);

  const { activeLyric, nextLyric } = useMemo(() => {
    const list = currentTrack.lyrics;
    let activeIdx = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (currentTime >= list[i]!.timeSec) {
        activeIdx = i;
      }
    }
    return {
      activeLyric: list[activeIdx] ?? list[0]!,
      nextLyric: list[activeIdx + 1] ?? null,
    };
  }, [currentTime, currentTrack.lyrics]);

  const value = useMemo<DemoPlayerContextValue>(
    () => ({
      tracks: DEMO_TRACKS,
      currentIndex,
      currentTrack,
      isPlaying,
      currentTime,
      duration,
      repeatMode,
      activeLyric,
      nextLyric,
      widgetStyle,
      miniLyricsVisible,
      setWidgetStyle,
      cycleWidgetStyle,
      toggleMiniLyrics,
      togglePlay,
      selectTrack,
      nextTrack,
      prevTrack,
      seek,
      cycleRepeat,
      analyserRef,
    }),
    [
      currentIndex,
      currentTrack,
      isPlaying,
      currentTime,
      duration,
      repeatMode,
      activeLyric,
      nextLyric,
      widgetStyle,
      miniLyricsVisible,
      cycleWidgetStyle,
      toggleMiniLyrics,
      togglePlay,
      selectTrack,
      nextTrack,
      prevTrack,
      seek,
      cycleRepeat,
    ],
  );

  return (
    <DemoPlayerContext.Provider value={value}>
      {children}
    </DemoPlayerContext.Provider>
  );
}

export function useDemoPlayer(): DemoPlayerContextValue {
  const ctx = useContext(DemoPlayerContext);
  if (!ctx) {
    throw new Error("useDemoPlayer must be used inside DemoPlayerProvider");
  }
  return ctx;
}
