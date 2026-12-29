import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundStudioControl } from "@/components/player/SoundStudioControl";
import { SettingsAudioSection } from "@/components/settings/SettingsAudioSection";
import {
  EQ_BAND_LABELS,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { useLanguageStore } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import type { PlayerTrack } from "@/types/player";

const SAMPLE_TRACK: PlayerTrack = {
  id: "ytm-sample-1",
  slug: "ytm-sample-1",
  title: "Sample Track",
  artistId: null,
  artistName: "Sample Artist",
  albumId: null,
  albumTitle: null,
  durationSec: 200,
  coverUrl: null,
  audioSourceType: "youtube_embed",
  sourceProvider: "youtube_embed",
  licenseType: "youtube_official",
  isDownloadable: false,
  externalVideoId: "dQw4w9WgXcQ",
};

describe("SoundStudioControl & SettingsAudioSection UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useLanguageStore.setState({ language: "vi" });
    useAudioDspStore.setState({
      hydrated: false,
      dspActiveForCurrentTrack: true,
      activeStreamInfo: null,
    });
    useAudioDspStore.getState().resetAll();
    usePlayerStore.setState({
      currentTrack: null,
      queue: [],
      queueIndex: 0,
      crossfadeSeconds: 5,
      status: "idle",
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("opens Sound Studio and updates 8D, Reverb, Delay, Spatial, Balance, Loudness, and Soft Fade", () => {
    render(<SoundStudioControl tone="dock" />);

    const trigger = screen.getByRole("button", { name: "Cài đặt âm thanh" });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Studio Âm thanh" });
    expect(dialog).toBeInTheDocument();

    // Enable 8D Audio and verify period slider renders and updates store
    const eightDToggle = screen.getByText("8D Audio");
    fireEvent.click(eightDToggle);
    expect(useAudioDspStore.getState().eightDEnabled).toBe(true);

    const periodSlider = screen.getByRole("slider", { name: "Chu kỳ xoay 8D" });
    fireEvent.change(periodSlider, { target: { value: "16" } });
    expect(useAudioDspStore.getState().eightDPeriodSec).toBe(16);

    // Enable Reverb & pick Cathedral
    fireEvent.click(screen.getByText("Độ vang (Convolution Reverb)"));
    expect(useAudioDspStore.getState().reverbEnabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Nhà thờ" }));
    expect(useAudioDspStore.getState().reverbPreset).toBe("cathedral");

    // Enable Delay / Echo and update time, feedback, and mix
    fireEvent.click(screen.getByText("Độ trễ (Delay / Echo)"));
    expect(useAudioDspStore.getState().delayEnabled).toBe(true);
    fireEvent.change(screen.getByRole("slider", { name: "Thời gian trễ" }), {
      target: { value: "420" },
    });
    fireEvent.change(screen.getByRole("slider", { name: "Độ lặp Echo" }), {
      target: { value: "0.5" },
    });
    fireEvent.change(screen.getByRole("slider", { name: "Mức độ Echo" }), {
      target: { value: "0.4" },
    });
    expect(useAudioDspStore.getState().delayTimeMs).toBe(420);
    expect(useAudioDspStore.getState().delayFeedback).toBeCloseTo(0.5, 2);
    expect(useAudioDspStore.getState().delayMix).toBeCloseTo(0.4, 2);

    // Enable Spatial Width, adjust L/R Balance, toggle Loudness & Soft Play/Pause Fade
    fireEvent.click(screen.getByText("Mở rộng sân khấu (Spatial Width)"));
    expect(useAudioDspStore.getState().spatialEnabled).toBe(true);
    fireEvent.change(screen.getByRole("slider", { name: "Độ rộng sân khấu" }), {
      target: { value: "1.6" },
    });
    expect(useAudioDspStore.getState().spatialWidth).toBeCloseTo(1.6, 2);

    fireEvent.change(screen.getByRole("slider", { name: "Cân bằng Trái Phải" }), {
      target: { value: "-0.35" },
    });
    expect(useAudioDspStore.getState().balance).toBeCloseTo(-0.35, 2);

    fireEvent.click(screen.getByText("Cân bằng âm lượng & Chống vỡ tiếng"));
    expect(useAudioDspStore.getState().loudnessEnabled).toBe(true);

    fireEvent.click(screen.getByText("Chuyển êm khi Phát / Tạm dừng"));
    expect(useAudioDspStore.getState().softFadeEnabled).toBe(false);
  });

  it("updates 10-Band EQ, Preamp disabled state, header Reset (FX+EQ), Quality, and SponsorBlock", () => {
    useAudioDspStore.setState({
      hydrated: true,
      eightDEnabled: true,
      reverbEnabled: true,
      delayEnabled: true,
      spatialEnabled: true,
      balance: -0.4,
      loudnessEnabled: true,
      softFadeEnabled: false,
    });

    render(<SoundStudioControl tone="dock" />);
    fireEvent.click(screen.getByRole("button", { name: "Cài đặt âm thanh" }));

    // Switch to 10-Band EQ tab and verify 10 frequency bands, preamp & preset buttons
    fireEvent.click(screen.getByRole("tab", { name: "10-Band EQ" }));
    for (const label of EQ_BAND_LABELS) {
      expect(
        screen.getByRole("slider", { name: `${label} Hz` }),
      ).toBeInTheDocument();
    }
    const preampSlider = screen.getByRole("slider", { name: "EQ Preamp" });
    expect(preampSlider).not.toBeDisabled();
    fireEvent.change(preampSlider, { target: { value: "3.5" } });
    expect(useAudioDspStore.getState().preampDb).toBe(3.5);

    fireEvent.click(screen.getByRole("button", { name: "Tăng Bass" }));
    expect(useAudioDspStore.getState().presetId).toBe("bass_boost");

    const band0Slider = screen.getByRole("slider", { name: "31 Hz" });
    fireEvent.change(band0Slider, { target: { value: "8" } });
    expect(useAudioDspStore.getState().bands[0]).toBe(8);
    expect(useAudioDspStore.getState().presetId).toBe("custom");

    // Disabling EQ disables both Preamp and band faders
    fireEvent.click(screen.getByText("Bộ chỉnh âm 10 dải tần"));
    expect(useAudioDspStore.getState().eqEnabled).toBe(false);
    expect(screen.getByRole("slider", { name: "EQ Preamp" })).toBeDisabled();
    expect(screen.getByRole("slider", { name: "31 Hz" })).toBeDisabled();

    // Header Reset resets both FX (including balance/softFade) AND EQ
    fireEvent.click(
      screen.getByRole("button", { name: "Đặt lại toàn bộ hiệu ứng & EQ" }),
    );
    const afterReset = useAudioDspStore.getState();
    expect(afterReset.eightDEnabled).toBe(false);
    expect(afterReset.reverbEnabled).toBe(false);
    expect(afterReset.delayEnabled).toBe(false);
    expect(afterReset.spatialEnabled).toBe(false);
    expect(afterReset.balance).toBe(0);
    expect(afterReset.loudnessEnabled).toBe(false);
    expect(afterReset.softFadeEnabled).toBe(true);
    expect(afterReset.presetId).toBe("flat");
    expect(afterReset.preampDb).toBe(0);
    expect(afterReset.bands.every((b) => b === 0)).toBe(true);

    // Switch to Stream & Skip tab and verify quality + SponsorBlock
    fireEvent.click(screen.getByRole("tab", { name: "Stream & Skip" }));
    fireEvent.click(screen.getByText("High · 256 kbps AAC"));
    expect(useAudioDspStore.getState().audioQuality).toBe("high_aac");

    fireEvent.click(screen.getByRole("button", { name: "Mở đầu" }));
    expect(
      useAudioDspStore.getState().sponsorBlockCategories.includes("intro"),
    ).toBe(false);
  });

  it("uses scrollable tabpanels with bottom padding, taller height cap, and ignores internal scroll events", () => {
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });

    render(<SoundStudioControl tone="dock" />);
    const trigger = screen.getByRole("button", { name: "Cài đặt âm thanh" });
    const rectSpy = vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      top: 820,
      bottom: 852,
      left: 1100,
      right: 1132,
      width: 32,
      height: 32,
      x: 1100,
      y: 820,
      toJSON: () => ({}),
    });

    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Studio Âm thanh" });
    // Height cap raised from 476px to 580px when space allows so bottom item isn't clipped
    expect(dialog.style.height).toBe("580px");

    const activePanel = dialog.querySelector('[role="tabpanel"]');
    expect(activePanel).not.toBeNull();
    expect(activePanel).not.toHaveClass("no-scrollbar");
    expect(activePanel).toHaveClass("pb-2.5", "overflow-y-auto");

    // Scrolling inside the popover itself must NOT trigger repositioning
    const callsAfterOpen = rectSpy.mock.calls.length;
    fireEvent.scroll(activePanel!);
    expect(rectSpy.mock.calls.length).toBe(callsAfterOpen);
  });

  it("shows DSP-bypassed notice when IFrame fallback or preference disables DSP and lets user re-enable Direct Audio", () => {
    usePlayerStore.setState({ currentTrack: SAMPLE_TRACK, status: "playing" });
    useAudioDspStore.setState({ hydrated: true, dspActiveForCurrentTrack: false });
    useAudioDspStore.getState().setDirectAudioEnabled(false);
    useAudioDspStore.getState().setPreferVideoPlayback(true);

    render(<SoundStudioControl tone="dock" />);
    fireEvent.click(screen.getByRole("button", { name: "Cài đặt âm thanh" }));

    const banner = screen.getByTestId("dsp-bypassed-banner");
    expect(banner).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bật DSP" }));
    expect(useAudioDspStore.getState().directAudioEnabled).toBe(true);
    expect(useAudioDspStore.getState().preferVideoPlayback).toBe(false);
  });

  it("SettingsAudioSection hydrates DSP store, surfaces custom crossfade duration, and warns when DSP is bypassed", () => {
    useLanguageStore.setState({ language: "en" });
    usePlayerStore.setState({ crossfadeSeconds: 4 });
    window.localStorage.setItem(
      "mussy:audio-dsp",
      JSON.stringify({ preferVideoPlayback: true, directAudioEnabled: true }),
    );
    useAudioDspStore.setState({
      hydrated: false,
      preferVideoPlayback: false,
    });

    render(<SettingsAudioSection />);

    expect(useAudioDspStore.getState().hydrated).toBe(true);
    expect(useAudioDspStore.getState().preferVideoPlayback).toBe(true);
    expect(screen.getByText("4s")).toBeInTheDocument();
    expect(
      screen.getByText(/DSP effects are currently bypassed/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Re-enable DSP" }));
    expect(useAudioDspStore.getState().directAudioEnabled).toBe(true);
    expect(useAudioDspStore.getState().preferVideoPlayback).toBe(false);
  });
});
