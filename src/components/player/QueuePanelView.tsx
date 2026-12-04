"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  Disc3,
  GripVertical,
  ListMusic,
  Loader2,
  Plus,
  Radio,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { openTrackContextMenu } from "@/components/player/TrackContextMenu";
import { StateCard } from "@/components/ui/StateCard";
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
      textSecondary: "text-white/80",
      textMuted: "text-white/60",
      textDim: "text-white/40",
      border: "border-white/10",
      borderActive: "border-white/20",
      surface: "bg-white/5",
      surfaceInput: "bg-white/10 focus:bg-white/15 focus:border-white/30",
      surfaceHover: "hover:border-white/15 hover:bg-white/10",
      surfaceActive: "bg-white/15",
      iconHover: "hover:bg-white/10 hover:text-white",
      queuedActive: "border-white/40 bg-white/30 text-white",
      queuedIdle: "border-white/15 bg-white/10 text-white/80 hover:bg-white/20 hover:text-white",
      placeholder: "placeholder-white/40",
    };
  }
  return {
    text: "text-[var(--rp-text)]",
    textSecondary: "text-[var(--rp-text-secondary)]",
    textMuted: "text-[var(--rp-text-muted)]",
    textDim: "text-[var(--rp-text-muted)]",
    border: "border-[var(--rp-border)]",
    borderActive: "border-[var(--rp-border)]",
    surface: "bg-[var(--rp-surface)]",
    surfaceInput: "bg-[var(--rp-surface)] focus:bg-[var(--rp-surface-hover)] focus:border-[var(--accent)]",
    surfaceHover: "hover:border-[var(--rp-border)] hover:bg-[var(--rp-surface-hover)]",
    surfaceActive: "bg-[var(--rp-surface-active)]",
    iconHover: "hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]",
    queuedActive: "border-[var(--rp-border)] bg-[var(--rp-surface-active)] text-[var(--rp-text)]",
    queuedIdle: "border-[var(--rp-border)] bg-[var(--rp-surface)] text-[var(--rp-text-secondary)] hover:bg-[var(--rp-surface-hover)] hover:text-[var(--rp-text)]",
    placeholder: "placeholder-[var(--rp-text-muted)]",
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
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const autoplayEnabled = usePlayerStore((s) => s.autoplayEnabled);
  const setAutoplayEnabled = usePlayerStore((s) => s.setAutoplayEnabled);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const enqueueNext = usePlayerStore((s) => s.enqueueNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PlayerTrack[]>([]);
  const [addedStatus, setAddedStatus] = useState<Record<string, "next" | "queued" | null>>({});
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const prevTopsRef = useRef<Map<string, number> | null>(null);
  const movedRowKeyRef = useRef<string | null>(null);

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
                  transform: `translate3d(0, ${deltaY}px, 0) scale(1.018)`,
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
            duration: 340,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
      }
    });
  }, [keyedQueue]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!val.trim()) {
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

  const handleEnqueueNext = (track: PlayerTrack) => {
    enqueueNext(track);
    setAddedStatus((prev) => ({ ...prev, [track.id]: "next" }));
    setTimeout(() => {
      setAddedStatus((prev) => ({ ...prev, [track.id]: null }));
    }, 2000);
  };

  const handleAddToQueue = (track: PlayerTrack) => {
    addToQueue(track);
    setAddedStatus((prev) => ({ ...prev, [track.id]: "queued" }));
    setTimeout(() => {
      setAddedStatus((prev) => ({ ...prev, [track.id]: null }));
    }, 2000);
  };

  const isSearchActive = searchQuery.trim().length > 0;

  return (
    <div className="min-w-0 w-full space-y-4">
      {/* Search Input for Quick Queueing */}
      <div className="relative min-w-0 w-full">
        <Search
          size={15}
          strokeWidth={1.5}
          className={cn("absolute left-3.5 top-1/2 -translate-y-1/2", palette.textMuted)}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder={t.queueSearchPlaceholder}
          className={cn(
            "w-full rounded-full border py-2 pl-9 pr-9 text-[13px] backdrop-blur-xl transition-all focus:outline-none",
            palette.border,
            palette.text,
            palette.placeholder,
            palette.surfaceInput,
          )}
        />
        {searching ? (
          <Loader2
            size={14}
            className={cn("absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin", palette.textMuted)}
          />
        ) : searchQuery ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setSearchQuery("");
              setSearchResults([]);
            }}
            className={cn(
              "mussy-focus-ring absolute right-3 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full",
              palette.textMuted,
              palette.iconHover,
            )}
          >
            <X size={13} />
          </button>
        ) : null}
      </div>

      {/* Active Search Results Section */}
      {isSearchActive ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={cn("text-[12px] font-semibold uppercase tracking-wider", palette.textMuted)}>
              {t.searchResults}
            </span>
            <span className={cn("text-[11px]", palette.textDim)}>
              {searchResults.length} {t.songsFullUnit}
            </span>
          </div>

          {searching && searchResults.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className={cn("animate-spin", palette.textDim)} />
            </div>
          ) : searchResults.length === 0 ? (
            <div className={cn("py-6 text-center text-[13px]", palette.textDim)}>
              {t.noMatchingQueueTracks}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {searchResults.map((track) => {
                const safeCover = upgradeArtworkUrl(track.coverUrl, {
                  mode: "thumb",
                  size: 160,
                });
                const status = addedStatus[track.id];

                return (
                  <li
                    key={track.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border p-2 transition-all",
                      palette.border,
                      palette.surface,
                      palette.surfaceHover,
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      {safeCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={safeCover}
                          alt=""
                          referrerPolicy="no-referrer"
                          className={cn("h-10 w-10 shrink-0 rounded-lg border object-cover", palette.border)}
                        />
                      ) : (
                        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border", palette.border, palette.surface)}>
                          <Disc3 size={16} className={palette.textDim} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-[13px] font-semibold", palette.text)}>
                          {track.title}
                        </p>
                        <p className={cn("truncate text-[11px]", palette.textMuted)}>
                          {track.artistName}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Phát tiếp theo: ${track.title}`}
                        onClick={() => handleEnqueueNext(track)}
                        className={cn(
                          "mussy-focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150",
                          status === "next"
                            ? "border-[var(--status-positive)]/45 bg-[var(--status-positive)]/25 text-[var(--status-positive)]"
                            : "border-[var(--status-positive)]/35 bg-[var(--status-positive)]/12 text-[var(--status-positive)] hover:bg-[var(--status-positive)]/20",
                        )}
                      >
                        {status === "next" ? (
                          <>
                            <Check size={12} strokeWidth={2.5} />
                            <span>{t.queuedNext}</span>
                          </>
                        ) : (
                          <>
                            <CornerDownRight size={12} strokeWidth={2} />
                            <span>{t.playNext}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label={`${t.addToQueue}: ${track.title}`}
                        onClick={() => handleAddToQueue(track)}
                        className={cn(
                          "mussy-focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-150",
                          status === "queued" ? palette.queuedActive : palette.queuedIdle,
                        )}
                      >
                        {status === "queued" ? (
                          <>
                            <Check size={12} strokeWidth={2.5} />
                            <span>{t.addedToQueue}</span>
                          </>
                        ) : (
                          <>
                            <Plus size={12} strokeWidth={2} />
                            <span>{t.addToQueue}</span>
                          </>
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
        <div className="space-y-3">
          <div className={cn("flex flex-wrap items-center justify-between gap-2 border-b pb-2", palette.border)}>
            <span className={cn("font-mono-time text-[12px] font-medium", palette.textMuted)}>
              {queue.length} {queue.length === 1 ? t.trackInQueueSingular : t.tracksInQueuePlural}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={autoplayEnabled}
                onClick={() => {
                  const next = !autoplayEnabled;
                  setAutoplayEnabled(next);
                  try {
                    window.localStorage.setItem("mussy:autoplay-enabled", String(next));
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
                  "mussy-focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
                  autoplayEnabled
                    ? "border-[var(--accent)]/45 bg-[var(--accent)]/15 text-[var(--accent)]"
                    : cn(palette.border, palette.surface, palette.textMuted),
                )}
              >
                <Radio size={11} strokeWidth={2} />
                <span>{isVi ? "Radio tự động" : "Auto Radio"}</span>
              </button>
              <button
                type="button"
                aria-label="Clear queue"
                onClick={() => clearQueue()}
                className={cn(
                  "mussy-focus-ring inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] transition-colors duration-150",
                  palette.textMuted,
                  palette.iconHover,
                )}
              >
                <Trash2 size={13} strokeWidth={1.5} />
                <span>{t.clear}</span>
              </button>
            </div>
          </div>

          <ul className="space-y-1.5">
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
                    "group relative flex items-center gap-1.5 rounded-xl border p-2 transition-[background-color,border-color,box-shadow,opacity] duration-150",
                    isCurrent
                      ? cn(palette.borderActive, palette.surfaceActive, "shadow-sm")
                      : cn("border-transparent", palette.surfaceHover),
                    isDragging && "opacity-45",
                    isDropTarget && "ring-1 ring-[var(--accent)]/70 bg-[var(--accent)]/10",
                  )}
                >
                  <span
                    aria-hidden="true"
                    title={isVi ? "Kéo để sắp xếp" : "Drag to reorder"}
                    className={cn(
                      "hidden shrink-0 cursor-grab items-center justify-center rounded py-1 opacity-35 transition-opacity group-hover:opacity-80 active:cursor-grabbing sm:flex",
                      palette.textMuted,
                    )}
                  >
                    <GripVertical size={13} strokeWidth={1.75} />
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpToQueueIndex(index)}
                    className="mussy-focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left"
                  >
                    {safeCover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={safeCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        onLoad={handleArtworkImgLoad}
                        onError={handleArtworkImgError}
                        className={cn("h-9 w-9 shrink-0 rounded-lg border object-cover", palette.border)}
                      />
                    ) : (
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border", palette.border, palette.surface)}>
                        <Disc3
                          size={15}
                          strokeWidth={1.5}
                          className={isCurrent ? palette.text : palette.textDim}
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-[13px] font-semibold",
                          isCurrent ? palette.text : palette.textSecondary,
                        )}
                      >
                        {track.title}
                      </p>
                      <p className={cn("truncate text-[11px]", palette.textMuted)}>
                        {track.artistName}
                      </p>
                    </div>
                  </button>

                  <span className={cn("font-mono-time hidden shrink-0 text-[11px] sm:inline", palette.textDim)}>
                    {track.durationSec > 0 ? formatDuration(track.durationSec) : "--:--"}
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
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-lg transition-[color,background-color,transform] duration-150 hover:-translate-y-0.5 active:scale-75 disabled:pointer-events-none disabled:opacity-20",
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
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-lg transition-[color,background-color,transform] duration-150 hover:translate-y-0.5 active:scale-75 disabled:pointer-events-none disabled:opacity-20",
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
                        "mussy-focus-ring flex h-7 w-7 items-center justify-center rounded-lg transition-[color,background-color,transform] duration-150 active:scale-75",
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
