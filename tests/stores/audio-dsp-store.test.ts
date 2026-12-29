import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SPONSORBLOCK_CATEGORIES,
  EQ_PRESETS,
  useAudioDspStore,
} from "@/stores/audio-dsp-store";

describe("useAudioDspStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAudioDspStore.setState({
      hydrated: false,
      dspActiveForCurrentTrack: false,
      nativeAudioActive: false,
      activeStreamInfo: null,
      activeSponsorSegments: [],
      lastSkippedSegmentLabel: null,
      youtubeFallbackTrackIds: {},
    });
    useAudioDspStore.getState().resetAll();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("updates and clamps all FX, Spatial, Balance, Loudness, SoftFade, 8D, Reverb, and Delay controls", () => {
    const store = useAudioDspStore.getState();

    store.setSpatialEnabled(true);
    store.setSpatialWidth(9.5);
    expect(useAudioDspStore.getState().spatialEnabled).toBe(true);
    expect(useAudioDspStore.getState().spatialWidth).toBe(2.0);
    store.setSpatialWidth(0.1);
    expect(useAudioDspStore.getState().spatialWidth).toBe(0.5);

    store.setBalance(-4);
    expect(useAudioDspStore.getState().balance).toBe(-1);
    store.setBalance(2.5);
    expect(useAudioDspStore.getState().balance).toBe(1);
    store.setBalance(0.35);
    expect(useAudioDspStore.getState().balance).toBe(0.35);

    store.setLoudnessEnabled(true);
    store.setSoftFadeEnabled(false);
    expect(useAudioDspStore.getState().loudnessEnabled).toBe(true);
    expect(useAudioDspStore.getState().softFadeEnabled).toBe(false);

    store.setEightDEnabled(true);
    store.setEightDDirection("right_to_left");
    store.setEightDPeriodSec(1);
    expect(useAudioDspStore.getState().eightDPeriodSec).toBe(3);
    store.setEightDPeriodSec(99);
    expect(useAudioDspStore.getState().eightDPeriodSec).toBe(30);
    expect(useAudioDspStore.getState().eightDDirection).toBe("right_to_left");

    store.setReverbPreset("cathedral");
    expect(useAudioDspStore.getState().reverbEnabled).toBe(true);
    expect(useAudioDspStore.getState().reverbPreset).toBe("cathedral");
    store.setReverbMix(1.8);
    expect(useAudioDspStore.getState().reverbMix).toBe(1);
    store.setReverbMix(-0.4);
    expect(useAudioDspStore.getState().reverbMix).toBe(0);

    store.setDelayEnabled(true);
    store.setDelayTimeMs(5);
    expect(useAudioDspStore.getState().delayTimeMs).toBe(20);
    store.setDelayTimeMs(5000);
    expect(useAudioDspStore.getState().delayTimeMs).toBe(1200);
    store.setDelayFeedback(0.99);
    expect(useAudioDspStore.getState().delayFeedback).toBe(0.85);
    store.setDelayMix(1.5);
    expect(useAudioDspStore.getState().delayMix).toBe(1);
  });

  it("handles EQ presets, preamp/band clamping, and resetEq vs resetEffects independently", () => {
    const store = useAudioDspStore.getState();

    store.setPreset("bass_boost");
    expect(useAudioDspStore.getState().presetId).toBe("bass_boost");
    expect(useAudioDspStore.getState().bands).toEqual(EQ_PRESETS.bass_boost);

    store.setPreampDb(25);
    expect(useAudioDspStore.getState().preampDb).toBe(12);
    store.setPreampDb(-25);
    expect(useAudioDspStore.getState().preampDb).toBe(-12);

    store.setBandGain(0, 18);
    expect(useAudioDspStore.getState().bands[0]).toBe(12);
    expect(useAudioDspStore.getState().presetId).toBe("custom");
    expect(useAudioDspStore.getState().eqEnabled).toBe(true);

    // Enable FX too
    store.setEightDEnabled(true);
    store.setReverbEnabled(true);
    store.setDelayEnabled(true);
    store.setSpatialEnabled(true);
    store.setBalance(-0.6);
    store.setLoudnessEnabled(true);
    store.setSoftFadeEnabled(false);

    // resetEq resets only EQ state, keeping FX intact
    store.setEqEnabled(false);
    useAudioDspStore.getState().resetEq();
    let s = useAudioDspStore.getState();
    expect(s.eqEnabled).toBe(true);
    expect(s.preampDb).toBe(0);
    expect(s.presetId).toBe("flat");
    expect(s.bands).toEqual(EQ_PRESETS.flat);
    expect(s.autoeqProfileName).toBeNull();
    expect(s.eightDEnabled).toBe(true);
    expect(s.balance).toBe(-0.6);
    expect(s.softFadeEnabled).toBe(false);

    // Re-apply EQ and call resetEffects -> resets all FX including balance & softFadeEnabled, keeps EQ
    store.setPreset("rock");
    store.setPreampDb(3.5);
    useAudioDspStore.getState().resetEffects();
    s = useAudioDspStore.getState();
    expect(s.eightDEnabled).toBe(false);
    expect(s.reverbEnabled).toBe(false);
    expect(s.delayEnabled).toBe(false);
    expect(s.spatialEnabled).toBe(false);
    expect(s.spatialWidth).toBe(1.25);
    expect(s.balance).toBe(0);
    expect(s.loudnessEnabled).toBe(false);
    expect(s.softFadeEnabled).toBe(true);
    expect(s.presetId).toBe("rock");
    expect(s.preampDb).toBe(3.5);
  });

  it("manages stream routing, SponsorBlock categories, runtime nativeAudioActive, and persistence", () => {
    const store = useAudioDspStore.getState();

    store.setAudioQuality("high_aac");
    store.setDirectAudioEnabled(false);
    store.setPreferVideoPlayback(true);
    store.setSponsorBlockEnabled(false);
    store.toggleSponsorBlockCategory("sponsor");
    store.toggleSponsorBlockCategory("filler");

    store.setNativeAudioActive(true);
    store.setDspActiveForCurrentTrack(true);
    store.markYoutubeFallback("t-1");
    store.markYoutubeFallback("t-2");

    let s = useAudioDspStore.getState();
    expect(s.audioQuality).toBe("high_aac");
    expect(s.directAudioEnabled).toBe(false);
    expect(s.preferVideoPlayback).toBe(true);
    expect(s.sponsorBlockEnabled).toBe(false);
    expect(s.sponsorBlockCategories).not.toContain("sponsor");
    expect(s.sponsorBlockCategories).toContain("filler");
    expect(s.nativeAudioActive).toBe(true);
    expect(s.youtubeFallbackTrackIds).toEqual({ "t-1": true, "t-2": true });

    store.clearYoutubeFallback("t-1");
    expect(useAudioDspStore.getState().youtubeFallbackTrackIds).toEqual({
      "t-2": true,
    });
    store.clearYoutubeFallback();
    expect(useAudioDspStore.getState().youtubeFallbackTrackIds).toEqual({});

    // Verify runtime flags are NOT persisted into localStorage
    const raw = window.localStorage.getItem("mussy:audio-dsp");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(parsed.nativeAudioActive).toBeUndefined();
    expect(parsed.dspActiveForCurrentTrack).toBeUndefined();
    expect(parsed.audioQuality).toBe("high_aac");

    // Re-hydrate from persisted storage
    useAudioDspStore.setState({
      hydrated: false,
      audioQuality: "low",
      directAudioEnabled: true,
      preferVideoPlayback: false,
      sponsorBlockCategories: [...DEFAULT_SPONSORBLOCK_CATEGORIES],
    });
    useAudioDspStore.getState().hydrate();
    s = useAudioDspStore.getState();
    expect(s.audioQuality).toBe("high_aac");
    expect(s.directAudioEnabled).toBe(false);
    expect(s.preferVideoPlayback).toBe(true);
    expect(s.sponsorBlockEnabled).toBe(false);
    expect(s.sponsorBlockCategories).toContain("filler");
  });
});
