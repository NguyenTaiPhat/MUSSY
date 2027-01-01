"use client";

import { useEffect, useState } from "react";
import {
  ChevronRight,
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  User,
  X,
} from "lucide-react";
import { Link } from "@/lib/router";
import {
  ArtistCredits,
  TrackTitleWithFeat,
} from "@/components/catalog/ArtistCredits";
import {
  AmbientCoverCrossfade,
  PosterCrossfade,
  getTrackMetaMotionClass,
  getTrackTransitionDirection,
} from "@/components/player/CrossfadeCover";
import type { ArtistProfile, ArtistSummary } from "@/lib/audio/artist-catalog";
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
import { buildAlbumHref } from "@/lib/utils/album-route";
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
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const { t } = useTranslation();
  const lyricPreview = useActiveSyncedLyricPreview(currentTrack);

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
      {/* Top Square Poster */}
      <div className="flex flex-col items-center">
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
      </div>

      {/* Track Metadata, Action Row & Borderless Live Animated Lyrics */}
      <div className="relative z-10 space-y-3">
        <div
          key={`rp-meta-${currentTrack.id}`}
          className="min-w-0 space-y-0.5 text-left"
        >
          <div className="overflow-hidden">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setExpandedOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setExpandedOpen(true);
                }
              }}
              className={cn(
                "mussy-focus-ring block max-w-full cursor-pointer truncate text-left text-[17px] font-bold tracking-tight text-[var(--rp-text)] transition-colors hover:text-[var(--accent)]",
                metaMotionClass,
              )}
            >
              <TrackTitleWithFeat title={currentTrack.title} stopPropagation />
            </div>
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
                  <Link
                    href={buildAlbumHref({
                      id: currentTrack.albumId,
                      title: currentTrack.albumTitle,
                      artistName: currentTrack.artistName,
                      artistId: currentTrack.artistId,
                      coverUrl: currentTrack.coverUrl,
                    })}
                    className="mussy-focus-ring truncate rounded-[4px] text-[12px] text-[var(--rp-text-muted)] hover:text-[var(--rp-text)] hover:underline"
                  >
                    {currentTrack.albumTitle}
                  </Link>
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

const artistSummaryCache = new Map<string, ArtistSummary | null>();

function formatSourceProviderLabel(
  provider: string | undefined,
  isVi: boolean,
): string {
  switch (provider) {
    case "local":
      return isVi ? "Nhạc cục bộ" : "Local file";
    case "youtube":
      return "YouTube Music";
    case "deezer":
      return "Deezer";
    case "itunes":
      return "iTunes";
    default:
      return "Mussy";
  }
}

function ArtistTabContent() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const requestSeek = usePlayerStore((s) => s.requestSeek);
  const progressDurationSec = usePlaybackProgressStore((s) => s.durationSec);
  const progressTrackId = usePlaybackProgressStore((s) => s.trackId);
  const { language, t } = useTranslation();
  const isVi = language === "vi";

  const credits = currentTrack
    ? parseTrackArtistCredits({
        artistName: currentTrack.artistName,
        albumTitle: currentTrack.albumTitle,
        trackTitle: currentTrack.title,
      })
    : null;
  const artists = credits?.artists ?? [];
  const primaryArtist = artists[0] ?? currentTrack?.artistName ?? "";
  const lookupKey = currentTrack
    ? currentTrack.artistId?.startsWith("UC")
      ? currentTrack.artistId
      : primaryArtist
    : "";

  const [artistSummary, setArtistSummary] = useState<ArtistSummary | null>(() =>
    lookupKey ? (artistSummaryCache.get(lookupKey) ?? null) : null,
  );
  const [loadingArtist, setLoadingArtist] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setBioExpanded(false);
    setAvatarFailed(false);

    if (!lookupKey) {
      setArtistSummary(null);
      setLoadingArtist(false);
      return;
    }

    if (artistSummaryCache.has(lookupKey)) {
      setArtistSummary(artistSummaryCache.get(lookupKey) ?? null);
      setLoadingArtist(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setLoadingArtist(true);
    setArtistSummary(null);

    void fetch(`/api/artists/${encodeURIComponent(lookupKey)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as Partial<ArtistProfile>;
        return data.artist ?? null;
      })
      .then((summary) => {
        if (!active) return;
        artistSummaryCache.set(lookupKey, summary);
        setArtistSummary(summary);
      })
      .catch(() => {
        if (!active) return;
        setArtistSummary(null);
      })
      .finally(() => {
        if (active) {
          setLoadingArtist(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [lookupKey]);

  const avatarUrl = upgradeArtworkUrl(artistSummary?.avatarUrl, {
    mode: "avatar",
    size: 160,
  });

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  if (!currentTrack) {
    return (
      <StateCard
        icon={Disc3}
        title={t.noActiveTrack}
        description={t.noActiveTrackDesc}
      />
    );
  }

  const displayDurationSec =
    progressTrackId === currentTrack.id && progressDurationSec > 0
      ? progressDurationSec
      : currentTrack.durationSec;

  const bioText =
    artistSummary?.bio?.trim() ||
    currentTrack.artistBio?.trim() ||
    t.artistBioFallback;
  const isLongBio = bioText.length > 200;
  const artistHref = `/artist/${encodeURIComponent(
    artistSummary?.browseId || lookupKey,
  )}`;
  const sourceLabel = formatSourceProviderLabel(
    currentTrack.sourceProvider,
    isVi,
  );

  return (
    <div className="space-y-4">
      {/* Artist Profile & Biography */}
      <div className="space-y-3 rounded-[12px] border border-[var(--rp-border)] bg-[var(--rp-surface)] p-4 backdrop-blur-md">
        <Link
          href={artistHref}
          className="mussy-focus-ring group flex items-center gap-3 rounded-[10px] transition-opacity hover:opacity-90"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--rp-border)] bg-[var(--bg-raised)]">
            {avatarUrl && !avatarFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={artistSummary?.name || primaryArtist}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <User size={22} className="text-[var(--rp-text-muted)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--rp-text-muted)]">
              {t.artistCredit}
            </p>
            <p className="truncate text-[15.5px] font-semibold text-[var(--rp-text)] group-hover:underline">
              {artistSummary?.name || primaryArtist}
            </p>
            {artistSummary?.subscriberCount ? (
              <p className="truncate text-[11.5px] text-[var(--rp-text-secondary)]">
                {artistSummary.subscriberCount}
              </p>
            ) : null}
          </div>
          <ChevronRight
            size={16}
            className="shrink-0 text-[var(--rp-text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--rp-text)]"
          />
        </Link>

        {artists.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1 text-[12px] text-[var(--rp-text-secondary)]">
            <span className="text-[var(--rp-text-muted)]">
              {isVi ? "Kết hợp:" : "Featuring:"}
            </span>
            <ArtistCredits
              artistName={currentTrack.artistName}
              albumTitle={currentTrack.albumTitle}
              trackTitle={currentTrack.title}
              linkClassName="hover:text-[var(--rp-text)]"
            />
          </div>
        ) : null}

        <div className="space-y-1.5 border-t border-[var(--rp-border)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--rp-text-muted)]">
              {isVi ? "Tiểu sử" : "Biography"}
            </p>
            {artistSummary?.bioSourceName ? (
              <span className="rounded-full border border-[var(--rp-border)] bg-[var(--rp-surface)] px-2 py-0.5 text-[10px] text-[var(--rp-text-muted)]">
                {artistSummary.bioSourceName}
              </span>
            ) : null}
          </div>

          {loadingArtist ? (
            <div className="space-y-2 py-1" aria-hidden="true">
              <div className="h-3 w-full animate-pulse rounded-full bg-current opacity-15" />
              <div className="h-3 w-[88%] animate-pulse rounded-full bg-current opacity-15" />
              <div className="h-3 w-[68%] animate-pulse rounded-full bg-current opacity-15" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <p
                className={cn(
                  "text-[12.5px] leading-relaxed text-[var(--rp-text-secondary)] whitespace-pre-line",
                  isLongBio && !bioExpanded && "line-clamp-5",
                )}
              >
                {bioText}
              </p>
              {isLongBio ? (
                <button
                  type="button"
                  onClick={() => setBioExpanded((prev) => !prev)}
                  className="mussy-focus-ring cursor-pointer text-[11.5px] font-semibold text-[var(--accent)] hover:underline"
                >
                  {bioExpanded
                    ? isVi
                      ? "Thu gọn"
                      : "Show less"
                    : isVi
                      ? "Xem thêm"
                      : "Show more"}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Track Information */}
      <div className="space-y-2.5 rounded-[12px] border border-[var(--rp-border)] bg-[var(--rp-surface)] p-4 backdrop-blur-md">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--rp-text-muted)]">
          {isVi ? "Thông tin bài hát" : "Track information"}
        </p>
        <dl className="space-y-2 text-[12.5px]">
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--rp-text-muted)]">
              {isVi ? "Bài hát" : "Title"}
            </dt>
            <dd className="min-w-0 text-right font-medium text-[var(--rp-text)]">
              {formatCollabText(currentTrack.title)}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--rp-text-muted)]">
              {isVi ? "Nghệ sĩ" : "Artists"}
            </dt>
            <dd className="min-w-0 text-right text-[var(--rp-text-secondary)]">
              <ArtistCredits
                artistName={currentTrack.artistName}
                albumTitle={currentTrack.albumTitle}
                trackTitle={currentTrack.title}
                linkClassName="hover:text-[var(--rp-text)]"
              />
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--rp-text-muted)]">
              {t.releaseLabel}
            </dt>
            <dd className="min-w-0 text-right font-medium text-[var(--rp-text)]">
              {currentTrack.albumTitle ? (
                <Link
                  href={buildAlbumHref({
                    id: currentTrack.albumId,
                    title: currentTrack.albumTitle,
                    artistName: currentTrack.artistName,
                    artistId: currentTrack.artistId,
                    coverUrl: currentTrack.coverUrl,
                  })}
                  className="mussy-focus-ring rounded-[4px] hover:underline"
                >
                  {currentTrack.albumTitle}
                </Link>
              ) : (
                isVi ? "Đĩa đơn" : "Single"
              )}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--rp-text-muted)]">
              {isVi ? "Thời lượng" : "Duration"}
            </dt>
            <dd className="font-mono-time text-right text-[var(--rp-text)]">
              {formatDuration(displayDurationSec)}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-[var(--rp-text-muted)]">
              {isVi ? "Nguồn phát" : "Source"}
            </dt>
            <dd className="text-right text-[var(--rp-text-secondary)]">
              {sourceLabel}
            </dd>
          </div>
          {currentTrack.mood ? (
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-[var(--rp-text-muted)]">
                {isVi ? "Tâm trạng" : "Mood"}
              </dt>
              <dd className="text-right text-[var(--rp-text-secondary)]">
                {currentTrack.mood}
              </dd>
            </div>
          ) : null}
          {currentTrack.bpm ? (
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-[var(--rp-text-muted)]">BPM</dt>
              <dd className="font-mono-time text-right text-[var(--rp-text-secondary)]">
                {currentTrack.bpm}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <Button
        variant="secondary"
        size="sm"
        className="w-full"
        onClick={() => {
          requestSeek(0);
          const playerState = usePlayerStore.getState();
          if (playerState.status !== "playing") {
            playerState.setStatus("playing");
          }
        }}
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
        "mussy-dock-glass fixed inset-x-0 top-9 bottom-[120px] z-30 flex flex-col overflow-hidden border-l border-[var(--border-hairline)] md:sticky md:inset-x-auto md:top-9 md:right-auto md:bottom-auto md:z-auto md:h-[calc(100dvh-2.25rem)] md:w-[268px] md:shrink-0 md:pb-[88px] lg:w-[300px] xl:w-[320px]",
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
