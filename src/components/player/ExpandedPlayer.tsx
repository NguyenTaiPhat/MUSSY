"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Clapperboard,
  Disc3,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ArtistCredits } from "@/components/catalog/ArtistCredits";
import {
  AmbientCoverCrossfade,
  PosterCrossfade,
  getTrackMetaMotionClass,
  getTrackTransitionDirection,
} from "@/components/player/CrossfadeCover";
import { useActiveSyncedLyricPreview } from "@/lib/lyrics/use-track-lyrics";
import { formatCollabText } from "@/lib/utils/artist-credits";
import { LyricsPanelView } from "@/components/player/LyricsPanelView";
import { ProgressScrubber } from "@/components/player/ProgressScrubber";
import { QueuePanelView } from "@/components/player/QueuePanelView";
import { SleepTimerControl } from "@/components/player/SleepTimerControl";
import {
  PosterStageWithHandoff,
  TrackHandoffBridge,
} from "@/components/player/TrackHandoff";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

function CinemaLyricSubtitle({ track }: { track: PlayerTrack | null }) {
  const lyric = useActiveSyncedLyricPreview(track);
  if (!lyric.current) return null;

  return (
    <div className="flex min-h-[28px] max-w-[760px] items-center justify-center px-4 text-center">
      <p
        key={lyric.current}
        className="animate-lyric-line truncate text-[15px] font-semibold tracking-tight text-[var(--ep-text)] drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] sm:text-[17px]"
      >
        {lyric.current}
      </p>
    </div>
  );
}

export function ExpandedPlayer() {
  const expandedOpen = usePlayerStore((s) => s.expandedOpen);
  const setExpandedOpen = usePlayerStore((s) => s.setExpandedOpen);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const lastTransitionSource = usePlayerStore((s) => s.lastTransitionSource);
  const status = usePlayerStore((s) => s.status);
  const errorMessage = usePlayerStore((s) => s.errorMessage);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const crossfadeSeconds = usePlayerStore((s) => s.crossfadeSeconds);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const previousTrack = usePlayerStore((s) => s.previousTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const setCrossfadeSeconds = usePlayerStore((s) => s.setCrossfadeSeconds);

  const setExpandedVideoSlotRect = useUIStore((s) => s.setExpandedVideoSlotRect);
  const floatingVideoHidden = useUIStore((s) => s.floatingVideoHidden);
  const setFloatingVideoHidden = useUIStore((s) => s.setFloatingVideoHidden);
  const videoCinemaMode = useUIStore((s) => s.videoCinemaMode);
  const toggleVideoCinemaMode = useUIStore((s) => s.toggleVideoCinemaMode);
  const { language, t } = useTranslation();
  const isVi = language === "vi";

  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const isCurrentLiked = Boolean(
    currentTrack && likedTracks.some((item) => item.id === currentTrack.id),
  );

  const [panelTab, setPanelTab] = useState<"lyrics" | "queue">("lyrics");
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const [visible, setVisible] = useState(expandedOpen);
  const [tapSeq, setTapSeq] = useState<Record<string, number>>({});
  const videoSlotRef = useRef<HTMLDivElement | null>(null);

  const pulseButton = (key: string) => {
    setTapSeq((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  };

  if (expandedOpen && !visible) {
    setVisible(true);
  }

  useEffect(() => {
    if (expandedOpen || !visible) return;
    const timer = window.setTimeout(() => setVisible(false), 210);
    return () => window.clearTimeout(timer);
  }, [expandedOpen, visible]);

  const isYouTubeTrack = Boolean(
    currentTrack?.audioSourceType === "youtube_embed" &&
      currentTrack.externalVideoId,
  );
  const showVideo = Boolean(isYouTubeTrack && !floatingVideoHidden);
  const isCinemaStage = showVideo && videoCinemaMode;

  // Measure and dock YouTube video viewport pixel-perfectly inside the media slot
  useEffect(() => {
    if (!expandedOpen || !showVideo) {
      setExpandedVideoSlotRect(null);
      return;
    }

    const updateRect = () => {
      if (videoSlotRef.current) {
        const rect = videoSlotRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setExpandedVideoSlotRect({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          });
        }
      }
    };

    updateRect();
    const rafId = requestAnimationFrame(updateRect);
    // Re-measure once animate-sheet-enter (240ms) finishes scaling to 1.0
    const settleTimer = window.setTimeout(updateRect, 280);

    const handleEvent = () => requestAnimationFrame(updateRect);
    window.addEventListener("resize", handleEvent);
    window.addEventListener("scroll", handleEvent, true);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && videoSlotRef.current) {
      observer = new ResizeObserver(() => requestAnimationFrame(updateRect));
      observer.observe(videoSlotRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", handleEvent);
      window.removeEventListener("scroll", handleEvent, true);
      observer?.disconnect();
      setExpandedVideoSlotRect(null);
    };
  }, [expandedOpen, showVideo, videoCinemaMode, setExpandedVideoSlotRect]);

  // Handle Escape key to collapse
  useEffect(() => {
    if (!expandedOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpandedOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [expandedOpen, setExpandedOpen]);

  if (!visible) {
    return null;
  }

  const isPlaying =
    status === "playing" ||
    status === "loading" ||
    status === "buffering" ||
    status === "retrying";
  const isBuffering =
    status === "loading" || status === "buffering" || status === "retrying";
  const safeCover = upgradeArtworkUrl(currentTrack?.coverUrl);
  const showCover = Boolean(safeCover && failedCover !== safeCover);
  const transitionDirection = getTrackTransitionDirection(lastTransitionSource);
  const metaMotionClass = getTrackMetaMotionClass(transitionDirection);
  const RepeatIcon = repeatMode === "one" ? Repeat1 : Repeat;
  const VolumeIcon =
    isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      role={expandedOpen ? "dialog" : undefined}
      aria-modal={expandedOpen ? "true" : undefined}
      aria-label={expandedOpen ? "Expanded player" : undefined}
      aria-hidden={!expandedOpen || undefined}
      data-state={expandedOpen ? "open" : "closed"}
      onAnimationEnd={(e) => {
        if (!expandedOpen && e.target === e.currentTarget) {
          setVisible(false);
        }
      }}
      className={cn(
        "fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--ep-bg)] text-[var(--ep-text)] select-none origin-bottom",
        expandedOpen
          ? "animate-sheet-enter"
          : "animate-sheet-exit pointer-events-none",
      )}
    >
      {/* Dynamic Ambient Cover Background */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none">
        <AmbientCoverCrossfade
          coverUrl={safeCover}
          drift="aurora"
          opacityClassName="opacity-[var(--ep-cover-opacity)]"
          className="absolute -inset-[12%] bg-cover bg-center blur-[48px] saturate-[200%] brightness-[1.12] md:blur-[58px]"
          fallback={
            <div className="absolute inset-0 bg-[var(--ep-bg)]" />
          }
        />
        <div
          className="absolute inset-0"
          style={{ background: "var(--ep-overlay)" }}
        />
        <div
          className="absolute inset-0"
          style={{ background: "var(--ep-vignette)" }}
        />
      </div>

      {/* Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between px-4 md:px-8">
        <button
          type="button"
          aria-label="Collapse player"
          onClick={() => setExpandedOpen(false)}
          className="mussy-focus-ring flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[var(--ep-surface)] text-[var(--ep-text-secondary)] backdrop-blur-md transition-all duration-150 hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)]"
        >
          <ChevronDown size={22} strokeWidth={2} />
        </button>

        {isYouTubeTrack ? (
          <div className="flex flex-col items-center gap-1">
            <div
              role="group"
              aria-label={isVi ? "Chuyển chế độ Ảnh bìa và Video" : "Switch between Song and Video"}
              className="relative grid h-9 w-[176px] grid-cols-2 items-center rounded-full border border-[var(--ep-border)] bg-[var(--ep-surface)] p-1 backdrop-blur-xl"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 left-1 h-7 w-[82px] rounded-full bg-[var(--ep-cta-bg)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: showVideo ? "translateX(84px)" : "translateX(0px)",
                }}
              />
              <button
                type="button"
                aria-pressed={!showVideo}
                onClick={() => setFloatingVideoHidden(true)}
                className={cn(
                  "relative z-10 flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold transition-colors duration-200",
                  !showVideo
                    ? "text-[var(--ep-cta-ink)]"
                    : "text-[var(--ep-text-secondary)] hover:text-[var(--ep-text)]",
                )}
              >
                <Music2 size={13} strokeWidth={2} />
                <span>{isVi ? "Bài hát" : "Song"}</span>
              </button>
              <button
                type="button"
                aria-pressed={showVideo}
                onClick={() => setFloatingVideoHidden(false)}
                className={cn(
                  "relative z-10 flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold transition-colors duration-200",
                  showVideo
                    ? "text-[var(--ep-cta-ink)]"
                    : "text-[var(--ep-text-secondary)] hover:text-[var(--ep-text)]",
                )}
              >
                <Clapperboard size={13} strokeWidth={2} />
                <span>Video</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ep-text-muted)]">
              {t.playingFromQueue}
            </span>
            <div className="flex items-center gap-2">
              <span className="max-w-[280px] truncate text-[13px] font-semibold text-[var(--ep-text)] sm:max-w-[420px]">
                {currentTrack
                  ? formatCollabText(currentTrack.albumTitle ?? currentTrack.title)
                  : "Mussy Player"}
              </span>
            </div>
          </div>
        )}

        <div className="flex w-10 items-center justify-end">
          {showVideo ? (
            <button
              type="button"
              aria-label={
                isCinemaStage
                  ? isVi
                    ? "Thu gọn chế độ rạp phim"
                    : "Exit theater mode"
                  : isVi
                    ? "Chế độ rạp phim toàn chiều rộng"
                    : "Enter theater mode"
              }
              title={
                isCinemaStage
                  ? isVi
                    ? "Hiện lời bài hát"
                    : "Show lyrics & queue"
                  : isVi
                    ? "Chế độ rạp phim"
                    : "Theater mode"
              }
              onClick={toggleVideoCinemaMode}
              className={cn(
                "mussy-focus-ring flex h-10 w-10 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-all duration-150",
                isCinemaStage
                  ? "bg-[var(--accent)]/20 text-[var(--accent)] ring-1 ring-[var(--accent)]/40 hover:bg-[var(--accent)]/30"
                  : "bg-[var(--ep-surface)] text-[var(--ep-text-secondary)] hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)]",
              )}
            >
              {isCinemaStage ? (
                <Minimize2 size={17} strokeWidth={2} />
              ) : (
                <Maximize2 size={17} strokeWidth={2} />
              )}
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 md:px-8 md:py-5">
        <div
          className={cn(
            "mx-auto grid w-full items-center gap-8 transition-[max-width] duration-300",
            isCinemaStage
              ? "max-w-[960px] grid-cols-1"
              : "max-w-[1160px] grid-cols-1 lg:grid-cols-[minmax(0,1fr)_440px]",
          )}
        >
          {/* Left Column (or Centered Cinema Stage): Media & Controls */}
          <div className="flex min-w-0 w-full flex-col items-center justify-center space-y-4 sm:space-y-5">
            {showVideo ? (
              <div
                ref={videoSlotRef}
                data-testid="expanded-video-slot"
                className={cn(
                  "relative aspect-video w-full overflow-hidden rounded-[22px] border border-[var(--ep-border)] bg-black/65 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.55)] transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isCinemaStage
                    ? "max-w-[min(920px,calc(54vh*16/9))]"
                    : "max-w-[560px]",
                )}
              >
                {showCover && safeCover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeCover}
                    alt={currentTrack?.title ?? "Video poster"}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedCover(safeCover)}
                    className="h-full w-full object-cover opacity-30 blur-sm"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Disc3 size={40} className="animate-spin text-white/30" />
                  </div>
                )}
              </div>
            ) : (
              <PosterStageWithHandoff className="aspect-square w-full max-w-[280px] sm:max-w-[360px] lg:max-w-[390px]">
                <PosterCrossfade
                  trackKey={currentTrack?.id ?? "none"}
                  coverUrl={showCover ? safeCover : null}
                  alt={currentTrack?.title ?? "Album artwork"}
                  direction={transitionDirection}
                  onError={(url) => setFailedCover(url)}
                  className="h-full w-full [--deck-spread-x:36%]"
                  cardClassName="overflow-hidden rounded-[28px] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.42)]"
                  imgClassName="h-full w-full object-cover"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center rounded-[28px] border border-[var(--ep-border)] bg-[var(--ep-surface)] shadow-xl">
                      <Disc3
                        size={56}
                        strokeWidth={1.5}
                        className="text-[var(--ep-text-muted)]"
                      />
                    </div>
                  }
                />
              </PosterStageWithHandoff>
            )}

            {isCinemaStage ? <CinemaLyricSubtitle track={currentTrack} /> : null}

            {/* Track Info & Controls */}
            <div
              className={cn(
                "w-full space-y-5 transition-[max-width] duration-300",
                isCinemaStage ? "max-w-[680px]" : "max-w-[520px]",
              )}
            >
              <TrackHandoffBridge variant="panel" />
              <div className="flex items-center justify-between gap-4">
                <div
                  key={`meta-${currentTrack?.id ?? "none"}`}
                  className="min-w-0 flex-1 space-y-1"
                >
                  <div className="overflow-hidden">
                    <h2
                      className={cn(
                        "truncate text-[22px] font-extrabold tracking-tight text-[var(--ep-text)] sm:text-[26px]",
                        metaMotionClass,
                      )}
                    >
                      {currentTrack ? formatCollabText(currentTrack.title) : t.noActiveTrack}
                    </h2>
                  </div>
                  <div className="overflow-hidden">
                    <p
                      className={cn(
                        "truncate text-[15px] font-medium text-[var(--ep-text-secondary)] animate-track-slot-stagger",
                        metaMotionClass,
                      )}
                    >
                      {currentTrack ? (
                        <ArtistCredits
                          artistName={currentTrack.artistName}
                          albumTitle={currentTrack.albumTitle}
                          trackTitle={currentTrack.title}
                          onNavigate={() => setExpandedOpen(false)}
                          linkClassName="hover:text-[var(--ep-text)]"
                        />
                      ) : (
                        t.chooseTrackToBegin
                      )}
                    </p>
                  </div>
                  {currentTrack?.licenseAttribution &&
                  currentTrack.audioSourceType !== "youtube_embed" ? (
                    <p className="pt-0.5 text-[11px] text-[var(--ep-text-muted)]">
                      {currentTrack.licenseAttribution}
                    </p>
                  ) : null}
                  {status === "error" && errorMessage ? (
                    <p
                      role="alert"
                      className="pt-1 text-[12px] text-[var(--status-negative)]"
                    >
                      {errorMessage}
                    </p>
                  ) : null}
                </div>

                {currentTrack ? (
                  <button
                    type="button"
                    aria-label={isCurrentLiked ? "Remove from liked" : "Save to liked"}
                    aria-pressed={isCurrentLiked}
                    onClick={() => toggleLike(currentTrack)}
                    className={cn(
                      "mussy-focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] hover:scale-110 active:scale-90",
                      isCurrentLiked
                        ? "text-[var(--accent)]"
                        : "text-[var(--ep-text-muted)] hover:text-[var(--ep-text)]",
                    )}
                  >
                    <Heart
                      size={22}
                      strokeWidth={2}
                      fill={isCurrentLiked ? "currentColor" : "none"}
                      className={isCurrentLiked ? "animate-heart-pop" : undefined}
                    />
                  </button>
                ) : null}
              </div>

              {/* Scrubber */}
              <ProgressScrubber layout="expanded" />

              {/* Transport Bar */}
              <div className="flex items-center justify-center gap-4 sm:gap-6">
                <button
                  type="button"
                  aria-label="Toggle shuffle"
                  aria-pressed={shuffle}
                  onClick={() => {
                    pulseButton("shuffle");
                    toggleShuffle();
                  }}
                  className={cn(
                    "mussy-focus-ring relative flex h-10 w-10 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:bg-[var(--ep-surface-hover)] active:scale-90",
                    shuffle
                      ? "text-[var(--accent)]"
                      : "text-[var(--ep-text-muted)] hover:text-[var(--ep-text)]",
                  )}
                >
                  <Shuffle
                    key={`ep-shuf-${tapSeq.shuffle ?? 0}`}
                    size={20}
                    strokeWidth={2}
                    className={tapSeq.shuffle ? "animate-btn-pop" : undefined}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute bottom-1 h-1 w-1 rounded-full bg-[var(--accent)] transition-[transform,opacity] duration-200 ease-[var(--ease-spring-snap)]",
                      shuffle ? "scale-100 opacity-100" : "scale-0 opacity-0",
                    )}
                  />
                </button>

                <button
                  type="button"
                  aria-label="Previous track"
                  disabled={!currentTrack}
                  onClick={() => {
                    pulseButton("prev");
                    previousTrack(
                      usePlaybackProgressStore.getState().currentTimeSec,
                    );
                  }}
                  className="mussy-focus-ring flex h-11 w-11 items-center justify-center rounded-full text-[var(--ep-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:scale-105 hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)] active:scale-90 disabled:pointer-events-none disabled:opacity-30"
                >
                  <SkipBack
                    key={`ep-prev-${tapSeq.prev ?? 0}`}
                    size={24}
                    strokeWidth={2}
                    className={tapSeq.prev ? "animate-skip-back" : undefined}
                  />
                </button>

                {/* Big Circular Play Button */}
                <button
                  type="button"
                  aria-label={isPlaying ? "Pause" : "Play"}
                  disabled={!currentTrack}
                  onClick={() => {
                    pulseButton("play");
                    togglePlayPause();
                  }}
                  className={cn(
                    "mussy-focus-ring relative flex h-16 w-16 items-center justify-center rounded-full bg-[var(--ep-cta-bg)] text-[var(--ep-cta-ink)] shadow-lg transition-[transform,box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:scale-[1.06] active:scale-90 disabled:pointer-events-none disabled:opacity-40",
                    isPlaying &&
                      !isBuffering &&
                      "shadow-[0_10px_30px_-6px_var(--accent)]",
                  )}
                >
                  {tapSeq.play ? (
                    <span
                      key={`ep-play-ripple-${tapSeq.play}`}
                      aria-hidden="true"
                      className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--ep-cta-bg)]"
                    />
                  ) : null}
                  {isBuffering ? (
                    <Loader2
                      size={24}
                      strokeWidth={2}
                      className="animate-spin text-[var(--ep-cta-ink)]"
                    />
                  ) : isPlaying ? (
                    <Pause
                      key="ep-icon-pause"
                      size={24}
                      strokeWidth={0}
                      fill="currentColor"
                      className="animate-icon-swap"
                    />
                  ) : (
                    <Play
                      key="ep-icon-play"
                      size={24}
                      strokeWidth={0}
                      fill="currentColor"
                      className="animate-icon-swap ml-1"
                    />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Next track"
                  disabled={!currentTrack}
                  onClick={() => {
                    pulseButton("next");
                    nextTrack("manual");
                  }}
                  className="mussy-focus-ring flex h-11 w-11 items-center justify-center rounded-full text-[var(--ep-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:scale-105 hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)] active:scale-90 disabled:pointer-events-none disabled:opacity-30"
                >
                  <SkipForward
                    key={`ep-next-${tapSeq.next ?? 0}`}
                    size={24}
                    strokeWidth={2}
                    className={tapSeq.next ? "animate-skip-next" : undefined}
                  />
                </button>

                <button
                  type="button"
                  aria-label={`Repeat mode: ${repeatMode}`}
                  onClick={() => {
                    pulseButton("repeat");
                    cycleRepeatMode();
                  }}
                  className={cn(
                    "mussy-focus-ring relative flex h-10 w-10 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:bg-[var(--ep-surface-hover)] active:scale-90",
                    repeatMode !== "off"
                      ? "text-[var(--accent)]"
                      : "text-[var(--ep-text-muted)] hover:text-[var(--ep-text)]",
                  )}
                >
                  <RepeatIcon
                    key={`ep-rep-${repeatMode}-${tapSeq.repeat ?? 0}`}
                    size={20}
                    strokeWidth={2}
                    className={tapSeq.repeat ? "animate-btn-pop" : "animate-icon-swap"}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute bottom-1 h-1 w-1 rounded-full bg-[var(--accent)] transition-[transform,opacity] duration-200 ease-[var(--ease-spring-snap)]",
                      repeatMode !== "off" ? "scale-100 opacity-100" : "scale-0 opacity-0",
                    )}
                  />
                </button>
              </div>

              {/* Secondary Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ep-border)] pt-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={isMuted ? "Unmute volume" : "Mute volume"}
                    onClick={() => {
                      pulseButton("mute");
                      toggleMute();
                    }}
                    className="mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-full text-[var(--ep-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)] active:scale-90"
                  >
                    <VolumeIcon
                      key={`ep-vol-${isMuted ? "m" : volume === 0 ? "0" : volume < 0.5 ? "1" : "2"}-${tapSeq.mute ?? 0}`}
                      size={18}
                      strokeWidth={2}
                      className="animate-icon-swap"
                    />
                  </button>
                  <input
                    type="range"
                    aria-label="Volume"
                    min={0}
                    max={1}
                    step={0.01}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="mussy-focus-ring h-1.5 w-24 cursor-pointer accent-[var(--ep-cta-bg)] sm:w-28"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 rounded-full border border-[var(--ep-border)] bg-[var(--ep-surface)] px-2.5 py-1 backdrop-blur-md">
                    <span className="text-[11px] font-medium text-[var(--ep-text-muted)]">
                      {t.crossfade}
                    </span>
                    <button
                      type="button"
                      aria-label="Decrease crossfade"
                      onClick={() =>
                        setCrossfadeSeconds(Math.max(0, crossfadeSeconds - 1))
                      }
                      className="mussy-focus-ring flex h-5 w-5 items-center justify-center rounded-full text-[var(--ep-text-secondary)] transition-[color,background-color,transform] duration-150 hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)] active:scale-75"
                    >
                      <Minus size={11} strokeWidth={2} />
                    </button>
                    <span
                      key={`ep-cf-${crossfadeSeconds}`}
                      className="animate-icon-swap font-mono-time inline-block w-6 text-center text-[12px] font-semibold text-[var(--ep-text)]"
                    >
                      {crossfadeSeconds}s
                    </span>
                    <button
                      type="button"
                      aria-label="Increase crossfade"
                      onClick={() =>
                        setCrossfadeSeconds(Math.min(12, crossfadeSeconds + 1))
                      }
                      className="mussy-focus-ring flex h-5 w-5 items-center justify-center rounded-full text-[var(--ep-text-secondary)] transition-[color,background-color,transform] duration-150 hover:bg-[var(--ep-surface-hover)] hover:text-[var(--ep-text)] active:scale-75"
                    >
                      <Plus size={11} strokeWidth={2} />
                    </button>
                  </div>

                  <SleepTimerControl tone="dock" />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Queue / Lyrics Panel (hidden in Cinema Widescreen Mode) */}
          {!isCinemaStage ? (
            <div className="flex h-[480px] min-w-0 w-full flex-col rounded-[28px] p-1 sm:h-[560px] sm:p-3 lg:h-[620px]">
            <div
              role="tablist"
              aria-label="Expanded player views"
              className="relative mb-4 grid w-full grid-cols-2 border-b border-[var(--ep-border)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === "queue"}
                onClick={() => setPanelTab("queue")}
                className={cn(
                  "mussy-focus-ring pb-2.5 text-center text-[12px] font-bold uppercase tracking-[0.08em] transition-[color,transform] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)] active:scale-95",
                  panelTab === "queue"
                    ? "text-[var(--ep-text)]"
                    : "text-[var(--ep-text-muted)] hover:text-[var(--ep-text-secondary)]",
                )}
              >
                {t.queue}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === "lyrics"}
                onClick={() => setPanelTab("lyrics")}
                className={cn(
                  "mussy-focus-ring pb-2.5 text-center text-[12px] font-bold uppercase tracking-[0.08em] transition-[color,transform] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)] active:scale-95",
                  panelTab === "lyrics"
                    ? "text-[var(--ep-text)]"
                    : "text-[var(--ep-text-muted)] hover:text-[var(--ep-text-secondary)]",
                )}
              >
                {t.lyrics}
              </button>
              <span
                aria-hidden="true"
                data-testid="expanded-tab-indicator"
                className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-1/2 rounded-full bg-[var(--ep-text)] transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none"
                style={{
                  transform:
                    panelTab === "lyrics"
                      ? "translate3d(100%, 0, 0)"
                      : "translate3d(0, 0, 0)",
                }}
              />
            </div>

            <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
              <div
                data-testid="expanded-tab-track"
                className="flex h-full w-[200%] transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none"
                style={{
                  transform:
                    panelTab === "lyrics"
                      ? "translate3d(-50%, 0, 0)"
                      : "translate3d(0, 0, 0)",
                }}
              >
                <div
                  role="tabpanel"
                  aria-hidden={panelTab !== "queue" || undefined}
                  data-state={panelTab === "queue" ? "active" : "inactive"}
                  className={cn(
                    "no-scrollbar h-full w-1/2 min-w-0 overflow-y-auto overflow-x-hidden pr-1 transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
                    panelTab === "queue"
                      ? "opacity-100 scale-100 blur-0"
                      : "pointer-events-none opacity-0 scale-[0.97] blur-[2px]",
                  )}
                >
                  <QueuePanelView tone="panel" />
                </div>

                <div
                  role="tabpanel"
                  aria-hidden={panelTab !== "lyrics" || undefined}
                  data-state={panelTab === "lyrics" ? "active" : "inactive"}
                  className={cn(
                    "no-scrollbar flex h-full w-1/2 min-w-0 flex-col overflow-hidden pl-1 transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
                    panelTab === "lyrics"
                      ? "opacity-100 scale-100 blur-0"
                      : "pointer-events-none opacity-0 scale-[0.97] blur-[2px]",
                  )}
                >
                  <LyricsPanelView masked tone="panel" />
                </div>
              </div>
            </div>
          </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
