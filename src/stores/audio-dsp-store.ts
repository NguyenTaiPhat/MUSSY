"use client";

import { create } from "zustand";

export type EqPresetId =
  | "flat"
  | "bass_boost"
  | "vocal"
  | "acoustic"
  | "late_night"
  | "custom";

export type EqBands = [number, number, number, number, number];

export const EQ_BAND_FREQUENCIES = [60, 230, 910, 3600, 12000] as const;
export const EQ_BAND_LABELS = ["60Hz", "230Hz", "910Hz", "3.6k", "12k"] as const;

export const EQ_PRESETS: Record<Exclude<EqPresetId, "custom">, EqBands> = {
  flat: [0, 0, 0, 0, 0],
  bass_boost: [5.5, 3, 0, 1, 2],
  vocal: [-1.5, 0.5, 4, 3.5, 1.5],
  acoustic: [2, 2.5, 1.5, 2.5, 3],
  late_night: [3, 1.5, 1, -1.5, -2.5],
};

const STORAGE_KEY = "mussy:audio-dsp";

export interface AudioDspSettings {
  preset: EqPresetId;
  bands: EqBands;
  loudnessEnabled: boolean;
  spatialWidth: number; // 0 .. 1
  stereoBalance: number; // -1 .. 1
  softFadeEnabled: boolean;
}

export interface AudioDspState extends AudioDspSettings {
  hydrated: boolean;
  dspActiveForCurrentTrack: boolean;
  hydrate: () => void;
  setPreset: (preset: Exclude<EqPresetId, "custom">) => void;
  setBandGain: (index: 0 | 1 | 2 | 3 | 4, gainDb: number) => void;
  setLoudnessEnabled: (enabled: boolean) => void;
  setSpatialWidth: (width: number) => void;
  setStereoBalance: (balance: number) => void;
  setSoftFadeEnabled: (enabled: boolean) => void;
  setDspActiveForCurrentTrack: (active: boolean) => void;
  resetDsp: () => void;
}

const DEFAULT_SETTINGS: AudioDspSettings = {
  preset: "flat",
  bands: [0, 0, 0, 0, 0],
  loudnessEnabled: true,
  spatialWidth: 0,
  stereoBalance: 0,
  softFadeEnabled: true,
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function persistSettings(settings: AudioDspSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function readPersistedSettings(): Partial<AudioDspSettings> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AudioDspSettings>;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export const useAudioDspStore = create<AudioDspState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,
  dspActiveForCurrentTrack: false,

  hydrate: () => {
    if (get().hydrated) return;
    const saved = readPersistedSettings();
    if (!saved) {
      set({ hydrated: true });
      return;
    }

    const validPreset: EqPresetId =
      saved.preset === "flat" ||
      saved.preset === "bass_boost" ||
      saved.preset === "vocal" ||
      saved.preset === "acoustic" ||
      saved.preset === "late_night" ||
      saved.preset === "custom"
        ? saved.preset
        : "flat";

    const rawBands = Array.isArray(saved.bands) ? saved.bands : null;
    const bands: EqBands =
      rawBands && rawBands.length === 5
        ? [
            clamp(Number(rawBands[0]), -12, 12),
            clamp(Number(rawBands[1]), -12, 12),
            clamp(Number(rawBands[2]), -12, 12),
            clamp(Number(rawBands[3]), -12, 12),
            clamp(Number(rawBands[4]), -12, 12),
          ]
        : [...DEFAULT_SETTINGS.bands];

    set({
      hydrated: true,
      preset: validPreset,
      bands,
      loudnessEnabled:
        typeof saved.loudnessEnabled === "boolean"
          ? saved.loudnessEnabled
          : DEFAULT_SETTINGS.loudnessEnabled,
      spatialWidth:
        typeof saved.spatialWidth === "number"
          ? clamp(saved.spatialWidth, 0, 1)
          : DEFAULT_SETTINGS.spatialWidth,
      stereoBalance:
        typeof saved.stereoBalance === "number"
          ? clamp(saved.stereoBalance, -1, 1)
          : DEFAULT_SETTINGS.stereoBalance,
      softFadeEnabled:
        typeof saved.softFadeEnabled === "boolean"
          ? saved.softFadeEnabled
          : DEFAULT_SETTINGS.softFadeEnabled,
    });
  },

  setPreset: (preset) => {
    const bands: EqBands = [...EQ_PRESETS[preset]];
    const next: AudioDspSettings = {
      preset,
      bands,
      loudnessEnabled: get().loudnessEnabled,
      spatialWidth: get().spatialWidth,
      stereoBalance: get().stereoBalance,
      softFadeEnabled: get().softFadeEnabled,
    };
    persistSettings(next);
    set(next);
  },

  setBandGain: (index, gainDb) => {
    const nextBands: EqBands = [...get().bands];
    nextBands[index] = Math.round(clamp(gainDb, -12, 12) * 2) / 2;
    const next: AudioDspSettings = {
      preset: "custom",
      bands: nextBands,
      loudnessEnabled: get().loudnessEnabled,
      spatialWidth: get().spatialWidth,
      stereoBalance: get().stereoBalance,
      softFadeEnabled: get().softFadeEnabled,
    };
    persistSettings(next);
    set(next);
  },

  setLoudnessEnabled: (enabled) => {
    const next: AudioDspSettings = {
      preset: get().preset,
      bands: get().bands,
      loudnessEnabled: enabled,
      spatialWidth: get().spatialWidth,
      stereoBalance: get().stereoBalance,
      softFadeEnabled: get().softFadeEnabled,
    };
    persistSettings(next);
    set({ loudnessEnabled: enabled });
  },

  setSpatialWidth: (width) => {
    const clamped = Math.round(clamp(width, 0, 1) * 100) / 100;
    const next: AudioDspSettings = {
      preset: get().preset,
      bands: get().bands,
      loudnessEnabled: get().loudnessEnabled,
      spatialWidth: clamped,
      stereoBalance: get().stereoBalance,
      softFadeEnabled: get().softFadeEnabled,
    };
    persistSettings(next);
    set({ spatialWidth: clamped });
  },

  setStereoBalance: (balance) => {
    const clamped = Math.round(clamp(balance, -1, 1) * 20) / 20;
    const next: AudioDspSettings = {
      preset: get().preset,
      bands: get().bands,
      loudnessEnabled: get().loudnessEnabled,
      spatialWidth: get().spatialWidth,
      stereoBalance: clamped,
      softFadeEnabled: get().softFadeEnabled,
    };
    persistSettings(next);
    set({ stereoBalance: clamped });
  },

  setSoftFadeEnabled: (enabled) => {
    const next: AudioDspSettings = {
      preset: get().preset,
      bands: get().bands,
      loudnessEnabled: get().loudnessEnabled,
      spatialWidth: get().spatialWidth,
      stereoBalance: get().stereoBalance,
      softFadeEnabled: enabled,
    };
    persistSettings(next);
    set({ softFadeEnabled: enabled });
  },

  setDspActiveForCurrentTrack: (active) => {
    if (get().dspActiveForCurrentTrack !== active) {
      set({ dspActiveForCurrentTrack: active });
    }
  },

  resetDsp: () => {
    const next: AudioDspSettings = {
      ...DEFAULT_SETTINGS,
      bands: [...DEFAULT_SETTINGS.bands],
    };
    persistSettings(next);
    set(next);
  },
}));
