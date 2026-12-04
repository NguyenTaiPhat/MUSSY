"use client";

import { create } from "zustand";
import type { PlayerTrack } from "@/types/player";

export const LISTENING_STATS_STORAGE_KEY = "mussy:listening-stats:v1";
const MAX_STORED_EVENTS = 2000;
const MERGE_WINDOW_MS = 10 * 60 * 1000;

export interface ListeningEvent {
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  seconds: number;
  timestamp: number;
}

export type RecapRange = "7d" | "30d" | "all";

export interface RecapTopTrack {
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  seconds: number;
  plays: number;
}

export interface RecapTopArtist {
  artistName: string;
  seconds: number;
  plays: number;
}

export interface RecapPersona {
  id: string;
  vi: string;
  en: string;
  descVi: string;
  descEn: string;
}

export interface RecapSummary {
  totalSeconds: number;
  totalPlays: number;
  topTracks: RecapTopTrack[];
  topArtists: RecapTopArtist[];
  peakHour: number;
  persona: RecapPersona;
  isEstimated: boolean;
}

interface ListeningStatsState {
  hydrated: boolean;
  events: ListeningEvent[];
  hydrate: () => void;
  recordListeningTick: (track: PlayerTrack, deltaSec: number) => void;
  clearStats: () => void;
}

function saveStats(events: ListeningEvent[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LISTENING_STATS_STORAGE_KEY,
      JSON.stringify({ events: events.slice(-MAX_STORED_EVENTS) }),
    );
  } catch {
    // ignore storage errors
  }
}

export const useListeningStatsStore = create<ListeningStatsState>((set, get) => ({
  hydrated: false,
  events: [],

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;
    let events: ListeningEvent[] = [];
    try {
      const raw = window.localStorage.getItem(LISTENING_STATS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { events?: unknown };
        if (Array.isArray(parsed.events)) {
          events = parsed.events
            .filter(
              (item): item is ListeningEvent =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as ListeningEvent).trackId === "string" &&
                typeof (item as ListeningEvent).title === "string" &&
                typeof (item as ListeningEvent).seconds === "number" &&
                typeof (item as ListeningEvent).timestamp === "number",
            )
            .slice(-MAX_STORED_EVENTS);
        }
      }
    } catch {
      // ignore corrupt storage
    }
    set({ hydrated: true, events });
  },

  recordListeningTick: (track, deltaSec) => {
    if (!track?.id || deltaSec <= 0) return;
    const now = Date.now();
    const prev = get().events;
    const last = prev[prev.length - 1];

    let next: ListeningEvent[];
    if (
      last &&
      last.trackId === track.id &&
      now - last.timestamp <= MERGE_WINDOW_MS
    ) {
      next = [
        ...prev.slice(0, -1),
        {
          ...last,
          seconds: last.seconds + deltaSec,
          timestamp: now,
          coverUrl: track.coverUrl ?? last.coverUrl,
        },
      ];
    } else {
      next = [
        ...prev,
        {
          trackId: track.id,
          title: track.title,
          artistName: track.artistName,
          coverUrl: track.coverUrl ?? null,
          seconds: deltaSec,
          timestamp: now,
        },
      ].slice(-MAX_STORED_EVENTS);
    }

    set({ events: next });
    saveStats(next);
  },

  clearStats: () => {
    set({ events: [] });
    saveStats([]);
  },
}));

function resolvePersona(peakHour: number): RecapPersona {
  if (peakHour >= 22 || peakHour <= 4) {
    return {
      id: "night_owl",
      vi: "Cú Đêm Chính Hiệu",
      en: "Midnight Listener",
      descVi: "Âm nhạc lên ngôi khi thành phố đã lên đèn.",
      descEn: "Your best playlists come alive after midnight.",
    };
  }
  if (peakHour >= 5 && peakHour <= 10) {
    return {
      id: "early_bird",
      vi: "Sáng Sớm Chill",
      en: "Morning Vibe",
      descVi: "Khởi động ngày mới nhẹ nhàng cùng giai điệu quen.",
      descEn: "Starting every morning with fresh melodies.",
    };
  }
  if (peakHour >= 11 && peakHour <= 17) {
    return {
      id: "focus_flow",
      vi: "Chạy Deadline Siêu Mượt",
      en: "Daytime Flow",
      descVi: "Giữ nhịp tập trung suốt cả buổi chiều.",
      descEn: "Locked into deep focus with non-stop beats.",
    };
  }
  return {
    id: "sunset_cruiser",
    vi: "Hoàng Hôn Vibe",
    en: "Golden Hour",
    descVi: "Thả hồn vào nhạc lúc tan tầm và chiều muộn.",
    descEn: "Unwinding to your favorite tracks every evening.",
  };
}

export function computeRecapSummary(
  events: ListeningEvent[],
  range: RecapRange,
  fallbackTracks: PlayerTrack[] = [],
): RecapSummary {
  const now = Date.now();
  const cutoff =
    range === "7d"
      ? now - 7 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;

  const filtered = cutoff > 0 ? events.filter((e) => e.timestamp >= cutoff) : events;

  if (filtered.length === 0) {
    const sample = fallbackTracks.slice(0, 5);
    const topTracks: RecapTopTrack[] = sample.map((t, idx) => ({
      trackId: t.id,
      title: t.title,
      artistName: t.artistName,
      coverUrl: t.coverUrl ?? null,
      seconds: (t.durationSec > 0 ? t.durationSec : 210) * Math.max(1, 3 - idx),
      plays: Math.max(1, 3 - idx),
    }));
    const artistMap = new Map<string, RecapTopArtist>();
    for (const item of topTracks) {
      const key = item.artistName || "Mussy";
      const cur = artistMap.get(key) ?? { artistName: key, seconds: 0, plays: 0 };
      cur.seconds += item.seconds;
      cur.plays += item.plays;
      artistMap.set(key, cur);
    }
    const totalSeconds = topTracks.reduce((acc, t) => acc + t.seconds, 0);
    const hourNow = new Date().getHours();
    return {
      totalSeconds,
      totalPlays: topTracks.reduce((acc, t) => acc + t.plays, 0),
      topTracks,
      topArtists: Array.from(artistMap.values()).slice(0, 5),
      peakHour: hourNow,
      persona: resolvePersona(hourNow),
      isEstimated: true,
    };
  }

  let totalSeconds = 0;
  const trackMap = new Map<string, RecapTopTrack>();
  const artistMap = new Map<string, RecapTopArtist>();
  const hourBuckets = new Array<number>(24).fill(0);

  for (const ev of filtered) {
    totalSeconds += ev.seconds;
    const h = new Date(ev.timestamp).getHours();
    hourBuckets[h] = (hourBuckets[h] ?? 0) + ev.seconds;

    const curT = trackMap.get(ev.trackId) ?? {
      trackId: ev.trackId,
      title: ev.title,
      artistName: ev.artistName,
      coverUrl: ev.coverUrl,
      seconds: 0,
      plays: 0,
    };
    curT.seconds += ev.seconds;
    curT.plays += 1;
    if (!curT.coverUrl && ev.coverUrl) curT.coverUrl = ev.coverUrl;
    trackMap.set(ev.trackId, curT);

    const artistKey = ev.artistName.trim() || "Mussy";
    const curA = artistMap.get(artistKey) ?? {
      artistName: artistKey,
      seconds: 0,
      plays: 0,
    };
    curA.seconds += ev.seconds;
    curA.plays += 1;
    artistMap.set(artistKey, curA);
  }

  let peakHour = 22;
  let peakVal = -1;
  hourBuckets.forEach((val, hr) => {
    if (val > peakVal) {
      peakVal = val;
      peakHour = hr;
    }
  });

  const topTracks = Array.from(trackMap.values())
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5);
  const topArtists = Array.from(artistMap.values())
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5);

  return {
    totalSeconds,
    totalPlays: filtered.length,
    topTracks,
    topArtists,
    peakHour,
    persona: resolvePersona(peakHour),
    isEstimated: false,
  };
}
