"use client";

import { create } from "zustand";
import type { RightPanelTab, ThemeMode } from "@/types/navigation";

export interface VideoSlotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const THEME_STORAGE_KEY = "mussy:ui-theme";

interface UIState {
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  theme: ThemeMode;
  themeHydrated: boolean;
  expandedVideoSlotRect: VideoSlotRect | null;
  rightPanelVideoSlotRect: VideoSlotRect | null;
  floatingVideoHidden: boolean;
  videoCinemaMode: boolean;
  toggleSidebar: () => void;
  setRightPanelOpen: (open: boolean) => void;
  openRightPanelTab: (tab: RightPanelTab) => void;
  toggleRightPanelTab: (tab: RightPanelTab) => void;
  hydrateTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setExpandedVideoSlotRect: (rect: VideoSlotRect | null) => void;
  setRightPanelVideoSlotRect: (rect: VideoSlotRect | null) => void;
  setFloatingVideoHidden: (hidden: boolean) => void;
  toggleFloatingVideo: () => void;
  setVideoCinemaMode: (cinema: boolean) => void;
  toggleVideoCinemaMode: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  sidebarCollapsed: false,
  rightPanelOpen: false,
  rightPanelTab: "queue",
  theme: "dark",
  themeHydrated: false,
  expandedVideoSlotRect: null,
  rightPanelVideoSlotRect: null,
  floatingVideoHidden: true,
  videoCinemaMode: false,
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  openRightPanelTab: (tab) => set({ rightPanelOpen: true, rightPanelTab: tab }),
  toggleRightPanelTab: (tab) => {
    const { rightPanelOpen, rightPanelTab } = get();
    if (rightPanelOpen && rightPanelTab === tab) {
      set({ rightPanelOpen: false });
      return;
    }
    set({ rightPanelOpen: true, rightPanelTab: tab });
  },
  hydrateTheme: () => {
    if (get().themeHydrated || typeof window === "undefined") return;
    if (process.env.NODE_ENV === "test") {
      set({ themeHydrated: true });
      return;
    }
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark" || saved === "light") {
        set({ theme: saved, themeHydrated: true });
        return;
      }
    } catch {
      // Ignore storage errors
    }
    set({ themeHydrated: true });
  },
  setTheme: (theme) => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      }
    } catch {
      // Ignore storage errors
    }
    set({ theme, themeHydrated: true });
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
    set({ theme: next, themeHydrated: true });
  },
  setExpandedVideoSlotRect: (rect) => set({ expandedVideoSlotRect: rect }),
  setRightPanelVideoSlotRect: (rect) => set({ rightPanelVideoSlotRect: rect }),
  setFloatingVideoHidden: (hidden) =>
    set((state) => ({
      floatingVideoHidden: hidden,
      videoCinemaMode: hidden ? false : state.videoCinemaMode,
    })),
  toggleFloatingVideo: () =>
    set((state) => ({
      floatingVideoHidden: !state.floatingVideoHidden,
      videoCinemaMode: !state.floatingVideoHidden ? false : state.videoCinemaMode,
    })),
  setVideoCinemaMode: (cinema) => set({ videoCinemaMode: cinema }),
  toggleVideoCinemaMode: () =>
    set((state) => ({ videoCinemaMode: !state.videoCinemaMode })),
}));
