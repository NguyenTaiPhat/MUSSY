use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

pub const EQ_FREQUENCIES_10: [f64; 10] = [
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeDspSettings {
    #[serde(default = "default_true")]
    pub eq_enabled: bool,
    #[serde(default)]
    pub preamp_db: f32,
    #[serde(default)]
    pub bands: [f32; 10],
    #[serde(default)]
    pub spatial_enabled: bool,
    #[serde(default = "default_spatial_width")]
    pub spatial_width: f32,
    #[serde(default)]
    pub balance: f32,
    #[serde(default)]
    pub loudness_enabled: bool,
    #[serde(default = "default_true")]
    pub soft_fade_enabled: bool,
    #[serde(default)]
    pub eight_d_enabled: bool,
    #[serde(default = "default_eight_d_dir")]
    pub eight_d_direction: String,
    #[serde(default = "default_eight_d_period")]
    pub eight_d_period_sec: f32,
    #[serde(default)]
    pub reverb_enabled: bool,
    #[serde(default = "default_reverb_preset")]
    pub reverb_preset: String,
    #[serde(default = "default_reverb_mix")]
    pub reverb_mix: f32,
    #[serde(default)]
    pub delay_enabled: bool,
    #[serde(default = "default_delay_time_ms")]
    pub delay_time_ms: f32,
    #[serde(default = "default_delay_feedback")]
    pub delay_feedback: f32,
    #[serde(default = "default_delay_mix")]
    pub delay_mix: f32,
}

fn default_true() -> bool {
    true
}
fn default_spatial_width() -> f32 {
    1.25
}
fn default_eight_d_dir() -> String {
    "left_to_right".to_string()
}
fn default_eight_d_period() -> f32 {
    10.0
}
fn default_reverb_preset() -> String {
    "hall".to_string()
}
fn default_reverb_mix() -> f32 {
    0.28
}
fn default_delay_time_ms() -> f32 {
    280.0
}
fn default_delay_feedback() -> f32 {
    0.30
}
fn default_delay_mix() -> f32 {
    0.22
}

impl Default for NativeDspSettings {
    fn default() -> Self {
        Self {
            eq_enabled: true,
            preamp_db: 0.0,
            bands: [0.0; 10],
            spatial_enabled: false,
            spatial_width: 1.25,
            balance: 0.0,
            loudness_enabled: false,
            soft_fade_enabled: true,
            eight_d_enabled: false,
            eight_d_direction: "left_to_right".to_string(),
            eight_d_period_sec: 10.0,
            reverb_enabled: false,
            reverb_preset: "hall".to_string(),
            reverb_mix: 0.28,
            delay_enabled: false,
            delay_time_ms: 280.0,
            delay_feedback: 0.30,
            delay_mix: 0.22,
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct BiquadCoeffs {
    b0: f64,
    b1: f64,
    b2: f64,
    a1: f64,
    a2: f64,
}

impl BiquadCoeffs {
    fn identity() -> Self {
        Self {
            b0: 1.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
        }
    }

    /// Low-shelf EQ filter matching Web Audio BiquadFilterNode (`lowshelf`, S = 1.0).
    fn lowshelf(freq_hz: f64, gain_db: f64, sample_rate: f64) -> Self {
        if gain_db.abs() < 0.01 || freq_hz <= 0.0 || freq_hz >= sample_rate * 0.49 {
            return Self::identity();
        }
        let a = 10f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let two_sqrt_a_alpha = sin_w0 * (2.0 * a).sqrt();

        let b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        Self {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        }
    }

    /// High-shelf EQ filter matching Web Audio BiquadFilterNode (`highshelf`, S = 1.0).
    fn highshelf(freq_hz: f64, gain_db: f64, sample_rate: f64) -> Self {
        if gain_db.abs() < 0.01 || freq_hz <= 0.0 || freq_hz >= sample_rate * 0.49 {
            return Self::identity();
        }
        let a = 10f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let two_sqrt_a_alpha = sin_w0 * (2.0 * a).sqrt();

        let b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        Self {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        }
    }

    /// Peaking EQ filter matching Web Audio BiquadFilterNode (RBJ Audio EQ Cookbook).
    fn peaking(freq_hz: f64, q: f64, gain_db: f64, sample_rate: f64) -> Self {
        if gain_db.abs() < 0.01 || freq_hz <= 0.0 || freq_hz >= sample_rate * 0.49 {
            return Self::identity();
        }
        let a = 10f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let alpha = sin_w0 / (2.0 * q.max(0.1));

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;
        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        Self {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct BiquadState {
    z1: f64,
    z2: f64,
}

impl BiquadState {
    #[inline]
    fn process(&mut self, x: f64, c: &BiquadCoeffs) -> f64 {
        let y = c.b0 * x + self.z1;
        self.z1 = c.b1 * x - c.a1 * y + self.z2;
        self.z2 = c.b2 * x - c.a2 * y;
        if !y.is_finite() {
            self.z1 = 0.0;
            self.z2 = 0.0;
            0.0
        } else {
            y
        }
    }
}

struct CombFilter {
    buf: Vec<f32>,
    idx: usize,
    lp_store: f32,
}

impl CombFilter {
    fn new(len: usize) -> Self {
        Self {
            buf: vec![0.0; len.max(1)],
            idx: 0,
            lp_store: 0.0,
        }
    }

    #[inline]
    fn process(&mut self, input: f32, feedback: f32, damp: f32) -> f32 {
        let out = self.buf[self.idx];
        self.lp_store = out * (1.0 - damp) + self.lp_store * damp;
        let next = input + self.lp_store * feedback;
        self.buf[self.idx] = if next.is_finite() && next.abs() > 1e-12 {
            next
        } else {
            0.0
        };
        self.idx += 1;
        if self.idx >= self.buf.len() {
            self.idx = 0;
        }
        out
    }

    fn reset(&mut self) {
        self.buf.fill(0.0);
        self.idx = 0;
        self.lp_store = 0.0;
    }
}

struct AllpassFilter {
    buf: Vec<f32>,
    idx: usize,
}

impl AllpassFilter {
    fn new(len: usize) -> Self {
        Self {
            buf: vec![0.0; len.max(1)],
            idx: 0,
        }
    }

    #[inline]
    fn process(&mut self, input: f32) -> f32 {
        // True unity-magnitude Schroeder allpass: H(z) = (-g + z^-N) / (1 - g z^-N), g = 0.5
        let w_delayed = self.buf[self.idx];
        let w_now = input + 0.5 * w_delayed;
        let out = -0.5 * w_now + w_delayed;
        self.buf[self.idx] = if w_now.is_finite() && w_now.abs() > 1e-12 {
            w_now
        } else {
            0.0
        };
        self.idx += 1;
        if self.idx >= self.buf.len() {
            self.idx = 0;
        }
        if out.is_finite() {
            out
        } else {
            0.0
        }
    }

    fn reset(&mut self) {
        self.buf.fill(0.0);
        self.idx = 0;
    }
}

/// Pure-Rust real-time stereo DSP engine matching Mussy's Sound Studio chain:
/// Preamp -> 10-band Peaking EQ -> Mid-Side Width & Balance -> 8D Binaural (Brown & Duda)
/// -> Stereo Delay -> Schroeder/Freeverb Reverb -> Loudness Soft Compressor/Limiter.
pub struct NativeDspProcessor {
    sample_rate: f64,
    settings: NativeDspSettings,
    preamp_gain: f32,
    eq_coeffs: [BiquadCoeffs; 10],
    eq_state_l: [BiquadState; 10],
    eq_state_r: [BiquadState; 10],

    // 8D Brown & Duda state
    eight_d_phase: f64,
    eight_d_fade: f64,
    eight_d_prev_in_l: f64,
    eight_d_prev_in_r: f64,
    eight_d_prev_out_l: f64,
    eight_d_prev_out_r: f64,
    eight_d_ring_l: [f32; 128],
    eight_d_ring_r: [f32; 128],
    eight_d_write: usize,

    // Stereo Delay ring buffer (up to 1.25s)
    delay_buf_l: Vec<f32>,
    delay_buf_r: Vec<f32>,
    delay_write: usize,
    delay_lp_l: f32,
    delay_lp_r: f32,
    delay_lp_alpha: f32,

    // Schroeder/Freeverb Reverb (4 stereo comb + 2 stereo allpass)
    comb_l: [CombFilter; 4],
    comb_r: [CombFilter; 4],
    allpass_l: [AllpassFilter; 2],
    allpass_r: [AllpassFilter; 2],
    reverb_feedback: f32,
    reverb_damp: f32,
    reverb_in_gain: f32,

    // Soft Loudness/Compressor envelope (sample-rate normalized)
    comp_env: f32,
    comp_attack_coeff: f32,
    comp_release_coeff: f32,
}

#[inline]
fn soft_clip(x: f32) -> f32 {
    if !x.is_finite() {
        return 0.0;
    }
    const THRESHOLD: f32 = 0.90;
    const CEILING: f32 = 0.999;
    const HEADROOM: f32 = CEILING - THRESHOLD;
    let abs_x = x.abs();
    if abs_x <= THRESHOLD {
        x
    } else {
        let shaped = THRESHOLD + HEADROOM * ((abs_x - THRESHOLD) / HEADROOM).tanh();
        x.signum() * shaped.min(CEILING)
    }
}

impl NativeDspProcessor {
    pub fn new(sample_rate: u32) -> Self {
        let sr = (sample_rate.max(8000)) as f64;
        let scale = sr / 44100.0;
        let comb_base = [1116usize, 1188, 1277, 1356];
        let ap_base = [556usize, 441];
        let spread = (23.0 * scale).round().max(1.0) as usize;
        let delay_lp_alpha = (1.0 - (-2.0 * PI * 3200.0 / sr).exp()).clamp(0.05, 0.95) as f32;
        let comp_attack_coeff = (1.0 - (-1.0 / (0.005 * sr)).exp()).clamp(1e-4, 1.0) as f32;
        let comp_release_coeff = (1.0 - (-1.0 / (0.250 * sr)).exp()).clamp(1e-5, 1.0) as f32;

        let delay_cap = ((sr * 1.3).ceil() as usize).max(4096);
        let mut proc = Self {
            sample_rate: sr,
            settings: NativeDspSettings::default(),
            preamp_gain: 1.0,
            eq_coeffs: [BiquadCoeffs::identity(); 10],
            eq_state_l: [BiquadState::default(); 10],
            eq_state_r: [BiquadState::default(); 10],
            eight_d_phase: 0.0,
            eight_d_fade: 0.0,
            eight_d_prev_in_l: 0.0,
            eight_d_prev_in_r: 0.0,
            eight_d_prev_out_l: 0.0,
            eight_d_prev_out_r: 0.0,
            eight_d_ring_l: [0.0; 128],
            eight_d_ring_r: [0.0; 128],
            eight_d_write: 0,
            delay_buf_l: vec![0.0; delay_cap],
            delay_buf_r: vec![0.0; delay_cap],
            delay_write: 0,
            delay_lp_l: 0.0,
            delay_lp_r: 0.0,
            delay_lp_alpha,
            comb_l: [
                CombFilter::new((comb_base[0] as f64 * scale) as usize),
                CombFilter::new((comb_base[1] as f64 * scale) as usize),
                CombFilter::new((comb_base[2] as f64 * scale) as usize),
                CombFilter::new((comb_base[3] as f64 * scale) as usize),
            ],
            comb_r: [
                CombFilter::new((comb_base[0] as f64 * scale) as usize + spread),
                CombFilter::new((comb_base[1] as f64 * scale) as usize + spread),
                CombFilter::new((comb_base[2] as f64 * scale) as usize + spread),
                CombFilter::new((comb_base[3] as f64 * scale) as usize + spread),
            ],
            allpass_l: [
                AllpassFilter::new((ap_base[0] as f64 * scale) as usize),
                AllpassFilter::new((ap_base[1] as f64 * scale) as usize),
            ],
            allpass_r: [
                AllpassFilter::new((ap_base[0] as f64 * scale) as usize + spread),
                AllpassFilter::new((ap_base[1] as f64 * scale) as usize + spread),
            ],
            reverb_feedback: 0.83,
            reverb_damp: 0.36,
            reverb_in_gain: 0.11,
            comp_env: 0.0,
            comp_attack_coeff,
            comp_release_coeff,
        };
        proc.recompute_params();
        proc
    }

    pub fn settings(&self) -> NativeDspSettings {
        self.settings.clone()
    }

    pub fn update_settings(&mut self, settings: NativeDspSettings) {
        let eq_turned_off = self.settings.eq_enabled && !settings.eq_enabled;
        let delay_turned_off = self.settings.delay_enabled && !settings.delay_enabled;
        let reverb_turned_off = self.settings.reverb_enabled && !settings.reverb_enabled;
        let reverb_preset_changed =
            self.settings.reverb_preset != settings.reverb_preset;

        self.settings = settings;
        self.recompute_params();

        if eq_turned_off {
            self.eq_state_l = [BiquadState::default(); 10];
            self.eq_state_r = [BiquadState::default(); 10];
        }
        if delay_turned_off {
            self.delay_buf_l.fill(0.0);
            self.delay_buf_r.fill(0.0);
            self.delay_lp_l = 0.0;
            self.delay_lp_r = 0.0;
        }
        if reverb_turned_off || reverb_preset_changed {
            for c in &mut self.comb_l {
                c.reset();
            }
            for c in &mut self.comb_r {
                c.reset();
            }
            for a in &mut self.allpass_l {
                a.reset();
            }
            for a in &mut self.allpass_r {
                a.reset();
            }
        }
    }

    pub fn reset_tails(&mut self) {
        self.eq_state_l = [BiquadState::default(); 10];
        self.eq_state_r = [BiquadState::default(); 10];
        self.eight_d_prev_in_l = 0.0;
        self.eight_d_prev_in_r = 0.0;
        self.eight_d_prev_out_l = 0.0;
        self.eight_d_prev_out_r = 0.0;
        self.eight_d_ring_l.fill(0.0);
        self.eight_d_ring_r.fill(0.0);
        self.delay_buf_l.fill(0.0);
        self.delay_buf_r.fill(0.0);
        self.delay_lp_l = 0.0;
        self.delay_lp_r = 0.0;
        for c in &mut self.comb_l {
            c.reset();
        }
        for c in &mut self.comb_r {
            c.reset();
        }
        for a in &mut self.allpass_l {
            a.reset();
        }
        for a in &mut self.allpass_r {
            a.reset();
        }
        self.comp_env = 0.0;
    }

    fn recompute_params(&mut self) {
        self.preamp_gain = if self.settings.eq_enabled {
            let clamped_preamp = self.settings.preamp_db.clamp(-12.0, 12.0);
            10f32.powf(clamped_preamp / 20.0)
        } else {
            1.0
        };

        for i in 0..10 {
            let gain = if self.settings.eq_enabled {
                (self.settings.bands[i] as f64).clamp(-12.0, 12.0)
            } else {
                0.0
            };
            self.eq_coeffs[i] = match i {
                0 => BiquadCoeffs::lowshelf(EQ_FREQUENCIES_10[0], gain, self.sample_rate),
                9 => BiquadCoeffs::highshelf(EQ_FREQUENCIES_10[9], gain, self.sample_rate),
                _ => BiquadCoeffs::peaking(EQ_FREQUENCIES_10[i], 1.41, gain, self.sample_rate),
            };
        }

        let (fb, damp, in_gain) = match self.settings.reverb_preset.as_str() {
            "room" => (0.68, 0.42, 0.16),
            "plate" => (0.80, 0.20, 0.13),
            "cathedral" => (0.89, 0.46, 0.085),
            _ => (0.83, 0.36, 0.11), // hall
        };
        self.reverb_feedback = fb;
        self.reverb_damp = damp;
        self.reverb_in_gain = in_gain;
    }

    #[inline]
    fn read_ring_interp(ring: &[f32; 128], write_idx: usize, delay_samples: f64) -> f64 {
        let len = 128usize;
        let read_pos = (write_idx as f64 - delay_samples + (len * 2) as f64) % (len as f64);
        let i0 = (read_pos.floor() as usize) % len;
        let i1 = (i0 + 1) % len;
        let frac = read_pos - read_pos.floor();
        ring[i0] as f64 + (ring[i1] as f64 - ring[i0] as f64) * frac
    }

    /// Processes a single stereo sample pair `(left, right)` in-place.
    #[inline]
    pub fn process_frame(&mut self, in_l: f32, in_r: f32) -> (f32, f32) {
        let mut l = (in_l * self.preamp_gain) as f64;
        let mut r = (in_r * self.preamp_gain) as f64;

        // 1. 10-band Peaking EQ
        if self.settings.eq_enabled {
            for i in 0..10 {
                let c = &self.eq_coeffs[i];
                if (c.b0 - 1.0).abs() > 1e-9 || c.b1.abs() > 1e-9 {
                    l = self.eq_state_l[i].process(l, c);
                    r = self.eq_state_r[i].process(r, c);
                }
            }
        }

        // 2. Spatial Stereo Width (Mid-Side)
        if self.settings.spatial_enabled {
            let width = (self.settings.spatial_width as f64).clamp(0.0, 2.0);
            let mid = 0.5 * (l + r);
            let side = 0.5 * (l - r) * width;
            l = mid + side;
            r = mid - side;
        }

        // 3. Stereo Balance (-1..+1)
        let bal = (self.settings.balance as f64).clamp(-1.0, 1.0);
        if bal.abs() > 1e-4 {
            let gain_l = if bal > 0.0 { 1.0 - bal } else { 1.0 };
            let gain_r = if bal < 0.0 { 1.0 + bal } else { 1.0 };
            l *= gain_l;
            r *= gain_r;
        }

        // 4. 8D Audio (Brown & Duda spherical head shadowing + ITD + equal-power pan)
        let target_8d = if self.settings.eight_d_enabled { 1.0 } else { 0.0 };
        if target_8d > 0.5 || self.eight_d_fade > 0.0001 {
            let fs = self.sample_rate;
            let fade_step = 1.0 / (0.05 * fs).max(1.0);
            if self.eight_d_fade < target_8d {
                self.eight_d_fade = (self.eight_d_fade + fade_step).min(1.0);
            } else if self.eight_d_fade > target_8d {
                self.eight_d_fade = (self.eight_d_fade - fade_step).max(0.0);
            }

            let dir = if self.settings.eight_d_direction == "right_to_left" {
                -1.0
            } else {
                1.0
            };
            let period_sec = (self.settings.eight_d_period_sec as f64).clamp(3.0, 30.0);
            let phase_step = dir * (2.0 * PI / (period_sec * fs));
            self.eight_d_phase = (self.eight_d_phase + phase_step).rem_euclid(2.0 * PI);

            // Subtle stereo crossfeed keeps hard-panned instruments audible during 360° orbit
            let mono = 0.5 * (l + r);
            let src_l = l * 0.72 + mono * 0.28;
            let src_r = r * 0.72 + mono * 0.28;

            self.eight_d_ring_l[self.eight_d_write] = src_l as f32;
            self.eight_d_ring_r[self.eight_d_write] = src_r as f32;

            let pan_sin = self.eight_d_phase.sin(); // +1 right, -1 left
            let omega0 = 7840.0;
            let alpha_min = 0.14;
            let theta_min = 2.6179938779914944; // 150 deg in rad
            let c = 2.0 * fs;
            let denom = c + omega0;
            let a1 = (omega0 - c) / denom;
            let max_itd = (0.00058 * fs).min(48.0);

            let itd_l = pan_sin.max(0.0) * max_itd;
            let itd_r = (-pan_sin).max(0.0) * max_itd;
            let del_l = Self::read_ring_interp(&self.eight_d_ring_l, self.eight_d_write, 1.0 + itd_l);
            let del_r = Self::read_ring_interp(&self.eight_d_ring_r, self.eight_d_write, 1.0 + itd_r);
            self.eight_d_write = (self.eight_d_write + 1) & 127;

            let theta_l = (-pan_sin).clamp(-1.0, 1.0).acos();
            let theta_r = pan_sin.clamp(-1.0, 1.0).acos();
            let raw_alpha_l = (1.0 + 0.5 * alpha_min)
                + (1.0 - 0.5 * alpha_min) * ((theta_l / theta_min) * PI).cos();
            let raw_alpha_r = (1.0 + 0.5 * alpha_min)
                + (1.0 - 0.5 * alpha_min) * ((theta_r / theta_min) * PI).cos();
            let alpha_l = (raw_alpha_l * 0.52).clamp(0.14, 1.02);
            let alpha_r = (raw_alpha_r * 0.52).clamp(0.14, 1.02);

            let b0_l = (alpha_l * c + omega0) / denom;
            let b1_l = (omega0 - alpha_l * c) / denom;
            let b0_r = (alpha_r * c + omega0) / denom;
            let b1_r = (omega0 - alpha_r * c) / denom;

            let mut filt_l = b0_l * del_l + b1_l * self.eight_d_prev_in_l - a1 * self.eight_d_prev_out_l;
            let mut filt_r = b0_r * del_r + b1_r * self.eight_d_prev_in_r - a1 * self.eight_d_prev_out_r;
            if !filt_l.is_finite() {
                filt_l = 0.0;
            }
            if !filt_r.is_finite() {
                filt_r = 0.0;
            }
            self.eight_d_prev_in_l = del_l;
            self.eight_d_prev_in_r = del_r;
            self.eight_d_prev_out_l = filt_l;
            self.eight_d_prev_out_r = filt_r;

            let front_back = self.eight_d_phase.cos();
            let depth_gain = 0.88 + 0.12 * front_back;
            let norm_pan = (pan_sin + 1.0) * 0.5;
            let ild_l = (norm_pan * PI * 0.5).cos() * 1.06 + 0.14;
            let ild_r = (norm_pan * PI * 0.5).sin() * 1.06 + 0.14;

            let wet_l = (filt_l * ild_l * depth_gain).clamp(-1.15, 1.15);
            let wet_r = (filt_r * ild_r * depth_gain).clamp(-1.15, 1.15);
            let mix = self.eight_d_fade;
            l = l * (1.0 - mix) + wet_l * mix;
            r = r * (1.0 - mix) + wet_r * mix;

            if target_8d < 0.5 && self.eight_d_fade <= 0.0001 {
                self.eight_d_fade = 0.0;
                self.eight_d_prev_in_l = 0.0;
                self.eight_d_prev_in_r = 0.0;
                self.eight_d_prev_out_l = 0.0;
                self.eight_d_prev_out_r = 0.0;
                self.eight_d_ring_l.fill(0.0);
                self.eight_d_ring_r.fill(0.0);
            }
        }

        let mut fl = l as f32;
        let mut fr = r as f32;

        // 5. Stereo Feedback Delay
        if self.settings.delay_enabled && self.settings.delay_mix > 0.001 {
            let cap = self.delay_buf_l.len();
            let delay_sec = (self.settings.delay_time_ms / 1000.0).clamp(0.02, 1.2);
            let delay_samples = ((delay_sec as f64 * self.sample_rate) as usize).clamp(1, cap - 1);
            let read_idx = (self.delay_write + cap - delay_samples) % cap;
            let tap_l = self.delay_buf_l[read_idx];
            let tap_r = self.delay_buf_r[read_idx];

            // Warm sample-rate-normalized ~3.2 kHz 1-pole lowpass damping in feedback loop
            let alpha = self.delay_lp_alpha;
            self.delay_lp_l += (tap_l - self.delay_lp_l) * alpha;
            self.delay_lp_r += (tap_r - self.delay_lp_r) * alpha;

            let fb = self.settings.delay_feedback.clamp(0.0, 0.85);
            let next_l = fl + self.delay_lp_l * fb;
            let next_r = fr + self.delay_lp_r * fb;
            self.delay_buf_l[self.delay_write] = if next_l.is_finite() { next_l } else { 0.0 };
            self.delay_buf_r[self.delay_write] = if next_r.is_finite() { next_r } else { 0.0 };
            self.delay_write = (self.delay_write + 1) % cap;

            let mix = self.settings.delay_mix.clamp(0.0, 1.0);
            fl = fl * (1.0 - mix * 0.35) + self.delay_lp_l * (mix * 0.85);
            fr = fr * (1.0 - mix * 0.35) + self.delay_lp_r * (mix * 0.85);
        }

        // 6. Algorithmic Stereo Reverb
        if self.settings.reverb_enabled && self.settings.reverb_mix > 0.001 {
            let mono_in = (fl + fr) * self.reverb_in_gain;
            let mut wet_l = 0.0f32;
            let mut wet_r = 0.0f32;
            for i in 0..4 {
                wet_l += self.comb_l[i].process(mono_in, self.reverb_feedback, self.reverb_damp);
                wet_r += self.comb_r[i].process(mono_in, self.reverb_feedback, self.reverb_damp);
            }
            for i in 0..2 {
                wet_l = self.allpass_l[i].process(wet_l);
                wet_r = self.allpass_r[i].process(wet_r);
            }
            let mix = self.settings.reverb_mix.clamp(0.0, 1.0);
            fl = fl * (1.0 - mix * 0.45) + wet_l * mix;
            fr = fr * (1.0 - mix * 0.45) + wet_r * mix;
        }

        // 7. Loudness Soft Compressor + Master Safety Limiter
        if self.settings.loudness_enabled {
            let peak = fl.abs().max(fr.abs());
            let coeff = if peak > self.comp_env {
                self.comp_attack_coeff
            } else {
                self.comp_release_coeff
            };
            self.comp_env += (peak - self.comp_env) * coeff;
            let threshold = 0.1585f32; // -16 dBFS matching Web Audio DynamicsCompressor
            let noise_floor = 0.002f32; // -54 dBFS gate avoids boosting silence
            let gain = if self.comp_env <= noise_floor {
                1.0
            } else if self.comp_env > threshold {
                let over = self.comp_env / threshold;
                (over.powf(-0.75) * 1.18).clamp(0.25, 1.5)
            } else {
                let ramp = ((self.comp_env - noise_floor) / (threshold - noise_floor)).clamp(0.0, 1.0);
                1.0 + 0.18 * ramp
            };
            fl *= gain;
            fr *= gain;
        }

        // Smooth C1 soft-clipper above 0.90 (continuous value & derivative, bounded to (-1, 1))
        (soft_clip(fl), soft_clip(fr))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flat_dsp_passes_signal_transparently() {
        let mut dsp = NativeDspProcessor::new(48_000);
        let (l, r) = dsp.process_frame(0.4, -0.25);
        assert!((l - 0.4).abs() < 1e-5);
        assert!((r + 0.25).abs() < 1e-5);
    }

    #[test]
    fn eq_boost_and_limiter_bound_output_cleanly() {
        let mut dsp = NativeDspProcessor::new(48_000);
        let mut s = NativeDspSettings::default();
        s.preamp_db = 9.0;
        s.bands = [6.0, 6.0, 4.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        s.loudness_enabled = true;
        dsp.update_settings(s);

        let mut max_abs = 0.0f32;
        for i in 0..4800 {
            let x = (2.0 * PI * 62.0 * (i as f64) / 48_000.0).sin() as f32 * 0.6;
            let (l, r) = dsp.process_frame(x, x);
            assert!(l.is_finite() && r.is_finite());
            max_abs = max_abs.max(l.abs()).max(r.abs());
        }
        assert!(max_abs > 0.5 && max_abs <= 1.0);
    }

    #[test]
    fn eight_d_delay_and_reverb_produce_bounded_stereo_modulation() {
        let mut dsp = NativeDspProcessor::new(48_000);
        let mut s = NativeDspSettings::default();
        s.eight_d_enabled = true;
        s.eight_d_period_sec = 4.0;
        s.delay_enabled = true;
        s.delay_time_ms = 50.0;
        s.delay_mix = 0.3;
        s.reverb_enabled = true;
        s.reverb_preset = "hall".to_string();
        s.reverb_mix = 0.3;
        dsp.update_settings(s);

        let mut diff_energy = 0.0f64;
        for i in 0..12_000 {
            let x = if i < 6000 {
                (2.0 * PI * 440.0 * (i as f64) / 48_000.0).sin() as f32 * 0.3
            } else {
                0.0
            };
            let (l, r) = dsp.process_frame(x, x);
            assert!(l.is_finite() && r.is_finite());
            diff_energy += ((l - r) as f64).abs();
        }
        // 8D + stereo reverb must generate distinct L/R channels
        assert!(diff_energy > 10.0);
    }

    #[test]
    fn soft_clip_is_continuous_and_monotonic() {
        let mut prev = -1.0f32;
        for step in -200..=200 {
            let x = step as f32 * 0.01;
            let y = soft_clip(x);
            assert!(y.is_finite() && y.abs() < 1.0);
            assert!(y >= prev - 1e-6, "non-monotonic at x={x}: {y} < {prev}");
            prev = y;
        }
        // Zero discontinuity across threshold 0.90
        let below = soft_clip(0.8999);
        let above = soft_clip(0.9001);
        assert!((above - below).abs() < 0.001, "step discontinuity: {below} -> {above}");
    }

    #[test]
    fn eq_disabled_bypasses_preamp_and_bands() {
        let mut dsp = NativeDspProcessor::new(48_000);
        let mut s = NativeDspSettings::default();
        s.eq_enabled = false;
        s.preamp_db = -9.0;
        s.bands = [6.0; 10];
        dsp.update_settings(s);
        let (l, r) = dsp.process_frame(0.5, -0.3);
        assert!((l - 0.5).abs() < 1e-5);
        assert!((r + 0.3).abs() < 1e-5);
    }

    #[test]
    fn allpass_is_unity_magnitude_and_cathedral_stays_bounded() {
        let mut ap = AllpassFilter::new(113);
        let mut in_energy = 0.0f64;
        let mut out_energy = 0.0f64;
        for i in 0..8192 {
            let x = if i < 2048 {
                (2.0 * PI * 1000.0 * i as f64 / 48_000.0).sin() as f32 * 0.5
            } else {
                0.0
            };
            let y = ap.process(x);
            assert!(y.is_finite());
            in_energy += (x as f64) * (x as f64);
            out_energy += (y as f64) * (y as f64);
        }
        let ratio = out_energy / in_energy;
        assert!((ratio - 1.0).abs() < 0.05, "allpass energy ratio={ratio}");

        // Cathedral reverb must stay bounded and clear tails when toggled off->on
        let mut dsp = NativeDspProcessor::new(44_100);
        let mut s = NativeDspSettings::default();
        s.reverb_enabled = true;
        s.reverb_preset = "cathedral".to_string();
        s.reverb_mix = 0.85;
        dsp.update_settings(s.clone());
        let mut peak = 0.0f32;
        for i in 0..20_000 {
            let x = (2.0 * PI * 220.0 * i as f64 / 44_100.0).sin() as f32 * 0.4;
            let (l, r) = dsp.process_frame(x, x);
            peak = peak.max(l.abs()).max(r.abs());
        }
        assert!(peak < 1.0 && peak > 0.2);

        // Disable then re-enable reverb -> tail must be cleared (no old burst on silence)
        s.reverb_enabled = false;
        dsp.update_settings(s.clone());
        s.reverb_enabled = true;
        dsp.update_settings(s);
        let (sl, sr) = dsp.process_frame(0.0, 0.0);
        assert!(sl.abs() < 1e-6 && sr.abs() < 1e-6);
    }

    #[test]
    fn spatial_balance_delay_and_8d_directions_work_individually_across_sample_rates() {
        for sr in [44_100u32, 48_000, 96_000] {
            // Spatial width=0 collapses stereo to mono
            let mut dsp = NativeDspProcessor::new(sr);
            let mut s = NativeDspSettings::default();
            s.spatial_enabled = true;
            s.spatial_width = 0.0;
            dsp.update_settings(s);
            let (l, r) = dsp.process_frame(0.6, -0.2);
            assert!((l - 0.2).abs() < 1e-4 && (r - 0.2).abs() < 1e-4);

            // Balance = +1 mutes left channel
            let mut s_bal = NativeDspSettings::default();
            s_bal.balance = 1.0;
            dsp.update_settings(s_bal);
            let (bl, br) = dsp.process_frame(0.5, 0.5);
            assert!(bl.abs() < 1e-5 && (br - 0.5).abs() < 1e-5);

            // 8D left_to_right vs right_to_left pan in opposite directions without clipping
            let mut d_lr = NativeDspProcessor::new(sr);
            let mut d_rl = NativeDspProcessor::new(sr);
            let mut s_lr = NativeDspSettings::default();
            s_lr.eight_d_enabled = true;
            s_lr.eight_d_direction = "left_to_right".to_string();
            s_lr.eight_d_period_sec = 4.0;
            let mut s_rl = s_lr.clone();
            s_rl.eight_d_direction = "right_to_left".to_string();
            d_lr.update_settings(s_lr);
            d_rl.update_settings(s_rl);

            let quarter = (sr as usize) / 2;
            let mut diff_lr = 0.0f64;
            let mut diff_rl = 0.0f64;
            for i in 0..quarter {
                let x = (2.0 * PI * 440.0 * i as f64 / sr as f64).sin() as f32 * 0.4;
                let (ll, lr) = d_lr.process_frame(x, x);
                let (rl, rr) = d_rl.process_frame(x, x);
                assert!(ll.abs() < 1.0 && lr.abs() < 1.0 && rl.abs() < 1.0 && rr.abs() < 1.0);
                diff_lr += (lr.abs() - ll.abs()) as f64;
                diff_rl += (rr.abs() - rl.abs()) as f64;
            }
            assert!(diff_lr * diff_rl < 0.0, "opposite 8D directions should invert pan");

            // Delay disabled clears stale tail
            let mut s_del = NativeDspSettings::default();
            s_del.delay_enabled = true;
            s_del.delay_time_ms = 25.0;
            s_del.delay_mix = 0.5;
            dsp.update_settings(s_del.clone());
            for _ in 0..2000 {
                let _ = dsp.process_frame(0.5, 0.5);
            }
            s_del.delay_enabled = false;
            dsp.update_settings(s_del.clone());
            s_del.delay_enabled = true;
            dsp.update_settings(s_del);
            let (dl, dr) = dsp.process_frame(0.0, 0.0);
            assert!(dl.abs() < 1e-5 && dr.abs() < 1e-5);
        }
    }

    #[test]
    fn native_dsp_settings_camel_case_serde_roundtrip() {
        let json = r#"{
            "eqEnabled": true,
            "preampDb": -3.5,
            "bands": [3, 2, 1, 0, -1, 0, 1, 2, 3, 4],
            "spatialEnabled": true,
            "spatialWidth": 1.6,
            "balance": -0.25,
            "loudnessEnabled": true,
            "softFadeEnabled": false,
            "eightDEnabled": true,
            "eightDDirection": "right_to_left",
            "eightDPeriodSec": 12.5,
            "reverbEnabled": true,
            "reverbPreset": "plate",
            "reverbMix": 0.4,
            "delayEnabled": true,
            "delayTimeMs": 320,
            "delayFeedback": 0.45,
            "delayMix": 0.35
        }"#;
        let parsed: NativeDspSettings = serde_json::from_str(json).expect("valid camelCase DSP json");
        assert_eq!(parsed.preamp_db, -3.5);
        assert_eq!(parsed.bands[9], 4.0);
        assert!(parsed.eight_d_enabled);
        assert_eq!(parsed.eight_d_direction, "right_to_left");
        assert_eq!(parsed.eight_d_period_sec, 12.5);
        assert_eq!(parsed.reverb_preset, "plate");
        assert_eq!(parsed.delay_time_ms, 320.0);
    }
}
