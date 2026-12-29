"use client";

import { create } from "zustand";
import type { PersistedPlayerSnapshot } from "@/lib/audio/player-persistence";
import { useUIStore } from "@/stores/ui-store";
import type {
  PlaybackStatus,
  PlayerTrack,
  RepeatMode,
} from "@/types/player";

export interface PlaybackProgressPatch {
  currentTimeSec?: number;
  durationSec?: number;
  bufferedSec?: number;
  trackId?: string | null;
}

export interface PlaybackProgressState {
  trackId: string | null;
  currentTimeSec: number;
  durationSec: number;
  bufferedSec: number;
  setProgress: (patch: PlaybackProgressPatch) => void;
  resetProgress: (durationSec?: number, trackId?: string | null) => void;
}

function sanitizeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

/**
 * Isolated high-frequency playback timing store so time updates do not trigger
 * re-renders in subscribers of `usePlayerStore`.
 */
export const usePlaybackProgressStore = create<PlaybackProgressState>(
  (set) => ({
    trackId: null,
    currentTimeSec: 0,
    durationSec: 0,
    bufferedSec: 0,
    setProgress: (patch) =>
      set((state) => {
        const activeTrackId =
          usePlayerStore.getState().currentTrack?.id ?? null;
        if (
          patch.trackId &&
          activeTrackId &&
          patch.trackId !== activeTrackId
        ) {
          return state;
        }
        if (
          patch.trackId &&
          state.trackId &&
          patch.trackId !== state.trackId
        ) {
          return state;
        }

        const resolvedTrackId =
          patch.trackId ?? state.trackId ?? activeTrackId;
        return {
          trackId: resolvedTrackId,
          currentTimeSec:
            patch.currentTimeSec !== undefined
              ? sanitizeNonNegative(patch.currentTimeSec, state.currentTimeSec)
              : state.currentTimeSec,
          durationSec:
            patch.durationSec !== undefined
              ? sanitizeNonNegative(patch.durationSec, state.durationSec)
              : state.durationSec,
          bufferedSec:
            patch.bufferedSec !== undefined
              ? sanitizeNonNegative(patch.bufferedSec, state.bufferedSec)
              : state.bufferedSec,
        };
      }),
    resetProgress: (durationSec = 0, trackId = null) =>
      set({
        trackId: trackId ?? usePlayerStore.getState().currentTrack?.id ?? null,
        currentTimeSec: 0,
        bufferedSec: 0,
        durationSec: sanitizeNonNegative(durationSec, 0),
      }),
  }),
);

export interface NextTrackInfo {
  index: number;
  track: PlayerTrack;
}

export interface PlayerState {
  currentTrack: PlayerTrack | null;
  queue: PlayerTrack[];
  queueIndex: number;
  shuffle: boolean;
  shuffledOrder: number[];
  repeatMode: RepeatMode;
  volume: number;
  isMuted: boolean;
  crossfadeSeconds: number;
  gaplessEnabled: boolean;
  autoplayEnabled: boolean;
  sleepTimerEndsAt: number | null;
  sleepAfterTrack: boolean;
  status: PlaybackStatus;
  errorMessage: string | null;
  expandedOpen: boolean;
  seekRequestSeq: number;
  seekTargetSec: number | null;
  seekMode: "instant" | "fade";
  lastTransitionReason: "manual" | "ended" | "crossfade";
  lastTransitionSource: "play" | "next" | "prev" | "jump" | "ended" | "crossfade";

  playTrack: (
    track: PlayerTrack,
    queue?: PlayerTrack[],
    startIndex?: number,
  ) => void;
  enqueueNext: (track: PlayerTrack) => void;
  addToQueue: (track: PlayerTrack) => void;
  appendAutoplayTracks: (tracks: PlayerTrack[], autoAdvance?: boolean) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  jumpToQueueIndex: (index: number) => void;
  togglePlayPause: () => void;
  setStatus: (status: PlaybackStatus, errorMessage?: string | null) => void;
  getNextTrackInfo: (
    reason?: "manual" | "ended" | "crossfade",
  ) => NextTrackInfo | null;
  nextTrack: (reason?: "manual" | "ended" | "crossfade") => void;
  previousTrack: (currentTimeSec?: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setCrossfadeSeconds: (seconds: number) => void;
  setGaplessEnabled: (enabled: boolean) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  setSleepTimer: (mode: number | "end-of-track" | null) => void;
  requestSeek: (sec: number, options?: { fade?: boolean }) => void;
  clearSeekRequest: () => void;
  setExpandedOpen: (open: boolean) => void;
  hydrateSavedState: (snapshot: Partial<PersistedPlayerSnapshot>) => void;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clampCrossfade(value: number): number {
  return Math.min(12, Math.max(0, Math.round(value)));
}

function buildShuffledOrder(length: number, activeIndex: number): number[] {
  if (length <= 0) return [];

  const clampedActive = Math.min(length - 1, Math.max(0, activeIndex));
  const rest: number[] = [];
  for (let i = 0; i < length; i++) {
    if (i !== clampedActive) {
      rest.push(i);
    }
  }

  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const itemI = rest[i];
    const itemJ = rest[j];
    if (itemI !== undefined && itemJ !== undefined) {
      rest[i] = itemJ;
      rest[j] = itemI;
    }
  }

  return [clampedActive, ...rest];
}

function isValidPermutation(order: number[], length: number): boolean {
  if (order.length !== length) return false;
  const seen = new Set<number>();
  for (const idx of order) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= length || seen.has(idx)) {
      return false;
    }
    seen.add(idx);
  }
  return seen.size === length;
}

function getTraversalOrder(
  queueLength: number,
  shuffle: boolean,
  shuffledOrder: number[],
): number[] {
  if (shuffle && isValidPermutation(shuffledOrder, queueLength)) {
    return shuffledOrder;
  }
  return Array.from({ length: queueLength }, (_, i) => i);
}

function remapMovedIndex(
  index: number,
  fromIndex: number,
  toIndex: number,
): number {
  if (index === fromIndex) return toIndex;
  if (fromIndex < index && index <= toIndex) return index - 1;
  if (toIndex <= index && index < fromIndex) return index + 1;
  return index;
}

function resolveStartIndex(
  queue: PlayerTrack[],
  track: PlayerTrack,
  startIndex?: number,
): number {
  if (
    typeof startIndex === "number" &&
    Number.isInteger(startIndex) &&
    startIndex >= 0 &&
    startIndex < queue.length &&
    queue[startIndex]?.id === track.id
  ) {
    return startIndex;
  }

  return queue.findIndex((item) => item.id === track.id);
}

/**
 * Pure helper computing the upcoming track for queue traversal or gapless preloading.
 */
export function resolveNextTrackInfo(
  state: Pick<
    PlayerState,
    "queue" | "queueIndex" | "shuffle" | "shuffledOrder" | "repeatMode"
  >,
  reason: "manual" | "ended" | "crossfade" = "manual",
): NextTrackInfo | null {
  const { queue, queueIndex, shuffle, shuffledOrder, repeatMode } = state;
  if (queue.length === 0) return null;

  if (repeatMode === "one" && (reason === "ended" || reason === "crossfade")) {
    const current = queue[queueIndex];
    return current ? { index: queueIndex, track: current } : null;
  }

  const order = getTraversalOrder(queue.length, shuffle, shuffledOrder);
  const pos = order.indexOf(queueIndex);
  if (pos < 0) return null;

  if (pos + 1 < order.length) {
    const nextIdx = order[pos + 1];
    if (nextIdx === undefined) return null;
    const nextTrack = queue[nextIdx];
    return nextTrack ? { index: nextIdx, track: nextTrack } : null;
  }

  if (repeatMode === "all" && order.length > 0) {
    const wrapIdx = order[0];
    if (wrapIdx === undefined) return null;
    const wrapTrack = queue[wrapIdx];
    return wrapTrack ? { index: wrapIdx, track: wrapTrack } : null;
  }

  return null;
}

const NEXT_REPEAT_MODE: Record<RepeatMode, RepeatMode> = {
  off: "all",
  all: "one",
  one: "off",
};

function createEmptyQueueInitPatch(track: PlayerTrack, shuffle: boolean) {
  return {
    queue: [track],
    queueIndex: 0,
    shuffledOrder: shuffle ? [0] : [],
    currentTrack: track,
    status: "paused" as const,
    errorMessage: null,
    seekTargetSec: null,
  };
}

function createTrackSwitchPatch(
  queueIndex: number,
  track: PlayerTrack,
  status: PlaybackStatus = "loading",
  lastTransitionReason: "manual" | "ended" | "crossfade" = "manual",
  lastTransitionSource: "play" | "next" | "prev" | "jump" | "ended" | "crossfade" = "play",
) {
  return {
    queueIndex,
    currentTrack: track,
    status,
    errorMessage: null,
    seekTargetSec: null,
    lastTransitionReason,
    lastTransitionSource,
  };
}

/**
 * Primary low-frequency player queue, transport, and preferences store.
 */
export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  queue: [],
  queueIndex: 0,
  shuffle: false,
  shuffledOrder: [],
  repeatMode: "off",
  volume: 0.85,
  isMuted: false,
  crossfadeSeconds: process.env.NODE_ENV === "test" ? 0 : 5,
  gaplessEnabled: true,
  autoplayEnabled: true,
  sleepTimerEndsAt: null,
  sleepAfterTrack: false,
  status: "idle",
  errorMessage: null,
  expandedOpen: false,
  seekRequestSeq: 0,
  seekTargetSec: null,
  seekMode: "instant",
  lastTransitionReason: "manual",
  lastTransitionSource: "play",

  playTrack: (track, queue, startIndex) => {
    const state = get();
    let nextQueue: PlayerTrack[];
    let resolvedIndex: number;

    if (queue && queue.length > 0) {
      nextQueue = [...queue];
      const matched = resolveStartIndex(nextQueue, track, startIndex);
      if (matched >= 0) {
        resolvedIndex = matched;
      } else {
        nextQueue = [track, ...nextQueue];
        resolvedIndex = 0;
      }
    } else {
      const matched = resolveStartIndex(state.queue, track, startIndex);
      if (matched >= 0) {
        nextQueue = state.queue;
        resolvedIndex = matched;
      } else {
        nextQueue = [track];
        resolvedIndex = 0;
      }
    }

    const activeTrack = nextQueue[resolvedIndex] ?? track;
    const shuffledOrder = state.shuffle
      ? buildShuffledOrder(nextQueue.length, resolvedIndex)
      : [];

    set({
      queue: nextQueue,
      shuffledOrder,
      ...createTrackSwitchPatch(resolvedIndex, activeTrack, "loading"),
    });
    usePlaybackProgressStore
      .getState()
      .resetProgress(activeTrack.durationSec, activeTrack.id);

    if (
      typeof window !== "undefined" &&
      window.innerWidth >= 1024 &&
      process.env.NODE_ENV !== "test"
    ) {
      const ui = useUIStore.getState();
      if (!ui.rightPanelOpen) {
        ui.openRightPanelTab("now-playing");
      }
    }
  },

  enqueueNext: (track) => {
    const state = get();
    if (state.queue.length === 0) {
      set(createEmptyQueueInitPatch(track, state.shuffle));
      usePlaybackProgressStore
        .getState()
        .resetProgress(track.durationSec, track.id);
      return;
    }

    const insertIndex = Math.min(
      state.queue.length,
      Math.max(0, state.queueIndex) + 1,
    );
    const nextQueue = [
      ...state.queue.slice(0, insertIndex),
      track,
      ...state.queue.slice(insertIndex),
    ];

    let nextShuffledOrder: number[] = [];
    if (state.shuffle) {
      const baseOrder = isValidPermutation(
        state.shuffledOrder,
        state.queue.length,
      )
        ? state.shuffledOrder
        : buildShuffledOrder(state.queue.length, state.queueIndex);

      const shifted = baseOrder.map((idx) =>
        idx >= insertIndex ? idx + 1 : idx,
      );
      const activePos = shifted.indexOf(state.queueIndex);
      nextShuffledOrder =
        activePos >= 0
          ? [
              ...shifted.slice(0, activePos + 1),
              insertIndex,
              ...shifted.slice(activePos + 1),
            ]
          : [
              state.queueIndex,
              insertIndex,
              ...shifted.filter((idx) => idx !== state.queueIndex),
            ];
    }

    set({
      queue: nextQueue,
      shuffledOrder: nextShuffledOrder,
    });
  },

  addToQueue: (track) => {
    const state = get();
    if (state.queue.length === 0) {
      set(createEmptyQueueInitPatch(track, state.shuffle));
      usePlaybackProgressStore
        .getState()
        .resetProgress(track.durationSec, track.id);
      return;
    }

    const appendedIndex = state.queue.length;
    const nextQueue = [...state.queue, track];
    let nextShuffledOrder: number[] = [];

    if (state.shuffle) {
      const baseOrder = isValidPermutation(
        state.shuffledOrder,
        state.queue.length,
      )
        ? state.shuffledOrder
        : buildShuffledOrder(state.queue.length, state.queueIndex);
      nextShuffledOrder = [...baseOrder, appendedIndex];
    }

    set({
      queue: nextQueue,
      shuffledOrder: nextShuffledOrder,
    });
  },

  appendAutoplayTracks: (tracks, autoAdvance = false) => {
    if (!tracks.length) return;
    const state = get();
    const existingIds = new Set(state.queue.map((t) => t.id));
    const existingVids = new Set(
      state.queue
        .map((t) => t.externalVideoId)
        .filter((v): v is string => Boolean(v)),
    );
    const unique = tracks.filter((t) => {
      if (existingIds.has(t.id)) return false;
      if (t.externalVideoId && existingVids.has(t.externalVideoId)) return false;
      existingIds.add(t.id);
      if (t.externalVideoId) existingVids.add(t.externalVideoId);
      return true;
    });
    if (unique.length === 0) return;

    const startNewIndex = state.queue.length;
    const nextQueue = [...state.queue, ...unique];
    let nextShuffledOrder = state.shuffledOrder;
    if (state.shuffle) {
      const baseOrder = isValidPermutation(
        state.shuffledOrder,
        state.queue.length,
      )
        ? state.shuffledOrder
        : buildShuffledOrder(state.queue.length, state.queueIndex);
      const addedIndices = unique.map((_, i) => startNewIndex + i);
      nextShuffledOrder = [...baseOrder, ...addedIndices];
    }

    if (autoAdvance && state.queue.length > 0) {
      const firstTrack = unique[0]!;
      set({
        queue: nextQueue,
        shuffledOrder: nextShuffledOrder,
        ...createTrackSwitchPatch(
          startNewIndex,
          firstTrack,
          "loading",
          "ended",
          "ended",
        ),
      });
      usePlaybackProgressStore
        .getState()
        .resetProgress(firstTrack.durationSec, firstTrack.id);
      return;
    }

    set({
      queue: nextQueue,
      shuffledOrder: nextShuffledOrder,
    });
  },

  removeFromQueue: (index) => {
    const state = get();
    if (!Number.isInteger(index) || index < 0 || index >= state.queue.length) {
      return;
    }

    const nextQueue = state.queue.filter((_, i) => i !== index);
    if (nextQueue.length === 0) {
      set({
        queue: [],
        queueIndex: 0,
        shuffledOrder: [],
        currentTrack: null,
        status: "idle",
        errorMessage: null,
        seekTargetSec: null,
        sleepAfterTrack: false,
      });
      usePlaybackProgressStore.getState().resetProgress(0, null);
      return;
    }

    const hadValidShuffle =
      state.shuffle &&
      isValidPermutation(state.shuffledOrder, state.queue.length);
    const compactedShuffle = hadValidShuffle
      ? state.shuffledOrder
          .filter((idx) => idx !== index)
          .map((idx) => (idx > index ? idx - 1 : idx))
      : [];

    if (index !== state.queueIndex) {
      const nextQueueIndex =
        index < state.queueIndex ? state.queueIndex - 1 : state.queueIndex;
      const nextShuffledOrder = state.shuffle
        ? isValidPermutation(compactedShuffle, nextQueue.length)
          ? compactedShuffle
          : buildShuffledOrder(nextQueue.length, nextQueueIndex)
        : [];

      set({
        queue: nextQueue,
        queueIndex: nextQueueIndex,
        shuffledOrder: nextShuffledOrder,
      });
      return;
    }

    let nextQueueIndex: number;
    let nextShuffledOrder: number[] = [];

    if (state.shuffle) {
      if (hadValidShuffle && isValidPermutation(compactedShuffle, nextQueue.length)) {
        const oldPos = state.shuffledOrder.indexOf(index);
        const nextPos =
          oldPos >= 0 ? Math.min(oldPos, compactedShuffle.length - 1) : 0;
        nextQueueIndex = compactedShuffle[nextPos] ?? 0;
        nextShuffledOrder = compactedShuffle;
      } else {
        nextQueueIndex = Math.min(index, nextQueue.length - 1);
        nextShuffledOrder = buildShuffledOrder(nextQueue.length, nextQueueIndex);
      }
    } else {
      nextQueueIndex = Math.min(index, nextQueue.length - 1);
    }

    const nextTrackItem = nextQueue[nextQueueIndex] ?? null;
    if (!nextTrackItem) return;

    set({
      queue: nextQueue,
      shuffledOrder: nextShuffledOrder,
      ...createTrackSwitchPatch(
        nextQueueIndex,
        nextTrackItem,
        state.status === "paused" ? "paused" : "loading",
      ),
    });
    usePlaybackProgressStore
      .getState()
      .resetProgress(nextTrackItem.durationSec, nextTrackItem.id);
  },

  moveQueueItem: (fromIndex, toIndex) => {
    const state = get();
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      fromIndex >= state.queue.length ||
      toIndex < 0 ||
      toIndex >= state.queue.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const nextQueue = [...state.queue];
    const [moved] = nextQueue.splice(fromIndex, 1);
    if (!moved) return;
    nextQueue.splice(toIndex, 0, moved);

    const nextQueueIndex = remapMovedIndex(
      state.queueIndex,
      fromIndex,
      toIndex,
    );

    let nextShuffledOrder: number[] = [];
    if (state.shuffle) {
      const remapped = state.shuffledOrder.map((idx) =>
        remapMovedIndex(idx, fromIndex, toIndex),
      );
      nextShuffledOrder = isValidPermutation(remapped, nextQueue.length)
        ? remapped
        : buildShuffledOrder(nextQueue.length, nextQueueIndex);
    }

    set({
      queue: nextQueue,
      queueIndex: nextQueueIndex,
      shuffledOrder: nextShuffledOrder,
      currentTrack: nextQueue[nextQueueIndex] ?? state.currentTrack,
    });
  },

  clearQueue: () => {
    set({
      queue: [],
      queueIndex: 0,
      shuffledOrder: [],
      currentTrack: null,
      status: "idle",
      errorMessage: null,
      sleepAfterTrack: false,
      seekTargetSec: null,
    });
    usePlaybackProgressStore.getState().resetProgress(0, null);
  },

  jumpToQueueIndex: (index) => {
    const state = get();
    if (!Number.isInteger(index) || index < 0 || index >= state.queue.length) {
      return;
    }

    const targetTrack = state.queue[index];
    if (!targetTrack) return;

    let nextShuffledOrder: number[] = [];
    if (state.shuffle) {
      if (isValidPermutation(state.shuffledOrder, state.queue.length)) {
        nextShuffledOrder = [
          index,
          ...state.shuffledOrder.filter((idx) => idx !== index),
        ];
      } else {
        nextShuffledOrder = buildShuffledOrder(state.queue.length, index);
      }
    }

    set({
      shuffledOrder: nextShuffledOrder,
      ...createTrackSwitchPatch(index, targetTrack, "loading", "manual", "jump"),
    });
    usePlaybackProgressStore
      .getState()
      .resetProgress(targetTrack.durationSec, targetTrack.id);
  },

  togglePlayPause: () => {
    const state = get();
    if (!state.currentTrack) return;

    if (
      state.status === "playing" ||
      state.status === "loading" ||
      state.status === "buffering" ||
      state.status === "retrying"
    ) {
      set({ status: "paused" });
      return;
    }

    set({ status: "playing", errorMessage: null });
  },

  setStatus: (status, errorMessage) => {
    set((state) => ({
      status,
      errorMessage:
        errorMessage !== undefined
          ? errorMessage
          : status === "error"
            ? state.errorMessage
            : null,
    }));
  },

  getNextTrackInfo: (reason = "manual") => resolveNextTrackInfo(get(), reason),

  nextTrack: (reason = "manual") => {
    const state = get();
    if (!state.currentTrack || state.queue.length === 0) {
      if (state.sleepAfterTrack) {
        set({ sleepAfterTrack: false });
      }
      return;
    }

    if ((reason === "ended" || reason === "crossfade") && state.sleepAfterTrack) {
      set({
        sleepAfterTrack: false,
        status: "paused",
      });
      return;
    }

    if (
      state.repeatMode === "one" &&
      (reason === "ended" || reason === "crossfade")
    ) {
      set((prev) => ({
        status: "playing",
        errorMessage: null,
        seekRequestSeq: prev.seekRequestSeq + 1,
        seekTargetSec: 0,
      }));
      usePlaybackProgressStore
        .getState()
        .resetProgress(state.currentTrack.durationSec, state.currentTrack.id);
      return;
    }

    const next = resolveNextTrackInfo(state, reason);
    if (!next) {
      set({ status: "paused" });
      return;
    }

    if (next.index === state.queueIndex && next.track.id === state.currentTrack.id) {
      set((prev) => ({
        status: "playing",
        errorMessage: null,
        seekRequestSeq: prev.seekRequestSeq + 1,
        seekTargetSec: 0,
      }));
      usePlaybackProgressStore
        .getState()
        .resetProgress(next.track.durationSec, next.track.id);
      return;
    }

    const source =
      reason === "crossfade"
        ? "crossfade"
        : reason === "ended"
          ? "ended"
          : "next";
    set(createTrackSwitchPatch(next.index, next.track, "loading", reason, source));
    usePlaybackProgressStore
      .getState()
      .resetProgress(next.track.durationSec, next.track.id);
  },

  previousTrack: (currentTimeSec) => {
    const state = get();
    if (!state.currentTrack || state.queue.length === 0) {
      return;
    }

    if (typeof currentTimeSec === "number" && currentTimeSec > 3) {
      get().requestSeek(0);
      return;
    }

    const order = getTraversalOrder(
      state.queue.length,
      state.shuffle,
      state.shuffledOrder,
    );
    const pos = order.indexOf(state.queueIndex);

    let prevIdx: number | undefined;
    if (pos > 0) {
      prevIdx = order[pos - 1];
    } else if (state.repeatMode === "all" && order.length > 0) {
      const candidate = order[order.length - 1];
      if (candidate !== state.queueIndex) {
        prevIdx = candidate;
      }
    }

    if (prevIdx !== undefined) {
      const prevTrackItem = state.queue[prevIdx];
      if (prevTrackItem) {
        set(createTrackSwitchPatch(prevIdx, prevTrackItem, "loading", "manual", "prev"));
        usePlaybackProgressStore
          .getState()
          .resetProgress(prevTrackItem.durationSec, prevTrackItem.id);
        return;
      }
    }

    get().requestSeek(0);
  },

  toggleShuffle: () => {
    set((state) => {
      const nextShuffle = !state.shuffle;
      return {
        shuffle: nextShuffle,
        shuffledOrder: nextShuffle
          ? buildShuffledOrder(state.queue.length, state.queueIndex)
          : [],
      };
    });
  },

  cycleRepeatMode: () => {
    set((state) => ({
      repeatMode: NEXT_REPEAT_MODE[state.repeatMode],
    }));
  },

  setVolume: (volume) => {
    if (!Number.isFinite(volume)) return;
    const clamped = clampUnit(volume);
    set((state) => ({
      volume: clamped,
      isMuted: clamped > 0 && state.isMuted ? false : state.isMuted,
    }));
  },

  toggleMute: () => {
    set((state) => ({ isMuted: !state.isMuted }));
  },

  setCrossfadeSeconds: (seconds) => {
    if (!Number.isFinite(seconds)) return;
    set({ crossfadeSeconds: clampCrossfade(seconds) });
  },

  setGaplessEnabled: (enabled) => {
    set({ gaplessEnabled: Boolean(enabled) });
  },

  setAutoplayEnabled: (enabled) => {
    const normalized = Boolean(enabled);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("mussy:autoplay-enabled", String(normalized));
      }
    } catch {
      // Ignore storage errors
    }
    set({ autoplayEnabled: normalized });
  },

  setSleepTimer: (mode) => {
    if (mode === null) {
      set({ sleepTimerEndsAt: null, sleepAfterTrack: false });
      return;
    }

    if (mode === "end-of-track") {
      set({ sleepTimerEndsAt: null, sleepAfterTrack: true });
      return;
    }

    if (!Number.isFinite(mode) || mode <= 0) {
      set({ sleepTimerEndsAt: null, sleepAfterTrack: false });
      return;
    }

    set({
      sleepTimerEndsAt: Date.now() + mode * 60_000,
      sleepAfterTrack: false,
    });
  },

  requestSeek: (sec, options) => {
    const target = sanitizeNonNegative(sec, 0);
    set((state) => ({
      seekRequestSeq: state.seekRequestSeq + 1,
      seekTargetSec: target,
      seekMode: options?.fade ? "fade" : "instant",
    }));
  },

  clearSeekRequest: () => {
    set({ seekTargetSec: null, seekMode: "instant" });
  },

  setExpandedOpen: (open) => {
    set({ expandedOpen: Boolean(open) });
  },

  hydrateSavedState: (snapshot) => {
    const state = get();
    let nextQueue = Array.isArray(snapshot.queue)
      ? snapshot.queue.slice(0, 200)
      : state.queue;

    let nextQueueIndex =
      nextQueue.length === 0
        ? 0
        : typeof snapshot.queueIndex === "number" &&
            Number.isFinite(snapshot.queueIndex)
          ? Math.min(
              nextQueue.length - 1,
              Math.max(0, Math.trunc(snapshot.queueIndex)),
            )
          : Math.min(nextQueue.length - 1, Math.max(0, state.queueIndex));

    let nextCurrentTrack =
      snapshot.currentTrack !== undefined
        ? snapshot.currentTrack
        : (nextQueue[nextQueueIndex] ?? state.currentTrack);

    if (nextCurrentTrack && nextQueue.length === 0) {
      nextQueue = [nextCurrentTrack];
      nextQueueIndex = 0;
    } else if (nextCurrentTrack && nextQueue.length > 0) {
      if (nextQueue[nextQueueIndex]?.id !== nextCurrentTrack.id) {
        const idx = nextQueue.findIndex((t) => t.id === nextCurrentTrack?.id);
        if (idx >= 0) {
          nextQueueIndex = idx;
        } else {
          nextCurrentTrack = nextQueue[nextQueueIndex] ?? nextCurrentTrack;
        }
      }
    } else if (!nextCurrentTrack && nextQueue.length > 0) {
      nextCurrentTrack = nextQueue[nextQueueIndex] ?? null;
    }

    const nextShuffle =
      typeof snapshot.shuffle === "boolean" ? snapshot.shuffle : state.shuffle;
    const nextRepeat: RepeatMode =
      snapshot.repeatMode === "off" ||
      snapshot.repeatMode === "all" ||
      snapshot.repeatMode === "one"
        ? snapshot.repeatMode
        : state.repeatMode;

    const nextVolume =
      typeof snapshot.volume === "number" && Number.isFinite(snapshot.volume)
        ? clampUnit(snapshot.volume)
        : state.volume;
    const nextMuted =
      typeof snapshot.isMuted === "boolean" ? snapshot.isMuted : state.isMuted;
    const nextCrossfade =
      typeof snapshot.crossfadeSeconds === "number" &&
      Number.isFinite(snapshot.crossfadeSeconds)
        ? clampCrossfade(snapshot.crossfadeSeconds)
        : state.crossfadeSeconds;
    const nextGapless =
      typeof snapshot.gaplessEnabled === "boolean"
        ? snapshot.gaplessEnabled
        : state.gaplessEnabled;

    set({
      queue: nextQueue,
      queueIndex: nextQueueIndex,
      currentTrack: nextCurrentTrack,
      shuffle: nextShuffle,
      shuffledOrder:
        nextShuffle && nextQueue.length > 0
          ? buildShuffledOrder(nextQueue.length, nextQueueIndex)
          : [],
      repeatMode: nextRepeat,
      volume: nextVolume,
      isMuted: nextMuted,
      crossfadeSeconds: nextCrossfade,
      gaplessEnabled: nextGapless,
      status: nextCurrentTrack ? "paused" : "idle",
      errorMessage: null,
      seekTargetSec: null,
    });

    if (nextCurrentTrack) {
      const durationSec = sanitizeNonNegative(nextCurrentTrack.durationSec, 0);
      const rawPos = sanitizeNonNegative(snapshot.positionSec, 0);
      const positionSec =
        durationSec > 0 ? Math.min(rawPos, durationSec) : rawPos;
      usePlaybackProgressStore
        .getState()
        .resetProgress(durationSec, nextCurrentTrack.id);
      usePlaybackProgressStore.getState().setProgress({
        trackId: nextCurrentTrack.id,
        currentTimeSec: positionSec,
        durationSec,
        bufferedSec: 0,
      });
    } else {
      usePlaybackProgressStore.getState().resetProgress(0, null);
    }
  },
}));
