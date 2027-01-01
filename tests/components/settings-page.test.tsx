import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmbientTrackBackdrop } from "@/components/theme/AmbientTrackBackdrop";
import { ThemeSync } from "@/components/theme/ThemeSync";
import { DEFAULT_HOTKEYS } from "@/lib/desktop/tauri-bridge";
import { isArtworkLowResCapEnabled, setArtworkLowResCap } from "@/lib/utils/artwork";
import { DesktopSettingsPage } from "@/pages/DesktopSettingsPage";
import { LanSyncModal } from "@/components/settings/LanSyncModal";
import { useAudioDspStore } from "@/stores/audio-dsp-store";
import { useDesktopStore } from "@/stores/desktop-store";
import { useLanConnectStore } from "@/stores/lan-connect-store";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import { useYtMusicStore } from "@/stores/ytmusic-store";

const mockRegisterDesktopHotkeys = vi.fn().mockResolvedValue(undefined);
const mockEmitWidgetStyleChanged = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/desktop/tauri-bridge", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desktop/tauri-bridge")>(
    "@/lib/desktop/tauri-bridge",
  );
  return {
    ...actual,
    registerDesktopHotkeys: (...args: unknown[]) => mockRegisterDesktopHotkeys(...args),
    emitWidgetStyleChanged: (...args: unknown[]) => mockEmitWidgetStyleChanged(...args),
    setWindowAlwaysOnTop: vi.fn().mockResolvedValue(undefined),
    safeInvoke: vi.fn().mockResolvedValue(null),
  };
});

function renderSettingsShell(initialEntry = "/settings") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ThemeSync />
      <AmbientTrackBackdrop />
      <DesktopSettingsPage />
    </MemoryRouter>,
  );
}

function resetStores() {
  window.localStorage.clear();
  setArtworkLowResCap(false);
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-bg-mode");
  document.documentElement.removeAttribute("data-surface-style");
  document.documentElement.removeAttribute("data-motion-style");
  document.documentElement.removeAttribute("data-reduce-blur");
  document.documentElement.removeAttribute("data-reduce-motion");
  document.documentElement.style.removeProperty("--surface-opacity");
  document.documentElement.style.removeProperty("--surface-blur");

  useLanguageStore.setState({ language: "en", hydrated: true });
  useUIStore.setState({ theme: "dark" });
  useDesktopStore.setState({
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
    widgetStyle: "poster",
    miniLyricsAlwaysOnTop: true,
    miniLyricsClickThrough: false,
    widgetOpen: false,
    miniLyricsOpen: false,
    hotkeys: DEFAULT_HOTKEYS,
    updateStatus: "idle",
    availableVersion: null,
    updateNotes: null,
    updateError: null,
    hydrated: true,
  });
  useAudioDspStore.setState({
    sponsorBlockEnabled: true,
    sponsorBlockCategories: ["sponsor", "intro", "outro", "music_offtopic"],
  });
  useYtMusicStore.setState({
    status: "unauthenticated",
    account: null,
    syncing: false,
    lastSyncedAt: null,
    playlists: [],
    likedSongs: [],
    error: null,
  });
  usePlayerStore.setState({
    status: "playing",
    currentTrack: {
      id: "track-1",
      title: "Midnight Groove",
      artistName: "Mussy Artist",
      coverUrl: "https://lh3.googleusercontent.com/sample-cover=w544-h544-l90-rj",
      durationSec: 185,
      source: "ytmusic",
    },
  });
}

describe("DesktopSettingsPage redesigned layout & features", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStores();
  });

  afterEach(() => {
    vi.clearAllMocks();
    resetStores();
  });

  it("renders 2-column categories, switches tabs, and links to /support without embedded QR bloat", () => {
    renderSettingsShell();

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Appearance & Backdrop" })).toBeInTheDocument();

    const performanceTabs = screen.getAllByRole("tab", { name: "Performance & Low-End" });
    fireEvent.click(performanceTabs[0]);
    expect(screen.getByRole("heading", { name: "Performance & Low-End" })).toBeInTheDocument();

    const systemTabs = screen.getAllByRole("tab", { name: "Account & System" });
    fireEvent.click(systemTabs[0]);
    expect(screen.getByRole("heading", { name: "Account & System" })).toBeInTheDocument();

    const supportLink = screen.getByRole("link", { name: /Support Mussy/i });
    expect(supportLink).toHaveAttribute("href", "/support");
    expect(screen.queryByAltText(/QR/i)).not.toBeInTheDocument();
  });

  it("controls Background Studio dynamic, static, and solid modes live on AmbientTrackBackdrop", async () => {
    renderSettingsShell();

    await waitFor(() => {
      expect(screen.getByTestId("ambient-track-backdrop")).toHaveAttribute(
        "data-bg-mode",
        "dynamic",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Static cover tint/i }));
    await waitFor(() => {
      expect(screen.getByTestId("ambient-track-backdrop")).toHaveAttribute(
        "data-bg-mode",
        "static",
      );
      expect(document.documentElement).toHaveAttribute("data-bg-mode", "static");
    });

    fireEvent.click(screen.getByRole("button", { name: /Solid matte surface/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("ambient-track-backdrop")).not.toBeInTheDocument();
      expect(document.documentElement).toHaveAttribute("data-bg-mode", "solid");
    });

    const intensityGroup = screen.getByRole("group", { name: "Backdrop intensity" });
    expect(within(intensityGroup).getByRole("button", { name: "Vivid" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Dynamic cover motion/i }));
    await waitFor(() => {
      expect(screen.getByTestId("ambient-track-backdrop")).toHaveAttribute(
        "data-bg-mode",
        "dynamic",
      );
    });
  });

  it("applies Low-End PC preset to DOM optimization attributes and low-res artwork cap", async () => {
    renderSettingsShell("/settings?tab=performance");

    const lowEndButton = screen.getByRole("button", {
      name: /Low-End PC \/ Battery Saver/i,
    });
    fireEvent.click(lowEndButton);

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-reduce-blur", "true");
      expect(document.documentElement).toHaveAttribute("data-reduce-motion", "true");
      expect(document.documentElement).toHaveAttribute("data-bg-mode", "static");
    });
    expect(isArtworkLowResCapEnabled()).toBe(true);

    const blurSwitch = screen.getByRole("switch", {
      name: "Disable frosted glass blur",
    });
    expect(blurSwitch).toHaveAttribute("aria-checked", "true");

    fireEvent.click(blurSwitch);
    await waitFor(() => {
      expect(document.documentElement).not.toHaveAttribute("data-reduce-blur");
    });
    expect(screen.getByText("Custom")).toBeInTheDocument();
  });

  it("filters matching categories via quick search and allows editing global hotkeys", async () => {
    renderSettingsShell();

    const searchInput = screen.getByRole("searchbox", { name: "Search settings" });
    fireEvent.change(searchInput, { target: { value: "sponsorblock" } });

    expect(screen.getByRole("heading", { name: "Audio & SponsorBlock" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Widgets & Hotkeys" })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "nonexistent-setting-xyz" } });
    expect(screen.getByText(/No settings categories match/i)).toBeInTheDocument();

    const clearButtons = screen.getAllByRole("button", { name: "Clear search" });
    fireEvent.click(clearButtons[clearButtons.length - 1]!);
    const widgetTabs = screen.getAllByRole("tab", { name: "Widgets & Hotkeys" });
    fireEvent.click(widgetTabs[0]);

    const playPauseInput = screen.getByLabelText("Play / Pause") as HTMLInputElement;
    fireEvent.change(playPauseInput, { target: { value: "Ctrl+Shift+P" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(mockRegisterDesktopHotkeys).toHaveBeenCalledWith(
        expect.objectContaining({ playPause: "Ctrl+Shift+P" }),
      );
    });
  });

  it("lets users pick any of the 4 full-bleed widget styles in Settings and persists + broadcasts it", async () => {
    renderSettingsShell("/settings");

    const widgetTabs = screen.getAllByRole("tab", { name: "Widgets & Hotkeys" });
    fireEvent.click(widgetTabs[0]!);

    const styleGroup = screen.getByRole("radiogroup", { name: "Widget style" });
    const posterRadio = within(styleGroup).getByRole("radio", {
      name: /Full-bleed Poster/i,
    });
    const cinemaRadio = within(styleGroup).getByRole("radio", {
      name: /Wide Cinema/i,
    });
    const lyricsRadio = within(styleGroup).getByRole("radio", {
      name: /Lyrics Poster/i,
    });
    const pillRadio = within(styleGroup).getByRole("radio", {
      name: /Compact Pill/i,
    });

    expect(posterRadio).toHaveAttribute("aria-checked", "true");
    expect(cinemaRadio).toHaveAttribute("aria-checked", "false");
    expect(lyricsRadio).toBeInTheDocument();
    expect(pillRadio).toBeInTheDocument();

    fireEvent.click(cinemaRadio);

    await waitFor(() => {
      expect(cinemaRadio).toHaveAttribute("aria-checked", "true");
      expect(posterRadio).toHaveAttribute("aria-checked", "false");
    });
    expect(window.localStorage.getItem("mussy:widget-style:v1")).toBe("cinema");
    expect(mockEmitWidgetStyleChanged).toHaveBeenCalledWith("cinema");
  });

  it("updates frame style, opacity slider, glass blur slider, motion style, and resets to defaults", async () => {
    renderSettingsShell();

    expect(document.documentElement).toHaveAttribute("data-surface-style", "glass");
    expect(document.documentElement).toHaveAttribute("data-motion-style", "smooth");
    expect(document.documentElement.style.getPropertyValue("--surface-opacity")).toBe("0.56");
    expect(document.documentElement.style.getPropertyValue("--surface-blur")).toBe("16px");

    fireEvent.click(screen.getByRole("button", { name: /Rich Frosted/i }));
    const opacitySlider = screen.getByRole("slider", { name: "Frame opacity" });
    const blurSlider = screen.getByRole("slider", { name: "Glass blur radius" });

    fireEvent.change(opacitySlider, { target: { value: "38" } });
    fireEvent.change(blurSlider, { target: { value: "26" } });

    const motionGroup = screen.getByRole("group", { name: "Interface motion style" });
    fireEvent.click(within(motionGroup).getByRole("button", { name: "Expressive" }));

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-surface-style", "frosted");
      expect(document.documentElement).toHaveAttribute("data-motion-style", "expressive");
      expect(document.documentElement.style.getPropertyValue("--surface-opacity")).toBe("0.38");
      expect(document.documentElement.style.getPropertyValue("--surface-blur")).toBe("26px");
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-surface-style", "glass");
      expect(document.documentElement).toHaveAttribute("data-motion-style", "smooth");
      expect(document.documentElement.style.getPropertyValue("--surface-opacity")).toBe("0.56");
      expect(document.documentElement.style.getPropertyValue("--surface-blur")).toBe("16px");
    });
  });

  it("shows Sync & Backup (Desktop <-> Android) in Account & System and opens Mussy Connect modal with 6-digit PIN & QR URL extraction", async () => {
    useLanConnectStore.setState({ modalOpen: false, pairedPeer: null });
    function LanModalHarness() {
      const open = useLanConnectStore((s) => s.modalOpen);
      const status = useLanConnectStore((s) => s.serverStatus);
      const setStatus = useLanConnectStore((s) => s.setServerStatus);
      const close = useLanConnectStore((s) => s.closeModal);
      return (
        <LanSyncModal
          open={open}
          status={status}
          onStatusChange={setStatus}
          onClose={close}
        />
      );
    }

    renderSettingsShell("/settings?tab=system");
    render(<LanModalHarness />);

    expect(screen.getByText(/Sync & Backup \(Desktop ↔ Android\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export JSON/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Import JSON/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Quick Connect/i }));
    const dialog = await screen.findByRole("dialog", {
      name: /Mussy Connect/i,
    });
    expect(dialog).toBeInTheDocument();

    // Expand manual IP/QR URL fallback and verify QR URL auto-extracts 6-digit PIN
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: /Or enter IP:Port \/ QR URL manually/i,
      }),
    );
    const addressInput = within(dialog).getByPlaceholderText("192.168.1.25:43210");
    const pinInput = within(dialog).getByLabelText(/6-Digit Pairing PIN/i) as HTMLInputElement;
    fireEvent.change(addressInput, {
      target: { value: "http://192.168.1.25:43210/?token=654321" },
    });
    expect(pinInput.value).toBe("654321");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
