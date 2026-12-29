import {
  EQ_BAND_FREQUENCIES,
  type AudioDspSettings,
  type ReverbPresetId,
} from "@/stores/audio-dsp-store";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dbToLinearGain(db: number): number {
  return Math.pow(10, clamp(db, -24, 24) / 20);
}

interface ReverbPresetSpec {
  durationSec: number;
  rt60Sec: number;
  preDelaySec: number;
  damping: number;
  earlyReflectCount: number;
}

const REVERB_PRESET_SPECS: Record<ReverbPresetId, ReverbPresetSpec> = {
  room: {
    durationSec: 0.65,
    rt60Sec: 0.55,
    preDelaySec: 0.008,
    damping: 0.38,
    earlyReflectCount: 6,
  },
  hall: {
    durationSec: 2.2,
    rt60Sec: 2.1,
    preDelaySec: 0.022,
    damping: 0.45,
    earlyReflectCount: 10,
  },
  plate: {
    durationSec: 1.5,
    rt60Sec: 1.4,
    preDelaySec: 0.004,
    damping: 0.22,
    earlyReflectCount: 12,
  },
  cathedral: {
    durationSec: 3.8,
    rt60Sec: 3.6,
    preDelaySec: 0.036,
    damping: 0.52,
    earlyReflectCount: 14,
  },
};

function createSeededRng(seedInput: number): () => number {
  let state = seedInput >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return (state / 0x100000000) * 2 - 1;
  };
}

export function generateImpulseResponseSamples(
  preset: ReverbPresetId,
  sampleRate = 48000,
): { left: Float32Array; right: Float32Array; durationSec: number } {
  const safeRate = Math.max(8000, Math.min(192000, Math.round(sampleRate)));
  const spec = REVERB_PRESET_SPECS[preset] ?? REVERB_PRESET_SPECS.hall;
  const length = Math.max(1, Math.round(spec.durationSec * safeRate));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const seed =
    preset === "room"
      ? 101
      : preset === "hall"
        ? 202
        : preset === "plate"
          ? 303
          : 404;
  const rngL = createSeededRng(seed);
  const rngR = createSeededRng(seed * 31 + 7);

  const preDelaySamples = Math.min(
    length - 1,
    Math.round(spec.preDelaySec * safeRate),
  );
  const tau = spec.rt60Sec / Math.LN10 / 3; // e^(-t / tau) -> -60 dB at rt60

  // Early reflections (taps) before diffuse tail
  for (let i = 0; i < spec.earlyReflectCount; i++) {
    const tapOffset = Math.round(
      ((i + 1) / (spec.earlyReflectCount + 1)) * 0.075 * safeRate,
    );
    const idxL = Math.min(length - 1, preDelaySamples + tapOffset);
    const idxR = Math.min(
      length - 1,
      preDelaySamples + tapOffset + Math.round(0.0023 * safeRate * ((i % 3) + 1)),
    );
    const tapAmp = 0.35 * Math.pow(0.84, i);
    left[idxL] = (left[idxL] ?? 0) + tapAmp * (i % 2 === 0 ? 1 : -1);
    right[idxR] = (right[idxR] ?? 0) + tapAmp * (i % 2 === 0 ? -1 : 1);
  }

  // Diffuse stereo tail with simple 1-pole progressive air damping
  let lpL = 0;
  let lpR = 0;
  const damp = clamp(spec.damping, 0.05, 0.85);
  for (let i = preDelaySamples; i < length; i++) {
    const t = (i - preDelaySamples) / safeRate;
    const env = Math.exp(-t / Math.max(0.08, tau));
    const fadeIn = Math.min(1, (i - preDelaySamples) / Math.max(1, 0.008 * safeRate));
    const rawL = rngL() * env * fadeIn;
    const rawR = rngR() * env * fadeIn;
    lpL = lpL * damp + rawL * (1 - damp);
    lpR = lpR * damp + rawR * (1 - damp);
    left[i] = (left[i] ?? 0) + lpL;
    right[i] = (right[i] ?? 0) + lpR;
  }

  // Energy-normalize so switching presets keeps consistent subjective loudness
  let energy = 0;
  for (let i = 0; i < length; i++) {
    const lVal = left[i] ?? 0;
    const rVal = right[i] ?? 0;
    energy += lVal * lVal + rVal * rVal;
  }
  const rms = Math.sqrt(energy / Math.max(1, length));
  const targetRms = 0.065;
  const scale = rms > 1e-6 ? targetRms / rms : 1;
  for (let i = 0; i < length; i++) {
    left[i] = clamp((left[i] ?? 0) * scale, -1, 1);
    right[i] = clamp((right[i] ?? 0) * scale, -1, 1);
  }

  return { left, right, durationSec: spec.durationSec };
}

/**
 * Generates self-contained Web Audio AudioWorklet processor source implementing
 * Brown & Duda (1998) spherical head-shadowing IIR filters + subtle interaural time delay (ITD)
 * + equal-power azimuth panning with continuous monotonic phase and click-free 50ms fade.
 */
export function buildEightDWorkletCode(): string {
  return `
class MussyEightDProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "enabled", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "direction", defaultValue: 1, minValue: -1, maxValue: 1, automationRate: "k-rate" },
      { name: "periodSec", defaultValue: 10, minValue: 3, maxValue: 30, automationRate: "k-rate" }
    ];
  }

  constructor() {
    super();
    this.phase = 0;
    this.fade = 0;
    this.prevInL = 0;
    this.prevInR = 0;
    this.prevOutL = 0;
    this.prevOutR = 0;
    this.delayLen = 128;
    this.ringL = new Float32Array(this.delayLen);
    this.ringR = new Float32Array(this.delayLen);
    this.writeIdx = 0;
  }

  readInterpolated(ring, delaySamples) {
    const len = this.delayLen;
    const readPos = (this.writeIdx - delaySamples + len * 2) % len;
    const i0 = Math.floor(readPos) % len;
    const i1 = (i0 + 1) % len;
    const frac = readPos - Math.floor(readPos);
    return ring[i0] + (ring[i1] - ring[i0]) * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output[1] || output[0];
    if (!input || input.length === 0) {
      outL.fill(0);
      if (output[1]) outR.fill(0);
      return true;
    }

    const inL = input[0];
    const inR = input[1] || input[0];
    const frames = outL.length;

    const targetEnabled = (parameters.enabled[0] || 0) >= 0.5 ? 1 : 0;
    const dir = (parameters.direction[0] || 1) >= 0 ? 1 : -1;
    const periodSec = Math.max(3, Math.min(30, parameters.periodSec[0] || 10));

    // Fast early bypass when completely faded out
    if (targetEnabled === 0 && this.fade <= 0.0001) {
      this.fade = 0;
      for (let i = 0; i < frames; i++) {
        outL[i] = inL[i];
        if (output[1]) outR[i] = inR[i];
      }
      return true;
    }

    const fs = sampleRate || 48000;
    const fadeStep = 1 / Math.max(1, 0.05 * fs);
    const phaseStep = dir * ((2 * Math.PI) / (periodSec * fs));

    // Brown & Duda (1998) constants
    const omega0 = 7840.0;
    const alphaMin = 0.14;
    const thetaMin = 2.6179938779914944; // 150 deg in rad
    const c = 2.0 * fs;
    const denom = c + omega0;
    const a1 = (omega0 - c) / denom;
    const maxItdSamples = Math.min(48, 0.00058 * fs);

    for (let i = 0; i < frames; i++) {
      const dryL = inL[i];
      const dryR = inR[i];

      if (targetEnabled === 1 && this.fade < 1) {
        this.fade = Math.min(1, this.fade + fadeStep);
      } else if (targetEnabled === 0 && this.fade > 0) {
        this.fade = Math.max(0, this.fade - fadeStep);
      }

      this.phase += phaseStep;
      if (this.phase >= Math.PI * 2) this.phase -= Math.PI * 2;
      if (this.phase < 0) this.phase += Math.PI * 2;

      // Crossfeed slightly so hard-panned stereo instruments stay present during 360 rotation
      const mono = 0.5 * (dryL + dryR);
      const srcL = dryL * 0.72 + mono * 0.28;
      const srcR = dryR * 0.72 + mono * 0.28;

      this.ringL[this.writeIdx] = srcL;
      this.ringR[this.writeIdx] = srcR;

      // phase = 0 -> front, PI/2 -> right, PI -> back, 3PI/2 -> left
      const panSin = Math.sin(this.phase); // +1 right, -1 left
      const thetaL = Math.acos(Math.max(-1, Math.min(1, -panSin)));
      const thetaR = Math.acos(Math.max(-1, Math.min(1, panSin)));

      // ITD in samples (far ear arrives slightly later)
      const itdBase = Math.max(0, panSin) * maxItdSamples;
      const itdRBase = Math.max(0, -panSin) * maxItdSamples;
      const delayedL = this.readInterpolated(this.ringL, 1 + itdBase);
      const delayedR = this.readInterpolated(this.ringR, 1 + itdRBase);

      // Brown & Duda alpha normalized to [alphaMin..1.0] so forward ear is never boosted harshly
      const rawAlphaL = (1 + 0.5 * alphaMin) + (1 - 0.5 * alphaMin) * Math.cos((thetaL / thetaMin) * Math.PI);
      const rawAlphaR = (1 + 0.5 * alphaMin) + (1 - 0.5 * alphaMin) * Math.cos((thetaR / thetaMin) * Math.PI);
      const alphaL = Math.max(0.14, Math.min(1.02, rawAlphaL * 0.52));
      const alphaR = Math.max(0.14, Math.min(1.02, rawAlphaR * 0.52));

      const b0L = (alphaL * c + omega0) / denom;
      const b1L = (omega0 - alphaL * c) / denom;
      const filtL = b0L * delayedL + b1L * this.prevInL - a1 * this.prevOutL;
      this.prevInL = delayedL;
      this.prevOutL = filtL;

      const b0R = (alphaR * c + omega0) / denom;
      const b1R = (omega0 - alphaR * c) / denom;
      const filtR = b0R * delayedR + b1R * this.prevInR - a1 * this.prevOutR;
      this.prevInR = delayedR;
      this.prevOutR = filtR;

      // Smooth constant-power azimuth attenuation + subtle front/back distance depth
      const frontBack = Math.cos(this.phase); // +1 front, -1 back
      const depthGain = 0.88 + 0.12 * frontBack;
      const normPan = (panSin + 1) * 0.5; // 0 left, 1 right
      const ildL = Math.cos(normPan * Math.PI * 0.5) * 1.18 + 0.16;
      const ildR = Math.sin(normPan * Math.PI * 0.5) * 1.18 + 0.16;

      const wetL = Math.max(-1.2, Math.min(1.2, filtL * ildL * depthGain));
      const wetR = Math.max(-1.2, Math.min(1.2, filtR * ildR * depthGain));

      const mix = this.fade;
      outL[i] = dryL * (1 - mix) + wetL * mix;
      if (output[1]) {
        outR[i] = dryR * (1 - mix) + wetR * mix;
      }

      this.writeIdx = (this.writeIdx + 1) % this.delayLen;
    }

    return true;
  }
}

registerProcessor("mussy-8d-processor", MussyEightDProcessor);
`;
}

export class AudioDspGraph {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private connectedElements = new WeakSet<HTMLAudioElement>();

  // Core tone & stereo chain
  private preampGain: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private gainLL: GainNode | null = null;
  private gainLR: GainNode | null = null;
  private gainRL: GainNode | null = null;
  private gainRR: GainNode | null = null;
  private balanceNode: StereoPannerNode | null = null;

  // 8D Audio stage (AudioWorklet + Web Audio fallback)
  private eightDWorkletNode: AudioWorkletNode | null = null;
  private eightDWorkletReady = false;
  private eightDWorkletLoading = false;
  private eightDWorkletUrl: string | null = null;
  private eightDFallbackPan: StereoPannerNode | null = null;
  private eightDFallbackFilter: BiquadFilterNode | null = null;
  private eightDFallbackTimer: ReturnType<typeof setInterval> | null = null;
  private eightDFallbackPhase = 0;

  // Delay / Echo parallel bus
  private delayPreGain: GainNode | null = null;
  private delayDryGain: GainNode | null = null;
  private delayWetSend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayFeedbackGain: GainNode | null = null;
  private delaySumGain: GainNode | null = null;

  // Convolution Reverb parallel bus
  private reverbDryGain: GainNode | null = null;
  private reverbWetSend: GainNode | null = null;
  private convolverNode: ConvolverNode | null = null;
  private reverbOutGain: GainNode | null = null;
  private reverbBufferCache = new Map<string, AudioBuffer>();
  private activeReverbPreset: ReverbPresetId | null = null;

  // Dynamics & output
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGain: GainNode | null = null;
  private masterOutput: GainNode | null = null;

  private lastSettings: AudioDspSettings | null = null;
  private graphReady = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
    } catch {
      return null;
    }

    return this.ctx;
  }

  private ensureGraph(): boolean {
    if (this.graphReady) return true;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const preampGain = ctx.createGain();
    preampGain.gain.value = 1;

    // 10-band EQ: 31Hz lowshelf, 62..8kHz peaking (Q = 1.41), 16kHz highshelf
    const filters = EQ_BAND_FREQUENCIES.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      if (idx === 0) {
        filter.type = "lowshelf";
      } else if (idx === EQ_BAND_FREQUENCIES.length - 1) {
        filter.type = "highshelf";
      } else {
        filter.type = "peaking";
        filter.Q.value = 1.41;
      }
      filter.frequency.value = freq;
      filter.gain.value = 0;
      return filter;
    });

    const firstFilter = filters[0];
    const lastFilter = filters[filters.length - 1];
    if (!firstFilter || !lastFilter) return false;

    preampGain.connect(firstFilter);
    for (let i = 0; i < filters.length - 1; i++) {
      const cur = filters[i];
      const next = filters[i + 1];
      if (cur && next) {
        cur.connect(next);
      }
    }

    // M/S Stereo Width matrix
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const gainLL = ctx.createGain();
    const gainLR = ctx.createGain();
    const gainRL = ctx.createGain();
    const gainRR = ctx.createGain();

    gainLL.gain.value = 1;
    gainLR.gain.value = 0;
    gainRL.gain.value = 0;
    gainRR.gain.value = 1;

    lastFilter.connect(splitter);
    splitter.connect(gainLL, 0);
    splitter.connect(gainLR, 1);
    splitter.connect(gainRL, 0);
    splitter.connect(gainRR, 1);
    gainLL.connect(merger, 0, 0);
    gainLR.connect(merger, 0, 0);
    gainRL.connect(merger, 0, 1);
    gainRR.connect(merger, 0, 1);

    const balanceNode =
      typeof ctx.createStereoPanner === "function"
        ? ctx.createStereoPanner()
        : null;
    if (balanceNode) {
      balanceNode.pan.value = 0;
    }

    // Fallback nodes for 8D if AudioWorklet is unsupported/loading
    const eightDFallbackFilter = ctx.createBiquadFilter();
    eightDFallbackFilter.type = "highshelf";
    eightDFallbackFilter.frequency.value = 1400;
    eightDFallbackFilter.gain.value = 0;

    const eightDFallbackPan =
      typeof ctx.createStereoPanner === "function"
        ? ctx.createStereoPanner()
        : null;
    if (eightDFallbackPan) {
      eightDFallbackPan.pan.value = 0;
    }

    // Delay / Echo stage
    const delayPreGain = ctx.createGain();
    const delayDryGain = ctx.createGain();
    const delayWetSend = ctx.createGain();
    const delayNode = ctx.createDelay(2.0);
    const delayFilter = ctx.createBiquadFilter();
    const delayFeedbackGain = ctx.createGain();
    const delaySumGain = ctx.createGain();

    delayDryGain.gain.value = 1;
    delayWetSend.gain.value = 0;
    delayNode.delayTime.value = 0.28;
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 3200;
    delayFeedbackGain.gain.value = 0;
    delaySumGain.gain.value = 1;

    // Reverb stage
    const reverbDryGain = ctx.createGain();
    const reverbWetSend = ctx.createGain();
    const convolverNode = ctx.createConvolver();
    const reverbOutGain = ctx.createGain();

    reverbDryGain.gain.value = 1;
    reverbWetSend.gain.value = 0;
    reverbOutGain.gain.value = 1;

    // Dynamics & Limiter
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -1;
    compressor.knee.value = 4;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    const makeupGain = ctx.createGain();
    makeupGain.gain.value = 1;

    const masterOutput = ctx.createGain();
    masterOutput.gain.value = 1;

    // Wire post-M/S chain:
    // merger -> [balance] -> eightDFallbackFilter -> [eightDFallbackPan] -> delayPreGain
    let postSpatial: AudioNode = merger;
    if (balanceNode) {
      postSpatial.connect(balanceNode);
      postSpatial = balanceNode;
    }
    postSpatial.connect(eightDFallbackFilter);
    postSpatial = eightDFallbackFilter;
    if (eightDFallbackPan) {
      postSpatial.connect(eightDFallbackPan);
      postSpatial = eightDFallbackPan;
    }
    postSpatial.connect(delayPreGain);

    // Wire Delay parallel bus
    delayPreGain.connect(delayDryGain);
    delayDryGain.connect(delaySumGain);

    delayPreGain.connect(delayWetSend);
    delayWetSend.connect(delayNode);
    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedbackGain);
    delayFeedbackGain.connect(delayNode);
    delayFilter.connect(delaySumGain);

    // Wire Reverb parallel bus
    delaySumGain.connect(reverbDryGain);
    reverbDryGain.connect(reverbOutGain);

    delaySumGain.connect(reverbWetSend);
    reverbWetSend.connect(convolverNode);
    convolverNode.connect(reverbOutGain);

    // Wire Master Compressor -> Destination
    reverbOutGain.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(masterOutput);
    masterOutput.connect(ctx.destination);

    this.preampGain = preampGain;
    this.eqFilters = filters;
    this.splitter = splitter;
    this.merger = merger;
    this.gainLL = gainLL;
    this.gainLR = gainLR;
    this.gainRL = gainRL;
    this.gainRR = gainRR;
    this.balanceNode = balanceNode;
    this.eightDFallbackFilter = eightDFallbackFilter;
    this.eightDFallbackPan = eightDFallbackPan;

    this.delayPreGain = delayPreGain;
    this.delayDryGain = delayDryGain;
    this.delayWetSend = delayWetSend;
    this.delayNode = delayNode;
    this.delayFilter = delayFilter;
    this.delayFeedbackGain = delayFeedbackGain;
    this.delaySumGain = delaySumGain;

    this.reverbDryGain = reverbDryGain;
    this.reverbWetSend = reverbWetSend;
    this.convolverNode = convolverNode;
    this.reverbOutGain = reverbOutGain;

    this.compressor = compressor;
    this.makeupGain = makeupGain;
    this.masterOutput = masterOutput;
    this.graphReady = true;

    return true;
  }

  private ensureEightDWorklet(): void {
    const ctx = this.ctx;
    if (
      !ctx ||
      !this.delayPreGain ||
      !this.eightDFallbackFilter ||
      this.eightDWorkletReady ||
      this.eightDWorkletLoading
    ) {
      return;
    }
    if (
      typeof AudioWorkletNode === "undefined" ||
      typeof ctx.audioWorklet?.addModule !== "function" ||
      typeof Blob === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return;
    }

    this.eightDWorkletLoading = true;
    try {
      const blob = new Blob([buildEightDWorkletCode()], {
        type: "application/javascript",
      });
      const url = URL.createObjectURL(blob);
      this.eightDWorkletUrl = url;

      void ctx.audioWorklet
        .addModule(url)
        .then(() => {
          if (!this.ctx || !this.delayPreGain || !this.eightDFallbackFilter) {
            return;
          }
          const workletNode = new AudioWorkletNode(
            this.ctx,
            "mussy-8d-processor",
            {
              numberOfInputs: 1,
              numberOfOutputs: 1,
              outputChannelCount: [2],
            },
          );

          // Splice worklet cleanly after balance/fallback pan before delayPreGain
          const sourceNode: AudioNode =
            this.eightDFallbackPan ?? this.eightDFallbackFilter;
          try {
            sourceNode.disconnect(this.delayPreGain);
          } catch {
            // ignore disconnect race
          }
          sourceNode.connect(workletNode);
          workletNode.connect(this.delayPreGain);

          this.eightDWorkletNode = workletNode;
          this.eightDWorkletReady = true;
          this.stopEightDFallbackTimer();

          // Reset fallback nodes to unity immediately so worklet owns 8D cleanly
          const now = this.ctx.currentTime;
          this.eightDFallbackFilter.gain.setValueAtTime(0, now);
          if (this.eightDFallbackPan) {
            this.eightDFallbackPan.pan.setValueAtTime(0, now);
          }

          if (this.lastSettings) {
            this.applyEightDParams(this.lastSettings);
          }
        })
        .catch(() => {
          this.eightDWorkletReady = false;
        })
        .finally(() => {
          this.eightDWorkletLoading = false;
        });
    } catch {
      this.eightDWorkletLoading = false;
    }
  }

  private getOrCreateReverbBuffer(preset: ReverbPresetId): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const key = `${ctx.sampleRate}:${preset}`;
    const cached = this.reverbBufferCache.get(key);
    if (cached) return cached;

    const ir = generateImpulseResponseSamples(preset, ctx.sampleRate);
    const buffer = ctx.createBuffer(2, ir.left.length, ctx.sampleRate);
    buffer.copyToChannel(new Float32Array(ir.left), 0);
    buffer.copyToChannel(new Float32Array(ir.right), 1);
    this.reverbBufferCache.set(key, buffer);
    return buffer;
  }

  private stopEightDFallbackTimer(): void {
    if (this.eightDFallbackTimer !== null) {
      clearInterval(this.eightDFallbackTimer);
      this.eightDFallbackTimer = null;
    }
  }

  private updateEightDFallback(settings: AudioDspSettings): void {
    const ctx = this.ctx;
    if (!ctx || !this.eightDFallbackFilter) return;
    const now = ctx.currentTime;

    if (!settings.eightDEnabled || this.eightDWorkletReady) {
      this.stopEightDFallbackTimer();
      this.eightDFallbackFilter.gain.setTargetAtTime(0, now, 0.04);
      if (this.eightDFallbackPan) {
        this.eightDFallbackPan.pan.setTargetAtTime(0, now, 0.04);
      }
      return;
    }

    if (this.eightDFallbackTimer !== null) return;
    const stepMs = 50;
    this.eightDFallbackTimer = setInterval(() => {
      const currentCtx = this.ctx;
      const latest = this.lastSettings;
      if (!currentCtx || !latest || !latest.eightDEnabled || this.eightDWorkletReady) {
        this.stopEightDFallbackTimer();
        return;
      }
      const period = clamp(latest.eightDPeriodSec, 3, 30);
      const dir = latest.eightDDirection === "right_to_left" ? -1 : 1;
      this.eightDFallbackPhase =
        (this.eightDFallbackPhase + dir * ((2 * Math.PI * (stepMs / 1000)) / period)) %
        (Math.PI * 2);

      const panVal = Math.sin(this.eightDFallbackPhase) * 0.92;
      const t = currentCtx.currentTime;
      if (this.eightDFallbackPan) {
        this.eightDFallbackPan.pan.setTargetAtTime(panVal, t, 0.045);
      }
      if (this.eightDFallbackFilter) {
        // Darken slightly when rotating behind the listener
        const backDepth = Math.max(0, -Math.cos(this.eightDFallbackPhase));
        this.eightDFallbackFilter.gain.setTargetAtTime(-4.5 * backDepth, t, 0.06);
      }
    }, stepMs);
  }

  private applyEightDParams(settings: AudioDspSettings): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (settings.eightDEnabled) {
      this.ensureEightDWorklet();
    }

    if (this.eightDWorkletReady && this.eightDWorkletNode) {
      const now = ctx.currentTime;
      const params = this.eightDWorkletNode.parameters as unknown as {
        get(name: string): AudioParam | undefined;
      };
      params.get("enabled")?.setValueAtTime(settings.eightDEnabled ? 1 : 0, now);
      params
        .get("direction")
        ?.setValueAtTime(settings.eightDDirection === "right_to_left" ? -1 : 1, now);
      params
        .get("periodSec")
        ?.setValueAtTime(clamp(settings.eightDPeriodSec, 3, 30), now);
    }

    this.updateEightDFallback(settings);
  }

  warmUp(): void {
    if (process.env.NODE_ENV === "test") return;
    if (this.ensureGraph()) {
      this.resume();
      if (this.lastSettings) {
        this.applySettings(this.lastSettings);
      }
    }
  }

  attachElement(element: HTMLAudioElement): boolean {
    if (this.connectedElements.has(element)) {
      return true;
    }

    if (!this.ensureGraph() || !this.ctx || !this.preampGain) {
      return false;
    }

    try {
      let source = this.sources.get(element);
      if (!source) {
        source = this.ctx.createMediaElementSource(element);
        this.sources.set(element, source);
      }
      source.connect(this.preampGain);
      this.connectedElements.add(element);
      return true;
    } catch {
      return false;
    }
  }

  resume(): void {
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  applySettings(settings: AudioDspSettings): void {
    this.lastSettings = settings;
    if (!this.graphReady || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Preamp & 10-band EQ
    if (this.preampGain) {
      const targetPreamp = settings.eqEnabled
        ? dbToLinearGain(clamp(settings.preampDb ?? 0, -12, 12))
        : 1;
      this.preampGain.gain.setTargetAtTime(targetPreamp, now, 0.015);
    }

    this.eqFilters.forEach((filter, idx) => {
      const gain = settings.eqEnabled
        ? clamp(settings.bands[idx] ?? 0, -12, 12)
        : 0;
      filter.gain.setTargetAtTime(gain, now, 0.015);
    });

    // 2. Spatial M/S matrix (width = 1.0 when disabled -> neutral L/R)
    const width = settings.spatialEnabled
      ? clamp(settings.spatialWidth, 0.5, 2.0)
      : 1.0;
    const midGain = 0.5;
    const sideGain = 0.5 * width;
    if (this.gainLL && this.gainLR && this.gainRL && this.gainRR) {
      this.gainLL.gain.setTargetAtTime(midGain + sideGain, now, 0.02);
      this.gainLR.gain.setTargetAtTime(midGain - sideGain, now, 0.02);
      this.gainRL.gain.setTargetAtTime(midGain - sideGain, now, 0.02);
      this.gainRR.gain.setTargetAtTime(midGain + sideGain, now, 0.02);
    }

    // 3. Stereo balance
    if (this.balanceNode) {
      this.balanceNode.pan.setTargetAtTime(clamp(settings.balance, -1, 1), now, 0.02);
    }

    // 4. 8D Audio
    this.applyEightDParams(settings);

    // 5. Delay / Echo
    if (
      this.delayDryGain &&
      this.delayWetSend &&
      this.delayNode &&
      this.delayFeedbackGain
    ) {
      if (settings.delayEnabled) {
        const mix = clamp(settings.delayMix, 0, 1);
        const delaySec = clamp(settings.delayTimeMs, 20, 1200) / 1000;
        const feedback = clamp(settings.delayFeedback, 0, 0.85);
        this.delayDryGain.gain.setTargetAtTime(1 - mix * 0.35, now, 0.02);
        this.delayWetSend.gain.setTargetAtTime(mix * 0.85, now, 0.02);
        this.delayNode.delayTime.setTargetAtTime(delaySec, now, 0.03);
        this.delayFeedbackGain.gain.setTargetAtTime(feedback, now, 0.02);
      } else {
        this.delayDryGain.gain.setTargetAtTime(1, now, 0.02);
        this.delayWetSend.gain.setTargetAtTime(0, now, 0.02);
        this.delayFeedbackGain.gain.setTargetAtTime(0, now, 0.02);
      }
    }

    // 6. Convolution Reverb
    if (this.reverbDryGain && this.reverbWetSend && this.convolverNode) {
      if (settings.reverbEnabled) {
        if (this.activeReverbPreset !== settings.reverbPreset) {
          const irBuf = this.getOrCreateReverbBuffer(settings.reverbPreset);
          if (irBuf) {
            this.convolverNode.buffer = irBuf;
            this.activeReverbPreset = settings.reverbPreset;
          }
        }
        const mix = clamp(settings.reverbMix, 0, 1);
        this.reverbDryGain.gain.setTargetAtTime(1 - mix * 0.45, now, 0.025);
        this.reverbWetSend.gain.setTargetAtTime(mix * 1.15, now, 0.025);
      } else {
        this.reverbDryGain.gain.setTargetAtTime(1, now, 0.02);
        this.reverbWetSend.gain.setTargetAtTime(0, now, 0.02);
      }
    }

    // 7. Loudness normalization / Dynamics compressor
    if (this.compressor && this.makeupGain) {
      if (settings.loudnessEnabled) {
        this.compressor.threshold.setTargetAtTime(-16, now, 0.03);
        this.compressor.knee.setTargetAtTime(12, now, 0.03);
        this.compressor.ratio.setTargetAtTime(4, now, 0.03);
        this.compressor.attack.setTargetAtTime(0.005, now, 0.03);
        this.compressor.release.setTargetAtTime(0.25, now, 0.03);
        this.makeupGain.gain.setTargetAtTime(1.18, now, 0.03);
      } else {
        this.compressor.threshold.setTargetAtTime(-1, now, 0.03);
        this.compressor.knee.setTargetAtTime(4, now, 0.03);
        this.compressor.ratio.setTargetAtTime(12, now, 0.03);
        this.compressor.attack.setTargetAtTime(0.003, now, 0.03);
        this.compressor.release.setTargetAtTime(0.15, now, 0.03);
        this.makeupGain.gain.setTargetAtTime(1, now, 0.03);
      }
    }
  }

  dispose(): void {
    this.destroy();
  }

  destroy(): void {
    this.stopEightDFallbackTimer();
    if (this.eightDWorkletUrl) {
      try {
        URL.revokeObjectURL(this.eightDWorkletUrl);
      } catch {
        // ignore
      }
      this.eightDWorkletUrl = null;
    }
    this.eightDWorkletNode = null;
    this.eightDWorkletReady = false;
    this.eightDWorkletLoading = false;
    this.eightDFallbackPan = null;
    this.eightDFallbackFilter = null;
    this.eightDFallbackPhase = 0;

    this.preampGain = null;
    this.eqFilters = [];
    this.splitter = null;
    this.merger = null;
    this.gainLL = null;
    this.gainLR = null;
    this.gainRL = null;
    this.gainRR = null;
    this.balanceNode = null;
    this.delayPreGain = null;
    this.delayDryGain = null;
    this.delayWetSend = null;
    this.delayNode = null;
    this.delayFilter = null;
    this.delayFeedbackGain = null;
    this.delaySumGain = null;
    this.reverbDryGain = null;
    this.reverbWetSend = null;
    this.convolverNode = null;
    this.reverbOutGain = null;
    this.activeReverbPreset = null;
    this.reverbBufferCache.clear();
    this.compressor = null;
    this.makeupGain = null;
    this.masterOutput = null;

    this.sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
    this.connectedElements = new WeakSet<HTMLAudioElement>();

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.graphReady = false;
  }
}
