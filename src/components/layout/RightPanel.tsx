"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  Clapperboard,
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  User,
  X,
} from "lucide-react";
import { ArtistCredits } from "@/components/catalog/ArtistCredits";
import {
  AmbientCoverCrossfade,
  PosterCrossfade,
  getTrackMetaMotionClass,
  getTrackTransitionDirection,
} from "@/components/player/CrossfadeCover";
import {
  formatCollabText,
  parseTrackArtistCredits,
} from "@/lib/utils/artist-credits";
import { LyricsPanelView } from "@/components/player/LyricsPanelView";
import { QueuePanelView } from "@/components/player/QueuePanelView";
import {
  PosterStageWithHandoff,
  TrackHandoffBridge,
} from "@/components/player/TrackHandoff";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import { useActiveSyncedLyricPreview } from "@/lib/lyrics/use-track-lyrics";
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

function NowPlayingTabContent({
  onSwitchTab,
}: {
  onSwitchTab: (tab: RightPanelTab) => void;
}) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const progressDurationSec = usePlaybackProgressStore((s) => s.durationSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const lastTransitionSource = usePlayerStore((s) => s.lastTransitionSource);
  const expandedOpen = usePlayerStore((s) => s.expandedOpen);
  const setExpandedOpen = usePlayerStore((s) => s.setExpandedOpen);
  const floatingVideoHidden = useUIStore((s) => s.floatingVideoHidden);
  const setFloatingVideoHidden = useUIStore((s) => s.setFloatingVideoHidden);
  const setRightPanelVideoSlotRect = useUIStore(
    (s) => s.setRightPanelVideoSlotRect,
  );
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const { language, t } = useTranslation();
  const isVi = language === "vi";
  const lyricPreview = useActiveSyncedLyricPreview(currentTrack);
  const rightVideoSlotRef = useRef<HTMLDivElement | null>(null);

  const isYouTubeTrack = Boolean(
    currentTrack?.audioSourceType === "youtube_embed" &&
      currentTrack.externalVideoId,
  );
  const showDockedVideo = Boolean(
    isYouTubeTrack && !floatingVideoHidden && !expandedOpen,
  );

  useEffect(() => {
    if (!showDockedVideo) {
      setRightPanelVideoSlotRect(null);
      return;
    }

    const updateRect = () => {
      const el = rightVideoSlotRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 150) {
        setRightPanelVideoSlotRect({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        });
      }
    };

    updateRect();
    const rafId = requestAnimationFrame(updateRect);
    const settleTimer = window.setTimeout(updateRect, 280);
    const handleEvent = () => requestAnimationFrame(updateRect);
    window.addEventListener("resize", handleEvent);
    window.addEventListener("scroll", handleEvent, true);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && rightVideoSlotRef.current) {
      observer = new ResizeObserver(() => requestAnimationFrame(updateRect));
      observer.observe(rightVideoSlotRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", handleEvent);
      window.removeEventListener("scroll", handleEvent, true);
      observer?.disconnect();
      setRightPanelVideoSlotRect(null);
    };
  }, [showDockedVideo, currentTrack?.id, setRightPanelVideoSlotRect]);

  if (!currentTrack) {
    return (
      <div className="p-4">
        <StateCard
          icon={Disc3}
          title={t.noActiveTrack}
          description={t.noActiveTrackDesc}
        />
      </div>
    );
  }

  const safeCover = upgradeArtworkUrl(currentTrack.coverUrl);
  const isLiked = likedTracks.some((item) => item.id === currentTrack.id);
  const transitionDirection = getTrackTransitionDirection(lastTransitionSource);
  const metaMotionClass = getTrackMetaMotionClass(transitionDirection);
  const displayDurationSec =
    progressTrackId === currentTrack.id && progressDurationSec > 0
      ? progressDurationSec
      : currentTrack.durationSec;
  const { albumIsArtistCredits } = parseTrackArtistCredits({
    artistName: currentTrack.artistName,
    albumTitle: currentTrack.albumTitle,
    trackTitle: currentTrack.title,
  });

  return (
    <div className="relative flex h-full min-h-[380px] flex-col gap-4 overflow-y-auto px-4 py-4 text-[var(--rp-text)]">
      {/* Top Square Poster OR Docked Video Viewport */}
      <div className="flex flex-col items-center">
        {showDockedVideo ? (
          <div
            ref={rightVideoSlotRef}
            data-testid="right-panel-video-slot"
            className="relative aspect-video min-h-[200px] w-full overflow-hidden rounded-[16px] border border-[var(--rp-border)] bg-black/75 shadow-xl"
          >
            {safeCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={safeCover}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-35 blur-sm"
              />
            ) : null}
          </div>
        ) : (
          <PosterStageWithHandoff className="aspect-square w-full max-w-[272px]">
            <div className="group relative h-full w-full overflow-visible">
              <PosterCrossfade
                trackKey={currentTrack.id}
                coverUrl={safeCover}
                alt={currentTrack.title}
                direction={transitionDirection}
                className="h-full w-full [--deck-spread-x:22%]"
                cardClassName="overflow-hidden rounded-[24px] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.4)]"
                imgClassName="h-full w-full object-cover transition-transform duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)] group-hover:scale-[1.03]"
                fallback={
                  <div className="flex h-full w-full items-center justify-center rounded-[24px] border border-[var(--rp-border)] bg-[var(--rp-surface)]">
                    <Disc3
                      size={48}
                      strokeWidth={1.25}
                      className="text-[var(--rp-text-muted)]"
                    />
                  </div>
                }
              />

              {isYouTubeTrack ? (
                <button
                  type="button"
                  aria-label={isVi ? "Chuyển sang xem video" : "Switch to video"}
                  title={isVi ? "Xem video" : "Watch video"}
                  onClick={() => setFloatingVideoHidden(false)}
                  className="mussy-focus-ring absolute top-3 left-3 z-30 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 text-[11.5px] font-semibold text-white/90 opacity-85 backdrop-blur-md transition-[background-color,color,opacity,transform] duration-[var(--duration-quick)] hover:bg-black/70 hover:text-white hover:opacity-100 active:scale-95"
                >
                  <Clapperboard size={12} strokeWidth={2.1} className="text-[var(--accent)]" />
                  <span>Video</span>
                </button>
              ) : null}

              <button
                type="button"
                aria-label={t.openExpandedView}
                title={t.openExpandedView}
                onClick={() => setExpandedOpen(true)}
                className="mussy-focus-ring absolute top-3 right-3 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/85 opacity-80 backdrop-blur-md transition-[background-color,color,opacity,transform] duration-[var(--duration-quick)] hover:bg-black/65 hover:text-white hover:opacity-100 active:scale-90"
              >
                <Maximize2 size={14} strokeWidth={1.75} />
              </button>
            </div>
          </PosterStageWithHandoff>
        )}
      </div>

      {/* Track Metadata, Action Row & Borderless Live Animated Lyrics */}
      <div className="relative z-10 space-y-3">
        <div
          key={`rp-meta-${currentTrack.id}`}
          className="min-w-0 space-y-0.5 text-left"
        >
          <div className="overflow-hidden">
            <button
              type="button"
              onClick={() => setExpandedOpen(true)}
              className={cn(
                "mussy-focus-ring block max-w-full truncate text-left text-[17px] font-bold tracking-tight text-[var(--rp-text)] transition-colors hover:text-[var(--accent)]",
                metaMotionClass,
              )}
            >
              {formatCollabText(currentTrack.title)}
            </button>
          </div>
          <div className="overflow-hidden">
            <div
              className={cn(
                "flex min-w-0 items-center gap-1.5 text-[13px] text-[var(--rp-text-secondary)] animate-track-slot-stagger",
                metaMotionClass,
              )}
            >
              <ArtistCredits
                artistName={currentTrack.artistName}
                albumTitle={currentTrack.albumTitle}
                trackTitle={currentTrack.title}
                className="truncate font-medium"
                linkClassName="hover:text-[var(--rp-text)]"
              />
              {currentTrack.albumTitle && !albumIsArtistCredits ? (
                <>
                  <span aria-hidden="true" className="shrink-0 opacity-45">
                    ·
                  </span>
                  <span className="truncate text-[12px] text-[var(--rp-text-muted)]">
                    {currentTrack.albumTitle}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            aria-label={t.lyrics}
            title={t.lyrics}
            onClick={() => onSwitchTab("lyrics")}
            className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--rp-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)] active:scale-90"
          >
            <Mic2 size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label={t.queue}
            title={t.queue}
            onClick={() => onSwitchTab("queue")}
            className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--rp-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)] active:scale-90"
          >
            <ListMusic size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label={isLiked ? "Remove from liked" : "Save to liked"}
            aria-pressed={isLiked}
            onClick={() => toggleLike(currentTrack)}
            className={cn(
              "mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] hover:bg-[var(--rp-surface-hover)] active:scale-90",
              isLiked
                ? "text-[var(--accent)]"
                : "text-[var(--rp-text-secondary)] hover:text-[var(--rp-text)]",
            )}
          >
            <Heart
              size={15}
              strokeWidth={1.75}
              fill={isLiked ? "currentColor" : "none"}
              className={isLiked ? "animate-heart-pop" : undefined}
            />
          </button>
          <button
            type="button"
            aria-label={t.artistTab}
            title={t.artistTab}
            onClick={() => onSwitchTab("artist")}
            className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--rp-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)] active:scale-90"
          >
            <User size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label={t.openExpandedView}
            title={t.openExpandedView}
            onClick={() => setExpandedOpen(true)}
            className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[var(--rp-text-secondary)] transition-[color,background-color,transform] duration-[var(--duration-quick)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)] active:scale-90"
          >
            <Maximize2 size={14} strokeWidth={1.75} />
          </button>
        </div>

        <TrackHandoffBridge variant="panel" />

        {/* Live borderless synced lyric lines directly below */}
        {lyricPreview.current ? (
          <button
            type="button"
            onClick={() => onSwitchTab("lyrics")}
            className="mussy-focus-ring block w-full pt-1 text-left transition-opacity duration-[var(--duration-quick)] hover:opacity-90"
          >
            <div key={lyricPreview.current} className="animate-lyric-line space-y-1.5">
              <p className="line-clamp-3 text-[15px] font-semibold leading-snug text-[var(--rp-text)]">
                {lyricPreview.current}
              </p>
              {lyricPreview.next ? (
                <p className="line-clamp-2 text-[13px] font-medium leading-snug text-[var(--rp-text-muted)]">
                  {lyricPreview.next}
                </p>
              ) : null}
            </div>
          </button>
        ) : (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {currentTrack.mood ? (
              <span className="rounded-full border border-[var(--rp-border)] bg-[var(--rp-surface)] px-2 py-0.5 text-[10.5px] text-[var(--rp-text-secondary)]">
                {currentTrack.mood}
              </span>
            ) : null}
            <span className="font-mono-time rounded-full border border-[var(--rp-border)] bg-[var(--rp-surface)] px-2 py-0.5 text-[10.5px] text-[var(--rp-text-secondary)]">
              {formatDuration(displayDurationSec)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function ArtistTabContent() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const requestSeek = usePlayerStore((s) => s.requestSeek);
  const { t } = useTranslation();

  if (!currentTrack) {
    return (
      <StateCard
        icon={Disc3}
        title={t.noActiveTrack}
        description={t.noActiveTrackDesc}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-[12px] border border-[var(--rp-border)] bg-[var(--rp-surface)] p-4 backdrop-blur-md">
        <p className="text-[11px] uppercase tracking-[0.06em] text-[var(--rp-text-muted)]">
          {t.artistCredit}
        </p>
        <p className="text-[16px] font-medium text-[var(--rp-text)]">
          {currentTrack.artistName}
        </p>
        <p className="text-[13px] leading-relaxed text-[var(--rp-text-secondary)]">
          {currentTrack.artistBio?.trim() || t.artistBioFallback}
        </p>
      </div>

      {currentTrack.albumTitle ? (
        <div className="space-y-1 rounded-[12px] border border-[var(--rp-border)] bg-[var(--rp-surface)] p-4 backdrop-blur-md">
          <p className="text-[11px] text-[var(--rp-text-muted)]">{t.releaseLabel}</p>
          <p className="text-[14px] font-medium text-[var(--rp-text)]">
            {currentTrack.albumTitle}
          </p>
        </div>
      ) : null}

      <Button
        variant="secondary"
        size="sm"
        className="w-full"
        onClick={() => requestSeek(0)}
      >
        {t.playTrackFromStart}
      </Button>
    </div>
  );
}

export function RightPanel() {
  const open = useUIStore((s) => s.rightPanelOpen);
  const activeTab = useUIStore((s) => s.rightPanelTab);
  const setOpen = useUIStore((s) => s.setRightPanelOpen);
  const openTab = useUIStore((s) => s.openRightPanelTab);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const { t } = useTranslation();
  const [visible, setVisible] = useState(open);

  if (open && !visible) {
    setVisible(true);
  }

  useEffect(() => {
    if (open || !visible) return;
    const timer = window.setTimeout(() => setVisible(false), 260);
    return () => window.clearTimeout(timer);
  }, [open, visible]);

  const tabs: Array<{ id: RightPanelTab; label: string }> = [
    { id: "now-playing", label: t.nowPlaying },
    { id: "queue", label: t.queue },
    { id: "lyrics", label: t.lyrics },
    { id: "artist", label: t.artistTab },
  ];

  if (!visible) {
    return null;
  }

  const safeCover = upgradeArtworkUrl(currentTrack?.coverUrl);
  const hasPosterBackdrop = Boolean(currentTrack && safeCover);
  const immersiveTheme = hasPosterBackdrop || (activeTab === "now-playing" && Boolean(currentTrack));

  return (
    <aside
      role={open ? "complementary" : undefined}
      aria-label={open ? "Context panel" : undefined}
      aria-hidden={!open || undefined}
      data-state={open ? "open" : "closed"}
      onAnimationEnd={(e) => {
        if (!open && e.target === e.currentTarget) {
          setVisible(false);
        }
      }}
      className={cn(
        "fixed inset-x-0 top-9 bottom-[120px] z-30 flex flex-col overflow-hidden border-l border-[var(--border-hairline)] backdrop-blur-2xl md:sticky md:inset-x-auto md:top-9 md:right-auto md:bottom-auto md:z-auto md:h-[calc(100dvh-2.25rem)] md:w-[268px] md:shrink-0 md:pb-[88px] lg:w-[300px] xl:w-[320px]",
        open ? "animate-panel-enter" : "animate-panel-exit pointer-events-none md:border-l-0",
        immersiveTheme
          ? "bg-[var(--rp-bg)] p-0 text-[var(--rp-text)]"
          : "bg-[var(--bg-rail)] p-0",
      )}
    >
      <div
        className={cn(
          "flex h-full w-full flex-col md:w-[268px] md:shrink-0 lg:w-[300px] xl:w-[320px]",
          !immersiveTheme && "p-4",
        )}
      >
        {immersiveTheme ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
          >
            <AmbientCoverCrossfade
              coverUrl={safeCover}
              drift="subtle"
              pauseWhenExpanded
              opacityClassName="opacity-[var(--rp-cover-opacity)]"
              className="absolute -inset-[16%] bg-cover bg-center blur-[38px] saturate-[185%] brightness-[1.1]"
            />
            <div
              className="absolute inset-0"
              style={{ background: "var(--rp-overlay)" }}
            />
          </div>
        ) : null}

        <div
          className={cn(
            "flex items-center justify-between gap-2 pb-3 border-b",
            immersiveTheme
              ? "z-10 border-[var(--rp-border)] bg-[var(--rp-header-bg)] px-3 pt-3 backdrop-blur-md"
              : "border-[var(--border-hairline)]",
          )}
        >
          <div
            role="tablist"
            aria-label="Context views"
            className="flex items-center gap-1 overflow-x-auto px-1 -mx-1 py-1 -my-1"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`right-panel-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`right-panel-panel-${tab.id}`}
                  onClick={() => openTab(tab.id)}
                  className={cn(
                    "mussy-focus-ring rounded-[8px] px-2 py-1 text-[12px] font-medium whitespace-nowrap transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] active:scale-95",
                    immersiveTheme
                      ? selected
                        ? "bg-[var(--rp-surface-active)] text-[var(--rp-text)]"
                        : "text-[var(--rp-text-muted)] hover:text-[var(--rp-text)]"
                      : selected
                        ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close context panel"
            className={cn(
              "mussy-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-[color,background-color,transform] duration-[var(--duration-quick)] ease-[var(--ease-spring-snap)] hover:scale-108 active:scale-90",
              immersiveTheme
                ? "bg-[var(--rp-close-bg)] text-[var(--rp-text-secondary)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
            )}
          >
            {immersiveTheme ? (
              <ChevronRight size={16} strokeWidth={1.75} />
            ) : (
              <X size={16} strokeWidth={1.5} />
            )}
          </button>
        </div>

        <div
          role="tabpanel"
          id={`right-panel-panel-${activeTab}`}
          aria-labelledby={`right-panel-tab-${activeTab}`}
          className={cn(
            "flex-1 overflow-y-auto",
            immersiveTheme ? "mt-0" : "mt-4",
          )}
        >
          <div
            key={activeTab}
            className={cn(
              "animate-page-enter h-full",
              immersiveTheme && activeTab !== "now-playing" ? "p-4" : undefined,
            )}
          >
            {activeTab === "queue" ? (
              <QueuePanelView tone={immersiveTheme ? "panel" : "theme"} />
            ) : null}
            {activeTab === "lyrics" ? (
              <LyricsPanelView tone={immersiveTheme ? "panel" : "theme"} />
            ) : null}
            {activeTab === "now-playing" ? (
              <NowPlayingTabContent onSwitchTab={openTab} />
            ) : null}
            {activeTab === "artist" ? <ArtistTabContent /> : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
