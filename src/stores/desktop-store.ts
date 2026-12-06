import { create } from "zustand";
import {
  DEFAULT_HOTKEYS,
  isTauriRuntime,
  registerDesktopHotkeys,
  safeInvoke,
  toggleMiniLyricsWindow,
  toggleWidgetWindow,
  type HotkeyBindings,
} from "@/lib/desktop/tauri-bridge";

const STORAGE_KEY = "mussy:desktop-settings:v1";

export interface DesktopSettingsState {
  closeToTray: boolean;
  startWithWindows: boolean;
  autoUpdateEnabled: boolean;
  ambientMotionEnabled: boolean;
  discordRpcEnabled: boolean;
  widgetAlwaysOnTop: boolean;
  miniLyricsAlwaysOnTop: boolean;
  miniLyricsClickThrough: boolean;
  miniLyricsFontSize: number;
  miniLyricsOpacity: number;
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
  setDiscordRpcEnabled: (value: boolean) => void;
  setWidgetAlwaysOnTop: (value: boolean) => void;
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

function saveLocalSettings(state: Partial<DesktopSettingsState>) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        closeToTray: state.closeToTray,
        startWithWindows: state.startWithWindows,
        autoUpdateEnabled: state.autoUpdateEnabled,
        ambientMotionEnabled: state.ambientMotionEnabled,
        discordRpcEnabled: state.discordRpcEnabled,
        widgetAlwaysOnTop: state.widgetAlwaysOnTop,
        miniLyricsAlwaysOnTop: state.miniLyricsAlwaysOnTop,
        miniLyricsClickThrough: state.miniLyricsClickThrough,
        miniLyricsFontSize: state.miniLyricsFontSize,
        miniLyricsOpacity: state.miniLyricsOpacity,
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
  discordRpcEnabled: true,
  widgetAlwaysOnTop: true,
  miniLyricsAlwaysOnTop: true,
  miniLyricsClickThrough: false,
  miniLyricsFontSize: 20,
  miniLyricsOpacity: 0.92,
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
        set({
          closeToTray: parsed.closeToTray ?? true,
          startWithWindows: parsed.startWithWindows ?? false,
          autoUpdateEnabled: parsed.autoUpdateEnabled ?? true,
          ambientMotionEnabled: parsed.ambientMotionEnabled ?? true,
          discordRpcEnabled: parsed.discordRpcEnabled ?? true,
          widgetAlwaysOnTop: parsed.widgetAlwaysOnTop ?? true,
          miniLyricsAlwaysOnTop: parsed.miniLyricsAlwaysOnTop ?? true,
          miniLyricsClickThrough: parsed.miniLyricsClickThrough ?? false,
          miniLyricsFontSize: parsed.miniLyricsFontSize ?? 20,
          miniLyricsOpacity: parsed.miniLyricsOpacity ?? 0.92,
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
    set({ ambientMotionEnabled: value });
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
