import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAmbientCoverUrl,
  isArtworkLowResCapEnabled,
  setArtworkLowResCap,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";
import { DEFAULT_HOTKEYS } from "@/lib/desktop/tauri-bridge";
import { useDesktopStore } from "@/stores/desktop-store";

vi.mock("@/lib/desktop/tauri-bridge", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desktop/tauri-bridge")>(
    "@/lib/desktop/tauri-bridge",
  );
  return {
    ...actual,
    registerDesktopHotkeys: vi.fn().mockResolvedValue(undefined),
    safeInvoke: vi.fn().mockResolvedValue(null),
  };
});

function resetDesktopStore() {
  window.localStorage.clear();
  setArtworkLowResCap(false);
  useDesktopStore.setState({
    closeToTray: true,
    startWithWindows: false,
    autoUpdateEnabled: true,
    ambientMotionEnabled: true,
    backgroundMode: "dynamic",
    backgroundIntensity: "balanced",
    performanceProfile: "balanced",
    reduceBlur: false,
    reduceMotion: false,
    lowResArtwork: false,
    discordRpcEnabled: true,
    widgetAlwaysOnTop: true,
    miniLyricsAlwaysOnTop: true,
    miniLyricsClickThrough: false,
    widgetOpen: false,
    miniLyricsOpen: false,
    hotkeys: DEFAULT_HOTKEYS,
    hydrated: false,
  });
}

describe("useDesktopStore background & low-end performance profiles", () => {
  beforeEach(() => {
    resetDesktopStore();
  });

  afterEach(() => {
    resetDesktopStore();
  });

  it("defaults to balanced profile with full artwork resolution", () => {
    const state = useDesktopStore.getState();
    expect(state.backgroundMode).toBe("dynamic");
    expect(state.backgroundIntensity).toBe("balanced");
    expect(state.performanceProfile).toBe("balanced");
    expect(state.reduceBlur).toBe(false);
    expect(state.reduceMotion).toBe(false);
    expect(state.lowResArtwork).toBe(false);
    expect(isArtworkLowResCapEnabled()).toBe(false);
  });

  it("switches to low_end preset while switching dynamic background to static", () => {
    useDesktopStore.getState().setPerformanceProfile("low_end");
    const state = useDesktopStore.getState();

    expect(state.performanceProfile).toBe("low_end");
    expect(state.reduceBlur).toBe(true);
    expect(state.reduceMotion).toBe(true);
    expect(state.lowResArtwork).toBe(true);
    expect(state.backgroundMode).toBe("static");
    expect(state.ambientMotionEnabled).toBe(false);
    expect(isArtworkLowResCapEnabled()).toBe(true);
  });

  it("preserves solid background mode when enabling low_end preset", () => {
    useDesktopStore.getState().setBackgroundMode("solid");
    useDesktopStore.getState().setPerformanceProfile("low_end");

    const state = useDesktopStore.getState();
    expect(state.performanceProfile).toBe("low_end");
    expect(state.backgroundMode).toBe("solid");
    expect(state.reduceBlur).toBe(true);
  });

  it("infers custom profile when diverging from balanced/low_end presets and restores balanced", () => {
    useDesktopStore.getState().setPerformanceProfile("low_end");
    expect(useDesktopStore.getState().performanceProfile).toBe("low_end");

    useDesktopStore.getState().setReduceMotion(false);
    expect(useDesktopStore.getState().performanceProfile).toBe("custom");

    useDesktopStore.getState().setReduceMotion(true);
    expect(useDesktopStore.getState().performanceProfile).toBe("low_end");

    useDesktopStore.getState().setPerformanceProfile("balanced");
    const restored = useDesktopStore.getState();
    expect(restored.performanceProfile).toBe("balanced");
    expect(restored.backgroundMode).toBe("dynamic");
    expect(restored.reduceBlur).toBe(false);
    expect(restored.reduceMotion).toBe(false);
    expect(restored.lowResArtwork).toBe(false);
    expect(isArtworkLowResCapEnabled()).toBe(false);
  });

  it("persists background settings and migrates legacy ambientMotionEnabled=false to static", async () => {
    window.localStorage.setItem(
      "mussy:desktop-settings:v1",
      JSON.stringify({ ambientMotionEnabled: false }),
    );

    await useDesktopStore.getState().hydrate();
    const migrated = useDesktopStore.getState();
    expect(migrated.backgroundMode).toBe("static");
    expect(migrated.ambientMotionEnabled).toBe(false);
    expect(migrated.performanceProfile).toBe("custom");

    migrated.setBackgroundIntensity("subtle");
    migrated.setBackgroundMode("solid");
    const persisted = JSON.parse(
      window.localStorage.getItem("mussy:desktop-settings:v1") ?? "{}",
    ) as { backgroundMode?: string; backgroundIntensity?: string };
    expect(persisted.backgroundMode).toBe("solid");
    expect(persisted.backgroundIntensity).toBe("subtle");
  });

  it("caps artwork dimensions only when artwork low-res cap is active", () => {
    const googleCover = "https://lh3.googleusercontent.com/sample-cover=w544-h544-l90-rj";
    const ytThumb = "https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg";

    expect(upgradeArtworkUrl(googleCover, { mode: "cover" })).toContain("=w800-h800");
    expect(upgradeArtworkUrl(ytThumb, { mode: "cover" })).toBe(
      "https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg",
    );

    setArtworkLowResCap(true);
    expect(upgradeArtworkUrl(googleCover, { mode: "thumb" })).toContain("=w200-h200");
    expect(upgradeArtworkUrl(googleCover, { mode: "cover" })).toContain("=w360-h360");
    expect(getAmbientCoverUrl(googleCover)).toContain("=w160-h160");
    expect(upgradeArtworkUrl(ytThumb, { mode: "thumb" })).toBe(
      "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
    );
    expect(upgradeArtworkUrl(ytThumb, { mode: "cover" })).toBe(
      "https://i.ytimg.com/vi/abc12345678/hqdefault.jpg",
    );

    setArtworkLowResCap(false);
    expect(upgradeArtworkUrl(googleCover, { mode: "cover" })).toContain("=w800-h800");
  });
});
