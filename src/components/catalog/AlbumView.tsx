"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Clock3,
  Disc3,
  Heart,
  ListMusic,
  ListPlus,
  ListStart,
  Mic2,
  Pause,
  Play,
  Share2,
  Shuffle,
} from "lucide-react";
import { ArtistCredits } from "@/components/catalog/ArtistCredits";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { Button } from "@/components/ui/Button";
import { TrackRowSkeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { Link, useRouter, useSearchParams } from "@/lib/router";
import {
  getCachedAlbumTracks,
  getCanonicalAlbumKey,
  type AlbumReleaseType,
} from "@/lib/utils/album-route";
import { formatCollabText } from "@/lib/utils/artist-credits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

interface AlbumViewProps {
  albumId: string;
}

function formatTotalDuration(totalSec: number, isVi: boolean): string | null {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return null;
  const rounded = Math.round(totalSec);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hours > 0) {
    return isVi
      ? `${hours} giờ ${mins} phút`
      : `${hours} hr ${mins} min`;
  }
  if (mins > 0) {
    return isVi
      ? `${mins} phút${secs > 0 ? ` ${secs} giây` : ""}`
      : `${mins} min${secs > 0 ? ` ${secs} sec` : ""}`;
  }
  return isVi ? `${secs} giây` : `${secs} sec`;
}

function formatReleaseTypeLabel(type: AlbumReleaseType, isVi: boolean): string {
  if (type === "ep") return "EP";
  if (type === "single") return isVi ? "Đĩa đơn" : "Single";
  return "Album";
}

export function AlbumView({ albumId }: AlbumViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language, t } = useTranslation();
  const isVi = language === "vi";
  const { toast } = useToast();

  const decodedParamId = useMemo(() => {
    try {
      return decodeURIComponent(albumId);
    } catch {
      return albumId;
    }
  }, [albumId]);

  const rawTitle = searchParams?.get("title")?.trim() || "";
  const rawArtist = searchParams?.get("artist")?.trim() || "";
  const rawArtistId = searchParams?.get("artistId")?.trim() || null;
  const rawBrowseId = searchParams?.get("browseId")?.trim() || null;
  const rawPlaylistId = searchParams?.get("playlistId")?.trim() || null;
  const rawCover = searchParams?.get("cover")?.trim() || null;
  const rawYear = searchParams?.get("year")?.trim() || null;
  const rawTypeParam = searchParams?.get("type");
  const rawType: AlbumReleaseType =
    rawTypeParam === "ep" || rawTypeParam === "single" || rawTypeParam === "album"
      ? rawTypeParam
      : "album";

  const hydrate = useUserLibraryStore((s) => s.hydrate);
  const savedAlbums = useUserLibraryStore((s) => s.savedAlbums);
  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const toggleSaveAlbum = useUserLibraryStore((s) => s.toggleSaveAlbum);
  const createPlaylistWithTracks = useUserLibraryStore(
    (s) => s.createPlaylistWithTracks,
  );

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const savedEntry = useMemo(() => {
    const normTitle = rawTitle.toLowerCase();
    const normArtist = rawArtist.toLowerCase();
    return (
      savedAlbums.find((item) => {
        if (item.id === decodedParamId) return true;
        if (rawBrowseId && item.browseId === rawBrowseId) return true;
        if (rawPlaylistId && item.playlistId === rawPlaylistId) return true;
        if (normTitle && item.title.trim().toLowerCase() === normTitle) {
          return !normArtist || item.artistName.trim().toLowerCase() === normArtist;
        }
        return false;
      }) ?? null
    );
  }, [decodedParamId, rawArtist, rawBrowseId, rawPlaylistId, rawTitle, savedAlbums]);

  const albumTitle = rawTitle || savedEntry?.title || decodedParamId;
  const artistName = rawArtist || savedEntry?.artistName || "";
  const artistId = rawArtistId || savedEntry?.artistId || null;
  const browseId =
    rawBrowseId ||
    savedEntry?.browseId ||
    (decodedParamId.startsWith("MPRE") ? decodedParamId : null);
  const playlistId =
    rawPlaylistId ||
    savedEntry?.playlistId ||
    (decodedParamId.startsWith("VL") || decodedParamId.startsWith("OLAK")
      ? decodedParamId
      : null);
  const releaseType =
    rawTypeParam === "ep" || rawTypeParam === "single" || rawTypeParam === "album"
      ? rawTypeParam
      : savedEntry?.type ?? rawType;

  const canonicalKey = useMemo(
    () =>
      getCanonicalAlbumKey({
        id: decodedParamId,
        browseId,
        playlistId,
        title: albumTitle,
        artistName,
      }),
    [albumTitle, artistName, browseId, decodedParamId, playlistId],
  );

  const initialTracks = useMemo(
    () =>
      savedEntry?.tracks.length
        ? savedEntry.tracks
        : getCachedAlbumTracks(canonicalKey) ?? [],
    [canonicalKey, savedEntry],
  );

  const [tracks, setTracks] = useState<PlayerTrack[]>(initialTracks);
  const [loading, setLoading] = useState(initialTracks.length === 0);
  const [reloadSeq, setReloadSeq] = useState(0);

  const inferredTrackYear = useMemo(
    () => tracks.find((tr) => tr.releaseYear)?.releaseYear ?? null,
    [tracks],
  );
  const releaseYear = rawYear || savedEntry?.year || inferredTrackYear || null;

  useEffect(() => {
    setTracks(initialTracks);
    setLoading(initialTracks.length === 0);
  }, [initialTracks]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadAlbumTracks() {
      if (initialTracks.length === 0) {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams();
        if (browseId) params.set("browseId", browseId);
        if (playlistId) params.set("playlistId", playlistId);
        if (artistName) params.set("artistName", artistName);
        if (albumTitle) params.set("albumTitle", albumTitle);
        if (rawCover) params.set("coverUrl", rawCover);

        const res = await fetch(`/api/artists/release?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json().catch(() => null)) as {
          data?: { tracks?: PlayerTrack[] };
        } | null;
        if (!active) return;
        const fetched = json?.data?.tracks ?? [];
        if (fetched.length > 0) {
          setTracks(fetched);
        }
      } catch {
        // Keep initialTracks / saved tracks if network fetch fails or aborts
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAlbumTracks();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    albumTitle,
    artistName,
    browseId,
    initialTracks.length,
    playlistId,
    rawCover,
    reloadSeq,
  ]);

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const enqueueNext = usePlayerStore((s) => s.enqueueNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const openRightPanelTab = useUIStore((s) => s.openRightPanelTab);

  const heroCoverRaw =
    rawCover || savedEntry?.coverUrl || tracks[0]?.coverUrl || null;
  const heroCoverUrl =
    upgradeArtworkUrl(heroCoverRaw, { mode: "cover", size: 800 }) ??
    heroCoverRaw;
  const ambientCoverUrl =
    upgradeArtworkUrl(heroCoverRaw, { mode: "ambient" }) ?? heroCoverUrl;
  const thumbCoverUrl =
    upgradeArtworkUrl(heroCoverRaw, { mode: "thumb", size: 544 }) ??
    heroCoverRaw;

  const effectiveArtistName =
    artistName || tracks[0]?.artistName || (isVi ? "Nghệ sĩ" : "Artist");
  const effectiveArtistHref = `/artist/${encodeURIComponent(
    artistId || tracks[0]?.artistId || effectiveArtistName,
  )}`;

  const totalDurationSec = useMemo(
    () =>
      tracks.reduce(
        (sum, tr) => sum + (tr.durationSec > 0 ? tr.durationSec : 0),
        0,
      ),
    [tracks],
  );
  const totalDurationLabel = formatTotalDuration(totalDurationSec, isVi);

  const isAlbumActivePlaying = Boolean(
    currentTrackId &&
      tracks.some((tr) => tr.id === currentTrackId) &&
      (status === "playing" ||
        status === "loading" ||
        status === "buffering" ||
        status === "retrying"),
  );

  const isSaved = Boolean(savedEntry);

  const handlePlayAll = (shuffleMode = false) => {
    if (tracks.length === 0) return;
    if (!shuffleMode && isAlbumActivePlaying) {
      togglePlayPause();
      return;
    }
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    const startIdx = shuffleMode
      ? Math.floor(Math.random() * tracks.length)
      : 0;
    playTrack(tracks[startIdx]!, tracks, startIdx);
  };

  const handleToggleSaveAlbum = () => {
    const nowSaved = toggleSaveAlbum({
      id: canonicalKey,
      title: albumTitle,
      artistName: effectiveArtistName,
      artistId: artistId || tracks[0]?.artistId || null,
      type: releaseType,
      year: releaseYear,
      coverUrl: thumbCoverUrl,
      browseId,
      playlistId,
      tracks,
    });
    toast({
      title: nowSaved
        ? isVi
          ? `Đã lưu album "${albumTitle}" (${tracks.length} bài) vào thư viện`
          : `Saved "${albumTitle}" (${tracks.length} tracks) to library`
        : isVi
          ? `Đã bỏ lưu album "${albumTitle}"`
          : `Removed "${albumTitle}" from saved albums`,
      tone: nowSaved ? "positive" : "neutral",
    });
  };

  const handleQueueWholeAlbum = () => {
    if (tracks.length === 0) return;
    for (const track of tracks) {
      addToQueue(track);
    }
    toast({
      title: isVi
        ? `Đã thêm ${tracks.length} bài từ "${albumTitle}" vào hàng đợi`
        : `Added ${tracks.length} tracks from "${albumTitle}" to queue`,
      tone: "positive",
    });
  };

  const handleSaveAsPlaylist = () => {
    if (tracks.length === 0) return;
    const desc = effectiveArtistName
      ? `${formatReleaseTypeLabel(releaseType, isVi)} · ${effectiveArtistName}`
      : formatReleaseTypeLabel(releaseType, isVi);
    createPlaylistWithTracks(albumTitle, desc, tracks);
    toast({
      title: isVi
        ? `Đã tạo danh sách phát "${albumTitle}" (${tracks.length} bài)`
        : `Created playlist "${albumTitle}" (${tracks.length} tracks)`,
      tone: "positive",
    });
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
      }
      toast({
        title: isVi
          ? `Đã sao chép liên kết album "${albumTitle}"`
          : `Copied link to "${albumTitle}"`,
        tone: "positive",
      });
    } catch {
      toast({
        title: isVi ? "Không thể sao chép liên kết" : "Could not copy link",
        tone: "negative",
      });
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Framed Glass Album Hero Stage */}
      <section className="mussy-frame relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-7">
        {ambientCoverUrl ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none"
          >
            <img
              src={ambientCoverUrl}
              alt=""
              referrerPolicy="no-referrer"
              onLoad={handleArtworkImgLoad}
              onError={handleArtworkImgError}
              className="h-full w-full scale-115 object-cover opacity-25 blur-[42px] saturate-[155%]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(155deg, transparent 0%, color-mix(in srgb, var(--bg-card) 72%, transparent) 100%)",
              }}
            />
          </div>
        ) : null}

        {/* Top Navigation Row */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="mussy-focus-ring inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} strokeWidth={1.75} />
            <span>{t.back}</span>
          </button>

          {effectiveArtistName ? (
            <Link
              href={effectiveArtistHref}
              className="mussy-focus-ring inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <span className="max-w-[200px] truncate">
                {effectiveArtistName}
              </span>
            </Link>
          ) : null}
        </div>

        {/* Main Album Cover + Metadata + Action Cluster */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-7">
          <div className="h-44 w-44 shrink-0 overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.55)] sm:h-52 sm:w-52">
            {heroCoverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroCoverUrl}
                alt={albumTitle}
                referrerPolicy="no-referrer"
                onLoad={handleArtworkImgLoad}
                onError={handleArtworkImgError}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Disc3 size={56} strokeWidth={1.25} className="text-[var(--text-muted)]" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1.5">
              <p className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                {formatReleaseTypeLabel(releaseType, isVi)}
                {releaseYear ? ` · ${releaseYear}` : ""}
              </p>

              <h1 className="text-2xl font-bold tracking-[-0.025em] leading-[1.1] text-[var(--text-primary)] sm:text-4xl lg:text-[42px]">
                {albumTitle}
              </h1>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[13.5px] text-[var(--text-secondary)]">
                <Link
                  href={effectiveArtistHref}
                  className="mussy-focus-ring font-medium text-[var(--text-primary)] hover:underline"
                >
                  {effectiveArtistName}
                </Link>
                <span aria-hidden="true" className="text-[var(--text-muted)]">
                  ·
                </span>
                <span className="font-mono-time text-[13px] text-[var(--text-muted)]">
                  {loading
                    ? isVi
                      ? "Đang tải danh sách bài..."
                      : "Loading tracks..."
                    : `${tracks.length} ${
                        isVi
                          ? t.songsFullUnit
                          : tracks.length === 1
                            ? "track"
                            : "tracks"
                      }`}
                </span>
                {totalDurationLabel ? (
                  <>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">
                      ·
                    </span>
                    <span className="font-mono-time text-[13px] text-[var(--text-muted)]">
                      {totalDurationLabel}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button
                type="button"
                variant="accent"
                size="md"
                disabled={tracks.length === 0}
                onClick={() => handlePlayAll(false)}
                className="h-10 gap-2 rounded-[10px] px-5"
              >
                {isAlbumActivePlaying ? (
                  <Pause size={16} strokeWidth={2} fill="currentColor" />
                ) : (
                  <Play size={16} strokeWidth={2} fill="currentColor" />
                )}
                <span>
                  {isAlbumActivePlaying
                    ? isVi
                      ? "Tạm dừng"
                      : "Pause"
                    : isVi
                      ? "Phát toàn bộ"
                      : "Play all"}
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={tracks.length === 0}
                onClick={() => handlePlayAll(true)}
                className="h-10 gap-2 rounded-[10px] px-4"
              >
                <Shuffle size={15} strokeWidth={1.75} />
                <span>{t.shuffle}</span>
              </Button>

              <button
                type="button"
                aria-pressed={isSaved}
                disabled={tracks.length === 0 && !isSaved}
                onClick={handleToggleSaveAlbum}
                className={cn(
                  "mussy-focus-ring inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border px-4 text-[13.5px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
                  isSaved
                    ? "border-[var(--accent)]/45 bg-[var(--accent)]/12 text-[var(--accent)] hover:bg-[var(--accent)]/18"
                    : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-raised)]",
                )}
              >
                {isSaved ? (
                  <BookmarkCheck size={16} strokeWidth={1.75} />
                ) : (
                  <BookmarkPlus size={16} strokeWidth={1.75} />
                )}
                <span>{isSaved ? t.savedAlbum : t.saveAlbum}</span>
              </button>

              <button
                type="button"
                aria-label={
                  isVi ? "Thêm cả album vào hàng đợi" : "Add album to queue"
                }
                title={
                  isVi ? "Thêm cả album vào hàng đợi" : "Add album to queue"
                }
                disabled={tracks.length === 0}
                onClick={handleQueueWholeAlbum}
                className="mussy-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40"
              >
                <ListPlus size={17} strokeWidth={1.6} />
              </button>

              <button
                type="button"
                aria-label={t.saveAsPlaylist}
                title={t.saveAsPlaylist}
                disabled={tracks.length === 0}
                onClick={handleSaveAsPlaylist}
                className="mussy-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40"
              >
                <ListMusic size={17} strokeWidth={1.6} />
              </button>

              <button
                type="button"
                aria-label={isVi ? "Chia sẻ album" : "Share album"}
                title={isVi ? "Chia sẻ album" : "Share album"}
                onClick={() => void handleShare()}
                className="mussy-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <Share2 size={16} strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Numbered Album Tracklist */}
      <section aria-label={isVi ? "Danh sách bài hát trong album" : "Album tracklist"} className="space-y-2">
        {loading && tracks.length === 0 ? (
          <TrackRowSkeleton count={8} bare />
        ) : tracks.length === 0 ? (
          <StateCard
            icon={Disc3}
            title={isVi ? "Chưa tải được danh sách bài hát" : "Could not load album tracks"}
            description={
              isVi
                ? "Không lấy được danh sách bài đầy đủ cho album này lúc này."
                : "Could not retrieve the full tracklist for this release right now."
            }
            actionLabel={t.retry}
            onAction={() => setReloadSeq((k) => k + 1)}
          />
        ) : (
          <div className="space-y-1">
            {/* Clean Column Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-3 pb-2 text-[12px] text-[var(--text-muted)]">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <span className="font-mono-time w-8 text-center">#</span>
                <span>{isVi ? "Bài hát" : "Track"}</span>
              </div>
              <div className="flex shrink-0 items-center pr-1">
                <span className="flex w-12 items-center justify-end" title={isVi ? "Thời lượng" : "Duration"}>
                  <Clock3 size={14} strokeWidth={1.5} />
                </span>
              </div>
            </div>

            <div className="space-y-0.5 pt-1">
              {tracks.map((track, idx) => {
                const isActive = currentTrackId === track.id;
                const isPlaying =
                  isActive &&
                  (status === "playing" ||
                    status === "loading" ||
                    status === "buffering" ||
                    status === "retrying");
                const isLiked = likedTracks.some((item) => item.id === track.id);

                const handleRowPlay = () => {
                  if (isActive) {
                    togglePlayPause();
                    return;
                  }
                  playTrack(track, tracks, idx);
                };

                return (
                  <div
                    key={`${track.id}-${idx}`}
                    role="button"
                    tabIndex={0}
                    style={{ "--stagger-i": Math.min(idx, 12) } as CSSProperties}
                    onClick={handleRowPlay}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleRowPlay();
                      }
                    }}
                    onContextMenu={(e) =>
                      openTrackContextMenu(e, { track, queue: tracks, index: idx })
                    }
                    className={cn(
                      "mussy-focus-ring animate-stagger-item group flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 transition-colors duration-150",
                      isActive
                        ? "bg-[var(--bg-raised)]"
                        : "hover:bg-[var(--bg-card)]",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      {/* Number / Play swap column */}
                      <button
                        type="button"
                        aria-label={
                          isPlaying
                            ? `${isVi ? "Tạm dừng" : "Pause"} ${track.title}`
                            : `${t.play} ${track.title}`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRowPlay();
                        }}
                        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px]"
                      >
                        <span
                          className={cn(
                            "font-mono-time text-[13px] transition-opacity duration-150",
                            isActive
                              ? "opacity-0"
                              : "text-[var(--text-muted)] group-hover:opacity-0 group-focus-within:opacity-0",
                          )}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={cn(
                            "absolute inset-0 flex items-center justify-center transition-opacity duration-150",
                            isActive
                              ? "opacity-100 text-[var(--accent)]"
                              : "opacity-0 text-[var(--text-primary)] group-hover:opacity-100 group-focus-within:opacity-100",
                          )}
                        >
                          {isPlaying ? (
                            <Pause size={15} strokeWidth={1.75} fill="currentColor" />
                          ) : (
                            <Play size={15} strokeWidth={1.75} fill="currentColor" />
                          )}
                        </span>
                      </button>

                      {/* Title + Featured Artists (no redundant album name repeat) */}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-[14.5px] font-medium leading-[1.3]",
                            isActive
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-primary)]",
                          )}
                        >
                          {formatCollabText(track.title)}
                        </p>
                        <div className="truncate text-[12.5px] text-[var(--text-secondary)]">
                          <ArtistCredits
                            artistName={track.artistName || effectiveArtistName}
                            albumTitle={albumTitle}
                            trackTitle={track.title}
                            stopPropagation
                            className="truncate"
                            linkClassName="hover:text-[var(--text-primary)]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right Metadata + Quiet Actions */}
                    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                      <span className="font-mono-time mr-1 w-12 text-right text-[12.5px] text-[var(--text-muted)]">
                        {track.durationSec > 0
                          ? formatDuration(track.durationSec)
                          : "--:--"}
                      </span>

                      <button
                        type="button"
                        title={isLiked ? t.unlike : t.like}
                        aria-label={
                          isLiked
                            ? `Remove ${track.title} from liked`
                            : `Like ${track.title}`
                        }
                        aria-pressed={isLiked}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(track);
                        }}
                        className={cn(
                          "mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors duration-150 hover:bg-[var(--bg-raised)]",
                          isLiked
                            ? "text-[var(--accent)] opacity-100"
                            : "text-[var(--text-muted)] opacity-60 hover:text-[var(--text-primary)] group-hover:opacity-100",
                        )}
                      >
                        <Heart
                          size={15}
                          strokeWidth={1.5}
                          fill={isLiked ? "currentColor" : "none"}
                        />
                      </button>

                      <button
                        type="button"
                        title={t.playNext}
                        aria-label={`${t.playNext}: ${track.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          enqueueNext(track);
                          toast({
                            title: isVi
                              ? `Sẽ phát tiếp: "${track.title}"`
                              : `Playing next: "${track.title}"`,
                            tone: "neutral",
                          });
                        }}
                        className="mussy-focus-ring hidden h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] opacity-60 transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] group-hover:opacity-100 sm:flex"
                      >
                        <ListStart size={15} strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        title={t.addToQueue}
                        aria-label={`${t.addToQueue}: ${track.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          addToQueue(track);
                          toast({
                            title: isVi
                              ? `Đã thêm "${track.title}" vào hàng đợi`
                              : `Added "${track.title}" to queue`,
                            tone: "neutral",
                          });
                        }}
                        className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] opacity-60 transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                      >
                        <ListPlus size={15} strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        title={t.openLyrics}
                        aria-label={`Open lyrics for ${track.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isActive) {
                            playTrack(track, tracks, idx);
                          }
                          openRightPanelTab("lyrics");
                        }}
                        className="mussy-focus-ring hidden h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] opacity-60 transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] group-hover:opacity-100 md:flex"
                      >
                        <Mic2 size={15} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Release Colophon */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-3 pt-4 text-[12.5px] text-[var(--text-muted)]">
              <span className="font-mono-time">
                {tracks.length} {isVi ? t.songsFullUnit : "tracks"}
                {totalDurationLabel ? ` · ${totalDurationLabel}` : ""}
                {releaseYear ? ` · ${releaseYear}` : ""}
              </span>
              {effectiveArtistName ? (
                <Link
                  href={effectiveArtistHref}
                  className="mussy-focus-ring font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                >
                  {isVi
                    ? `Xem trang ${effectiveArtistName} →`
                    : `More from ${effectiveArtistName} →`}
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
