import { create } from "zustand";
import {
  DEFAULT_HOTKEYS,
  WIDGET_STYLE_STORAGE_KEY,
  emitWidgetStyleChanged,
  isTauriRuntime,
  normalizeDesktopWidgetStyle,
  registerDesktopHotkeys,
  safeInvoke,
  toggleMiniLyricsWindow,
  toggleWidgetWindow,
  type DesktopWidgetStyle,
  type HotkeyBindings,
} from "@/lib/desktop/tauri-bridge";
import { setArtworkLowResCap } from "@/lib/utils/artwork";

const STORAGE_KEY = "mussy:desktop-settings:v1";

export type BackgroundMode = "dynamic" | "static" | "solid";
export type BackgroundIntensity = "subtle" | "balanced" | "vivid";
export type PerformanceProfile = "balanced" | "low_end" | "custom";
export type SurfaceStyle = "glass" | "frosted" | "outline" | "matte";
export type MotionStyle = "smooth" | "expressive" | "minimal";

const clampSurfaceOpacity = (value: number) =>
  Math.round(Math.max(15, Math.min(100, Number.isFinite(value) ? value : 56)));
const clampSurfaceBlur = (value: number) =>
  Math.round(Math.max(0, Math.min(32, Number.isFinite(value) ? value : 16)));

export interface DesktopSettingsState {
  closeToTray: boolean;
  startWithWindows: boolean;
  autoUpdateEnabled: boolean;
  ambientMotionEnabled: boolean;
  backgroundMode: BackgroundMode;
  backgroundIntensity: BackgroundIntensity;
  surfaceStyle: SurfaceStyle;
  surfaceOpacity: number;
  surfaceBlur: number;
  motionStyle: MotionStyle;
  performanceProfile: PerformanceProfile;
  reduceBlur: boolean;
  reduceMotion: boolean;
  lowResArtwork: boolean;
  discordRpcEnabled: boolean;
  widgetAlwaysOnTop: boolean;
  widgetStyle: DesktopWidgetStyle;
  miniLyricsAlwaysOnTop: boolean;
  miniLyricsClickThrough: boolean;
  miniLyricsFontSize: number;
  miniLyricsOpacity: number;
  karaokeLyricsEnabled: boolean;
  widgetOpen: boolean;
  miniLyricsOpen: boolean;
  hotkeys: HotkeyBindings;
  updateStatus: "idle" | "checking" | "available" | "up_to_date" | "downloading" | "error";
  availableVersion: string | null;
  updateNotes: string | null;
  updateError: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setCloseToTray: (value: boolean) => void;
  setStartWithWindows: (value: boolean) => Promise<void>;
  setAutoUpdateEnabled: (value: boolean) => void;
  setAmbientMotionEnabled: (value: boolean) => void;
  setBackgroundMode: (mode: BackgroundMode) => void;
  setBackgroundIntensity: (intensity: BackgroundIntensity) => void;
  setSurfaceStyle: (style: SurfaceStyle) => void;
  setSurfaceOpacity: (opacity: number) => void;
  setSurfaceBlur: (blur: number) => void;
  setMotionStyle: (style: MotionStyle) => void;
  resetAppearanceStudio: () => void;
  setPerformanceProfile: (profile: Exclude<PerformanceProfile, "custom">) => void;
  setReduceBlur: (value: boolean) => void;
  setReduceMotion: (value: boolean) => void;
  setLowResArtwork: (value: boolean) => void;
  setKaraokeLyricsEnabled: (value: boolean) => void;
  setDiscordRpcEnabled: (value: boolean) => void;
  setWidgetAlwaysOnTop: (value: boolean) => void;
  setWidgetStyle: (style: DesktopWidgetStyle, broadcast?: boolean) => void;
  setMiniLyricsSettings: (
    patch: Partial<
      Pick<
        DesktopSettingsState,
        | "miniLyricsAlwaysOnTop"
        | "miniLyricsClickThrough"
        | "miniLyricsFontSize"
        | "miniLyricsOpacity"
      >
    >,
  ) => void;
  toggleWidget: () => Promise<void>;
  toggleMiniLyrics: () => Promise<void>;
  setHotkeys: (bindings: HotkeyBindings) => Promise<void>;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  installAvailableUpdate: () => Promise<void>;
}

function inferPerformanceProfile(cfg: {
  backgroundMode: BackgroundMode;
  reduceBlur: boolean;
  reduceMotion: boolean;
  lowResArtwork: boolean;
}): PerformanceProfile {
  if (
    !cfg.reduceBlur &&
    !cfg.reduceMotion &&
    !cfg.lowResArtwork &&
    cfg.backgroundMode === "dynamic"
  ) {
    return "balanced";
  }
  if (
    cfg.reduceBlur &&
    cfg.reduceMotion &&
    cfg.lowResArtwork &&
    cfg.backgroundMode !== "dynamic"
  ) {
    return "low_end";
  }
  return "custom";
}

function readInitialWidgetStyle(): DesktopWidgetStyle {
  try {
    if (typeof localStorage === "undefined") return "poster";
    const stored = localStorage.getItem(WIDGET_STYLE_STORAGE_KEY);
    if (stored) {
      return normalizeDesktopWidgetStyle(stored);
    }
  } catch {
    // ignore storage errors
  }
  return "poster";
}

function saveLocalSettings(state: Partial<DesktopSettingsState>) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        closeToTray: state.closeToTray,
        startWithWindows: state.startWithWindows,
        autoUpdateEnabled: state.autoUpdateEnabled,
        ambientMotionEnabled: state.ambientMotionEnabled,
        backgroundMode: state.backgroundMode,
        backgroundIntensity: state.backgroundIntensity,
        surfaceStyle: state.surfaceStyle,
        surfaceOpacity: state.surfaceOpacity,
        surfaceBlur: state.surfaceBlur,
        motionStyle: state.motionStyle,
        performanceProfile: state.performanceProfile,
        reduceBlur: state.reduceBlur,
        reduceMotion: state.reduceMotion,
        lowResArtwork: state.lowResArtwork,
        discordRpcEnabled: state.discordRpcEnabled,
        widgetAlwaysOnTop: state.widgetAlwaysOnTop,
        miniLyricsAlwaysOnTop: state.miniLyricsAlwaysOnTop,
        miniLyricsClickThrough: state.miniLyricsClickThrough,
        miniLyricsFontSize: state.miniLyricsFontSize,
        miniLyricsOpacity: state.miniLyricsOpacity,
        karaokeLyricsEnabled: state.karaokeLyricsEnabled,
        hotkeys: state.hotkeys,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export const useDesktopStore = create<DesktopSettingsState>((set, get) => ({
  closeToTray: true,
  startWithWindows: false,
  autoUpdateEnabled: true,
  ambientMotionEnabled: true,
  backgroundMode: "dynamic",
  backgroundIntensity: "balanced",
  surfaceStyle: "glass",
  surfaceOpacity: 56,
  surfaceBlur: 16,
  motionStyle: "smooth",
  performanceProfile: "balanced",
  reduceBlur: false,
  reduceMotion: false,
  lowResArtwork: false,
  discordRpcEnabled: true,
  widgetAlwaysOnTop: true,
  widgetStyle: readInitialWidgetStyle(),
  miniLyricsAlwaysOnTop: true,
  miniLyricsClickThrough: false,
  miniLyricsFontSize: 20,
  miniLyricsOpacity: 0.92,
  karaokeLyricsEnabled: true,
  widgetOpen: false,
  miniLyricsOpen: false,
  hotkeys: DEFAULT_HOTKEYS,
  updateStatus: "idle",
  availableVersion: null,
  updateNotes: null,
  updateError: null,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DesktopSettingsState>;
        const legacyAmbient = parsed.ambientMotionEnabled ?? true;
        const backgroundMode: BackgroundMode =
          parsed.backgroundMode === "dynamic" ||
          parsed.backgroundMode === "static" ||
          parsed.backgroundMode === "solid"
            ? parsed.backgroundMode
            : legacyAmbient
              ? "dynamic"
              : "static";
        const backgroundIntensity: BackgroundIntensity =
          parsed.backgroundIntensity === "subtle" ||
          parsed.backgroundIntensity === "balanced" ||
          parsed.backgroundIntensity === "vivid"
            ? parsed.backgroundIntensity
            : "balanced";
        const surfaceStyle: SurfaceStyle =
          parsed.surfaceStyle === "glass" ||
          parsed.surfaceStyle === "frosted" ||
          parsed.surfaceStyle === "outline" ||
          parsed.surfaceStyle === "matte"
            ? parsed.surfaceStyle
            : "glass";
        const surfaceOpacity = clampSurfaceOpacity(parsed.surfaceOpacity ?? 56);
        const surfaceBlur = clampSurfaceBlur(parsed.surfaceBlur ?? 16);
        const motionStyle: MotionStyle =
          parsed.motionStyle === "smooth" ||
          parsed.motionStyle === "expressive" ||
          parsed.motionStyle === "minimal"
            ? parsed.motionStyle
            : "smooth";
        const reduceBlur = Boolean(parsed.reduceBlur ?? false);
        const reduceMotion = Boolean(parsed.reduceMotion ?? false);
        const lowResArtwork = Boolean(parsed.lowResArtwork ?? false);
        const performanceProfile = inferPerformanceProfile({
          backgroundMode,
          reduceBlur,
          reduceMotion,
          lowResArtwork,
        });

        setArtworkLowResCap(lowResArtwork);

        set({
          closeToTray: parsed.closeToTray ?? true,
          startWithWindows: parsed.startWithWindows ?? false,
          autoUpdateEnabled: parsed.autoUpdateEnabled ?? true,
          ambientMotionEnabled: backgroundMode === "dynamic",
          backgroundMode,
          backgroundIntensity,
          surfaceStyle,
          surfaceOpacity,
          surfaceBlur,
          motionStyle,
          performanceProfile,
          reduceBlur,
          reduceMotion,
          lowResArtwork,
          discordRpcEnabled: parsed.discordRpcEnabled ?? true,
          widgetAlwaysOnTop: parsed.widgetAlwaysOnTop ?? true,
          widgetStyle: readInitialWidgetStyle(),
          miniLyricsAlwaysOnTop: parsed.miniLyricsAlwaysOnTop ?? true,
          miniLyricsClickThrough: parsed.miniLyricsClickThrough ?? false,
          miniLyricsFontSize: parsed.miniLyricsFontSize ?? 20,
          miniLyricsOpacity: parsed.miniLyricsOpacity ?? 0.92,
          karaokeLyricsEnabled: parsed.karaokeLyricsEnabled ?? true,
          hotkeys: { ...DEFAULT_HOTKEYS, ...(parsed.hotkeys ?? {}) },
        });
      }
    } catch {
      // ignore
    }

    if (isTauriRuntime()) {
      const states = await safeInvoke<{
        widgetOpen: boolean;
        miniLyricsOpen: boolean;
      }>("get_desktop_window_states");
      if (states) {
        set({
          widgetOpen: states.widgetOpen,
          miniLyricsOpen: states.miniLyricsOpen,
        });
      }
      await safeInvoke("set_close_to_tray", {
        enabled: get().closeToTray,
      });
      await safeInvoke("set_window_always_on_top", {
        label: "widget",
        value: get().widgetAlwaysOnTop,
      });
      await registerDesktopHotkeys(get().hotkeys);
    }
    set({ hydrated: true });
  },

  setCloseToTray: (value) => {
    set({ closeToTray: value });
    saveLocalSettings(get());
    void safeInvoke("set_close_to_tray", { enabled: value });
  },

  setAutoUpdateEnabled: (value) => {
    set({ autoUpdateEnabled: value });
    saveLocalSettings(get());
  },

  setAmbientMotionEnabled: (value) => {
    const cur = get();
    const backgroundMode: BackgroundMode = value
      ? "dynamic"
      : cur.backgroundMode === "solid"
        ? "solid"
        : "static";
    const performanceProfile = inferPerformanceProfile({
      backgroundMode,
      reduceBlur: cur.reduceBlur,
      reduceMotion: cur.reduceMotion,
      lowResArtwork: cur.lowResArtwork,
    });
    set({
      ambientMotionEnabled: value,
      backgroundMode,
      performanceProfile,
    });
    saveLocalSettings(get());
  },

  setBackgroundMode: (backgroundMode) => {
    const cur = get();
    const ambientMotionEnabled = backgroundMode === "dynamic";
    const performanceProfile = inferPerformanceProfile({
      backgroundMode,
      reduceBlur: cur.reduceBlur,
      reduceMotion: cur.reduceMotion,
      lowResArtwork: cur.lowResArtwork,
    });
    set({ backgroundMode, ambientMotionEnabled, performanceProfile });
    saveLocalSettings(get());
  },

  setBackgroundIntensity: (backgroundIntensity) => {
    set({ backgroundIntensity });
    saveLocalSettings(get());
  },

  setSurfaceStyle: (surfaceStyle) => {
    set({ surfaceStyle });
    saveLocalSettings(get());
  },

  setSurfaceOpacity: (opacity) => {
    set({ surfaceOpacity: clampSurfaceOpacity(opacity) });
    saveLocalSettings(get());
  },

  setSurfaceBlur: (blur) => {
    set({ surfaceBlur: clampSurfaceBlur(blur) });
    saveLocalSettings(get());
  },

  setMotionStyle: (motionStyle) => {
    set({ motionStyle });
    saveLocalSettings(get());
  },

  resetAppearanceStudio: () => {
    const cur = get();
    const performanceProfile = inferPerformanceProfile({
      backgroundMode: "dynamic",
      reduceBlur: cur.reduceBlur,
      reduceMotion: cur.reduceMotion,
      lowResArtwork: cur.lowResArtwork,
    });
    set({
      backgroundMode: "dynamic",
      backgroundIntensity: "balanced",
      ambientMotionEnabled: true,
      surfaceStyle: "glass",
      surfaceOpacity: 56,
      surfaceBlur: 16,
      motionStyle: "smooth",
      performanceProfile,
    });
    saveLocalSettings(get());
  },

  setPerformanceProfile: (profile) => {
    const cur = get();
    if (profile === "low_end") {
      const backgroundMode: BackgroundMode =
        cur.backgroundMode === "solid" ? "solid" : "static";
      setArtworkLowResCap(true);
      set({
        performanceProfile: "low_end",
        backgroundMode,
        ambientMotionEnabled: false,
        reduceBlur: true,
        reduceMotion: true,
        lowResArtwork: true,
      });
    } else {
      setArtworkLowResCap(false);
      set({
        performanceProfile: "balanced",
        backgroundMode: "dynamic",
        ambientMotionEnabled: true,
        reduceBlur: false,
        reduceMotion: false,
        lowResArtwork: false,
      });
    }
    saveLocalSettings(get());
  },

  setReduceBlur: (reduceBlur) => {
    const cur = get();
    const performanceProfile = inferPerformanceProfile({
      backgroundMode: cur.backgroundMode,
      reduceBlur,
      reduceMotion: cur.reduceMotion,
      lowResArtwork: cur.lowResArtwork,
    });
    set({ reduceBlur, performanceProfile });
    saveLocalSettings(get());
  },

  setReduceMotion: (reduceMotion) => {
    const cur = get();
    const performanceProfile = inferPerformanceProfile({
      backgroundMode: cur.backgroundMode,
      reduceBlur: cur.reduceBlur,
      reduceMotion,
      lowResArtwork: cur.lowResArtwork,
    });
    set({ reduceMotion, performanceProfile });
    saveLocalSettings(get());
  },

  setLowResArtwork: (lowResArtwork) => {
    const cur = get();
    setArtworkLowResCap(lowResArtwork);
    const performanceProfile = inferPerformanceProfile({
      backgroundMode: cur.backgroundMode,
      reduceBlur: cur.reduceBlur,
      reduceMotion: cur.reduceMotion,
      lowResArtwork,
    });
    set({ lowResArtwork, performanceProfile });
    saveLocalSettings(get());
  },

  setKaraokeLyricsEnabled: (karaokeLyricsEnabled) => {
    set({ karaokeLyricsEnabled });
    saveLocalSettings(get());
  },

  setDiscordRpcEnabled: (value) => {
    set({ discordRpcEnabled: value });
    saveLocalSettings(get());
  },

  setStartWithWindows: async (value) => {
    set({ startWithWindows: value });
    saveLocalSettings(get());
    if (!isTauriRuntime()) return;
    try {
      const autostart = await import("@tauri-apps/plugin-autostart");
      if (value) {
        await autostart.enable();
      } else {
        await autostart.disable();
      }
    } catch (err) {
      console.warn("Autostart toggle failed:", err);
    }
  },

  setWidgetAlwaysOnTop: (value) => {
    set({ widgetAlwaysOnTop: value });
    saveLocalSettings(get());
    void safeInvoke("set_window_always_on_top", {
      label: "widget",
      value,
    });
  },

  setWidgetStyle: (rawStyle, broadcast = true) => {
    const normalized = normalizeDesktopWidgetStyle(rawStyle);
    set({ widgetStyle: normalized });
    try {
      localStorage.setItem(WIDGET_STYLE_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
    if (broadcast) {
      void emitWidgetStyleChanged(normalized);
    }
  },

  setMiniLyricsSettings: (patch) => {
    set(patch);
    saveLocalSettings(get());
    if (patch.miniLyricsAlwaysOnTop !== undefined) {
      void safeInvoke("set_window_always_on_top", {
        label: "mini-lyrics",
        value: patch.miniLyricsAlwaysOnTop,
      });
    }
    if (patch.miniLyricsClickThrough !== undefined) {
      void safeInvoke("set_window_ignore_cursor", {
        label: "mini-lyrics",
        ignore: patch.miniLyricsClickThrough,
      });
    }
  },

  toggleWidget: async () => {
    const isOpen = await toggleWidgetWindow();
    set({ widgetOpen: isOpen });
    if (isOpen) {
      void safeInvoke("set_window_always_on_top", {
        label: "widget",
        value: get().widgetAlwaysOnTop,
      });
    }
  },

  toggleMiniLyrics: async () => {
    const isOpen = await toggleMiniLyricsWindow();
    set({ miniLyricsOpen: isOpen });
  },

  setHotkeys: async (bindings) => {
    set({ hotkeys: bindings });
    saveLocalSettings(get());
    await registerDesktopHotkeys(bindings);
  },

  checkForUpdates: async (silent = false) => {
    if (!isTauriRuntime()) {
      if (!silent) {
        set({
          updateStatus: "up_to_date",
          updateError: null,
        });
      }
      return;
    }
    set({ updateStatus: "checking", updateError: null });
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (update) {
        set({
          updateStatus: "available",
          availableVersion: update.version,
          updateNotes: update.body ?? null,
        });
      } else {
        set({
          updateStatus: "up_to_date",
          availableVersion: null,
          updateNotes: null,
        });
      }
    } catch (err) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : String(err);
        const isNotPublishedYet =
          msg.includes("404") ||
          msg.toLowerCase().includes("valid release json") ||
          msg.toLowerCase().includes("could not fetch");
        set({
          updateStatus: isNotPublishedYet ? "up_to_date" : "error",
          updateError: isNotPublishedYet
            ? null
            : msg || "Không thể kiểm tra bản cập nhật.",
        });
      } else {
        set({ updateStatus: "idle" });
      }
    }
  },

  installAvailableUpdate: async () => {
    if (!isTauriRuntime()) return;
    set({ updateStatus: "downloading", updateError: null });
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const { relaunch } = await import("@tauri-apps/plugin-process");
      const update = await check();
      if (update) {
        await update.downloadAndInstall();
        await relaunch();
      } else {
        set({ updateStatus: "up_to_date" });
      }
    } catch (err) {
      set({
        updateStatus: "error",
        updateError:
          err instanceof Error ? err.message : "Failed to install update",
      });
    }
  },
}));
