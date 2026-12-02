import {
  EQ_BAND_FREQUENCIES,
  type AudioDspSettings,
} from "@/stores/audio-dsp-store";

type WebAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

/**
 * Web Audio Hi-Fi DSP chain:
 * Source -> 5-Band EQ -> Mid/Side Stereo Widener -> Stereo Balance -> Loudness Limiter -> Destination
 *
 * Gracefully degrades to a no-op when Web Audio API is unavailable (SSR / jsdom tests).
 */
export class AudioDspGraph {
  private ctx: AudioContext | null = null;
  private inputBus: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private midGain: GainNode | null = null;
  private sideGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGain: GainNode | null = null;
  private connectedElements = new WeakSet<HTMLAudioElement>();
  private lastSettings: AudioDspSettings | null = null;

  private ensureGraph(): boolean {
    if (this.ctx) return true;
    if (typeof window === "undefined") return false;
    const AudioCtx =
      window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const inputBus = ctx.createGain();
      inputBus.gain.value = 1;

      // 5-band parametric/shelving EQ
      const filters = EQ_BAND_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = freq;
        if (idx === 0) {
          filter.type = "lowshelf";
        } else if (idx === EQ_BAND_FREQUENCIES.length - 1) {
          filter.type = "highshelf";
        } else {
          filter.type = "peaking";
          filter.Q.value = 1.1;
        }
        filter.gain.value = 0;
        return filter;
      });

      let prevNode: AudioNode = inputBus;
      for (const filter of filters) {
        prevNode.connect(filter);
        prevNode = filter;
      }

      // Mid / Side Stereo Widener matrix:
      // M = (L + R) * 0.5, S = (L - R) * 0.5
      // L_out = M * midGain + S * sideGain
      // R_out = M * midGain - S * sideGain
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);

      const midSum = ctx.createGain();
      midSum.gain.value = 0.5;
      const sideL = ctx.createGain();
      sideL.gain.value = 0.5;
      const sideR = ctx.createGain();
      sideR.gain.value = -0.5;
      const sideSum = ctx.createGain();
      sideSum.gain.value = 1;

      const midGain = ctx.createGain();
      midGain.gain.value = 1;
      const sideGain = ctx.createGain();
      sideGain.gain.value = 1;
      const sideInvert = ctx.createGain();
      sideInvert.gain.value = -1;

      prevNode.connect(splitter);
      // Mid channel
      splitter.connect(midSum, 0);
      splitter.connect(midSum, 1);
      midSum.connect(midGain);
      // Side channel
      splitter.connect(sideL, 0);
      splitter.connect(sideR, 1);
      sideL.connect(sideSum);
      sideR.connect(sideSum);
      sideSum.connect(sideGain);
      sideGain.connect(sideInvert);

      // Recombine L & R
      midGain.connect(merger, 0, 0);
      sideGain.connect(merger, 0, 0);
      midGain.connect(merger, 0, 1);
      sideInvert.connect(merger, 0, 1);

      // Stereo balance
      const panner =
        typeof ctx.createStereoPanner === "function"
          ? ctx.createStereoPanner()
          : null;

      // Loudness normalization & anti-clipping limiter
      const compressor = ctx.createDynamicsCompressor();
      const makeupGain = ctx.createGain();
      makeupGain.gain.value = 1;

      if (panner) {
        merger.connect(panner);
        panner.connect(compressor);
      } else {
        merger.connect(compressor);
      }
      compressor.connect(makeupGain);
      makeupGain.connect(ctx.destination);

      this.ctx = ctx;
      this.inputBus = inputBus;
      this.filters = filters;
      this.midGain = midGain;
      this.sideGain = sideGain;
      this.panner = panner;
      this.compressor = compressor;
      this.makeupGain = makeupGain;

      if (this.lastSettings) {
        this.applySettings(this.lastSettings);
      }
      return true;
    } catch {
      return false;
    }
  }

  public attachElement(audio: HTMLAudioElement): boolean {
    if (this.connectedElements.has(audio)) return true;
    if (!this.ensureGraph() || !this.ctx || !this.inputBus) return false;

    try {
      const source = this.ctx.createMediaElementSource(audio);
      source.connect(this.inputBus);
      this.connectedElements.add(audio);
      return true;
    } catch {
      return false;
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  public applySettings(settings: AudioDspSettings): void {
    this.lastSettings = settings;
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const ramp = 0.04;

    this.filters.forEach((filter, idx) => {
      const targetGain = settings.bands[idx] ?? 0;
      filter.gain.setTargetAtTime(targetGain, now, ramp);
    });

    if (this.midGain && this.sideGain) {
      // spatialWidth: 0 => standard stereo (1.0 / 1.0), 1 => wide stereo (0.88 / 1.55)
      const w = Math.min(1, Math.max(0, settings.spatialWidth));
      const targetMid = 1 - w * 0.12;
      const targetSide = 1 + w * 0.55;
      this.midGain.gain.setTargetAtTime(targetMid, now, ramp);
      this.sideGain.gain.setTargetAtTime(targetSide, now, ramp);
    }

    if (this.panner) {
      const pan = Math.min(1, Math.max(-1, settings.stereoBalance));
      this.panner.pan.setTargetAtTime(pan, now, ramp);
    }

    if (this.compressor && this.makeupGain) {
      if (settings.loudnessEnabled) {
        // Gentle glue compression + ceiling protection against EQ clipping
        this.compressor.threshold.setTargetAtTime(-16, now, ramp);
        this.compressor.knee.setTargetAtTime(18, now, ramp);
        this.compressor.ratio.setTargetAtTime(3.2, now, ramp);
        this.compressor.attack.setTargetAtTime(0.008, now, ramp);
        this.compressor.release.setTargetAtTime(0.18, now, ramp);
        this.makeupGain.gain.setTargetAtTime(1.06, now, ramp);
      } else {
        // Transparent safety limiter only (prevents hard digital clipping)
        this.compressor.threshold.setTargetAtTime(-1.5, now, ramp);
        this.compressor.knee.setTargetAtTime(4, now, ramp);
        this.compressor.ratio.setTargetAtTime(12, now, ramp);
        this.compressor.attack.setTargetAtTime(0.003, now, ramp);
        this.compressor.release.setTargetAtTime(0.12, now, ramp);
        this.makeupGain.gain.setTargetAtTime(1, now, ramp);
      }
    }
  }

  public destroy(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.inputBus = null;
    this.filters = [];
    this.midGain = null;
    this.sideGain = null;
    this.panner = null;
    this.compressor = null;
    this.makeupGain = null;
  }
}
