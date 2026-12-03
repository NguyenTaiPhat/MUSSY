"use client";

import { useState } from "react";
import { usePathname } from "@/lib/router";
import {
  Disc3,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  PanelRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { ArtistCredits } from "@/components/catalog/ArtistCredits";
import {
  AmbientCoverCrossfade,
  PosterCrossfade,
  getTrackMetaMotionClass,
  getTrackTransitionDirection,
} from "@/components/player/CrossfadeCover";
import { formatCollabText } from "@/lib/utils/artist-credits";
import { ExpandedPlayer } from "@/components/player/ExpandedPlayer";
import { ProgressScrubber } from "@/components/player/ProgressScrubber";
import { SleepTimerControl } from "@/components/player/SleepTimerControl";
import { upgradeArtworkUrl } from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import {
  usePlaybackProgressStore,
  usePlayerStore,
} from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { RightPanelTab } from "@/types/navigation";

const AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
] as const;

const DOCK_PANEL_TOGGLES: Array<{
  tab: Extract<RightPanelTab, "now-playing" | "queue" | "lyrics">;
  label: string;
  icon: LucideIcon;
}> = [
  { tab: "now-playing", label: "Toggle now playing panel", icon: PanelRight },
  { tab: "queue", label: "Toggle queue panel", icon: ListMusic },
  { tab: "lyrics", label: "Toggle lyrics panel", icon: Mic2 },
];

function AudioWaveform({ playing }: { playing: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-testid="mobile-waveform"
      data-playing={playing ? "true" : "false"}
      className="mussy-eq inline-flex h-3 shrink-0 items-end gap-[2px]"
    >
      <span className="mussy-eq-bar" />
      <span className="mussy-eq-bar" />
      <span className="mussy-eq-bar" />
      <span className="mussy-eq-bar" />
    </span>
  );
}

function MobilePlaybackTime() {
  const currentTimeSec = usePlaybackProgressStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackProgressStore((s) => s.durationSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  if (!currentTrack) {
    return null;
  }

  const effectiveDuration =
    durationSec > 0
      ? durationSec
      : currentTrack.durationSec && currentTrack.durationSec > 0
        ? currentTrack.durationSec
        : 0;
  const isTrackMatched =
    !progressTrackId || progressTrackId === currentTrack.id;
  const rawTime = isTrackMatched ? currentTimeSec : 0;
  const boundedTime =
    effectiveDuration > 0 ? Math.min(effectiveDuration, rawTime) : rawTime;

  return (
    <span
      data-testid="mobile-playback-time"
      className="font-mono-time inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-[var(--text-muted)]"
    >
      <span>{formatDuration(boundedTime)}</span>
      {effectiveDuration > 0 ? (
        <>
          <span aria-hidden="true" className="opacity-65">
            /
          </span>
          <span>{formatDuration(effectiveDuration)}</span>
        </>
      ) : null}
    </span>
  );
}

export function PlayerDock() {
  const pathname = usePathname() ?? "";
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const rightPanelTab = useUIStore((s) => s.rightPanelTab);
  const toggleRightPanelTab = useUIStore((s) => s.toggleRightPanelTab);
  const floatingVideoHidden = useUIStore((s) => s.floatingVideoHidden);
  const toggleFloatingVideo = useUIStore((s) => s.toggleFloatingVideo);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const status = usePlayerStore((s) => s.status);
  const errorMessage = usePlayerStore((s) => s.errorMessage);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const previousTrack = usePlayerStore((s) => s.previousTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const setExpandedOpen = usePlayerStore((s) => s.setExpandedOpen);
  const lastTransitionSource = usePlayerStore((s) => s.lastTransitionSource);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const isCurrentLiked = Boolean(
    currentTrack && likedTracks.some((item) => item.id === currentTrack.id),
  );
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const [tapSeq, setTapSeq] = useState<Record<string, number>>({});
  const { t } = useTranslation();

  const pulseButton = (key: string) => {
    setTapSeq((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  };

  if (
    AUTH_ROUTES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`),
    )
  ) {
    return null;
  }

  const safeCover = upgradeArtworkUrl(currentTrack?.coverUrl);
  const showCover = Boolean(safeCover && failedCover !== safeCover);
  const transitionDirection = getTrackTransitionDirection(lastTransitionSource);
  const metaMotionClass = getTrackMetaMotionClass(transitionDirection);
  const isPlaying =
    status === "playing" ||
    status === "loading" ||
    status === "buffering" ||
    status === "retrying";
  const isBuffering =
    status === "loading" || status === "buffering" || status === "retrying";
  const RepeatIcon = repeatMode === "one" ? Repeat1 : Repeat;
  const VolumeIcon =
    isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  const subtitleText =
    status === "error" && errorMessage
      ? errorMessage
      : status === "retrying"
        ? t.reconnectingStream
        : currentTrack
          ? currentTrack.artistName
          : t.selectTrackToListen;

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-14 z-20 h-20 md:hidden"
        style={{ background: "var(--mobile-dock-scrim)" }}
      />

      <div
        role="region"
        aria-label="Playback dock"
        className="fixed inset-x-2.5 bottom-[62px] z-30 overflow-hidden rounded-2xl border border-[var(--mobile-dock-border)] text-[var(--text-primary)] shadow-[var(--mobile-dock-shadow)] backdrop-blur-2xl transition-all duration-300 md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[min(920px,calc(100%-2rem))] md:-translate-x-1/2 md:overflow-visible md:rounded-full md:border-[var(--dock-border)] md:bg-[var(--dock-bg)] md:text-[var(--dock-text)] md:shadow-[var(--dock-shadow)]"
      >
        {/* Ambient blurred cover glass tint clipped cleanly to pill shape */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-2xl bg-[var(--bg-card)]/90 md:rounded-full md:bg-transparent"
        >
          <AmbientCoverCrossfade
            coverUrl={showCover ? safeCover : null}
            className="absolute inset-0 scale-150 bg-cover bg-center opacity-[var(--mobile-dock-cover-opacity)] blur-2xl saturate-150 md:opacity-[var(--dock-cover-opacity)]"
          />
          {currentTrack ? (
            <div
              key={`dock-shutter-${currentTrack.id}`}
              className={cn(
                "pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent",
                transitionDirection === "prev"
                  ? "animate-dock-shutter-prev"
                  : "animate-dock-shutter-next",
              )}
            />
          ) : null}
          <div
            className="absolute inset-0 md:hidden"
            style={{ background: "var(--mobile-dock-glass)" }}
          />
          <div
            className="absolute inset-0 hidden md:block"
            style={{ background: "var(--dock-overlay)" }}
          />
        </div>

        {/* Mobile Mini Player (< 768px) */}
        <div className="flex h-[62px] items-center justify-between gap-2 px-3 md:hidden">
          <button
            type="button"
            aria-label="Open expanded player"
            onClick={() => setExpandedOpen(true)}
            className="mussy-focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-[12px] p-1 text-left"
          >
            <PosterCrossfade
              trackKey={currentTrack?.id ?? "none"}
              coverUrl={showCover ? safeCover : null}
              alt=""
              direction={transitionDirection}
              onError={(url) => setFailedCover(url)}
              className="h-10 w-10 shrink-0 overflow-hidden rounded-[10px] border border-[var(--border-hairline)] shadow-sm"
              imgClassName="h-full w-full object-cover"
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[var(--bg-raised)]">
                  <Disc3
                    size={18}
                    strokeWidth={1.5}
                    className="text-[var(--text-muted)]"
                  />
                </div>
              }
            />
            <div
              key={currentTrack?.id ?? "none"}
              className="min-w-0 flex-1 overflow-hidden"
            >
              <div className="overflow-hidden">
                <div className={cn("flex items-center gap-1.5", metaMotionClass)}>
                  <p className="truncate text-[13.5px] font-semibold leading-tight text-[var(--text-primary)]">
                    {currentTrack?.title ?? t.readyForPlayback}
                  </p>
                  {currentTrack ? (
                    <AudioWaveform playing={isPlaying && !isBuffering} />
                  ) : null}
                </div>
              </div>
              <div className="mt-0.5 overflow-hidden">
                <div
                  className={cn(
                    "flex items-center gap-1.5 truncate text-[12px] leading-tight animate-track-slot-stagger",
                    metaMotionClass,
                  )}
                >
                <span
                  className={cn(
                    "truncate",
                    status === "error"
                      ? "text-[var(--status-negative)]"
                      : "text-[var(--text-secondary)]",
                  )}
                >
                  {subtitleText}
                </span>
                {currentTrack && status !== "error" ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-[var(--text-muted)]"
                    >
                      ·
                    </span>
                    <MobilePlaybackTime />
                  </>
                ) : null}
                </div>
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            {currentTrack ? (
              <button
                type="button"
                aria-label={
                  isCurrentLiked ? "Remove from liked" : "Save to liked"
                }
                aria-pressed={isCurrentLiked}
                onClick={() => toggleLike(currentTrack)}
                className={cn(
                  "mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-micro)] ease-[var(--ease-spring-snap)] hover:bg-[var(--mobile-dock-btn-bg)] active:scale-90",
                  isCurrentLiked
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-secondary)]",
                )}
              >
                <Heart
                  size={16}
                  strokeWidth={1.8}
                  fill={isCurrentLiked ? "currentColor" : "none"}
                  className={isCurrentLiked ? "animate-heart-pop" : undefined}
                />
              </button>
            ) : null}
            <button
              type="button"
              aria-label={isPlaying ? "Pause" : "Play"}
              disabled={!currentTrack}
              onClick={() => {
                pulseButton("m-play");
                togglePlayPause();
              }}
              className="relative mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-full bg-[var(--mobile-dock-btn-bg)] text-[var(--text-primary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--mobile-dock-btn-hover)] disabled:pointer-events-none disabled:opacity-40"
            >
              {tapSeq["m-play"] ? (
                <span
                  key={`r-m-play-${tapSeq["m-play"]}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <span
                key={`i-m-play-${tapSeq["m-play"] ?? 0}`}
                className={cn(
                  "flex items-center justify-center",
                  tapSeq["m-play"] ? "animate-btn-pop" : undefined,
                )}
              >
                {isBuffering ? (
                  <Loader2
                    size={16}
                    strokeWidth={1.75}
                    className="animate-spin"
                  />
                ) : isPlaying ? (
                  <Pause size={16} strokeWidth={0} fill="currentColor" />
                ) : (
                  <Play
                    size={16}
                    strokeWidth={0}
                    fill="currentColor"
                    className="ml-0.5"
                  />
                )}
              </span>
            </button>
            <button
              type="button"
              aria-label="Next track"
              disabled={!currentTrack}
              onClick={() => {
                pulseButton("m-next");
                nextTrack("manual");
              }}
              className="relative mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--mobile-dock-btn-bg)] disabled:pointer-events-none disabled:opacity-40"
            >
              {tapSeq["m-next"] ? (
                <span
                  key={`r-m-next-${tapSeq["m-next"]}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <SkipForward
                key={`i-m-next-${tapSeq["m-next"] ?? 0}`}
                size={17}
                strokeWidth={1.8}
                className={tapSeq["m-next"] ? "animate-skip-next" : undefined}
              />
            </button>
          </div>
        </div>

        {/* Desktop & Tablet Floating Pill Dock (>= 768px) */}
        <div className="hidden h-[66px] items-center justify-between gap-3 px-3.5 md:flex">
          {/* Left: Transport Controls */}
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              onClick={() => {
                pulseButton("shuffle");
                toggleShuffle();
              }}
              className={cn(
                "relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-[var(--duration-quick)]",
                shuffle
                  ? "bg-[var(--dock-surface-active)] text-[var(--accent)]"
                  : "text-[var(--dock-text-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]",
              )}
            >
              {tapSeq.shuffle ? (
                <span
                  key={`r-shuffle-${tapSeq.shuffle}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <Shuffle
                key={`i-shuffle-${tapSeq.shuffle ?? 0}`}
                size={15}
                strokeWidth={1.75}
                className={tapSeq.shuffle ? "animate-btn-pop" : undefined}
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
              className="relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--dock-text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)] disabled:pointer-events-none disabled:opacity-35"
            >
              {tapSeq.prev ? (
                <span
                  key={`r-prev-${tapSeq.prev}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <SkipBack
                key={`i-prev-${tapSeq.prev ?? 0}`}
                size={16}
                strokeWidth={1.75}
                className={tapSeq.prev ? "animate-skip-back" : undefined}
              />
            </button>

            <button
              type="button"
              aria-label={isPlaying ? "Pause" : "Play"}
              disabled={!currentTrack}
              onClick={() => {
                pulseButton("play");
                togglePlayPause();
              }}
              className="relative mussy-focus-ring mx-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--dock-cta-bg)] text-[var(--dock-cta-ink)] shadow-md transition-opacity duration-[var(--duration-quick)] hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
            >
              {tapSeq.play ? (
                <span
                  key={`r-play-${tapSeq.play}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--dock-cta-bg)]"
                />
              ) : null}
              <span
                key={`i-play-${tapSeq.play ?? 0}`}
                className={cn(
                  "flex items-center justify-center",
                  tapSeq.play ? "animate-btn-pop" : undefined,
                )}
              >
                {isBuffering ? (
                  <Loader2
                    size={16}
                    strokeWidth={2}
                    className="animate-spin text-[var(--dock-cta-ink)]"
                  />
                ) : isPlaying ? (
                  <Pause
                    key="pause"
                    size={16}
                    strokeWidth={0}
                    fill="currentColor"
                    className="animate-icon-swap"
                  />
                ) : (
                  <Play
                    key="play"
                    size={16}
                    strokeWidth={0}
                    fill="currentColor"
                    className="animate-icon-swap ml-0.5"
                  />
                )}
              </span>
            </button>

            <button
              type="button"
              aria-label="Next track"
              disabled={!currentTrack}
              onClick={() => {
                pulseButton("next");
                nextTrack("manual");
              }}
              className="relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--dock-text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)] disabled:pointer-events-none disabled:opacity-35"
            >
              {tapSeq.next ? (
                <span
                  key={`r-next-${tapSeq.next}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <SkipForward
                key={`i-next-${tapSeq.next ?? 0}`}
                size={16}
                strokeWidth={1.75}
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
                "relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-[var(--duration-quick)]",
                repeatMode !== "off"
                  ? "bg-[var(--dock-surface-active)] text-[var(--accent)]"
                  : "text-[var(--dock-text-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]",
              )}
            >
              {tapSeq.repeat ? (
                <span
                  key={`r-repeat-${tapSeq.repeat}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <RepeatIcon
                key={`${repeatMode}-${tapSeq.repeat ?? 0}`}
                size={15}
                strokeWidth={1.75}
                className={tapSeq.repeat ? "animate-btn-pop" : "animate-icon-swap"}
              />
            </button>
          </div>

          {/* Center: Compact Track Info + Thin Embedded Scrubber */}
          <div className="flex min-w-0 flex-1 max-w-[380px] items-center gap-2.5 rounded-full border border-[var(--dock-border-subtle)] bg-[var(--dock-surface)] px-2.5 py-1.5">
            <PosterCrossfade
              trackKey={currentTrack?.id ?? "none"}
              coverUrl={showCover ? safeCover : null}
              alt={currentTrack?.title ?? ""}
              direction={transitionDirection}
              onError={(url) => setFailedCover(url)}
              onClick={() => setExpandedOpen(true)}
              className="h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[var(--dock-border)]"
              imgClassName="h-full w-full object-cover transition-transform duration-[var(--duration-quick)] active:scale-95"
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[var(--dock-surface-hover)]">
                  <Disc3
                    size={16}
                    strokeWidth={1.5}
                    className="text-[var(--dock-text-muted)]"
                  />
                </div>
              }
            />

            <div className="min-w-0 flex-1">
              <div className="overflow-hidden">
                <div
                  key={currentTrack?.id ?? "none"}
                  className={cn("flex min-w-0 items-center gap-1.5", metaMotionClass)}
                >
                <button
                  type="button"
                  onClick={() => setExpandedOpen(true)}
                  className="mussy-focus-ring truncate rounded-[4px] text-left text-[12.5px] font-semibold text-[var(--dock-text)] transition-colors hover:text-[var(--accent)]"
                >
                  {currentTrack ? formatCollabText(currentTrack.title) : t.readyForPlayback}
                </button>
                {currentTrack?.artistName && status !== "error" && status !== "retrying" ? (
                  <>
                    <span className="shrink-0 text-[11px] text-[var(--dock-text-muted)] opacity-55">•</span>
                    <ArtistCredits
                      artistName={currentTrack.artistName}
                      albumTitle={currentTrack.albumTitle}
                      trackTitle={currentTrack.title}
                      className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--dock-text-muted)]"
                      linkClassName="hover:text-[var(--dock-text)]"
                    />
                  </>
                ) : (
                  <p
                    className={cn(
                      "min-w-0 flex-1 truncate text-[11.5px]",
                      status === "error"
                        ? "text-[var(--status-negative)]"
                        : "text-[var(--dock-text-muted)]",
                    )}
                  >
                    {subtitleText}
                  </p>
                )}
                </div>
              </div>

              <ProgressScrubber layout="pill" className="mt-0.5" />
            </div>
          </div>

          {/* Right: Like, Video/Sleep, Context Panel & Volume */}
          <div className="flex shrink-0 items-center gap-0.5">
            {currentTrack ? (
              <button
                type="button"
                aria-label={isCurrentLiked ? "Remove from liked" : "Save to liked"}
                aria-pressed={isCurrentLiked}
                onClick={() => {
                  pulseButton("like");
                  toggleLike(currentTrack);
                }}
                className={cn(
                  "relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-[var(--duration-quick)] hover:bg-[var(--dock-surface-hover)]",
                  isCurrentLiked
                    ? "text-[var(--accent)]"
                    : "text-[var(--dock-text-secondary)] hover:text-[var(--dock-text)]",
                )}
              >
                {tapSeq.like ? (
                  <span
                    key={`r-like-${tapSeq.like}`}
                    aria-hidden="true"
                    className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                  />
                ) : null}
                <Heart
                  key={`i-like-${tapSeq.like ?? 0}`}
                  size={15}
                  strokeWidth={1.75}
                  fill={isCurrentLiked ? "currentColor" : "none"}
                  className={
                    isCurrentLiked || tapSeq.like ? "animate-heart-pop" : undefined
                  }
                />
              </button>
            ) : null}

            {currentTrack?.audioSourceType === "youtube_embed" ? (
              <button
                type="button"
                aria-label={floatingVideoHidden ? t.showVideo : t.hideVideo}
                title={floatingVideoHidden ? t.showVideo : t.hideVideoNotice}
                onClick={() => {
                  pulseButton("video");
                  toggleFloatingVideo();
                }}
                className={cn(
                  "relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-[var(--duration-quick)]",
                  !floatingVideoHidden
                    ? "bg-[var(--dock-surface-active)] text-[var(--accent)]"
                    : "text-[var(--dock-text-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]",
                )}
              >
                {tapSeq.video ? (
                  <span
                    key={`r-video-${tapSeq.video}`}
                    aria-hidden="true"
                    className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                  />
                ) : null}
                {floatingVideoHidden ? (
                  <VideoOff
                    key={`video-off-${tapSeq.video ?? 0}`}
                    size={15}
                    strokeWidth={1.75}
                    className={tapSeq.video ? "animate-btn-pop" : "animate-icon-swap"}
                  />
                ) : (
                  <Video
                    key={`video-on-${tapSeq.video ?? 0}`}
                    size={15}
                    strokeWidth={1.75}
                    className={tapSeq.video ? "animate-btn-pop" : "animate-icon-swap"}
                  />
                )}
              </button>
            ) : null}

            <SleepTimerControl tone="dock" />

            <div className="mx-0.5 flex items-center gap-0.5 rounded-full border border-[var(--dock-border-subtle)] bg-[var(--dock-surface)] p-0.5">
              {DOCK_PANEL_TOGGLES.map(({ tab, label, icon: Icon }) => {
                const active = rightPanelOpen && rightPanelTab === tab;
                const tabKey = `panel-${tab}`;
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-label={label}
                    aria-pressed={active}
                    onClick={() => {
                      pulseButton(tabKey);
                      toggleRightPanelTab(tab);
                    }}
                    className={cn(
                      "relative mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-full transition-colors duration-[var(--duration-quick)]",
                      active
                        ? "bg-[var(--dock-surface-active)] text-[var(--accent)]"
                        : "text-[var(--dock-text-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]",
                    )}
                  >
                    {tapSeq[tabKey] ? (
                      <span
                        key={`r-${tabKey}-${tapSeq[tabKey]}`}
                        aria-hidden="true"
                        className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                      />
                    ) : null}
                    <Icon
                      key={`i-${tabKey}-${tapSeq[tabKey] ?? 0}`}
                      size={14}
                      strokeWidth={1.75}
                      className={tapSeq[tabKey] ? "animate-btn-pop" : undefined}
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Expand player"
              onClick={() => {
                pulseButton("expand");
                setExpandedOpen(true);
              }}
              className="relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--dock-text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
            >
              {tapSeq.expand ? (
                <span
                  key={`r-expand-${tapSeq.expand}`}
                  aria-hidden="true"
                  className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                />
              ) : null}
              <Maximize2
                key={`i-expand-${tapSeq.expand ?? 0}`}
                size={15}
                strokeWidth={1.75}
                className={tapSeq.expand ? "animate-btn-pop" : undefined}
              />
            </button>

            <div className="hidden items-center gap-1 pl-1 lg:flex">
              <button
                type="button"
                aria-label={isMuted ? "Unmute volume" : "Mute volume"}
                onClick={() => {
                  pulseButton("mute");
                  toggleMute();
                }}
                className="relative mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--dock-text-secondary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-text)]"
              >
                {tapSeq.mute ? (
                  <span
                    key={`r-mute-${tapSeq.mute}`}
                    aria-hidden="true"
                    className="animate-btn-ripple pointer-events-none absolute inset-0 rounded-full border border-current"
                  />
                ) : null}
                <VolumeIcon
                  key={`${isMuted || volume === 0 ? "mute" : volume < 0.5 ? "low" : "high"}-${tapSeq.mute ?? 0}`}
                  size={15}
                  strokeWidth={1.75}
                  className={tapSeq.mute ? "animate-btn-pop" : "animate-icon-swap"}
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
                className="mussy-focus-ring h-1 w-16 cursor-pointer accent-[var(--dock-cta-bg)] opacity-80 transition-opacity duration-[var(--duration-quick)] hover:opacity-100"
              />
            </div>
          </div>
        </div>
      </div>

      <ExpandedPlayer />
    </>
  );
}
