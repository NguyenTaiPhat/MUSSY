"use client";

import { create } from "zustand";
import type {
  ResolvedAudioStream,
  SponsorBlockSegment,
  StreamAudioQuality,
} from "@/lib/desktop/audio-stream-bridge";

const STORAGE_KEY = "mussy:audio-dsp";

export const EQ_BAND_FREQUENCIES = [
  31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export const EQ_BAND_LABELS = [
  "31",
  "62",
  "125",
  "250",
  "500",
  "1k",
  "2k",
  "4k",
  "8k",
  "16k",
] as const;

const LEGACY_5_BAND_FREQUENCIES = [60, 230, 910, 3600, 12000] as const;

export type EqBands = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export type EqPresetId =
  | "flat"
  | "bass_boost"
  | "vocal"
  | "acoustic"
  | "electronic"
  | "rock"
  | "late_night"
  | "autoeq"
  | "custom";

export type EightDDirection = "left_to_right" | "right_to_left";

export type ReverbPresetId = "room" | "hall" | "plate" | "cathedral";

export type { StreamAudioQuality, ResolvedAudioStream, SponsorBlockSegment };

export const DEFAULT_SPONSORBLOCK_CATEGORIES = [
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "music_offtopic",
] as const;

export const ALL_SPONSORBLOCK_CATEGORIES = [
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "preview",
  "music_offtopic",
  "filler",
] as const;

export const EQ_PRESETS: Record<
  Exclude<EqPresetId, "custom" | "autoeq">,
  EqBands
> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass_boost: [5.5, 4.5, 3.0, 1.5, 0.5, 0, 0, 0.5, 1.0, 1.0],
  vocal: [-2.0, -1.5, -0.5, 1.0, 2.5, 3.5, 3.5, 2.5, 1.0, -0.5],
  acoustic: [2.0, 1.5, 1.0, 0.5, 1.0, 1.5, 2.0, 2.5, 2.0, 1.5],
  electronic: [4.5, 3.5, 1.5, -0.5, -1.0, 0.5, 2.0, 3.0, 3.5, 4.0],
  rock: [3.5, 2.5, 1.0, -0.5, -1.0, 0.5, 2.0, 3.0, 3.5, 3.0],
  late_night: [2.5, 2.0, 1.0, 0.5, 0.5, 1.0, 1.0, -0.5, -1.5, -2.5],
};

export interface AudioDspSettings {
  eqEnabled: boolean;
  preampDb: number;
  presetId: EqPresetId;
  bands: EqBands;
  autoeqProfileName: string | null;
  spatialEnabled: boolean;
  spatialWidth: number;
  balance: number;
  loudnessEnabled: boolean;
  softFadeEnabled: boolean;
  eightDEnabled: boolean;
  eightDDirection: EightDDirection;
  eightDPeriodSec: number;
  reverbEnabled: boolean;
  reverbPreset: ReverbPresetId;
  reverbMix: number;
  delayEnabled: boolean;
  delayTimeMs: number;
  delayFeedback: number;
  delayMix: number;
  audioQuality: StreamAudioQuality;
  directAudioEnabled: boolean;
  preferVideoPlayback: boolean;
  sponsorBlockEnabled: boolean;
  sponsorBlockCategories: string[];
}

export interface AudioDspState extends AudioDspSettings {
  hydrated: boolean;
  dspActiveForCurrentTrack: boolean;
  nativeAudioActive: boolean;
  activeStreamInfo: ResolvedAudioStream | null;
  activeSponsorSegments: SponsorBlockSegment[];
  lastSkippedSegmentLabel: string | null;
  youtubeFallbackTrackIds: Record<string, true>;

  hydrate: () => void;
  setEqEnabled: (enabled: boolean) => void;
  setPreampDb: (db: number) => void;
  setPreset: (preset: Exclude<EqPresetId, "custom" | "autoeq">) => void;
  setBandGain: (index: number, db: number) => void;
  applyAutoEqProfile: (profile: {
    name: string;
    preampDb: number;
    bands: number[];
  }) => void;
  setSpatialEnabled: (enabled: boolean) => void;
  setSpatialWidth: (width: number) => void;
  setBalance: (balance: number) => void;
  setLoudnessEnabled: (enabled: boolean) => void;
  setSoftFadeEnabled: (enabled: boolean) => void;
  setEightDEnabled: (enabled: boolean) => void;
  setEightDDirection: (direction: EightDDirection) => void;
  setEightDPeriodSec: (sec: number) => void;
  setReverbEnabled: (enabled: boolean) => void;
  setReverbPreset: (preset: ReverbPresetId) => void;
  setReverbMix: (mix: number) => void;
  setDelayEnabled: (enabled: boolean) => void;
  setDelayTimeMs: (ms: number) => void;
  setDelayFeedback: (feedback: number) => void;
  setDelayMix: (mix: number) => void;
  setAudioQuality: (quality: StreamAudioQuality) => void;
  setDirectAudioEnabled: (enabled: boolean) => void;
  setPreferVideoPlayback: (preferVideo: boolean) => void;
  setSponsorBlockEnabled: (enabled: boolean) => void;
  toggleSponsorBlockCategory: (category: string) => void;
  setDspActiveForCurrentTrack: (active: boolean) => void;
  setNativeAudioActive: (active: boolean) => void;
  setActiveStreamInfo: (info: ResolvedAudioStream | null) => void;
  setActiveSponsorSegments: (segments: SponsorBlockSegment[]) => void;
  setLastSkippedSegmentLabel: (label: string | null) => void;
  markYoutubeFallback: (trackId: string) => void;
  clearYoutubeFallback: (trackId?: string) => void;
  resetEq: () => void;
  resetEffects: () => void;
  resetAll: () => void;
  applySyncedDspSettings: (patch: Partial<AudioDspSettings>) => void;
}

const DEFAULT_SETTINGS: AudioDspSettings = {
  eqEnabled: true,
  preampDb: 0,
  presetId: "flat",
  bands: [...EQ_PRESETS.flat],
  autoeqProfileName: null,
  spatialEnabled: false,
  spatialWidth: 1.25,
  balance: 0,
  loudnessEnabled: false,
  softFadeEnabled: true,
  eightDEnabled: false,
  eightDDirection: "left_to_right",
  eightDPeriodSec: 10,
  reverbEnabled: false,
  reverbPreset: "hall",
  reverbMix: 0.28,
  delayEnabled: false,
  delayTimeMs: 280,
  delayFeedback: 0.3,
  delayMix: 0.22,
  audioQuality: "high_opus",
  directAudioEnabled: true,
  preferVideoPlayback: false,
  sponsorBlockEnabled: true,
  sponsorBlockCategories: [...DEFAULT_SPONSORBLOCK_CATEGORIES],
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function interpolateLegacy5To10(legacy: number[]): EqBands {
  const logLegacy = LEGACY_5_BAND_FREQUENCIES.map((f) => Math.log2(f));
  const firstFreq = logLegacy[0] ?? 0;
  const lastIdx = logLegacy.length - 1;
  const lastFreq = logLegacy[lastIdx] ?? 0;

  const result = EQ_BAND_FREQUENCIES.map((targetFreq) => {
    const logF = Math.log2(targetFreq);
    if (logF <= firstFreq) {
      return clamp(legacy[0] ?? 0, -12, 12);
    }
    if (logF >= lastFreq) {
      return clamp(legacy[lastIdx] ?? 0, -12, 12);
    }
    for (let i = 0; i < lastIdx; i++) {
      const f0 = logLegacy[i] ?? 0;
      const f1 = logLegacy[i + 1] ?? f0;
      if (logF >= f0 && logF <= f1) {
        const span = f1 - f0;
        const t = span > 0 ? (logF - f0) / span : 0;
        const v0 = legacy[i] ?? 0;
        const v1 = legacy[i + 1] ?? 0;
        return clamp(Number((v0 + (v1 - v0) * t).toFixed(1)), -12, 12);
      }
    }
    return 0;
  });
  return result as EqBands;
}

export function normalizeEqBands(raw: unknown): EqBands {
  if (!Array.isArray(raw)) {
    return [...EQ_PRESETS.flat];
  }
  if (raw.length === 10) {
    return raw.map((v) => clamp(Number(v ?? 0), -12, 12)) as EqBands;
  }
  if (raw.length === 5) {
    return interpolateLegacy5To10(raw.map((v) => Number(v ?? 0)));
  }
  return [...EQ_PRESETS.flat];
}

function isValidQuality(val: unknown): val is StreamAudioQuality {
  return (
    val === "low" ||
    val === "medium" ||
    val === "high_opus" ||
    val === "high_aac"
  );
}

function isValidReverbPreset(val: unknown): val is ReverbPresetId {
  return val === "room" || val === "hall" || val === "plate" || val === "cathedral";
}

function isValidPresetId(val: unknown): val is EqPresetId {
  return (
    val === "flat" ||
    val === "bass_boost" ||
    val === "vocal" ||
    val === "acoustic" ||
    val === "electronic" ||
    val === "rock" ||
    val === "late_night" ||
    val === "autoeq" ||
    val === "custom"
  );
}

function sanitizeSponsorBlockCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_SPONSORBLOCK_CATEGORIES];
  }
  const allowed = new Set<string>(ALL_SPONSORBLOCK_CATEGORIES);
  const filtered = raw
    .map((item) => (typeof item === "string" ? item.trim().toLowerCase() : ""))
    .filter((item) => allowed.has(item));
  return Array.from(new Set(filtered));
}

function extractPersistedSettings(state: AudioDspState): AudioDspSettings {
  return {
    eqEnabled: state.eqEnabled,
    preampDb: state.preampDb,
    presetId: state.presetId,
    bands: state.bands,
    autoeqProfileName: state.autoeqProfileName,
    spatialEnabled: state.spatialEnabled,
    spatialWidth: state.spatialWidth,
    balance: state.balance,
    loudnessEnabled: state.loudnessEnabled,
    softFadeEnabled: state.softFadeEnabled,
    eightDEnabled: state.eightDEnabled,
    eightDDirection: state.eightDDirection,
    eightDPeriodSec: state.eightDPeriodSec,
    reverbEnabled: state.reverbEnabled,
    reverbPreset: state.reverbPreset,
    reverbMix: state.reverbMix,
    delayEnabled: state.delayEnabled,
    delayTimeMs: state.delayTimeMs,
    delayFeedback: state.delayFeedback,
    delayMix: state.delayMix,
    audioQuality: state.audioQuality,
    directAudioEnabled: state.directAudioEnabled,
    preferVideoPlayback: state.preferVideoPlayback,
    sponsorBlockEnabled: state.sponsorBlockEnabled,
    sponsorBlockCategories: state.sponsorBlockCategories,
  };
}

function persistSettings(state: AudioDspState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(extractPersistedSettings(state)),
    );
  } catch {
    // ignore storage quota errors
  }
}

export const useAudioDspStore = create<AudioDspState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,
  dspActiveForCurrentTrack: false,
  nativeAudioActive: false,
  activeStreamInfo: null,
  activeSponsorSegments: [],
  lastSkippedSegmentLabel: null,
  youtubeFallbackTrackIds: {},

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        set({ hydrated: true });
        return;
      }
      const parsed = JSON.parse(raw) as Partial<AudioDspSettings> | null;
      if (!parsed || typeof parsed !== "object") {
        set({ hydrated: true });
        return;
      }

      const bands = normalizeEqBands(parsed.bands);
      const presetId = isValidPresetId(parsed.presetId)
        ? parsed.presetId
        : DEFAULT_SETTINGS.presetId;

      set({
        hydrated: true,
        eqEnabled:
          typeof parsed.eqEnabled === "boolean"
            ? parsed.eqEnabled
            : DEFAULT_SETTINGS.eqEnabled,
        preampDb:
          typeof parsed.preampDb === "number"
            ? clamp(parsed.preampDb, -12, 12)
            : DEFAULT_SETTINGS.preampDb,
        presetId,
        bands,
        autoeqProfileName:
          typeof parsed.autoeqProfileName === "string" &&
          parsed.autoeqProfileName.trim()
            ? parsed.autoeqProfileName.trim()
            : null,
        spatialEnabled:
          typeof parsed.spatialEnabled === "boolean"
            ? parsed.spatialEnabled
            : DEFAULT_SETTINGS.spatialEnabled,
        spatialWidth:
          typeof parsed.spatialWidth === "number"
            ? clamp(parsed.spatialWidth, 0.5, 2.0)
            : DEFAULT_SETTINGS.spatialWidth,
        balance:
          typeof parsed.balance === "number"
            ? clamp(parsed.balance, -1, 1)
            : DEFAULT_SETTINGS.balance,
        loudnessEnabled:
          typeof parsed.loudnessEnabled === "boolean"
            ? parsed.loudnessEnabled
            : DEFAULT_SETTINGS.loudnessEnabled,
        softFadeEnabled:
          typeof parsed.softFadeEnabled === "boolean"
            ? parsed.softFadeEnabled
            : DEFAULT_SETTINGS.softFadeEnabled,
        eightDEnabled:
          typeof parsed.eightDEnabled === "boolean"
            ? parsed.eightDEnabled
            : DEFAULT_SETTINGS.eightDEnabled,
        eightDDirection:
          parsed.eightDDirection === "right_to_left"
            ? "right_to_left"
            : "left_to_right",
        eightDPeriodSec:
          typeof parsed.eightDPeriodSec === "number"
            ? clamp(parsed.eightDPeriodSec, 3, 30)
            : DEFAULT_SETTINGS.eightDPeriodSec,
        reverbEnabled:
          typeof parsed.reverbEnabled === "boolean"
            ? parsed.reverbEnabled
            : DEFAULT_SETTINGS.reverbEnabled,
        reverbPreset: isValidReverbPreset(parsed.reverbPreset)
          ? parsed.reverbPreset
          : DEFAULT_SETTINGS.reverbPreset,
        reverbMix:
          typeof parsed.reverbMix === "number"
            ? clamp(parsed.reverbMix, 0, 1)
            : DEFAULT_SETTINGS.reverbMix,
        delayEnabled:
          typeof parsed.delayEnabled === "boolean"
            ? parsed.delayEnabled
            : DEFAULT_SETTINGS.delayEnabled,
        delayTimeMs:
          typeof parsed.delayTimeMs === "number"
            ? clamp(parsed.delayTimeMs, 20, 1200)
            : DEFAULT_SETTINGS.delayTimeMs,
        delayFeedback:
          typeof parsed.delayFeedback === "number"
            ? clamp(parsed.delayFeedback, 0, 0.85)
            : DEFAULT_SETTINGS.delayFeedback,
        delayMix:
          typeof parsed.delayMix === "number"
            ? clamp(parsed.delayMix, 0, 1)
            : DEFAULT_SETTINGS.delayMix,
        audioQuality: isValidQuality(parsed.audioQuality)
          ? parsed.audioQuality
          : DEFAULT_SETTINGS.audioQuality,
        directAudioEnabled:
          typeof parsed.directAudioEnabled === "boolean"
            ? parsed.directAudioEnabled
            : DEFAULT_SETTINGS.directAudioEnabled,
        preferVideoPlayback:
          typeof parsed.preferVideoPlayback === "boolean"
            ? parsed.preferVideoPlayback
            : DEFAULT_SETTINGS.preferVideoPlayback,
        sponsorBlockEnabled:
          typeof parsed.sponsorBlockEnabled === "boolean"
            ? parsed.sponsorBlockEnabled
            : DEFAULT_SETTINGS.sponsorBlockEnabled,
        sponsorBlockCategories: parsed.sponsorBlockCategories
          ? sanitizeSponsorBlockCategories(parsed.sponsorBlockCategories)
          : [...DEFAULT_SPONSORBLOCK_CATEGORIES],
      });
    } catch {
      set({ hydrated: true });
    }
  },

  setEqEnabled: (eqEnabled) => {
    set({ eqEnabled });
    persistSettings(get());
  },

  setPreampDb: (db) => {
    set({ preampDb: clamp(db, -12, 12) });
    persistSettings(get());
  },

  setPreset: (preset) => {
    const bands: EqBands = [...EQ_PRESETS[preset]];
    set({
      presetId: preset,
      bands,
      autoeqProfileName: null,
      eqEnabled: true,
    });
    persistSettings(get());
  },

  setBandGain: (index, db) => {
    if (index < 0 || index >= EQ_BAND_FREQUENCIES.length) return;
    const nextBands = [...get().bands] as EqBands;
    nextBands[index] = clamp(db, -12, 12);
    set({
      presetId: "custom",
      bands: nextBands,
      autoeqProfileName: null,
      eqEnabled: true,
    });
    persistSettings(get());
  },

  applyAutoEqProfile: (profile) => {
    const bands = normalizeEqBands(profile.bands);
    set({
      eqEnabled: true,
      presetId: "autoeq",
      preampDb: clamp(profile.preampDb, -12, 12),
      bands,
      autoeqProfileName: profile.name.trim() || "AutoEQ",
    });
    persistSettings(get());
  },

  setSpatialEnabled: (spatialEnabled) => {
    set({ spatialEnabled });
    persistSettings(get());
  },

  setSpatialWidth: (width) => {
    set({ spatialWidth: clamp(width, 0.5, 2.0) });
    persistSettings(get());
  },

  setBalance: (balance) => {
    set({ balance: clamp(balance, -1, 1) });
    persistSettings(get());
  },

  setLoudnessEnabled: (loudnessEnabled) => {
    set({ loudnessEnabled });
    persistSettings(get());
  },

  setSoftFadeEnabled: (softFadeEnabled) => {
    set({ softFadeEnabled });
    persistSettings(get());
  },

  setEightDEnabled: (eightDEnabled) => {
    set({ eightDEnabled });
    persistSettings(get());
  },

  setEightDDirection: (eightDDirection) => {
    set({ eightDDirection });
    persistSettings(get());
  },

  setEightDPeriodSec: (sec) => {
    set({ eightDPeriodSec: clamp(sec, 3, 30) });
    persistSettings(get());
  },

  setReverbEnabled: (reverbEnabled) => {
    set({ reverbEnabled });
    persistSettings(get());
  },

  setReverbPreset: (reverbPreset) => {
    set({ reverbPreset, reverbEnabled: true });
    persistSettings(get());
  },

  setReverbMix: (mix) => {
    set({ reverbMix: clamp(mix, 0, 1) });
    persistSettings(get());
  },

  setDelayEnabled: (delayEnabled) => {
    set({ delayEnabled });
    persistSettings(get());
  },

  setDelayTimeMs: (ms) => {
    set({ delayTimeMs: clamp(ms, 20, 1200) });
    persistSettings(get());
  },

  setDelayFeedback: (feedback) => {
    set({ delayFeedback: clamp(feedback, 0, 0.85) });
    persistSettings(get());
  },

  setDelayMix: (mix) => {
    set({ delayMix: clamp(mix, 0, 1) });
    persistSettings(get());
  },

  setAudioQuality: (audioQuality) => {
    set({ audioQuality });
    persistSettings(get());
  },

  setDirectAudioEnabled: (directAudioEnabled) => {
    set({ directAudioEnabled });
    persistSettings(get());
  },

  setPreferVideoPlayback: (preferVideoPlayback) => {
    set({ preferVideoPlayback });
    persistSettings(get());
  },

  setSponsorBlockEnabled: (sponsorBlockEnabled) => {
    set({ sponsorBlockEnabled });
    persistSettings(get());
  },

  toggleSponsorBlockCategory: (category) => {
    const clean = category.trim().toLowerCase();
    if (!clean) return;
    const current = get().sponsorBlockCategories;
    const exists = current.includes(clean);
    const next = exists
      ? current.filter((c) => c !== clean)
      : [...current, clean];
    set({ sponsorBlockCategories: next });
    persistSettings(get());
  },

  setDspActiveForCurrentTrack: (dspActiveForCurrentTrack) => {
    if (get().dspActiveForCurrentTrack === dspActiveForCurrentTrack) return;
    set({ dspActiveForCurrentTrack });
  },

  setNativeAudioActive: (nativeAudioActive) => {
    if (get().nativeAudioActive === nativeAudioActive) return;
    set({ nativeAudioActive });
  },

  setActiveStreamInfo: (activeStreamInfo) => {
    set({ activeStreamInfo });
  },

  setActiveSponsorSegments: (activeSponsorSegments) => {
    set({ activeSponsorSegments });
  },

  setLastSkippedSegmentLabel: (lastSkippedSegmentLabel) => {
    set({ lastSkippedSegmentLabel });
  },

  markYoutubeFallback: (trackId) => {
    if (!trackId) return;
    const current = get().youtubeFallbackTrackIds;
    if (current[trackId]) return;
    set({
      youtubeFallbackTrackIds: {
        ...current,
        [trackId]: true,
      },
    });
  },

  clearYoutubeFallback: (trackId) => {
    if (!trackId) {
      set({ youtubeFallbackTrackIds: {} });
      return;
    }
    const current = get().youtubeFallbackTrackIds;
    if (!current[trackId]) return;
    const next = { ...current };
    delete next[trackId];
    set({ youtubeFallbackTrackIds: next });
  },

  resetEq: () => {
    set({
      eqEnabled: DEFAULT_SETTINGS.eqEnabled,
      preampDb: DEFAULT_SETTINGS.preampDb,
      presetId: DEFAULT_SETTINGS.presetId,
      bands: [...EQ_PRESETS.flat],
      autoeqProfileName: null,
    });
    persistSettings(get());
  },

  resetEffects: () => {
    set({
      spatialEnabled: DEFAULT_SETTINGS.spatialEnabled,
      spatialWidth: DEFAULT_SETTINGS.spatialWidth,
      balance: DEFAULT_SETTINGS.balance,
      loudnessEnabled: DEFAULT_SETTINGS.loudnessEnabled,
      softFadeEnabled: DEFAULT_SETTINGS.softFadeEnabled,
      eightDEnabled: DEFAULT_SETTINGS.eightDEnabled,
      eightDDirection: DEFAULT_SETTINGS.eightDDirection,
      eightDPeriodSec: DEFAULT_SETTINGS.eightDPeriodSec,
      reverbEnabled: DEFAULT_SETTINGS.reverbEnabled,
      reverbPreset: DEFAULT_SETTINGS.reverbPreset,
      reverbMix: DEFAULT_SETTINGS.reverbMix,
      delayEnabled: DEFAULT_SETTINGS.delayEnabled,
      delayTimeMs: DEFAULT_SETTINGS.delayTimeMs,
      delayFeedback: DEFAULT_SETTINGS.delayFeedback,
      delayMix: DEFAULT_SETTINGS.delayMix,
    });
    persistSettings(get());
  },

  resetAll: () => {
    const current = get();
    set({
      ...DEFAULT_SETTINGS,
      bands: [...EQ_PRESETS.flat],
      sponsorBlockCategories: [...DEFAULT_SPONSORBLOCK_CATEGORIES],
      hydrated: current.hydrated,
      dspActiveForCurrentTrack: current.dspActiveForCurrentTrack,
      nativeAudioActive: current.nativeAudioActive,
      activeStreamInfo: current.activeStreamInfo,
      activeSponsorSegments: current.activeSponsorSegments,
    });
    persistSettings(get());
  },

  applySyncedDspSettings: (patch) => {
    const current = get();
    set({
      eqEnabled:
        typeof patch.eqEnabled === "boolean" ? patch.eqEnabled : current.eqEnabled,
      preampDb:
        typeof patch.preampDb === "number"
          ? clamp(patch.preampDb, -12, 12)
          : current.preampDb,
      presetId: isValidPresetId(patch.presetId) ? patch.presetId : current.presetId,
      bands: patch.bands ? normalizeEqBands(patch.bands) : current.bands,
      autoeqProfileName:
        patch.autoeqProfileName !== undefined
          ? typeof patch.autoeqProfileName === "string" && patch.autoeqProfileName.trim()
            ? patch.autoeqProfileName.trim()
            : null
          : current.autoeqProfileName,
      spatialEnabled:
        typeof patch.spatialEnabled === "boolean"
          ? patch.spatialEnabled
          : current.spatialEnabled,
      spatialWidth:
        typeof patch.spatialWidth === "number"
          ? clamp(patch.spatialWidth, 0.5, 2.0)
          : current.spatialWidth,
      balance:
        typeof patch.balance === "number" ? clamp(patch.balance, -1, 1) : current.balance,
      loudnessEnabled:
        typeof patch.loudnessEnabled === "boolean"
          ? patch.loudnessEnabled
          : current.loudnessEnabled,
      softFadeEnabled:
        typeof patch.softFadeEnabled === "boolean"
          ? patch.softFadeEnabled
          : current.softFadeEnabled,
      eightDEnabled:
        typeof patch.eightDEnabled === "boolean"
          ? patch.eightDEnabled
          : current.eightDEnabled,
      eightDDirection:
        patch.eightDDirection === "right_to_left" || patch.eightDDirection === "left_to_right"
          ? patch.eightDDirection
          : current.eightDDirection,
      eightDPeriodSec:
        typeof patch.eightDPeriodSec === "number"
          ? clamp(patch.eightDPeriodSec, 3, 30)
          : current.eightDPeriodSec,
      reverbEnabled:
        typeof patch.reverbEnabled === "boolean"
          ? patch.reverbEnabled
          : current.reverbEnabled,
      reverbPreset: isValidReverbPreset(patch.reverbPreset)
        ? patch.reverbPreset
        : current.reverbPreset,
      reverbMix:
        typeof patch.reverbMix === "number"
          ? clamp(patch.reverbMix, 0, 1)
          : current.reverbMix,
      delayEnabled:
        typeof patch.delayEnabled === "boolean"
          ? patch.delayEnabled
          : current.delayEnabled,
      delayTimeMs:
        typeof patch.delayTimeMs === "number"
          ? clamp(patch.delayTimeMs, 20, 1200)
          : current.delayTimeMs,
      delayFeedback:
        typeof patch.delayFeedback === "number"
          ? clamp(patch.delayFeedback, 0, 0.85)
          : current.delayFeedback,
      delayMix:
        typeof patch.delayMix === "number" ? clamp(patch.delayMix, 0, 1) : current.delayMix,
      sponsorBlockEnabled:
        typeof patch.sponsorBlockEnabled === "boolean"
          ? patch.sponsorBlockEnabled
          : current.sponsorBlockEnabled,
      sponsorBlockCategories: patch.sponsorBlockCategories
        ? sanitizeSponsorBlockCategories(patch.sponsorBlockCategories)
        : current.sponsorBlockCategories,
    });
    persistSettings(get());
  },
}));
