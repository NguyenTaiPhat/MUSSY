"use client";

import { create } from "zustand";
import type { EqBands, EqPresetId } from "@/stores/audio-dsp-store";
import type { PlayerTrack } from "@/types/player";

export const LISTENING_STATS_STORAGE_KEY = "mussy:listening-stats:v1";
const MAX_STORED_EVENTS = 2500;
const MAX_STORED_ROLLUPS = 2000;
const MERGE_WINDOW_MS = 10 * 60 * 1000;
const MIN_REAL_TRACK_PLAY_SEC = 15;

export interface ListeningTelemetry {
  durationSec?: number;
  dspActive?: boolean;
  eightD?: boolean;
  eqEnabled?: boolean;
  reverb?: boolean;
  delay?: boolean;
  spatial?: boolean;
  eqPreset?: EqPresetId;
  bands?: EqBands;
  autoEqName?: string | null;
  codec?: string;
}

export interface ListeningEvent {
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  seconds: number;
  timestamp: number;
  externalVideoId?: string | null;
  audioSourceType?: PlayerTrack["audioSourceType"];
  dspActive?: boolean;
  eightD?: boolean;
  eqEnabled?: boolean;
  eqPreset?: EqPresetId;
  autoEqName?: string | null;
  codec?: string;
  bands?: number[];
}

export interface DailyTrackRollup {
  dayIso: string; // YYYY-MM-DD local calendar day
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  seconds: number;
  plays: number;
  externalVideoId?: string | null;
  audioSourceType?: PlayerTrack["audioSourceType"];
  eightDSeconds: number;
  dspSeconds: number;
  eqPreset?: EqPresetId;
  autoEqName?: string | null;
  codec?: string;
}

export interface SponsorSkipRecord {
  timestamp: number;
  seconds: number;
  category?: string;
}

export type RecapRange = "7d" | "30d" | "all";

export interface RecapTopTrack {
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  seconds: number;
  plays: number;
  durationSec?: number;
  audioSourceType?: PlayerTrack["audioSourceType"];
  sourceProvider?: PlayerTrack["sourceProvider"];
  externalVideoId?: string | null;
}

export interface RecapTopArtist {
  artistName: string;
  seconds: number;
  plays: number;
  sharePct: number;
  coverUrl: string | null;
}

export interface RecapObsession {
  trackId: string;
  title: string;
  artistName: string;
  coverUrl: string | null;
  dayIso: string;
  dayPlays: number;
  dayMinutes: number;
}

export interface RecapSoundDna {
  eightDPct: number;
  dspEnhancedPct: number;
  topEqPreset: EqPresetId;
  topAutoEqHeadphone: string | null;
  topCodec: string;
  hifiSharePct: number;
  sponsorSavedSec: number;
  avgEqCurve: number[];
  hasDspTelemetry: boolean;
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
  uniqueTracks: number;
  uniqueArtists: number;
  topTracks: RecapTopTrack[];
  topArtists: RecapTopArtist[];
  peakHour: number;
  hourlyDistribution: number[];
  weekdayDistribution: number[];
  streakDays: number;
  longestStreakDays: number;
  activeDays: number;
  discoveryRatioPct: number;
  obsession: RecapObsession | null;
  soundDna: RecapSoundDna;
  persona: RecapPersona;
  isEstimated: boolean;
}

interface ListeningStatsState {
  hydrated: boolean;
  events: ListeningEvent[];
  dailyRollups: DailyTrackRollup[];
  sponsorSkips: SponsorSkipRecord[];
  hydrate: () => void;
  recordListeningTick: (
    track: PlayerTrack,
    deltaSec: number,
    telemetry?: ListeningTelemetry,
  ) => void;
  recordSponsorSkip: (savedSec: number, category?: string) => void;
  clearStats: () => void;
}

function toLocalDayIso(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayIsoToEpochDays(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / (24 * 60 * 60 * 1000));
}

function saveStats(
  events: ListeningEvent[],
  dailyRollups: DailyTrackRollup[],
  sponsorSkips: SponsorSkipRecord[],
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LISTENING_STATS_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        events: events.slice(-MAX_STORED_EVENTS),
        dailyRollups: dailyRollups.slice(-MAX_STORED_ROLLUPS),
        sponsorSkips: sponsorSkips.slice(-600),
      }),
    );
  } catch {
    // ignore storage errors
  }
}

function buildRollupsFromLegacyEvents(events: ListeningEvent[]): DailyTrackRollup[] {
  const map = new Map<string, DailyTrackRollup>();
  for (const ev of events) {
    const dayIso = toLocalDayIso(ev.timestamp);
    const key = `${dayIso}::${ev.trackId}`;
    const existing = map.get(key) ?? {
      dayIso,
      trackId: ev.trackId,
      title: ev.title,
      artistName: ev.artistName,
      coverUrl: ev.coverUrl,
      seconds: 0,
      plays: 0,
      externalVideoId: ev.externalVideoId ?? null,
      audioSourceType: ev.audioSourceType,
      eightDSeconds: 0,
      dspSeconds: 0,
      eqPreset: ev.eqPreset,
      autoEqName: ev.autoEqName ?? null,
      codec: ev.codec,
    };
    existing.seconds += ev.seconds;
    existing.plays += 1;
    if (ev.eightD) existing.eightDSeconds += ev.seconds;
    if (ev.dspActive) existing.dspSeconds += ev.seconds;
    if (!existing.coverUrl && ev.coverUrl) existing.coverUrl = ev.coverUrl;
    map.set(key, existing);
  }
  return Array.from(map.values()).slice(-MAX_STORED_ROLLUPS);
}

export const useListeningStatsStore = create<ListeningStatsState>((set, get) => ({
  hydrated: false,
  events: [],
  dailyRollups: [],
  sponsorSkips: [],

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;
    let events: ListeningEvent[] = [];
    let dailyRollups: DailyTrackRollup[] = [];
    let sponsorSkips: SponsorSkipRecord[] = [];
    try {
      const raw = window.localStorage.getItem(LISTENING_STATS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          events?: unknown;
          dailyRollups?: unknown;
          sponsorSkips?: unknown;
        };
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
        if (Array.isArray(parsed.dailyRollups)) {
          dailyRollups = parsed.dailyRollups
            .filter(
              (item): item is DailyTrackRollup =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as DailyTrackRollup).dayIso === "string" &&
                typeof (item as DailyTrackRollup).trackId === "string" &&
                typeof (item as DailyTrackRollup).seconds === "number",
            )
            .slice(-MAX_STORED_ROLLUPS);
        } else if (events.length > 0) {
          dailyRollups = buildRollupsFromLegacyEvents(events);
        }
        if (Array.isArray(parsed.sponsorSkips)) {
          sponsorSkips = parsed.sponsorSkips
            .filter(
              (item): item is SponsorSkipRecord =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as SponsorSkipRecord).timestamp === "number" &&
                typeof (item as SponsorSkipRecord).seconds === "number",
            )
            .slice(-600);
        }
      }
    } catch {
      // ignore corrupt storage
    }
    set({ hydrated: true, events, dailyRollups, sponsorSkips });
  },

  recordListeningTick: (track, deltaSec, telemetry) => {
    if (!track?.id || deltaSec <= 0) return;
    const now = Date.now();
    const dayIso = toLocalDayIso(now);
    const prev = get().events;
    const prevRollups = get().dailyRollups;
    const last = prev[prev.length - 1];

    const isSamePlayWindow =
      Boolean(last) &&
      last!.trackId === track.id &&
      now - last!.timestamp <= MERGE_WINDOW_MS;

    let nextEvents: ListeningEvent[];
    if (isSamePlayWindow && last) {
      nextEvents = [
        ...prev.slice(0, -1),
        {
          ...last,
          seconds: last.seconds + deltaSec,
          timestamp: now,
          coverUrl: track.coverUrl ?? last.coverUrl,
          externalVideoId: track.externalVideoId ?? last.externalVideoId,
          audioSourceType: track.audioSourceType ?? last.audioSourceType,
          dspActive: telemetry?.dspActive ?? last.dspActive,
          eightD: telemetry?.eightD ?? last.eightD,
          eqEnabled: telemetry?.eqEnabled ?? last.eqEnabled,
          eqPreset: telemetry?.eqPreset ?? last.eqPreset,
          autoEqName: telemetry?.autoEqName ?? last.autoEqName,
          codec: telemetry?.codec ?? last.codec,
          bands: telemetry?.bands ? [...telemetry.bands] : last.bands,
        },
      ];
    } else {
      nextEvents = [
        ...prev,
        {
          trackId: track.id,
          title: track.title,
          artistName: track.artistName,
          coverUrl: track.coverUrl ?? null,
          seconds: deltaSec,
          timestamp: now,
          externalVideoId: track.externalVideoId ?? null,
          audioSourceType: track.audioSourceType,
          dspActive: telemetry?.dspActive,
          eightD: telemetry?.eightD,
          eqEnabled: telemetry?.eqEnabled,
          eqPreset: telemetry?.eqPreset,
          autoEqName: telemetry?.autoEqName ?? null,
          codec: telemetry?.codec,
          bands: telemetry?.bands ? [...telemetry.bands] : undefined,
        },
      ].slice(-MAX_STORED_EVENTS);
    }

    const rollupIdx = prevRollups.findIndex(
      (r) => r.dayIso === dayIso && r.trackId === track.id,
    );
    let nextRollups: DailyTrackRollup[];
    const eightDDelta = telemetry?.eightD ? deltaSec : 0;
    const dspDelta = telemetry?.dspActive ? deltaSec : 0;

    const prevWindowSec = isSamePlayWindow && last ? last.seconds : 0;
    const nextWindowSec = prevWindowSec + deltaSec;
    const crossedRealPlay =
      prevWindowSec < MIN_REAL_TRACK_PLAY_SEC &&
      nextWindowSec >= MIN_REAL_TRACK_PLAY_SEC;
    const playIncrement = crossedRealPlay ? 1 : 0;

    if (rollupIdx >= 0) {
      const target = prevRollups[rollupIdx]!;
      const updated: DailyTrackRollup = {
        ...target,
        title: track.title,
        artistName: track.artistName,
        coverUrl: track.coverUrl ?? target.coverUrl,
        externalVideoId: track.externalVideoId ?? target.externalVideoId,
        audioSourceType: track.audioSourceType ?? target.audioSourceType,
        seconds: target.seconds + deltaSec,
        plays: target.plays + playIncrement,
        eightDSeconds: target.eightDSeconds + eightDDelta,
        dspSeconds: target.dspSeconds + dspDelta,
        eqPreset: telemetry?.eqPreset ?? target.eqPreset,
        autoEqName: telemetry?.autoEqName ?? target.autoEqName,
        codec: telemetry?.codec ?? target.codec,
      };
      nextRollups = [
        ...prevRollups.slice(0, rollupIdx),
        updated,
        ...prevRollups.slice(rollupIdx + 1),
      ];
    } else {
      nextRollups = [
        ...prevRollups,
        {
          dayIso,
          trackId: track.id,
          title: track.title,
          artistName: track.artistName,
          coverUrl: track.coverUrl ?? null,
          seconds: deltaSec,
          plays: deltaSec >= MIN_REAL_TRACK_PLAY_SEC ? 1 : 0,
          externalVideoId: track.externalVideoId ?? null,
          audioSourceType: track.audioSourceType,
          eightDSeconds: eightDDelta,
          dspSeconds: dspDelta,
          eqPreset: telemetry?.eqPreset,
          autoEqName: telemetry?.autoEqName ?? null,
          codec: telemetry?.codec,
        },
      ].slice(-MAX_STORED_ROLLUPS);
    }

    set({ events: nextEvents, dailyRollups: nextRollups });
    saveStats(nextEvents, nextRollups, get().sponsorSkips);
  },

  recordSponsorSkip: (savedSec, category) => {
    if (!Number.isFinite(savedSec) || savedSec < 0.5) return;
    const next = [
      ...get().sponsorSkips,
      { timestamp: Date.now(), seconds: savedSec, category },
    ].slice(-600);
    set({ sponsorSkips: next });
    saveStats(get().events, get().dailyRollups, next);
  },

  clearStats: () => {
    set({ events: [], dailyRollups: [], sponsorSkips: [] });
    saveStats([], [], []);
  },
}));

function resolvePersona(
  peakHour: number,
  soundDna: RecapSoundDna,
  discoveryRatioPct: number,
): RecapPersona {
  if (soundDna.eightDPct >= 45) {
    return {
      id: "spatial_explorer",
      vi: "Lữ Khách Không Gian 8D",
      en: "Spatial 8D Explorer",
      descVi: "Âm nhạc xoay trọn 360° quanh đầu trong phần lớn giờ nghe của bạn.",
      descEn: "You live inside wrap-around 8D soundscapes most of the time.",
    };
  }
  const lowEndAvg =
    ((soundDna.avgEqCurve[0] ?? 0) + (soundDna.avgEqCurve[1] ?? 0)) / 2;
  if (soundDna.topEqPreset === "bass_boost" || lowEndAvg >= 3.5) {
    return {
      id: "bass_architect",
      vi: "Tín Đồ Bass Căng",
      en: "Sub-Bass Architect",
      descVi: "Dải trầm luôn được đẩy đầy uy lực qua bộ chỉnh âm 10-band.",
      descEn: "Dialed into deep sub-bass punch across your 10-band EQ curve.",
    };
  }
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
  if (discoveryRatioPct >= 68) {
    return {
      id: "crate_digger",
      vi: "Thợ Săn Nhạc Mới",
      en: "Crate Digger",
      descVi: "Luôn tìm kiếm giai điệu mới thay vì lặp lại một danh sách cũ.",
      descEn: "Always hunting fresh tracks instead of looping old favorites.",
    };
  }
  if (peakHour >= 11 && peakHour <= 17) {
    return {
      id: "focus_flow",
      vi: "Chạy Deadline Siêu Mượt",
      en: "Daytime Flow",
      descVi: "Giữ nhịp tập trung trong khung giờ hoạt động ban ngày.",
      descEn: "Locked into deep focus with non-stop daytime beats.",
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

function computeStreaks(dayIsos: Set<string>): {
  streakDays: number;
  longestStreakDays: number;
} {
  if (dayIsos.size === 0) return { streakDays: 0, longestStreakDays: 0 };
  const sortedEpoch = Array.from(dayIsos)
    .map(dayIsoToEpochDays)
    .filter((d) => d > 0)
    .sort((a, b) => a - b);

  if (sortedEpoch.length === 0) return { streakDays: 0, longestStreakDays: 0 };

  let longest = 1;
  let currentRun = 1;
  for (let i = 1; i < sortedEpoch.length; i += 1) {
    if (sortedEpoch[i]! === sortedEpoch[i - 1]! + 1) {
      currentRun += 1;
      if (currentRun > longest) longest = currentRun;
    } else if (sortedEpoch[i]! > sortedEpoch[i - 1]! + 1) {
      currentRun = 1;
    }
  }

  const todayEpoch = dayIsoToEpochDays(toLocalDayIso(Date.now()));
  const lastDay = sortedEpoch[sortedEpoch.length - 1]!;
  let activeStreak = 0;
  if (todayEpoch - lastDay <= 1) {
    activeStreak = 1;
    for (let i = sortedEpoch.length - 2; i >= 0; i -= 1) {
      if (sortedEpoch[i]! === sortedEpoch[i + 1]! - 1) {
        activeStreak += 1;
      } else {
        break;
      }
    }
  }

  return { streakDays: activeStreak, longestStreakDays: longest };
}

function normalizeCodecLabel(raw?: string): string {
  const lower = (raw ?? "").trim().toLowerCase();
  if (lower.includes("opus")) return "OPUS";
  if (lower.includes("aac") || lower.includes("mp4a")) return "AAC";
  if (lower.includes("local")) return "LOCAL";
  if (lower.includes("iframe")) return "EMBED";
  return "DIRECT";
}

export interface ComputeRecapOptions {
  dailyRollups?: DailyTrackRollup[];
  sponsorSkips?: SponsorSkipRecord[];
  activeEqBands?: number[];
  activeEqPreset?: EqPresetId;
  activeAutoEqName?: string | null;
}

export function computeRecapSummary(
  events: ListeningEvent[],
  range: RecapRange,
  fallbackTracks: PlayerTrack[] = [],
  options: ComputeRecapOptions = {},
): RecapSummary {
  const now = Date.now();
  const cutoff =
    range === "7d"
      ? now - 7 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0;
  const cutoffDayIso = cutoff > 0 ? toLocalDayIso(cutoff) : "";

  const filteredEvents =
    cutoff > 0 ? events.filter((e) => e.timestamp >= cutoff) : events;
  const rollups = options.dailyRollups ?? [];
  const filteredRollups =
    cutoff > 0 ? rollups.filter((r) => r.dayIso >= cutoffDayIso) : rollups;
  const sponsorSkips = options.sponsorSkips ?? [];
  const sponsorSavedSec = Math.round(
    (cutoff > 0 ? sponsorSkips.filter((s) => s.timestamp >= cutoff) : sponsorSkips).reduce(
      (acc, s) => acc + s.seconds,
      0,
    ),
  );

  const fallbackCurve =
    options.activeEqBands?.length === 10
      ? [...options.activeEqBands]
      : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  if (filteredEvents.length === 0 && filteredRollups.length === 0) {
    const sample = fallbackTracks.slice(0, 10);
    const topTracks: RecapTopTrack[] = sample.map((t, idx) => ({
      trackId: t.id,
      title: t.title,
      artistName: t.artistName,
      coverUrl: t.coverUrl ?? null,
      seconds: (t.durationSec > 0 ? t.durationSec : 210) * Math.max(1, 5 - Math.floor(idx / 2)),
      plays: Math.max(1, 5 - Math.floor(idx / 2)),
      durationSec: t.durationSec,
      audioSourceType: t.audioSourceType,
      externalVideoId: t.externalVideoId,
    }));
    const totalSeconds = topTracks.reduce((acc, t) => acc + t.seconds, 0);
    const artistMap = new Map<string, RecapTopArtist>();
    for (const item of topTracks) {
      const key = item.artistName || "Mussy";
      const cur = artistMap.get(key) ?? {
        artistName: key,
        seconds: 0,
        plays: 0,
        sharePct: 0,
        coverUrl: item.coverUrl,
      };
      cur.seconds += item.seconds;
      cur.plays += item.plays;
      if (!cur.coverUrl && item.coverUrl) cur.coverUrl = item.coverUrl;
      artistMap.set(key, cur);
    }
    const topArtists = Array.from(artistMap.values())
      .sort((a, b) => b.seconds - a.seconds)
      .map((a) => ({
        ...a,
        sharePct: totalSeconds > 0 ? Math.round((a.seconds / totalSeconds) * 100) : 0,
      }))
      .slice(0, 5);

    const hourNow = new Date().getHours();
    const hourly = new Array<number>(24).fill(0);
    hourly[hourNow] = totalSeconds;
    const weekday = new Array<number>(7).fill(0);
    const wdIdx = (new Date().getDay() + 6) % 7;
    weekday[wdIdx] = totalSeconds;

    const soundDna: RecapSoundDna = {
      eightDPct: 0,
      dspEnhancedPct: 0,
      topEqPreset: options.activeEqPreset ?? "flat",
      topAutoEqHeadphone: options.activeAutoEqName ?? null,
      topCodec: "OPUS",
      hifiSharePct: 100,
      sponsorSavedSec,
      avgEqCurve: fallbackCurve,
      hasDspTelemetry: false,
    };

    return {
      totalSeconds,
      totalPlays: topTracks.reduce((acc, t) => acc + t.plays, 0),
      uniqueTracks: topTracks.length,
      uniqueArtists: artistMap.size,
      topTracks,
      topArtists,
      peakHour: hourNow,
      hourlyDistribution: hourly,
      weekdayDistribution: weekday,
      streakDays: sample.length > 0 ? 1 : 0,
      longestStreakDays: sample.length > 0 ? 1 : 0,
      activeDays: sample.length > 0 ? 1 : 0,
      discoveryRatioPct: 50,
      obsession: topTracks[0]
        ? {
            trackId: topTracks[0].trackId,
            title: topTracks[0].title,
            artistName: topTracks[0].artistName,
            coverUrl: topTracks[0].coverUrl,
            dayIso: toLocalDayIso(now),
            dayPlays: topTracks[0].plays,
            dayMinutes: Math.max(1, Math.round(topTracks[0].seconds / 60)),
          }
        : null,
      soundDna,
      persona: resolvePersona(hourNow, soundDna, 50),
      isEstimated: true,
    };
  }

  let totalSeconds = 0;
  let totalPlays = 0;
  const trackMap = new Map<string, RecapTopTrack>();
  const artistMap = new Map<string, RecapTopArtist>();
  const hourBuckets = new Array<number>(24).fill(0);
  const weekdayBuckets = new Array<number>(7).fill(0);
  const activeDaySet = new Set<string>();
  const dailyObsessionMap = new Map<string, RecapObsession & { seconds: number }>();

  // Sound DNA accumulators
  let trackedDspSampleSeconds = 0;
  let eightDSeconds = 0;
  let dspEnhancedSeconds = 0;
  let hifiCodecSeconds = 0;
  let codecSampleSeconds = 0;
  const presetSeconds = new Map<EqPresetId, number>();
  const autoEqSeconds = new Map<string, number>();
  const codecSeconds = new Map<string, number>();
  const curveTotals = new Array<number>(10).fill(0);
  let curveWeight = 0;

  // Use dailyRollups for long-term totals when available, falling back to filteredEvents for older history
  const trackMetaLookup = new Map<string, PlayerTrack>();
  for (const t of fallbackTracks) {
    trackMetaLookup.set(t.id, t);
  }

  // Always derive 24h & weekday rhythm + per-session EQ curves from events
  for (const ev of filteredEvents) {
    const dt = new Date(ev.timestamp);
    const h = dt.getHours();
    hourBuckets[h] = (hourBuckets[h] ?? 0) + ev.seconds;
    const wd = (dt.getDay() + 6) % 7; // Mon=0..Sun=6
    weekdayBuckets[wd] = (weekdayBuckets[wd] ?? 0) + ev.seconds;
    activeDaySet.add(toLocalDayIso(ev.timestamp));

    if (Array.isArray(ev.bands) && ev.bands.length === 10) {
      for (let i = 0; i < 10; i += 1) {
        curveTotals[i] = (curveTotals[i] ?? 0) + (ev.bands[i] ?? 0) * ev.seconds;
      }
      curveWeight += ev.seconds;
    }

    if (filteredRollups.length === 0) {
      totalSeconds += ev.seconds;
      if (ev.seconds >= MIN_REAL_TRACK_PLAY_SEC || filteredEvents.length <= 5) {
        totalPlays += 1;
      }
      const meta = trackMetaLookup.get(ev.trackId);
      const curT = trackMap.get(ev.trackId) ?? {
        trackId: ev.trackId,
        title: ev.title,
        artistName: ev.artistName,
        coverUrl: ev.coverUrl,
        seconds: 0,
        plays: 0,
        durationSec: meta?.durationSec,
        audioSourceType: ev.audioSourceType ?? meta?.audioSourceType,
        externalVideoId: ev.externalVideoId ?? meta?.externalVideoId ?? undefined,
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
        sharePct: 0,
        coverUrl: ev.coverUrl,
      };
      curA.seconds += ev.seconds;
      curA.plays += 1;
      if (!curA.coverUrl && ev.coverUrl) curA.coverUrl = ev.coverUrl;
      artistMap.set(artistKey, curA);

      if (ev.dspActive !== undefined || ev.eightD !== undefined) {
        trackedDspSampleSeconds += ev.seconds;
        if (ev.eightD) eightDSeconds += ev.seconds;
        if (ev.dspActive) dspEnhancedSeconds += ev.seconds;
      }
      if (ev.eqPreset) {
        presetSeconds.set(
          ev.eqPreset,
          (presetSeconds.get(ev.eqPreset) ?? 0) + ev.seconds,
        );
      }
      if (ev.autoEqName) {
        autoEqSeconds.set(
          ev.autoEqName,
          (autoEqSeconds.get(ev.autoEqName) ?? 0) + ev.seconds,
        );
      }
      if (ev.codec) {
        const label = normalizeCodecLabel(ev.codec);
        codecSeconds.set(label, (codecSeconds.get(label) ?? 0) + ev.seconds);
        codecSampleSeconds += ev.seconds;
        if (label === "OPUS" || label === "AAC" || label === "LOCAL") {
          hifiCodecSeconds += ev.seconds;
        }
      }

      const dayIso = toLocalDayIso(ev.timestamp);
      const obKey = `${dayIso}::${ev.trackId}`;
      const ob = dailyObsessionMap.get(obKey) ?? {
        trackId: ev.trackId,
        title: ev.title,
        artistName: ev.artistName,
        coverUrl: ev.coverUrl,
        dayIso,
        dayPlays: 0,
        dayMinutes: 0,
        seconds: 0,
      };
      ob.dayPlays += 1;
      ob.seconds += ev.seconds;
      ob.dayMinutes = Math.max(1, Math.round(ob.seconds / 60));
      dailyObsessionMap.set(obKey, ob);
    }
  }

  // Merge long-term rollups (authoritative multi-month accumulator)
  if (filteredRollups.length > 0) {
    for (const r of filteredRollups) {
      activeDaySet.add(r.dayIso);
      totalSeconds += r.seconds;
      totalPlays += r.plays;

      const meta = trackMetaLookup.get(r.trackId);
      const curT = trackMap.get(r.trackId) ?? {
        trackId: r.trackId,
        title: r.title,
        artistName: r.artistName,
        coverUrl: r.coverUrl,
        seconds: 0,
        plays: 0,
        durationSec: meta?.durationSec,
        audioSourceType: r.audioSourceType ?? meta?.audioSourceType,
        sourceProvider: meta?.sourceProvider,
        externalVideoId: r.externalVideoId ?? meta?.externalVideoId ?? undefined,
      };
      curT.seconds += r.seconds;
      curT.plays += r.plays;
      if (!curT.coverUrl && r.coverUrl) curT.coverUrl = r.coverUrl;
      trackMap.set(r.trackId, curT);

      const artistKey = r.artistName.trim() || "Mussy";
      const curA = artistMap.get(artistKey) ?? {
        artistName: artistKey,
        seconds: 0,
        plays: 0,
        sharePct: 0,
        coverUrl: r.coverUrl,
      };
      curA.seconds += r.seconds;
      curA.plays += r.plays;
      if (!curA.coverUrl && r.coverUrl) curA.coverUrl = r.coverUrl;
      artistMap.set(artistKey, curA);

      trackedDspSampleSeconds += r.seconds;
      eightDSeconds += r.eightDSeconds;
      dspEnhancedSeconds += r.dspSeconds;

      if (r.eqPreset) {
        presetSeconds.set(
          r.eqPreset,
          (presetSeconds.get(r.eqPreset) ?? 0) + r.seconds,
        );
      }
      if (r.autoEqName) {
        autoEqSeconds.set(
          r.autoEqName,
          (autoEqSeconds.get(r.autoEqName) ?? 0) + r.seconds,
        );
      }
      if (r.codec) {
        const label = normalizeCodecLabel(r.codec);
        codecSeconds.set(label, (codecSeconds.get(label) ?? 0) + r.seconds);
        codecSampleSeconds += r.seconds;
        if (label === "OPUS" || label === "AAC" || label === "LOCAL") {
          hifiCodecSeconds += r.seconds;
        }
      }

      const obKey = `${r.dayIso}::${r.trackId}`;
      dailyObsessionMap.set(obKey, {
        trackId: r.trackId,
        title: r.title,
        artistName: r.artistName,
        coverUrl: r.coverUrl,
        dayIso: r.dayIso,
        dayPlays: r.plays,
        dayMinutes: Math.max(1, Math.round(r.seconds / 60)),
        seconds: r.seconds,
      });
    }
  }

  let peakHour = 22;
  let peakVal = -1;
  hourBuckets.forEach((val, hr) => {
    if (val > peakVal) {
      peakVal = val;
      peakHour = hr;
    }
  });

  const allTracks = Array.from(trackMap.values()).sort(
    (a, b) => b.seconds - a.seconds,
  );
  const topTracks = allTracks.slice(0, 10);

  const topArtists = Array.from(artistMap.values())
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5)
    .map((a) => ({
      ...a,
      sharePct: totalSeconds > 0 ? Math.round((a.seconds / totalSeconds) * 100) : 0,
    }));

  const uniqueTracks = trackMap.size;
  const uniqueArtists = artistMap.size;
  const freshOrLightTracks = allTracks.filter((t) => t.plays <= 2).length;
  const discoveryRatioPct =
    uniqueTracks > 0 ? Math.round((freshOrLightTracks / uniqueTracks) * 100) : 50;

  let topEqPreset: EqPresetId = options.activeEqPreset ?? "flat";
  let topEqWeight = -1;
  presetSeconds.forEach((sec, preset) => {
    if (sec > topEqWeight) {
      topEqWeight = sec;
      topEqPreset = preset;
    }
  });

  let topAutoEqHeadphone: string | null = options.activeAutoEqName ?? null;
  let topAutoEqWeight = -1;
  autoEqSeconds.forEach((sec, name) => {
    if (sec > topAutoEqWeight) {
      topAutoEqWeight = sec;
      topAutoEqHeadphone = name;
    }
  });

  let topCodec = "DIRECT";
  let topCodecWeight = -1;
  codecSeconds.forEach((sec, c) => {
    if (sec > topCodecWeight) {
      topCodecWeight = sec;
      topCodec = c;
    }
  });

  const avgEqCurve =
    curveWeight > 0
      ? curveTotals.map((sum) => Number((sum / curveWeight).toFixed(1)))
      : fallbackCurve;

  const soundDna: RecapSoundDna = {
    eightDPct:
      trackedDspSampleSeconds > 0
        ? Math.min(100, Math.round((eightDSeconds / trackedDspSampleSeconds) * 100))
        : 0,
    dspEnhancedPct:
      trackedDspSampleSeconds > 0
        ? Math.min(100, Math.round((dspEnhancedSeconds / trackedDspSampleSeconds) * 100))
        : 0,
    topEqPreset,
    topAutoEqHeadphone,
    topCodec,
    hifiSharePct:
      codecSampleSeconds > 0
        ? Math.min(100, Math.round((hifiCodecSeconds / codecSampleSeconds) * 100))
        : 0,
    sponsorSavedSec,
    avgEqCurve,
    hasDspTelemetry: trackedDspSampleSeconds > 0 || sponsorSavedSec > 0,
  };

  let obsession: RecapObsession | null = null;
  let bestObsessionScore = -1;
  dailyObsessionMap.forEach((entry) => {
    const score = entry.seconds + entry.dayPlays * 45;
    if (score > bestObsessionScore) {
      bestObsessionScore = score;
      obsession = {
        trackId: entry.trackId,
        title: entry.title,
        artistName: entry.artistName,
        coverUrl: entry.coverUrl,
        dayIso: entry.dayIso,
        dayPlays: entry.dayPlays,
        dayMinutes: entry.dayMinutes,
      };
    }
  });

  const { streakDays, longestStreakDays } = computeStreaks(activeDaySet);

  return {
    totalSeconds,
    totalPlays: Math.max(totalPlays, topTracks.length > 0 ? 1 : 0),
    uniqueTracks,
    uniqueArtists,
    topTracks,
    topArtists,
    peakHour,
    hourlyDistribution: hourBuckets,
    weekdayDistribution: weekdayBuckets,
    streakDays,
    longestStreakDays,
    activeDays: activeDaySet.size,
    discoveryRatioPct,
    obsession,
    soundDna,
    persona: resolvePersona(peakHour, soundDna, discoveryRatioPct),
    isEstimated: false,
  };
}
