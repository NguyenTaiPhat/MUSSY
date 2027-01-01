"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Disc3,
  GripVertical,
  ListMusic,
  ListPlus,
  ListStart,
  Loader2,
  Pause,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { TrackRowSkeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import {
  ArtistCredits,
  TrackTitleWithFeat,
} from "@/components/catalog/ArtistCredits";
import {
  handleArtworkImgError,
  handleArtworkImgLoad,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { cn } from "@/lib/utils/cn";
import { formatDuration } from "@/lib/utils/format-duration";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

export type QueuePanelTone = "dark" | "panel" | "theme";

function getQueuePalette(tone: QueuePanelTone) {
  if (tone === "dark") {
    return {
      text: "text-white",
      textSecondary: "text-white/75",
      textMuted: "text-white/55",
      border: "border-white/10",
      borderActive: "border-white/25",
      surface: "bg-white/[0.06]",
      surfaceInput:
        "border-white/12 bg-white/[0.06] hover:border-white/20 focus:border-white/35 focus:bg-white/[0.1]",
      rowHover: "hover:bg-white/[0.07]",
      surfaceActive: "bg-white/[0.12]",
      iconHover: "hover:bg-white/10 hover:text-white",
      actionConfirm:
        "bg-[var(--status-positive)]/15 text-[var(--status-positive)]",
      placeholder: "placeholder-white/45",
    };
  }
  if (tone === "panel") {
    return {
      text: "text-[var(--rp-text)]",
      textSecondary: "text-[var(--rp-text-secondary)]",
      textMuted: "text-[var(--rp-text-muted)]",
      border: "border-[var(--rp-border)]",
      borderActive: "border-[var(--rp-text-muted)]",
      surface: "bg-[var(--rp-surface)]",
      surfaceInput:
        "border-[var(--rp-border)] bg-[var(--rp-surface)] hover:border-[var(--rp-text-muted)] focus:border-[var(--rp-text)]/35 focus:bg-[var(--rp-surface-hover)]",
      rowHover: "hover:bg-[var(--rp-surface)]",
      surfaceActive: "bg-[var(--rp-surface-active)]",
      iconHover: "hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]",
      actionConfirm:
        "bg-[var(--status-positive)]/15 text-[var(--status-positive)]",
      placeholder: "placeholder-[var(--rp-text-muted)]",
    };
  }
  return {
    text: "text-[var(--text-primary)]",
    textSecondary: "text-[var(--text-secondary)]",
    textMuted: "text-[var(--text-muted)]",
    border: "border-[var(--border-hairline)]",
    borderActive: "border-[var(--text-muted)]",
    surface: "bg-[var(--bg-card)]",
    surfaceInput:
      "border-[var(--border-hairline)] bg-[var(--bg-raised)] hover:border-[var(--text-muted)] focus:border-[var(--text-primary)]/35",
    rowHover: "hover:bg-[var(--bg-raised)]",
    surfaceActive: "bg-[var(--bg-raised)]",
    iconHover:
      "hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
    actionConfirm:
      "bg-[var(--status-positive)]/15 text-[var(--status-positive)]",
    placeholder: "placeholder-[var(--text-muted)]",
  };
}

export function QueuePanelView({
  tone = "dark",
}: {
  tone?: QueuePanelTone;
} = {}) {
  const palette = getQueuePalette(tone);
  const { language, t } = useTranslation();
  const isVi = language === "vi";
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const status = usePlayerStore((s) => s.status);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const autoplayEnabled = usePlayerStore((s) => s.autoplayEnabled);
  const setAutoplayEnabled = usePlayerStore((s) => s.setAutoplayEnabled);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const enqueueNext = usePlayerStore((s) => s.enqueueNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PlayerTrack[]>([]);
  const [addedStatus, setAddedStatus] = useState<
    Record<string, "next" | "queued" | null>
  >({});
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const statusTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const prevTopsRef = useRef<Map<string, number> | null>(null);
  const movedRowKeyRef = useRef<string | null>(null);

  const isAudioActive =
    status === "playing" ||
    status === "loading" ||
    status === "buffering" ||
    status === "retrying";

  const keyedQueue = useMemo(() => {
    const counts = new Map<string, number>();
    return queue.map((track, index) => {
      const seen = counts.get(track.id) ?? 0;
      counts.set(track.id, seen + 1);
      return {
        track,
        index,
        rowKey: `${track.id}#${seen}`,
      };
    });
  }, [queue]);

  const snapshotRowPositions = (movedKey: string | null) => {
    const tops = new Map<string, number>();
    rowRefs.current.forEach((el, key) => {
      tops.set(key, el.getBoundingClientRect().top);
    });
    prevTopsRef.current = tops;
    movedRowKeyRef.current = movedKey;
  };

  useLayoutEffect(() => {
    const prevTops = prevTopsRef.current;
    if (!prevTops) return;
    prevTopsRef.current = null;
    const movedKey = movedRowKeyRef.current;
    movedRowKeyRef.current = null;

    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    rowRefs.current.forEach((el, key) => {
      const prevTop = prevTops.get(key);
      if (prevTop === undefined) return;
      const nextTop = el.getBoundingClientRect().top;
      const deltaY = prevTop - nextTop;
      if (Math.abs(deltaY) < 0.5) return;

      const isMoved = key === movedKey;
      if (typeof el.animate === "function") {
        el.animate(
          isMoved
            ? [
                {
                  transform: `translate3d(0, ${deltaY}px, 0) scale(1.015)`,
                  zIndex: "10",
                },
                {
                  transform: "translate3d(0, 0, 0) scale(1)",
                  zIndex: "10",
                },
              ]
            : [
                { transform: `translate3d(0, ${deltaY}px, 0)` },
                { transform: "translate3d(0, 0, 0)" },
              ],
          {
            duration: 320,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
      }
    });
  }, [keyedQueue]);

  useEffect(() => {
    const statusTimers = statusTimersRef.current;
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      statusTimers.forEach((timer) => clearTimeout(timer));
      statusTimers.clear();
    };
  }, []);

  const flashTrackStatus = (trackId: string, kind: "next" | "queued") => {
    const existingTimer = statusTimersRef.current.get(trackId);
    if (existingTimer) clearTimeout(existingTimer);
    setAddedStatus((prev) => ({ ...prev, [trackId]: kind }));
    const timer = setTimeout(() => {
      statusTimersRef.current.delete(trackId);
      setAddedStatus((prev) => ({ ...prev, [trackId]: null }));
    }, 2000);
    statusTimersRef.current.set(trackId, timer);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val.trim()) {
      abortRef.current?.abort();
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch(
          `/api/external/search?source=youtube_embed&limit=8&q=${encodeURIComponent(val.trim())}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error("Search failed");
        const json = (await res.json()) as {
          data?: { tracks?: PlayerTrack[] };
          tracks?: PlayerTrack[];
        };
        const tracks = json.data?.tracks ?? json.tracks ?? [];
        setSearchResults(tracks);
      } catch (err) {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: unknown }).name === "AbortError"
        ) {
          return;
        }
        setSearchResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 320);
  };

  const handleClearSearch = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    setSearchQuery("");
    setSearchResults([]);
    setSearching(false);
  };

  const handleEnqueueNext = (track: PlayerTrack) => {
    enqueueNext(track);
    flashTrackStatus(track.id, "next");
  };

  const handleAddToQueue = (track: PlayerTrack) => {
    addToQueue(track);
    flashTrackStatus(track.id, "queued");
  };

  const handlePlaySearchTrack = (track: PlayerTrack) => {
    if (currentTrackId === track.id) {
      togglePlayPause();
      return;
    }
    const existingIdx = queue.findIndex((item) => item.id === track.id);
    if (existingIdx >= 0) {
      jumpToQueueIndex(existingIdx);
      return;
    }
    if (queue.length === 0) {
      playTrack(track, [track], 0);
      return;
    }
    const insertIndex = Math.min(queue.length, Math.max(0, queueIndex) + 1);
    enqueueNext(track);
    jumpToQueueIndex(insertIndex);
  };

  const isSearchActive = searchQuery.trim().length > 0;
  const searchCountLabel =
    isVi || searchResults.length !== 1 ? t.songsFullUnit : "track";

  return (
    <div className="@container min-w-0 w-full space-y-4">
      {/* Search Input for Quick Queueing */}
      <div className="relative min-w-0 w-full">
        <Search
          size={15}
          strokeWidth={1.5}
          className={cn(
            "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2",
            palette.textMuted,
          )}
        />
        <input
          type="text"
          value={searchQuery}
          aria-label={t.queueSearchPlaceholder}
          onChange={(e) => handleSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && searchQuery.trim().length > 0) {
              e.stopPropagation();
              handleClearSearch();
            }
          }}
          placeholder={t.queueSearchPlaceholder}
          className={cn(
            "h-9 w-full rounded-[10px] border pl-9 pr-9 text-[13px] transition-[background-color,border-color,color] duration-150 ease-[var(--ease-smooth-out)] focus:outline-none focus-visible:outline-none",
            palette.text,
            palette.placeholder,
            palette.surfaceInput,
          )}
        />
        {searching ? (
          <Loader2
            size={14}
            strokeWidth={1.75}
            className={cn(
              "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 animate-spin",
              palette.textMuted,
            )}
          />
        ) : searchQuery ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={handleClearSearch}
            className={cn(
              "mussy-focus-ring absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[6px] transition-colors duration-150",
              palette.textMuted,
              palette.iconHover,
            )}
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        ) : null}
      </div>

      {/* Active Search Results Section */}
      {isSearchActive ? (
        <div className="space-y-1.5">
          <div
            className={cn(
              "flex items-center justify-between border-b px-1 pb-2",
              palette.border,
            )}
          >
            <span className={cn("text-[12px] font-medium", palette.textMuted)}>
              {t.searchResults}
            </span>
            <span className={cn("font-mono-time text-[12px]", palette.textMuted)}>
              {searchResults.length} {searchCountLabel}
            </span>
          </div>

          {searching && searchResults.length === 0 ? (
            <TrackRowSkeleton count={4} bare className="pt-1" />
          ) : searchResults.length === 0 ? (
            <div className={cn("py-10 text-center text-[13px]", palette.textMuted)}>
              {t.noMatchingQueueTracks}
            </div>
          ) : (
            <ul
              className={cn(
                "space-y-0.5 transition-opacity duration-150",
                searching && "opacity-60",
              )}
            >
              {searchResults.map((track, idx) => {
                const safeCover = upgradeArtworkUrl(track.coverUrl, {
                  mode: "thumb",
                  size: 160,
                });
                const rowStatus = addedStatus[track.id];
                const isActive = currentTrackId === track.id;
                const isPlaying = isActive && isAudioActive;

                return (
                  <li
                    key={track.id}
                    onContextMenu={(e) =>
                      openTrackContextMenu(e, {
                        track,
                        queue: searchResults,
                        index: idx,
                      })
                    }
                    className={cn(
                      "group flex items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 transition-colors duration-150",
                      isActive ? palette.surfaceActive : palette.rowHover,
                    )}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handlePlaySearchTrack(track)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handlePlaySearchTrack(track);
                        }
                      }}
                      aria-label={
                        isPlaying
                          ? `${isVi ? "Tạm dừng" : "Pause"} ${track.title}`
                          : `${t.play} ${track.title}`
                      }
                      className="mussy-focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[8px] text-left"
                    >
                      <div
                        className={cn(
                          "relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border",
                          palette.border,
                          palette.surface,
                        )}
                      >
                        {safeCover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={safeCover}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onLoad={handleArtworkImgLoad}
                            onError={handleArtworkImgError}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Disc3
                            size={15}
                            strokeWidth={1.5}
                            className={palette.textMuted}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity duration-150",
                            isActive
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                          )}
                        >
                          {isPlaying ? (
                            <Pause size={14} strokeWidth={1.75} fill="currentColor" />
                          ) : (
                            <Play size={14} strokeWidth={1.75} fill="currentColor" />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-[13.5px] font-medium leading-[1.3]",
                            isActive ? "text-[var(--accent)]" : palette.text,
                          )}
                        >
                          <TrackTitleWithFeat title={track.title} stopPropagation />
                        </p>
                        <div
                          className={cn(
                            "truncate text-[12px] leading-[1.35]",
                            palette.textSecondary,
                          )}
                        >
                          <ArtistCredits
                            artistName={track.artistName}
                            albumTitle={track.albumTitle}
                            trackTitle={track.title}
                            stopPropagation
                            linkClassName="hover:underline"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {track.durationSec > 0 ? (
                        <span
                          className={cn(
                            "font-mono-time mr-1.5 hidden w-10 text-right text-[12px] @[340px]:inline",
                            palette.textMuted,
                          )}
                        >
                          {formatDuration(track.durationSec)}
                        </span>
                      ) : null}

                      <button
                        type="button"
                        title={t.playNext}
                        aria-label={`${t.playNext}: ${track.title}`}
                        onClick={() => handleEnqueueNext(track)}
                        className={cn(
                          "mussy-focus-ring inline-flex items-center justify-center rounded-[8px] transition-[color,background-color,transform] duration-150 active:scale-95",
                          rowStatus === "next"
                            ? cn(
                                "h-7 gap-1 px-2 text-[11.5px] font-medium whitespace-nowrap",
                                palette.actionConfirm,
                              )
                            : cn("h-8 w-8", palette.textMuted, palette.iconHover),
                        )}
                      >
                        {rowStatus === "next" ? (
                          <>
                            <Check size={13} strokeWidth={2} />
                            <span>{t.queuedNext}</span>
                          </>
                        ) : (
                          <ListStart size={15} strokeWidth={1.5} />
                        )}
                      </button>

                      <button
                        type="button"
                        title={t.addToQueue}
                        aria-label={`${t.addToQueue}: ${track.title}`}
                        onClick={() => handleAddToQueue(track)}
                        className={cn(
                          "mussy-focus-ring inline-flex items-center justify-center rounded-[8px] transition-[color,background-color,transform] duration-150 active:scale-95",
                          rowStatus === "queued"
                            ? cn(
                                "h-7 gap-1 px-2 text-[11.5px] font-medium whitespace-nowrap",
                                palette.actionConfirm,
                              )
                            : cn("h-8 w-8", palette.textMuted, palette.iconHover),
                        )}
                      >
                        {rowStatus === "queued" ? (
                          <>
                            <Check size={13} strokeWidth={2} />
                            <span>{t.addedToQueue}</span>
                          </>
                        ) : (
                          <ListPlus size={15} strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : queue.length === 0 ? (
        <StateCard
          icon={ListMusic}
          title={t.queueEmpty}
          description={t.queueEmptyDesc}
          className={
            tone === "dark"
              ? "border-white/15 bg-white/[0.06] backdrop-blur-md"
              : tone === "panel"
                ? "border-[var(--rp-border)] bg-[var(--rp-surface)] backdrop-blur-md"
                : undefined
          }
        />
      ) : (
        <div className="space-y-2">
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 border-b px-1 pb-2",
              palette.border,
            )}
          >
            <span className={cn("font-mono-time text-[12px]", palette.textMuted)}>
              {queue.length}{" "}
              {queue.length === 1
                ? t.trackInQueueSingular
                : t.tracksInQueuePlural}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={autoplayEnabled}
                onClick={() => {
                  const next = !autoplayEnabled;
                  setAutoplayEnabled(next);
                  try {
                    window.localStorage.setItem(
                      "mussy:autoplay-enabled",
                      String(next),
                    );
                  } catch {
                    // ignore
                  }
                }}
                title={
                  isVi
                    ? "Tự động phát bài tương tự khi hết hàng chờ"
                    : "Autoplay similar tracks when queue ends"
                }
                className={cn(
                  "mussy-focus-ring inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] border px-2 text-[12px] font-medium transition-[background-color,border-color,color] duration-150",
                  autoplayEnabled
                    ? cn(palette.borderActive, palette.surface, palette.text)
                    : cn("border-transparent", palette.textMuted, palette.iconHover),
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full transition-colors duration-150",
                    autoplayEnabled
                      ? "bg-[var(--accent)]"
                      : "bg-current opacity-40",
                  )}
                />
                <span>{isVi ? "Radio tự động" : "Auto Radio"}</span>
              </button>
              <button
                type="button"
                aria-label="Clear queue"
                onClick={() => clearQueue()}
                className={cn(
                  "mussy-focus-ring inline-flex h-7 items-center gap-1 rounded-[8px] px-2 text-[12px] font-medium transition-colors duration-150",
                  palette.textMuted,
                  palette.iconHover,
                )}
              >
                <Trash2 size={13} strokeWidth={1.5} />
                <span>{t.clear}</span>
              </button>
            </div>
          </div>

          <ul className="space-y-0.5">
            {keyedQueue.map(({ track, index, rowKey }) => {
              const isCurrent = index === queueIndex;
              const isDragging = draggedIndex === index;
              const isDropTarget =
                dragOverIndex === index &&
                draggedIndex !== null &&
                draggedIndex !== index;
              const safeCover = upgradeArtworkUrl(track.coverUrl, {
                mode: "thumb",
                size: 160,
              });

              return (
                <li
                  key={rowKey}
                  draggable
                  onDragStart={(e) => {
                    setDraggedIndex(index);
                    setDragOverIndex(index);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(index));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverIndex !== index) {
                      setDragOverIndex(index);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedIndex !== null && draggedIndex !== index) {
                      const movedKey = keyedQueue[draggedIndex]?.rowKey ?? rowKey;
                      snapshotRowPositions(movedKey);
                      moveQueueItem(draggedIndex, index);
                    }
                    setDraggedIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDraggedIndex(null);
                    setDragOverIndex(null);
                  }}
                  onContextMenu={(e) =>
                    openTrackContextMenu(e, {
                      track,
                      queue,
                      index,
                      queueItemIndex: index,
                    })
                  }
                  ref={(node) => {
                    if (node) {
                      rowRefs.current.set(rowKey, node);
                    } else {
                      rowRefs.current.delete(rowKey);
                    }
                  }}
                  className={cn(
                    "group relative flex items-center gap-1.5 rounded-[10px] border px-2 py-1.5 transition-[background-color,border-color,opacity] duration-150",
                    isCurrent
                      ? cn(palette.border, palette.surfaceActive)
                      : cn("border-transparent", palette.rowHover),
                    isDragging && "opacity-45",
                    isDropTarget && "border-[var(--accent)]/60 bg-[var(--accent)]/10",
                  )}
                >
                  <span
                    aria-hidden="true"
                    title={isVi ? "Kéo để sắp xếp" : "Drag to reorder"}
                    className={cn(
                      "hidden shrink-0 cursor-grab items-center justify-center rounded py-1 opacity-35 transition-opacity group-hover:opacity-75 active:cursor-grabbing @[300px]:flex",
                      palette.textMuted,
                    )}
                  >
                    <GripVertical size={13} strokeWidth={1.5} />
                  </span>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (isCurrent) {
                        togglePlayPause();
                      } else {
                        jumpToQueueIndex(index);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (isCurrent) {
                          togglePlayPause();
                        } else {
                          jumpToQueueIndex(index);
                        }
                      }
                    }}
                    className="mussy-focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[6px] text-left"
                  >
                    <div
                      className={cn(
                        "relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border",
                        palette.border,
                        palette.surface,
                      )}
                    >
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
                        <Disc3
                          size={15}
                          strokeWidth={1.5}
                          className={isCurrent ? palette.text : palette.textMuted}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-[13.5px] font-medium leading-[1.3]",
                          isCurrent ? "text-[var(--accent)]" : palette.text,
                        )}
                      >
                        <TrackTitleWithFeat title={track.title} stopPropagation />
                      </p>
                      <div
                        className={cn(
                          "truncate text-[12px] leading-[1.35]",
                          palette.textMuted,
                        )}
                      >
                        <ArtistCredits
                          artistName={track.artistName}
                          albumTitle={track.albumTitle}
                          trackTitle={track.title}
                          stopPropagation
                          linkClassName="hover:underline"
                        />
                      </div>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "font-mono-time hidden shrink-0 text-[12px] @[340px]:inline",
                      palette.textMuted,
                    )}
                  >
                    {track.durationSec > 0
                      ? formatDuration(track.durationSec)
                      : "--:--"}
                  </span>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={`Move ${track.title} up`}
                      disabled={index === 0}
                      onClick={() => {
                        snapshotRowPositions(rowKey);
                        moveQueueItem(index, index - 1);
                      }}
                      className={cn(
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-[6px] opacity-55 transition-[color,background-color,opacity,transform] duration-150 group-hover:opacity-100 group-focus-within:opacity-100 active:scale-90 disabled:pointer-events-none disabled:opacity-20",
                        palette.textMuted,
                        palette.iconHover,
                      )}
                    >
                      <ArrowUp size={13} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${track.title} down`}
                      disabled={index === queue.length - 1}
                      onClick={() => {
                        snapshotRowPositions(rowKey);
                        moveQueueItem(index, index + 1);
                      }}
                      className={cn(
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-[6px] opacity-55 transition-[color,background-color,opacity,transform] duration-150 group-hover:opacity-100 group-focus-within:opacity-100 active:scale-90 disabled:pointer-events-none disabled:opacity-20",
                        palette.textMuted,
                        palette.iconHover,
                      )}
                    >
                      <ArrowDown size={13} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${track.title} from queue`}
                      onClick={() => {
                        snapshotRowPositions(null);
                        removeFromQueue(index);
                      }}
                      className={cn(
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-[6px] opacity-65 transition-[color,background-color,opacity,transform] duration-150 group-hover:opacity-100 group-focus-within:opacity-100 active:scale-90",
                        palette.textMuted,
                        palette.iconHover,
                      )}
                    >
                      <X size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
