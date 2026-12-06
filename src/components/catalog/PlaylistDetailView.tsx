"use client";

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import {
  ArrowLeft,
  Check,
  Clock,
  Disc3,
  Heart,
  Link2,
  ListMusic,
  ListPlus,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import {
  formatPlaylistTotalDuration,
  getPlaylistCovers,
  PlaylistArtwork,
} from "@/components/catalog/PlaylistArtwork";
import { TrackRow } from "@/components/catalog/TrackRow";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useOptionalToast } from "@/components/ui/ToastProvider";
import type { YtmPlaylistSummary } from "@/lib/desktop/tauri-bridge";
import { Link } from "@/lib/router";
import { parseTrackArtistCredits } from "@/lib/utils/artist-credits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import {
  useUserLibraryStore,
  type LocalPlaylist,
} from "@/stores/user-library-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";
import type { PlayerTrack } from "@/types/player";

export interface LocalPlaylistDetailProps {
  playlist: LocalPlaylist;
  onBack: () => void;
  onDeleted?: () => void;
}

export function LocalPlaylistDetailView({
  playlist,
  onBack,
  onDeleted,
}: LocalPlaylistDetailProps) {
  const { language, t } = useTranslation();
  const isVi = language !== "en";
  const toastCtx = useOptionalToast();

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const importedTracks = useUserLibraryStore((s) => s.importedTracks);
  const localTracks = useUserLibraryStore((s) => s.localTracks);
  const recentlyPlayed = useUserLibraryStore((s) => s.recentlyPlayed);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const renamePlaylist = useUserLibraryStore((s) => s.renamePlaylist);
  const addTrackToPlaylist = useUserLibraryStore((s) => s.addTrackToPlaylist);
  const addTracksToPlaylist = useUserLibraryStore((s) => s.addTracksToPlaylist);
  const removeTrackFromPlaylist = useUserLibraryStore(
    (s) => s.removeTrackFromPlaylist,
  );
  const deletePlaylist = useUserLibraryStore((s) => s.deletePlaylist);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(playlist.title);
  const [editDesc, setEditDesc] = useState(playlist.description);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");

  useEffect(() => {
    setEditTitle(playlist.title);
    setEditDesc(playlist.description);
    setEditing(false);
    setConfirmDelete(false);
  }, [playlist.id, playlist.title, playlist.description]);

  const tracks = playlist.tracks;
  const ambientCoverUrl = getPlaylistCovers(tracks, null, 600)[0] ?? null;
  const totalDurationLabel = useMemo(
    () => formatPlaylistTotalDuration(tracks, isVi),
    [isVi, tracks],
  );

  const isPlaylistActivePlaying = Boolean(
    currentTrackId &&
      tracks.some((tr) => tr.id === currentTrackId) &&
      (status === "playing" ||
        status === "loading" ||
        status === "buffering" ||
        status === "retrying"),
  );

  const notify = (title: string, tone: "neutral" | "positive" | "negative" = "positive") => {
    toastCtx?.toast({ title, tone });
  };

  const handlePlayAll = (shuffleMode = false) => {
    if (tracks.length === 0) return;
    if (!shuffleMode && isPlaylistActivePlaying) {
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

  const handleQueuePlaylist = () => {
    if (tracks.length === 0) return;
    for (const track of tracks) {
      addToQueue(track);
    }
    notify(
      isVi
        ? `Đã thêm ${tracks.length} bài từ "${playlist.title}" vào hàng đợi`
        : `Added ${tracks.length} tracks from "${playlist.title}" to queue`,
    );
  };

  const handleSaveMeta = (e: FormEvent) => {
    e.preventDefault();
    const clean = editTitle.trim();
    if (!clean) return;
    renamePlaylist(playlist.id, clean, editDesc);
    setEditing(false);
    notify(
      isVi ? `Đã cập nhật "${clean}"` : `Updated "${clean}"`,
    );
  };

  const handleDeletePlaylist = () => {
    deletePlaylist(playlist.id);
    notify(
      isVi
        ? `Đã xóa danh sách phát "${playlist.title}"`
        : `Deleted playlist "${playlist.title}"`,
      "neutral",
    );
    onDeleted?.();
    onBack();
  };

  const availableSuggestions = useMemo(() => {
    const existingIds = new Set(tracks.map((tr) => tr.id));
    const seen = new Set<string>();
    const pool: PlayerTrack[] = [];
    for (const tr of [
      ...likedTracks,
      ...importedTracks,
      ...localTracks,
      ...recentlyPlayed,
    ]) {
      if (existingIds.has(tr.id) || seen.has(tr.id)) continue;
      seen.add(tr.id);
      pool.push(tr);
    }
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return pool.slice(0, 12);
    return pool
      .filter(
        (tr) =>
          tr.title.toLowerCase().includes(q) ||
          tr.artistName.toLowerCase().includes(q) ||
          (tr.albumTitle?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 20);
  }, [importedTracks, likedTracks, localTracks, pickerQuery, recentlyPlayed, tracks]);

  return (
    <div className="space-y-8 pb-12">
      {/* Glass Playlist Hero */}
      <section className="mussy-frame relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-7">
        {ambientCoverUrl ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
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
                  "linear-gradient(155deg, transparent 0%, color-mix(in srgb, var(--bg-card) 74%, transparent) 100%)",
              }}
            />
          </div>
        ) : null}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mussy-focus-ring inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} strokeWidth={1.75} />
            <span>{isVi ? "Quay lại Thư viện" : "Back to Library"}</span>
          </button>

          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
            {isVi ? "Danh sách phát cá nhân" : "Personal playlist"}
          </span>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-7">
          <div className="h-44 w-44 shrink-0 overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.55)] sm:h-52 sm:w-52">
            <PlaylistArtwork
              tracks={tracks}
              title={playlist.title}
              size="hero"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            {editing ? (
              <form onSubmit={handleSaveMeta} className="space-y-2.5">
                <input
                  type="text"
                  autoFocus
                  aria-label="Edit playlist title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder={t.playlistNamePlaceholder}
                  className="mussy-focus-ring h-10 w-full max-w-md rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[16px] font-semibold text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  aria-label="Edit playlist description"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder={
                    isVi ? "Thêm mô tả ngắn (tùy chọn)..." : "Add a short description (optional)..."
                  }
                  className="mussy-focus-ring h-9 w-full max-w-md rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] text-[var(--text-secondary)]"
                />
                <div className="flex items-center gap-2">
                  <Button type="submit" variant="accent" size="sm">
                    <Check size={14} />
                    <span>{isVi ? "Lưu thay đổi" : "Save changes"}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditTitle(playlist.title);
                      setEditDesc(playlist.description);
                      setEditing(false);
                    }}
                  >
                    {t.cancel}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                  {t.playlists}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-[-0.025em] leading-[1.1] text-[var(--text-primary)] sm:text-4xl lg:text-[40px]">
                    {playlist.title}
                  </h1>
                  <button
                    type="button"
                    aria-label={isVi ? "Chỉnh sửa danh sách phát" : "Edit playlist"}
                    title={isVi ? "Đổi tên / mô tả" : "Rename / edit description"}
                    onClick={() => setEditing(true)}
                    className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil size={14} strokeWidth={1.6} />
                  </button>
                </div>
                {playlist.description ? (
                  <p className="max-w-2xl text-[13.5px] text-[var(--text-secondary)]">
                    {playlist.description}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[13px] text-[var(--text-muted)]">
                  <span className="font-mono-time">
                    {tracks.length}{" "}
                    {isVi
                      ? t.songsFullUnit
                      : tracks.length === 1
                        ? "track"
                        : "tracks"}
                  </span>
                  {totalDurationLabel ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-time">{totalDurationLabel}</span>
                    </>
                  ) : null}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button
                type="button"
                variant="accent"
                size="md"
                disabled={tracks.length === 0}
                onClick={() => handlePlayAll(false)}
                className="h-10 gap-2 rounded-[10px] px-5"
              >
                {isPlaylistActivePlaying ? (
                  <Pause size={16} strokeWidth={2} fill="currentColor" />
                ) : (
                  <Play size={16} strokeWidth={2} fill="currentColor" />
                )}
                <span>
                  {isPlaylistActivePlaying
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
                disabled={tracks.length === 0}
                onClick={handleQueuePlaylist}
                aria-label={isVi ? "Thêm danh sách phát vào hàng đợi" : "Add playlist to queue"}
                title={isVi ? "Thêm vào hàng đợi" : "Add to queue"}
                className="mussy-focus-ring inline-flex h-10 items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40"
              >
                <ListPlus size={15} strokeWidth={1.75} />
                <span className="hidden sm:inline">{t.addToQueue}</span>
              </button>

              {confirmDelete ? (
                <div className="flex items-center gap-1.5 rounded-[10px] border border-[var(--status-negative)]/40 bg-[var(--status-negative)]/10 px-2.5 py-1">
                  <button
                    type="button"
                    onClick={handleDeletePlaylist}
                    className="mussy-focus-ring rounded-[6px] bg-[var(--status-negative)] px-2.5 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {isVi ? "Xác nhận xóa" : "Confirm delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="mussy-focus-ring rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {t.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete playlist ${playlist.title}`}
                  title={isVi ? "Xóa danh sách phát" : "Delete playlist"}
                  onClick={() => setConfirmDelete(true)}
                  className="mussy-focus-ring flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-colors hover:border-[var(--status-negative)]/45 hover:text-[var(--status-negative)]"
                >
                  <Trash2 size={15} strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Playlist Tracks */}
      <section aria-label="Playlist tracks" className="space-y-3">
        {tracks.length === 0 ? (
          <StateCard
            icon={ListMusic}
            title={
              isVi
                ? "Danh sách phát này chưa có bài hát"
                : "This playlist is empty"
            }
            description={
              isVi
                ? "Chọn nhanh bài hát từ thư viện bên dưới hoặc tìm kiếm bài mới để thêm vào."
                : "Quick-add songs from your library below or search new tracks to add."
            }
          />
        ) : (
          <div className="mussy-frame rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 sm:p-3">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3 pb-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
              <div className="flex items-center gap-4">
                <span className="w-7 text-center">#</span>
                <span>{isVi ? "Bài hát" : "Title"}</span>
              </div>
              <div className="flex items-center gap-3 pr-2">
                <Clock size={14} strokeWidth={1.6} aria-hidden="true" />
              </div>
            </div>

            <div className="mt-1 space-y-0.5">
              {tracks.map((track, idx) => {
                const isActive = currentTrackId === track.id;
                const isPlaying =
                  isActive &&
                  (status === "playing" ||
                    status === "loading" ||
                    status === "buffering" ||
                    status === "retrying");
                const liked = likedTracks.some((tr) => tr.id === track.id);
                const thumb = upgradeArtworkUrl(track.coverUrl, {
                  mode: "thumb",
                  size: 120,
                });
                const { artists } = parseTrackArtistCredits({
                  artistName: track.artistName,
                  albumTitle: track.albumTitle,
                  trackTitle: track.title,
                });

                const handleRowPlay = () => {
                  if (isActive) {
                    togglePlayPause();
                    return;
                  }
                  playTrack(track, tracks, idx);
                };

                return (
                  <div
                    key={track.id}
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
                      openTrackContextMenu(e, {
                        track,
                        queue: tracks,
                        index: idx,
                        playlistId: playlist.id,
                      })
                    }
                    className={cn(
                      "mussy-focus-ring animate-stagger-item group flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2 transition-colors duration-150",
                      isActive
                        ? "bg-[var(--bg-raised)]"
                        : "hover:bg-[var(--bg-raised)]/70",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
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
                        className="relative flex h-8 w-7 shrink-0 items-center justify-center rounded-[6px]"
                      >
                        <span
                          className={cn(
                            "font-mono-time text-[12.5px] transition-opacity duration-150",
                            isActive
                              ? "opacity-0"
                              : "text-[var(--text-muted)] group-hover:opacity-0",
                          )}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={cn(
                            "absolute inset-0 flex items-center justify-center transition-opacity duration-150",
                            isActive
                              ? "opacity-100 text-[var(--accent)]"
                              : "opacity-0 text-[var(--text-primary)] group-hover:opacity-100",
                          )}
                        >
                          {isPlaying ? (
                            <Pause size={14} strokeWidth={1.75} fill="currentColor" />
                          ) : (
                            <Play size={14} strokeWidth={1.75} fill="currentColor" />
                          )}
                        </span>
                      </button>

                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                            <Disc3 size={14} />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-[14px] font-medium leading-[1.3]",
                            isActive
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-primary)]",
                          )}
                        >
                          {track.title}
                        </p>
                        <div className="flex items-center gap-1.5 truncate text-[12px] text-[var(--text-secondary)]">
                          <span className="truncate">
                            {artists.length > 0 ? artists.join(", ") : track.artistName}
                          </span>
                          {track.releaseYear ? (
                            <>
                              <span aria-hidden="true" className="text-[var(--text-muted)]">
                                ·
                              </span>
                              <span className="font-mono-time shrink-0 text-[var(--text-muted)]">
                                {track.releaseYear}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                      <span className="font-mono-time mr-1 w-12 text-right text-[12px] text-[var(--text-muted)]">
                        {track.durationSec > 0
                          ? formatDuration(track.durationSec)
                          : "--:--"}
                      </span>

                      <button
                        type="button"
                        aria-label={liked ? t.unlike : t.like}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(track);
                        }}
                        className={cn(
                          "mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
                          liked
                            ? "text-[var(--accent)]"
                            : "text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        <Heart
                          size={14}
                          strokeWidth={1.6}
                          fill={liked ? "currentColor" : "none"}
                        />
                      </button>

                      <button
                        type="button"
                        aria-label={
                          isVi
                            ? `Gỡ ${track.title} khỏi danh sách phát`
                            : `Remove ${track.title} from playlist`
                        }
                        title={isVi ? "Gỡ khỏi danh sách phát" : "Remove from playlist"}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTrackFromPlaylist(playlist.id, track.id);
                          notify(
                            isVi
                              ? `Đã gỡ "${track.title}" khỏi danh sách phát`
                              : `Removed "${track.title}"`,
                            "neutral",
                          );
                        }}
                        className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-card)] hover:text-[var(--status-negative)]"
                      >
                        <X size={14} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Quick Library Picker to add songs directly into this playlist */}
      <section
        aria-label={isVi ? "Thêm bài hát vào danh sách phát" : "Add songs to playlist"}
        className="mussy-frame space-y-4 rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {isVi ? "Thêm bài hát vào danh sách phát" : "Add songs from library"}
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              {isVi
                ? "Chọn nhanh từ bài hát đã thích, nhạc trong máy hoặc link bạn đã thêm."
                : "Pick tracks from your liked songs, local folders, or imported links."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {availableSuggestions.length > 1 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const count = addTracksToPlaylist(
                    playlist.id,
                    availableSuggestions,
                  );
                  if (count > 0) {
                    notify(
                      isVi
                        ? `Đã thêm ${count} bài vào "${playlist.title}"`
                        : `Added ${count} tracks to "${playlist.title}"`,
                    );
                  }
                }}
              >
                <Plus size={14} />
                <span>
                  {isVi
                    ? `Thêm nhanh (${availableSuggestions.length})`
                    : `Add all (${availableSuggestions.length})`}
                </span>
              </Button>
            ) : null}
            <Link
              href="/search"
              className="mussy-focus-ring inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
            >
              <Search size={13} />
              <span>{t.search}</span>
            </Link>
            <Link
              href="/import"
              className="mussy-focus-ring inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[12.5px] font-medium text-[var(--accent)] hover:bg-[var(--bg-card)]"
            >
              <Link2 size={13} />
              <span>{t.addFromLink}</span>
            </Link>
          </div>
        </div>

        <div className="relative max-w-sm">
          <Search
            size={14}
            strokeWidth={1.6}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            aria-label={isVi ? "Tìm bài hát trong thư viện" : "Filter library tracks to add"}
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            placeholder={
              isVi ? "Lọc theo tên bài hát hoặc ca sĩ..." : "Filter by track or artist..."
            }
            className="mussy-focus-ring h-9 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] pr-3 pl-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        {availableSuggestions.length === 0 ? (
          <p className="py-2 text-[13px] text-[var(--text-muted)]">
            {pickerQuery.trim()
              ? isVi
                ? "Không có bài hát nào trong thư viện khớp từ khóa."
                : "No library tracks match that filter."
              : isVi
                ? "Toàn bộ bài trong thư viện đã có mặt trong danh sách phát này, hoặc hãy tìm kiếm / dán link để thêm bài mới."
                : "All tracks from your library are already in this playlist, or use Search / Add link for new tracks."}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]/60">
            {availableSuggestions.map((track) => {
              const thumb = upgradeArtworkUrl(track.coverUrl, {
                mode: "thumb",
                size: 100,
              });
              return (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                          <Disc3 size={14} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                        {track.title}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-secondary)]">
                        {track.artistName}
                        {track.releaseYear ? ` · ${track.releaseYear}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      addTrackToPlaylist(playlist.id, track);
                      notify(
                        isVi
                          ? `Đã thêm "${track.title}" vào "${playlist.title}"`
                          : `Added "${track.title}" to "${playlist.title}"`,
                      );
                    }}
                  >
                    <Plus size={13} />
                    <span>{isVi ? "Thêm" : "Add"}</span>
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export interface YtmPlaylistDetailProps {
  ytmPlaylist: YtmPlaylistSummary;
  onBack: () => void;
  onSavedLocalPlaylist: (playlistId: string) => void;
}

export function YtmPlaylistDetailView({
  ytmPlaylist,
  onBack,
  onSavedLocalPlaylist,
}: YtmPlaylistDetailProps) {
  const { language, t } = useTranslation();
  const isVi = language !== "en";
  const toastCtx = useOptionalToast();

  const loadPlaylistTracks = useYtMusicStore((s) => s.loadPlaylistTracks);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const createPlaylistWithTracks = useUserLibraryStore(
    (s) => s.createPlaylistWithTracks,
  );

  const [tracks, setTracks] = useState<PlayerTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadSeq, setReloadSeq] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const loaded = await loadPlaylistTracks(ytmPlaylist.playlistId);
        if (active) setTracks(loaded);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadPlaylistTracks, ytmPlaylist.playlistId, reloadSeq]);

  const handlePlayAll = (shuffleMode = false) => {
    if (tracks.length === 0) return;
    if (usePlayerStore.getState().shuffle !== shuffleMode) {
      toggleShuffle();
    }
    const idx = shuffleMode ? Math.floor(Math.random() * tracks.length) : 0;
    playTrack(tracks[idx]!, tracks, idx);
  };

  return (
    <div className="space-y-8 pb-12">
      <section className="mussy-frame relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mussy-focus-ring inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft size={15} />
            <span>{isVi ? "Quay lại Thư viện" : "Back to Library"}</span>
          </button>

          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 text-[12px] font-medium text-[var(--accent)]">
            YouTube Music
          </span>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-7">
          <div className="h-44 w-44 shrink-0 overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.55)] sm:h-52 sm:w-52">
            <PlaylistArtwork
              tracks={tracks}
              title={ytmPlaylist.title}
              fallbackCoverUrl={ytmPlaylist.coverUrl}
              size="hero"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1.5">
              <p className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                YouTube Music Playlist
              </p>
              <h1 className="text-2xl font-bold tracking-[-0.025em] leading-[1.1] text-[var(--text-primary)] sm:text-4xl">
                {ytmPlaylist.title}
              </h1>
              {ytmPlaylist.subtitle ? (
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  {ytmPlaylist.subtitle}
                </p>
              ) : null}
              <p className="font-mono-time text-[13px] text-[var(--text-muted)]">
                {loading
                  ? isVi
                    ? "Đang tải danh sách bài..."
                    : "Loading tracks..."
                  : `${tracks.length} ${isVi ? t.songsFullUnit : "tracks"}`}
              </p>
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
                <Play size={16} fill="currentColor" strokeWidth={0} />
                <span>{isVi ? "Phát toàn bộ" : "Play all"}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={tracks.length === 0}
                onClick={() => handlePlayAll(true)}
                className="h-10 gap-2 rounded-[10px] px-4"
              >
                <Shuffle size={15} />
                <span>{t.shuffle}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={tracks.length === 0}
                onClick={() => {
                  const saved = createPlaylistWithTracks(
                    ytmPlaylist.title,
                    ytmPlaylist.subtitle ?? "YouTube Music",
                    tracks,
                  );
                  toastCtx?.toast({
                    title: isVi
                      ? `Đã lưu "${ytmPlaylist.title}" thành playlist Mussy`
                      : `Saved "${ytmPlaylist.title}" to Mussy playlists`,
                    tone: "positive",
                  });
                  onSavedLocalPlaylist(saved.id);
                }}
                className="h-10 gap-2 rounded-[10px] px-4"
              >
                <ListPlus size={15} />
                <span>{t.saveAsPlaylist}</span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="space-y-2.5 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-[10px]" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <StateCard
          icon={ListMusic}
          title={
            isVi ? "Không tải được bài hát từ YouTube Music" : "Could not load playlist tracks"
          }
          description={
            isVi
              ? "Kiểm tra kết nối mạng hoặc thử tải lại."
              : "Check your connection or retry loading."
          }
          actionLabel={isVi ? "Tải lại" : "Retry"}
          onAction={() => setReloadSeq((n) => n + 1)}
        />
      ) : (
        <div className="mussy-frame rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2">
          {tracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}-${idx}`}
              track={track}
              queue={tracks}
              index={idx}
            />
          ))}
        </div>
      )}
    </div>
  );
}
