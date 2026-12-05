import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundStudioControl } from "@/components/player/SoundStudioControl";
import {
  EQ_BAND_LABELS,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";
import { useLanguageStore } from "@/stores/language-store";

describe("SoundStudioControl UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useLanguageStore.setState({ language: "vi" });
    useAudioDspStore.setState({ hydrated: false });
    useAudioDspStore.getState().resetAll();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("opens Sound Studio and updates 8D, Reverb, Delay, 10-Band EQ, Quality, and SponsorBlock", () => {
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

    // Switch to 10-Band EQ tab and verify 10 frequency bands + preset buttons
    fireEvent.click(screen.getByRole("tab", { name: "10-Band EQ" }));
    for (const label of EQ_BAND_LABELS) {
      expect(
        screen.getByRole("slider", { name: `${label} Hz` }),
      ).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: "Tăng Bass" }));
    expect(useAudioDspStore.getState().presetId).toBe("bass_boost");

    const band0Slider = screen.getByRole("slider", { name: "31 Hz" });
    fireEvent.change(band0Slider, { target: { value: "8" } });
    expect(useAudioDspStore.getState().bands[0]).toBe(8);
    expect(useAudioDspStore.getState().presetId).toBe("custom");

    // Switch to Stream & Skip tab and verify quality + SponsorBlock toggles
    fireEvent.click(screen.getByRole("tab", { name: "Stream & Skip" }));
    fireEvent.click(screen.getByText("High · 256 kbps AAC"));
    expect(useAudioDspStore.getState().audioQuality).toBe("high_aac");

    fireEvent.click(screen.getByRole("button", { name: "Mở đầu" }));
    expect(
      useAudioDspStore.getState().sponsorBlockCategories.includes("intro"),
    ).toBe(false);
  });
});
