"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  Check,
  ChevronRight,
  CornerDownRight,
  Disc3,
  Heart,
  ListMusic,
  ListPlus,
  Mic2,
  Pause,
  Play,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import { create } from "zustand";
import { useToast } from "@/components/ui/ToastProvider";
import { useRouter } from "@/lib/router";
import { buildAlbumHref } from "@/lib/utils/album-route";
import {
  formatCollabText,
  parseTrackArtistCredits,
} from "@/lib/utils/artist-credits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useUserLibraryStore } from "@/stores/user-library-store";
import type { PlayerTrack } from "@/types/player";

export interface TrackContextPayload {
  track: PlayerTrack;
  queue: PlayerTrack[];
  index: number;
  queueItemIndex?: number;
  playlistId?: string;
}

interface TrackContextMenuState {
  target: (TrackContextPayload & { x: number; y: number; seq: number }) | null;
  open: (x: number, y: number, payload: TrackContextPayload) => void;
  close: () => void;
}

export const useTrackContextMenuStore = create<TrackContextMenuState>((set) => ({
  target: null,
  open: (x, y, payload) =>
    set((prev) => ({
      target: {
        ...payload,
        x,
        y,
        seq: (prev.target?.seq ?? 0) + 1,
      },
    })),
  close: () => set({ target: null }),
}));

/**
 * Convenience handler for `onContextMenu` on any track row, card, or tile.
 */
export function openTrackContextMenu(
  event: ReactMouseEvent,
  payload: TrackContextPayload,
) {
  event.preventDefault();
  event.stopPropagation();
  useTrackContextMenuStore.getState().open(event.clientX, event.clientY, payload);
}

type DropdownOrigin =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export function TrackContextMenu() {
  const target = useTrackContextMenuStore((s) => s.target);
  const closeStore = useTrackContextMenuStore((s) => s.close);

  const [rendered, setRendered] = useState(target);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const [pos, setPos] = useState<{ left: number; top: number; origin: DropdownOrigin }>({
    left: 0,
    top: 0,
    origin: "top-left",
  });
  const [playlistPanelOpen, setPlaylistPanelOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const newPlaylistInputRef = useRef<HTMLInputElement | null>(null);

  const { language } = useTranslation();
  const isVi = language === "vi";
  const router = useRouter();
  const { toast } = useToast();

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const enqueueNext = usePlayerStore((s) => s.enqueueNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const setExpandedOpen = usePlayerStore((s) => s.setExpandedOpen);
  const openRightPanelTab = useUIStore((s) => s.openRightPanelTab);

  const likedTracks = useUserLibraryStore((s) => s.likedTracks);
  const playlists = useUserLibraryStore((s) => s.playlists);
  const toggleLike = useUserLibraryStore((s) => s.toggleLike);
  const createPlaylist = useUserLibraryStore((s) => s.createPlaylist);
  const addTrackToPlaylist = useUserLibraryStore((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useUserLibraryStore(
    (s) => s.removeTrackFromPlaylist,
  );

  // Sync open/closing lifecycle with transitions-dev 05-menu-dropdown timing
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (target) {
      setRendered(target);
      setPlaylistPanelOpen(false);
      setCreatingPlaylist(false);
      setNewPlaylistName("");
      setPhase("closed");
      const raf = window.requestAnimationFrame(() => {
        setPhase("open");
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (rendered) {
      setPhase("closing");
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(null);
        setPhase("closed");
        closeTimerRef.current = null;
      }, 135);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Clamp position inside viewport and pick origin-aware corner
  useLayoutEffect(() => {
    if (!rendered || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = rect.width || 244;
    const height = rect.height || 290;

    const flipX = rendered.x + width + pad > vw;
    const flipY = rendered.y + height + pad > vh;

    const left = Math.max(
      pad,
      Math.min(vw - width - pad, flipX ? rendered.x - width : rendered.x),
    );
    const top = Math.max(
      pad,
      Math.min(vh - height - pad, flipY ? rendered.y - height : rendered.y),
    );

    const origin: DropdownOrigin =
      flipY && flipX
        ? "bottom-right"
        : flipY
          ? "bottom-left"
          : flipX
            ? "top-right"
            : "top-left";

    setPos({ left, top, origin });
  }, [rendered, playlistPanelOpen, creatingPlaylist, playlists.length]);

  // Focus inline playlist name input when opening creator
  useEffect(() => {
    if (creatingPlaylist) {
      const id = window.setTimeout(() => {
        newPlaylistInputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(id);
    }
  }, [creatingPlaylist]);

  // Dismiss on outside click, Escape, scroll, or window blur
  useEffect(() => {
    if (!target) return;

    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      closeStore();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeStore();
      }
    };
    const onScroll = (e: Event) => {
      if (
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return;
      }
      closeStore();
    };
    const onDismiss = () => closeStore();

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onDismiss);
    window.addEventListener("blur", onDismiss);
    window.addEventListener("scroll", onScroll, true);

    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onDismiss);
      window.removeEventListener("blur", onDismiss);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [target, closeStore]);

  if (!rendered) return null;

  const { track, queue, index, queueItemIndex, playlistId } = rendered;
  const isActive = currentTrackId === track.id;
  const isPlaying =
    isActive &&
    (status === "playing" ||
      status === "loading" ||
      status === "buffering" ||
      status === "retrying");
  const isLiked = likedTracks.some((item) => item.id === track.id);
  const safeCover = upgradeArtworkUrl(track.coverUrl, {
    mode: "thumb",
    size: 160,
  });
  const { artists } = parseTrackArtistCredits({
    artistName: track.artistName,
    albumTitle: track.albumTitle,
    trackTitle: track.title,
  });

  const handlePlayToggle = () => {
    if (isActive) {
      togglePlayPause();
    } else {
      playTrack(track, queue, index);
    }
    closeStore();
  };

  const handlePlayNext = () => {
    enqueueNext(track);
    toast({
      title: isVi
        ? `Đã xếp "${track.title}" phát tiếp theo`
        : `Queued "${track.title}" to play next`,
      tone: "positive",
    });
    closeStore();
  };

  const handleAddToQueue = () => {
    addToQueue(track);
    toast({
      title: isVi
        ? `Đã thêm "${track.title}" vào danh sách chờ`
        : `Added "${track.title}" to queue`,
      tone: "positive",
    });
    closeStore();
  };

  const handleToggleLike = () => {
    const nowLiked = toggleLike(track);
    toast({
      title: nowLiked
        ? isVi
          ? `Đã thêm "${track.title}" vào yêu thích`
          : `Added "${track.title}" to liked songs`
        : isVi
          ? `Đã bỏ thích "${track.title}"`
          : `Removed "${track.title}" from liked songs`,
      tone: nowLiked ? "positive" : "neutral",
    });
    closeStore();
  };

  const handleTogglePlaylistTrack = (plId: string, plTitle: string, alreadyIn: boolean) => {
    if (alreadyIn) {
      removeTrackFromPlaylist(plId, track.id);
      toast({
        title: isVi
          ? `Đã xóa khỏi "${plTitle}"`
          : `Removed from "${plTitle}"`,
        tone: "neutral",
      });
    } else {
      addTrackToPlaylist(plId, track);
      toast({
        title: isVi
          ? `Đã thêm vào "${plTitle}"`
          : `Added to "${plTitle}"`,
        tone: "positive",
      });
    }
    closeStore();
  };

  const handleCreateAndAdd = () => {
    const clean = newPlaylistName.trim();
    if (!clean) return;
    const created = createPlaylist(clean);
    addTrackToPlaylist(created.id, track);
    toast({
      title: isVi
        ? `Đã tạo "${created.title}" và thêm bài hát`
        : `Created "${created.title}" & added track`,
      tone: "positive",
    });
    closeStore();
  };

  const handleOpenLyrics = () => {
    if (!isActive) {
      playTrack(track, queue, index);
    }
    openRightPanelTab("lyrics");
    closeStore();
  };

  const handleGoToArtist = (artistName: string) => {
    if (!artistName) return;
    setExpandedOpen(false);
    router.push(`/artist/${encodeURIComponent(artistName)}`);
    closeStore();
  };

  const handleGoToAlbum = () => {
    if (!track.albumTitle?.trim()) return;
    setExpandedOpen(false);
    router.push(
      buildAlbumHref({
        id: track.albumId,
        title: track.albumTitle.trim(),
        artistName: track.artistName,
        artistId: track.artistId,
        coverUrl: track.coverUrl,
      }),
    );
    closeStore();
  };

  const handleRemoveFromQueue = () => {
    if (queueItemIndex === undefined) return;
    removeFromQueue(queueItemIndex);
    toast({
      title: isVi
        ? `Đã xóa "${track.title}" khỏi danh sách chờ`
        : `Removed "${track.title}" from queue`,
      tone: "neutral",
    });
    closeStore();
  };

  const handleRemoveFromPlaylist = () => {
    if (!playlistId) return;
    removeTrackFromPlaylist(playlistId, track.id);
    toast({
      title: isVi
        ? `Đã xóa "${track.title}" khỏi danh sách phát`
        : `Removed "${track.title}" from playlist`,
      tone: "neutral",
    });
    closeStore();
  };

  const itemBtnClass =
    "flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-primary)] transition-colors duration-100 hover:bg-[var(--bg-raised)] active:scale-[0.99]";

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={isVi ? "Tùy chọn bài hát" : "Track actions"}
      data-origin={pos.origin}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
      }}
      className={cn(
        "t-dropdown mussy-dock-glass mussy-frame fixed z-[90] w-[248px] overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 p-1.5 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.06)_inset]",
        phase === "open" && "is-open",
        phase === "closing" && "is-closing",
      )}
    >
      {/* Compact Track Identity Header */}
      <div className="mb-1 flex items-center gap-2.5 rounded-[9px] bg-[var(--bg-raised)]/55 px-2.5 py-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          {safeCover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeCover}
              alt=""
              referrerPolicy="no-referrer"
              onLoad={handleArtworkImgLoad}
              onError={handleArtworkImgError}
              className="h-full w-full object-cover"
            />
          ) : (
            <Disc3 size={14} className="text-[var(--text-muted)]" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
            {formatCollabText(track.title)}
          </p>
          <p className="truncate text-[11px] text-[var(--text-muted)]">
            {track.artistName}
          </p>
        </div>
      </div>

      {/* Playback & Queue */}
      <button type="button" role="menuitem" onClick={handlePlayToggle} className={itemBtnClass}>
        {isPlaying ? (
          <Pause size={14} strokeWidth={1.75} className="shrink-0 text-[var(--accent)]" />
        ) : (
          <Play size={14} strokeWidth={1.75} className="shrink-0 text-[var(--accent)]" />
        )}
        <span>
          {isPlaying
            ? isVi
              ? "Tạm dừng"
              : "Pause"
            : isVi
              ? "Phát ngay"
              : "Play now"}
        </span>
      </button>

      <button type="button" role="menuitem" onClick={handlePlayNext} className={itemBtnClass}>
        <CornerDownRight size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
        <span>{isVi ? "Phát tiếp theo" : "Play next"}</span>
      </button>

      <button type="button" role="menuitem" onClick={handleAddToQueue} className={itemBtnClass}>
        <ListPlus size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
        <span>{isVi ? "Thêm vào danh sách chờ" : "Add to queue"}</span>
      </button>

      <div className="my-1 h-px bg-[var(--border-hairline)]" />

      {/* Add to Playlist (expandable inline section) */}
      <div>
        <button
          type="button"
          role="menuitem"
          aria-expanded={playlistPanelOpen}
          onClick={() => setPlaylistPanelOpen((v) => !v)}
          className={cn(
            itemBtnClass,
            "justify-between",
            playlistPanelOpen && "bg-[var(--bg-raised)]/80",
          )}
        >
          <span className="flex items-center gap-2.5">
            <ListMusic size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
            <span>{isVi ? "Thêm vào danh sách phát" : "Add to playlist"}</span>
          </span>
          <ChevronRight
            size={13}
            className={cn(
              "shrink-0 text-[var(--text-muted)] transition-transform duration-150",
              playlistPanelOpen && "rotate-90 text-[var(--accent)]",
            )}
          />
        </button>

        {playlistPanelOpen ? (
          <div className="mt-1 space-y-0.5 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/75 p-1">
            {playlists.length > 0 ? (
              <div className="max-h-[144px] space-y-0.5 overflow-y-auto">
                {playlists.map((pl) => {
                  const alreadyIn = pl.tracks.some((item) => item.id === track.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() =>
                        handleTogglePlaylistTrack(pl.id, pl.title, alreadyIn)
                      }
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-[12px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-raised)]"
                    >
                      <span className="truncate">{pl.title}</span>
                      {alreadyIn ? (
                        <Check size={13} strokeWidth={2.2} className="shrink-0 text-[var(--accent)]" />
                      ) : (
                        <span className="font-mono-time shrink-0 text-[10.5px] text-[var(--text-muted)]">
                          {pl.tracks.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {creatingPlaylist ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateAndAdd();
                }}
                className="flex items-center gap-1 p-0.5"
              >
                <input
                  ref={newPlaylistInputRef}
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder={isVi ? "Tên danh sách mới..." : "Playlist name..."}
                  maxLength={60}
                  className="min-w-0 flex-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-2 py-1 text-[11.5px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim()}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
                  aria-label={isVi ? "Tạo và thêm" : "Create and add"}
                >
                  <Check size={12} strokeWidth={2.5} />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreatingPlaylist(true)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[12px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10"
              >
                <Plus size={13} strokeWidth={2} className="shrink-0" />
                <span>
                  {isVi ? "Tạo danh sách phát mới..." : "New playlist..."}
                </span>
              </button>
            )}
          </div>
        ) : null}
      </div>

      {/* Like / Lyrics / Artist */}
      <button type="button" role="menuitem" onClick={handleToggleLike} className={itemBtnClass}>
        <Heart
          size={14}
          strokeWidth={1.75}
          fill={isLiked ? "currentColor" : "none"}
          className={cn(
            "shrink-0",
            isLiked ? "text-[var(--accent)]" : "text-[var(--text-secondary)]",
          )}
        />
        <span>
          {isLiked
            ? isVi
              ? "Bỏ thích bài hát"
              : "Remove from liked"
            : isVi
              ? "Thêm vào bài hát đã thích"
              : "Add to liked songs"}
        </span>
      </button>

      <button type="button" role="menuitem" onClick={handleOpenLyrics} className={itemBtnClass}>
        <Mic2 size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
        <span>{isVi ? "Xem lời bài hát" : "View lyrics"}</span>
      </button>

      {artists.map((artistName, artistIdx) => (
        <button
          key={`ctx-artist-${artistName}-${artistIdx}`}
          type="button"
          role="menuitem"
          onClick={() => handleGoToArtist(artistName)}
          className={itemBtnClass}
        >
          <User size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
          <span className="truncate">
            {artistIdx === 0
              ? isVi
                ? `Nghệ sĩ: ${artistName}`
                : `Artist: ${artistName}`
              : isVi
                ? `Nghệ sĩ feat: ${artistName}`
                : `Feat. artist: ${artistName}`}
          </span>
        </button>
      ))}

      {track.albumTitle?.trim() ? (
        <button type="button" role="menuitem" onClick={handleGoToAlbum} className={itemBtnClass}>
          <Disc3 size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" />
          <span className="truncate">
            {`Album: ${track.albumTitle.trim()}`}
          </span>
        </button>
      ) : null}

      {/* Contextual Remove actions (Queue or Playlist) */}
      {queueItemIndex !== undefined ? (
        <>
          <div className="my-1 h-px bg-[var(--border-hairline)]" />
          <button
            type="button"
            role="menuitem"
            onClick={handleRemoveFromQueue}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--status-negative)] transition-colors duration-100 hover:bg-[var(--status-negative)]/12"
          >
            <Trash2 size={14} strokeWidth={1.75} className="shrink-0" />
            <span>{isVi ? "Xóa khỏi danh sách chờ" : "Remove from queue"}</span>
          </button>
        </>
      ) : null}

      {playlistId ? (
        <>
          <div className="my-1 h-px bg-[var(--border-hairline)]" />
          <button
            type="button"
            role="menuitem"
            onClick={handleRemoveFromPlaylist}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--status-negative)] transition-colors duration-100 hover:bg-[var(--status-negative)]/12"
          >
            <Trash2 size={14} strokeWidth={1.75} className="shrink-0" />
            <span>
              {isVi ? "Xóa khỏi danh sách phát" : "Remove from playlist"}
            </span>
          </button>
        </>
      ) : null}
    </div>
  );
}
