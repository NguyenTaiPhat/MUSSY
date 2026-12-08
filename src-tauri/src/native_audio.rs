use crate::audio_stream::{
    AudioStreamState, ResolvedAudioStream, SponsorBlockSegment,
};
use crate::local_music::LocalMusicState;
use crate::media_integrations::{MediaIntegrationState, NativeMediaPayload};
use crate::native_dsp::{NativeDspProcessor, NativeDspSettings};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use reqwest::header::{RANGE, USER_AGENT};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::{FormatOptions, SeekMode, SeekTo};
use symphonia::core::io::{MediaSource, MediaSourceStream};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::core::units::Time;
use tauri::{AppHandle, Emitter, Manager, State};
use url::Url;

const HTTP_CHUNK_BYTES: u64 = 256 * 1024;
const HTTP_MAX_CACHED_CHUNKS: usize = 24; // ~6 MB RAM cap per track
const PCM_MAX_BUFFERED_FRAMES: usize = 48_000 * 2; // ~2s stereo f32 ring (~768 KB)
const MONITOR_INTERVAL_MS: u64 = 200;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeTrackMeta {
    pub id: String,
    pub title: String,
    pub artist_name: String,
    pub album_title: Option<String>,
    pub cover_url: Option<String>,
    pub duration_sec: f64,
    pub audio_source_type: String,
    pub source_provider: String,
    pub external_video_id: Option<String>,
    pub external_stream_url: Option<String>,
    pub audio_path: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativePlayRequest {
    pub track: NativeTrackMeta,
    pub initial_position_sec: Option<f64>,
    pub quality: Option<String>,
    pub resolved_proxy_url: Option<String>,
    pub force_refresh: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativePlayResult {
    pub ok: bool,
    pub fallback_reason: Option<String>,
    pub stream_info: Option<ResolvedAudioStream>,
    pub duration_sec: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeQueueSyncPayload {
    pub queue: Vec<NativeTrackMeta>,
    pub queue_index: usize,
    pub repeat_mode: String,
    pub shuffle: bool,
    pub shuffled_order: Vec<usize>,
    pub crossfade_seconds: u32,
    pub gapless_enabled: bool,
    pub audio_quality: String,
    pub sponsor_block_enabled: bool,
    pub sponsor_block_categories: Vec<String>,
    pub discord_enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeAudioEventPayload {
    pub active: bool,
    pub track_id: Option<String>,
    pub queue_index: usize,
    pub status: String,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub buffered_sec: f64,
    pub stream_info: Option<ResolvedAudioStream>,
    pub sponsor_segments: Vec<SponsorBlockSegment>,
    pub last_skipped_sponsor: Option<String>,
    pub is_resync: bool,
    pub track_changed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeFallbackTrackEvent {
    pub track_id: String,
    pub queue_index: usize,
    pub reason: String,
}

/// Bounded LRU chunked HTTP Range reader implementing `symphonia::core::io::MediaSource`.
/// Streams audio incrementally (~6 MB ceiling) with instant random-access seek support.
struct HttpRangeMediaSource {
    url: String,
    user_agent: String,
    client: reqwest::Client,
    rt_handle: tokio::runtime::Handle,
    pos: u64,
    total_len: u64,
    cache: HashMap<u64, Vec<u8>>,
    cache_order: VecDeque<u64>,
    cancel: Arc<AtomicBool>,
}

impl HttpRangeMediaSource {
    fn open(
        url: String,
        user_agent: String,
        client: reqwest::Client,
        rt_handle: tokio::runtime::Handle,
        known_len: Option<u64>,
        cancel: Arc<AtomicBool>,
    ) -> Result<Self, String> {
        let parsed = Url::parse(&url).map_err(|_| "Invalid audio stream URL".to_string())?;
        if parsed.scheme() != "https" {
            return Err("Only HTTPS streams are permitted".to_string());
        }

        let mut src = Self {
            url,
            user_agent,
            client,
            rt_handle,
            pos: 0,
            total_len: known_len.unwrap_or(0),
            cache: HashMap::new(),
            cache_order: VecDeque::new(),
            cancel,
        };

        // Prime first chunk and determine exact total byte length if unknown
        let first_end = if src.total_len > 0 {
            (HTTP_CHUNK_BYTES - 1).min(src.total_len - 1)
        } else {
            HTTP_CHUNK_BYTES - 1
        };

        let (bytes, discovered_total) = src
            .fetch_range(0, first_end)
            .map_err(|e| format!("Stream open failed: {e}"))?;
        if let Some(total) = discovered_total {
            src.total_len = total;
        } else if src.total_len == 0 {
            src.total_len = bytes.len() as u64;
        }
        src.store_chunk(0, bytes);
        Ok(src)
    }

    fn fetch_range(&self, start: u64, end: u64) -> io::Result<(Vec<u8>, Option<u64>)> {
        if self.cancel.load(Ordering::Relaxed) {
            return Err(io::Error::new(io::ErrorKind::Interrupted, "cancelled"));
        }
        let client = self.client.clone();
        let url = self.url.clone();
        let ua = self.user_agent.clone();
        self.rt_handle.block_on(async move {
            let resp = client
                .get(&url)
                .header(USER_AGENT, &ua)
                .header(RANGE, format!("bytes={start}-{end}"))
                .timeout(Duration::from_secs(12))
                .send()
                .await
                .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?;

            let status = resp.status().as_u16();
            if status >= 400 {
                return Err(io::Error::new(
                    io::ErrorKind::Other,
                    format!("HTTP {status}"),
                ));
            }
            let total = resp
                .headers()
                .get("content-range")
                .and_then(|v| v.to_str().ok())
                .and_then(|hdr| hdr.rsplit_once('/'))
                .and_then(|(_, tot)| tot.trim().parse::<u64>().ok())
                .or_else(|| if status == 200 { resp.content_length() } else { None });
            let data = resp
                .bytes()
                .await
                .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?
                .to_vec();
            Ok((data, total))
        })
    }

    fn store_chunk(&mut self, chunk_idx: u64, data: Vec<u8>) {
        if self.cache.contains_key(&chunk_idx) {
            self.cache.insert(chunk_idx, data);
            return;
        }
        if self.cache.len() >= HTTP_MAX_CACHED_CHUNKS {
            if let Some(evict) = self.cache_order.pop_front() {
                self.cache.remove(&evict);
            }
        }
        self.cache_order.push_back(chunk_idx);
        self.cache.insert(chunk_idx, data);
    }

    fn ensure_chunk(&mut self, chunk_idx: u64) -> io::Result<()> {
        if self.cache.contains_key(&chunk_idx) {
            return Ok(());
        }
        let start = chunk_idx * HTTP_CHUNK_BYTES;
        if self.total_len > 0 && start >= self.total_len {
            return Ok(());
        }
        let end = if self.total_len > 0 {
            (start + HTTP_CHUNK_BYTES - 1).min(self.total_len - 1)
        } else {
            start + HTTP_CHUNK_BYTES - 1
        };
        let (bytes, total) = self.fetch_range(start, end)?;
        if let Some(t) = total {
            if t > self.total_len {
                self.total_len = t;
            }
        }
        self.store_chunk(chunk_idx, bytes);
        Ok(())
    }
}

impl Read for HttpRangeMediaSource {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if self.cancel.load(Ordering::Relaxed) {
            return Err(io::Error::new(io::ErrorKind::Interrupted, "cancelled"));
        }
        if buf.is_empty() || (self.total_len > 0 && self.pos >= self.total_len) {
            return Ok(0);
        }

        let chunk_idx = self.pos / HTTP_CHUNK_BYTES;
        let offset = (self.pos % HTTP_CHUNK_BYTES) as usize;
        self.ensure_chunk(chunk_idx)?;

        let Some(chunk) = self.cache.get(&chunk_idx) else {
            return Ok(0);
        };
        if offset >= chunk.len() {
            return Ok(0);
        }
        let avail = chunk.len() - offset;
        let to_copy = avail.min(buf.len());
        buf[..to_copy].copy_from_slice(&chunk[offset..offset + to_copy]);
        self.pos += to_copy as u64;
        Ok(to_copy)
    }
}

impl Seek for HttpRangeMediaSource {
    fn seek(&mut self, pos: SeekFrom) -> io::Result<u64> {
        let next: i128 = match pos {
            SeekFrom::Start(p) => p as i128,
            SeekFrom::Current(delta) => self.pos as i128 + delta as i128,
            SeekFrom::End(delta) => self.total_len as i128 + delta as i128,
        };
        if next < 0 {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "Negative seek position",
            ));
        }
        self.pos = (next as u64).min(self.total_len);
        Ok(self.pos)
    }
}

impl MediaSource for HttpRangeMediaSource {
    fn is_seekable(&self) -> bool {
        true
    }

    fn byte_len(&self) -> Option<u64> {
        if self.total_len > 0 {
            Some(self.total_len)
        } else {
            None
        }
    }
}

enum OpenAudioInput {
    LocalFile {
        path: PathBuf,
        ext_hint: Option<String>,
    },
    HttpStream {
        url: String,
        user_agent: String,
        mime_type: String,
        content_length: Option<u64>,
    },
}

struct DeckRuntime {
    _track_id: String,
    pcm: VecDeque<f32>, // interleaved stereo L, R at device sample rate
    played_frames: u64,
    duration_sec: f64,
    decoder_eof: bool,
    decode_error: Option<String>,
    pending_seek_sec: Option<f64>,
    cancel: Arc<AtomicBool>,
}

impl DeckRuntime {
    fn new(track_id: String, duration_sec: f64, initial_pos_sec: f64, device_sr: u32) -> Self {
        let initial_frames = (initial_pos_sec.max(0.0) * device_sr as f64).round() as u64;
        Self {
            _track_id: track_id,
            pcm: VecDeque::with_capacity(device_sr as usize * 2),
            played_frames: initial_frames,
            duration_sec,
            decoder_eof: false,
            decode_error: None,
            pending_seek_sec: None,
            cancel: Arc::new(AtomicBool::new(false)),
        }
    }

    fn buffered_sec(&self, device_sr: u32) -> f64 {
        let sr = device_sr.max(1) as f64;
        (self.played_frames as f64 + (self.pcm.len() / 2) as f64) / sr
    }

    fn position_sec(&self, device_sr: u32) -> f64 {
        self.played_frames as f64 / device_sr.max(1) as f64
    }
}

struct MixerEngine {
    device_sample_rate: u32,
    active_deck: Option<Arc<Mutex<DeckRuntime>>>,
    outgoing_deck: Option<Arc<Mutex<DeckRuntime>>>,
    crossfade_progress_frames: u64,
    crossfade_total_frames: u64,
    is_playing: bool,
    target_volume: f32,
    current_volume: f32,
    is_muted: bool,
    soft_fade_enabled: bool,
    pause_fade: f32,
    dsp: NativeDspProcessor,
}

impl MixerEngine {
    fn new(device_sample_rate: u32) -> Self {
        Self {
            device_sample_rate,
            active_deck: None,
            outgoing_deck: None,
            crossfade_progress_frames: 0,
            crossfade_total_frames: 0,
            is_playing: false,
            target_volume: 0.85,
            current_volume: 0.85,
            is_muted: false,
            soft_fade_enabled: true,
            pause_fade: 0.0,
            dsp: NativeDspProcessor::new(device_sample_rate),
        }
    }

    fn render_stereo_frame(&mut self) -> (f32, f32) {
        let target_fade = if self.is_playing { 1.0f32 } else { 0.0f32 };
        let fade_step = if self.soft_fade_enabled {
            1.0 / (0.045 * self.device_sample_rate as f32).max(1.0)
        } else {
            1.0
        };
        if self.pause_fade < target_fade {
            self.pause_fade = (self.pause_fade + fade_step).min(1.0);
        } else if self.pause_fade > target_fade {
            self.pause_fade = (self.pause_fade - fade_step).max(0.0);
        }

        let goal_vol = if self.is_muted {
            0.0
        } else {
            self.target_volume.clamp(0.0, 1.0)
        };
        self.current_volume += (goal_vol - self.current_volume) * 0.0025;

        if self.pause_fade <= 0.0001 {
            return (0.0, 0.0);
        }

        let (mut l, mut r) = (0.0f32, 0.0f32);
        let mut active_gain = 1.0f32;
        let mut outgoing_gain = 0.0f32;

        if self.outgoing_deck.is_some() && self.crossfade_total_frames > 0 {
            let ratio = (self.crossfade_progress_frames as f32
                / self.crossfade_total_frames as f32)
                .clamp(0.0, 1.0);
            let angle = ratio * std::f32::consts::FRAC_PI_2;
            active_gain = angle.sin();
            outgoing_gain = angle.cos();
            self.crossfade_progress_frames += 1;
            if self.crossfade_progress_frames >= self.crossfade_total_frames {
                if let Some(out) = self.outgoing_deck.take() {
                    if let Ok(d) = out.lock() {
                        d.cancel.store(true, Ordering::Relaxed);
                    }
                }
                self.crossfade_total_frames = 0;
                self.crossfade_progress_frames = 0;
            }
        }

        if let Some(ref deck_arc) = self.active_deck {
            if let Ok(mut deck) = deck_arc.try_lock() {
                if deck.pcm.len() >= 2 {
                    let dl = deck.pcm.pop_front().unwrap_or(0.0);
                    let dr = deck.pcm.pop_front().unwrap_or(0.0);
                    deck.played_frames += 1;
                    l += dl * active_gain;
                    r += dr * active_gain;
                }
            }
        }

        if outgoing_gain > 0.0005 {
            if let Some(ref out_arc) = self.outgoing_deck {
                if let Ok(mut out_deck) = out_arc.try_lock() {
                    if out_deck.pcm.len() >= 2 {
                        let ol = out_deck.pcm.pop_front().unwrap_or(0.0);
                        let or = out_deck.pcm.pop_front().unwrap_or(0.0);
                        out_deck.played_frames += 1;
                        l += ol * outgoing_gain;
                        r += or * outgoing_gain;
                    }
                }
            }
        }

        let (pl, pr) = self.dsp.process_frame(l, r);
        let gain = self.current_volume * self.pause_fade;
        (pl * gain, pr * gain)
    }
}

struct OutputStreamHolder {
    _stream: cpal::Stream,
    sample_rate: u32,
}

// `cpal::Stream` is kept exclusively inside a dedicated Mutex on the main/audio manager.
// On Windows WASAPI, dropping or holding the stream across threads is safe when guarded by a Mutex.
unsafe impl Send for OutputStreamHolder {}

struct CoordinatorState {
    active_mode: bool,
    status: String,
    active_track: Option<NativeTrackMeta>,
    active_stream_info: Option<ResolvedAudioStream>,
    queue: Vec<NativeTrackMeta>,
    queue_index: usize,
    repeat_mode: String,
    shuffle: bool,
    shuffled_order: Vec<usize>,
    crossfade_seconds: u32,
    gapless_enabled: bool,
    audio_quality: String,
    sponsor_block_enabled: bool,
    sponsor_block_categories: Vec<String>,
    active_sponsor_segments: Vec<SponsorBlockSegment>,
    skipped_sponsor_uuids: HashSet<String>,
    last_skipped_sponsor: Option<String>,
    discord_enabled: bool,
    preloaded_track_id: Option<String>,
    preloaded_deck: Option<Arc<Mutex<DeckRuntime>>>,
    preloaded_stream_info: Option<ResolvedAudioStream>,
    preloading_track_id: Option<String>,
    advancing_track: bool,
    load_seq: u64,
    last_media_push: Instant,
}

impl Default for CoordinatorState {
    fn default() -> Self {
        Self {
            active_mode: false,
            status: "idle".to_string(),
            active_track: None,
            active_stream_info: None,
            queue: Vec::new(),
            queue_index: 0,
            repeat_mode: "off".to_string(),
            shuffle: false,
            shuffled_order: Vec::new(),
            crossfade_seconds: 0,
            gapless_enabled: true,
            audio_quality: "high_aac".to_string(),
            sponsor_block_enabled: true,
            sponsor_block_categories: vec![
                "sponsor".into(),
                "selfpromo".into(),
                "interaction".into(),
                "intro".into(),
                "outro".into(),
                "music_offtopic".into(),
            ],
            active_sponsor_segments: Vec::new(),
            skipped_sponsor_uuids: HashSet::new(),
            last_skipped_sponsor: None,
            discord_enabled: true,
            preloaded_track_id: None,
            preloaded_deck: None,
            preloaded_stream_info: None,
            preloading_track_id: None,
            advancing_track: false,
            load_seq: 0,
            last_media_push: Instant::now() - Duration::from_secs(10),
        }
    }
}

pub struct NativeAudioState {
    mixer: Arc<Mutex<MixerEngine>>,
    output: Mutex<Option<OutputStreamHolder>>,
    coord: Arc<Mutex<CoordinatorState>>,
    main_suspended: Arc<AtomicBool>,
    monitor_started: AtomicBool,
    position_epoch: AtomicU64,
}

impl NativeAudioState {
    pub fn new(main_suspended: Arc<AtomicBool>) -> Self {
        Self {
            mixer: Arc::new(Mutex::new(MixerEngine::new(48_000))),
            output: Mutex::new(None),
            coord: Arc::new(Mutex::new(CoordinatorState::default())),
            main_suspended,
            monitor_started: AtomicBool::new(false),
            position_epoch: AtomicU64::new(0),
        }
    }

    pub fn is_native_active(&self) -> bool {
        self.coord
            .lock()
            .map(|c| c.active_mode && c.active_track.is_some())
            .unwrap_or(false)
    }

    fn ensure_audio_output(&self) -> Result<u32, String> {
        let mut guard = self.output.lock().map_err(|_| "Output lock poisoned".to_string())?;
        if let Some(ref holder) = *guard {
            return Ok(holder.sample_rate);
        }

        let host = cpal::default_host();
        let device = host
            .default_output_device()
            .ok_or_else(|| "No audio output device available".to_string())?;
        let default_cfg = device
            .default_output_config()
            .map_err(|e| format!("Audio config error: {e}"))?;
        let sample_rate = default_cfg.sample_rate().0;
        let channels = default_cfg.channels() as usize;
        let stream_cfg: cpal::StreamConfig = default_cfg.clone().into();

        if let Ok(mut mix) = self.mixer.lock() {
            if mix.device_sample_rate != sample_rate {
                let prev_vol = mix.target_volume;
                let prev_muted = mix.is_muted;
                let prev_soft = mix.soft_fade_enabled;
                let prev_playing = mix.is_playing;
                mix.device_sample_rate = sample_rate;
                mix.target_volume = prev_vol;
                mix.is_muted = prev_muted;
                mix.soft_fade_enabled = prev_soft;
                mix.is_playing = prev_playing;
                mix.dsp = NativeDspProcessor::new(sample_rate);
            }
        }

        let mixer_ref = Arc::clone(&self.mixer);
        let err_fn = |err| {
            eprintln!("[native_audio] output stream error: {err}");
        };

        let stream = match default_cfg.sample_format() {
            cpal::SampleFormat::F32 => device.build_output_stream(
                &stream_cfg,
                move |data: &mut [f32], _| {
                    let mut mix = match mixer_ref.try_lock() {
                        Ok(m) => m,
                        Err(_) => {
                            data.fill(0.0);
                            return;
                        }
                    };
                    for frame in data.chunks_mut(channels.max(1)) {
                        let (l, r) = mix.render_stereo_frame();
                        if frame.len() == 1 {
                            frame[0] = (l + r) * 0.5;
                        } else {
                            frame[0] = l;
                            frame[1] = r;
                            for extra in frame.iter_mut().skip(2) {
                                *extra = 0.0;
                            }
                        }
                    }
                },
                err_fn,
                None,
            ),
            cpal::SampleFormat::I16 => device.build_output_stream(
                &stream_cfg,
                move |data: &mut [i16], _| {
                    let mut mix = match mixer_ref.try_lock() {
                        Ok(m) => m,
                        Err(_) => {
                            data.fill(0);
                            return;
                        }
                    };
                    for frame in data.chunks_mut(channels.max(1)) {
                        let (l, r) = mix.render_stereo_frame();
                        let sl = (l.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
                        let sr = (r.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
                        if frame.len() == 1 {
                            frame[0] = ((sl as i32 + sr as i32) / 2) as i16;
                        } else {
                            frame[0] = sl;
                            frame[1] = sr;
                            for extra in frame.iter_mut().skip(2) {
                                *extra = 0;
                            }
                        }
                    }
                },
                err_fn,
                None,
            ),
            cpal::SampleFormat::U16 => device.build_output_stream(
                &stream_cfg,
                move |data: &mut [u16], _| {
                    let mut mix = match mixer_ref.try_lock() {
                        Ok(m) => m,
                        Err(_) => {
                            data.fill(u16::MAX / 2);
                            return;
                        }
                    };
                    for frame in data.chunks_mut(channels.max(1)) {
                        let (l, r) = mix.render_stereo_frame();
                        let ul = ((l.clamp(-1.0, 1.0) * 0.5 + 0.5) * u16::MAX as f32) as u16;
                        let ur = ((r.clamp(-1.0, 1.0) * 0.5 + 0.5) * u16::MAX as f32) as u16;
                        if frame.len() == 1 {
                            frame[0] = ((ul as u32 + ur as u32) / 2) as u16;
                        } else {
                            frame[0] = ul;
                            frame[1] = ur;
                            for extra in frame.iter_mut().skip(2) {
                                *extra = u16::MAX / 2;
                            }
                        }
                    }
                },
                err_fn,
                None,
            ),
            other => return Err(format!("Unsupported output sample format: {other:?}")),
        }
        .map_err(|e| format!("Failed to build audio stream: {e}"))?;

        stream
            .play()
            .map_err(|e| format!("Failed to start audio stream: {e}"))?;

        *guard = Some(OutputStreamHolder {
            _stream: stream,
            sample_rate,
        });
        Ok(sample_rate)
    }

    pub fn start_monitor(&self, app: &AppHandle) {
        if self.monitor_started.swap(true, Ordering::SeqCst) {
            return;
        }
        let app_handle = app.clone();
        tauri::async_runtime::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_millis(MONITOR_INTERVAL_MS));
            loop {
                interval.tick().await;
                let state = app_handle.state::<NativeAudioState>();
                state.on_monitor_tick(&app_handle).await;
            }
        });
    }

    pub fn build_snapshot(&self, is_resync: bool, track_changed: bool) -> NativeAudioEventPayload {
        let (device_sr, active_deck_opt) = match self.mixer.lock() {
            Ok(m) => (m.device_sample_rate, m.active_deck.clone()),
            Err(_) => (48_000, None),
        };
        let (pos_sec, buf_sec, deck_dur) = active_deck_opt
            .and_then(|d| {
                d.lock()
                    .ok()
                    .map(|g| (g.position_sec(device_sr), g.buffered_sec(device_sr), g.duration_sec))
            })
            .unwrap_or((0.0, 0.0, 0.0));

        let coord = self.coord.lock().ok();
        let Some(c) = coord else {
            return NativeAudioEventPayload {
                active: false,
                track_id: None,
                queue_index: 0,
                status: "idle".to_string(),
                position_sec: 0.0,
                duration_sec: 0.0,
                buffered_sec: 0.0,
                stream_info: None,
                sponsor_segments: Vec::new(),
                last_skipped_sponsor: None,
                is_resync,
                track_changed,
            };
        };

        let track_dur = c.active_track.as_ref().map(|t| t.duration_sec).unwrap_or(0.0);
        let duration_sec = if deck_dur > 0.5 { deck_dur } else { track_dur };
        NativeAudioEventPayload {
            active: c.active_mode,
            track_id: c.active_track.as_ref().map(|t| t.id.clone()),
            queue_index: c.queue_index,
            status: c.status.clone(),
            position_sec: if duration_sec > 0.0 {
                pos_sec.min(duration_sec)
            } else {
                pos_sec
            },
            duration_sec,
            buffered_sec: if duration_sec > 0.0 {
                buf_sec.min(duration_sec)
            } else {
                buf_sec
            },
            stream_info: c.active_stream_info.clone(),
            sponsor_segments: c.active_sponsor_segments.clone(),
            last_skipped_sponsor: c.last_skipped_sponsor.clone(),
            is_resync,
            track_changed,
        }
    }

    pub fn emit_state_if_awake(&self, app: &AppHandle, is_resync: bool, track_changed: bool) {
        if !is_resync && self.main_suspended.load(Ordering::Relaxed) {
            return;
        }
        let snapshot = self.build_snapshot(is_resync, track_changed);
        let _ = app.emit("mussy:native-audio-state", snapshot);
    }

    fn push_os_media_integrations(&self, app: &AppHandle, force: bool) {
        let snapshot = self.build_snapshot(false, false);
        let (track_opt, discord_enabled) = match self.coord.lock() {
            Ok(mut c) => {
                if !force && c.last_media_push.elapsed() < Duration::from_secs(3) {
                    return;
                }
                c.last_media_push = Instant::now();
                (c.active_track.clone(), c.discord_enabled)
            }
            Err(_) => return,
        };

        let media = app.state::<MediaIntegrationState>();
        if let Some(track) = track_opt {
            let is_playing = matches!(snapshot.status.as_str(), "playing" | "loading" | "buffering");
            let prefix = if is_playing { "▶ " } else { "⏸ " };
            if let Some(tray) = app.tray_by_id("mussy-tray") {
                let _ = tray.set_tooltip(Some(format!("{prefix}{} — {}", track.title, track.artist_name)));
            }
            media.push_update(NativeMediaPayload {
                title: track.title,
                artist: track.artist_name,
                album: track.album_title,
                cover_url: track.cover_url,
                is_playing,
                position_sec: snapshot.position_sec,
                duration_sec: snapshot.duration_sec,
                discord_enabled,
            });
        } else {
            media.push_clear();
        }
    }

    /// Direct Rust media action handler (SMTC keys, Tray Prev/Next/Play, Global Hotkeys).
    /// Returns `true` if handled directly by the Native Rust Audio Engine (works even while WebView2 is suspended).
    pub fn handle_remote_action(&self, app: &AppHandle, action: &str, value: Option<f64>) -> bool {
        if !self.is_native_active() {
            return false;
        }
        match action {
            "toggle_play" => {
                let currently_playing = self
                    .coord
                    .lock()
                    .map(|c| c.status == "playing" || c.status == "loading")
                    .unwrap_or(false);
                if currently_playing {
                    self.pause_internal(app);
                } else {
                    self.resume_internal(app);
                }
                true
            }
            "seek" => {
                if let Some(sec) = value {
                    self.seek_internal(app, sec);
                    true
                } else {
                    false
                }
            }
            "next" => {
                let h = app.clone();
                tauri::async_runtime::spawn(async move {
                    let s = h.state::<NativeAudioState>();
                    s.advance_queue(&h, 1, "manual").await;
                });
                true
            }
            "prev" => {
                let snap = self.build_snapshot(false, false);
                if snap.position_sec > 3.0 {
                    self.seek_internal(app, 0.0);
                } else {
                    let h = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let s = h.state::<NativeAudioState>();
                        s.advance_queue(&h, -1, "manual").await;
                    });
                }
                true
            }
            _ => false,
        }
    }

    pub fn pause_internal(&self, app: &AppHandle) {
        if let Ok(mut mix) = self.mixer.lock() {
            mix.is_playing = false;
        }
        if let Ok(mut c) = self.coord.lock() {
            if c.active_mode && c.active_track.is_some() {
                c.status = "paused".to_string();
            }
        }
        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, false);
    }

    pub fn resume_internal(&self, app: &AppHandle) {
        let _ = self.ensure_audio_output();
        if let Ok(mut mix) = self.mixer.lock() {
            mix.is_playing = true;
        }
        if let Ok(mut c) = self.coord.lock() {
            if c.active_mode && c.active_track.is_some() {
                c.status = "playing".to_string();
            }
        }
        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, false);
    }

    pub fn stop_internal(&self, app: &AppHandle) {
        if let Ok(mut mix) = self.mixer.lock() {
            mix.is_playing = false;
            if let Some(d) = mix.active_deck.take() {
                if let Ok(g) = d.lock() {
                    g.cancel.store(true, Ordering::Relaxed);
                }
            }
            if let Some(d) = mix.outgoing_deck.take() {
                if let Ok(g) = d.lock() {
                    g.cancel.store(true, Ordering::Relaxed);
                }
            }
            mix.crossfade_total_frames = 0;
            mix.crossfade_progress_frames = 0;
            mix.dsp.reset_tails();
        }
        if let Ok(mut c) = self.coord.lock() {
            c.active_mode = false;
            c.status = "idle".to_string();
            c.active_track = None;
            c.active_stream_info = None;
            c.active_sponsor_segments.clear();
            c.skipped_sponsor_uuids.clear();
            c.last_skipped_sponsor = None;
            if let Some(pd) = c.preloaded_deck.take() {
                if let Ok(g) = pd.lock() {
                    g.cancel.store(true, Ordering::Relaxed);
                }
            }
            c.preloaded_track_id = None;
            c.preloaded_stream_info = None;
        }
        self.emit_state_if_awake(app, false, false);
    }

    pub fn seek_internal(&self, app: &AppHandle, target_sec: f64) {
        let safe_target = if target_sec.is_finite() {
            target_sec.max(0.0)
        } else {
            0.0
        };
        if let Ok(mix) = self.mixer.lock() {
            let sr = mix.device_sample_rate;
            if let Some(ref deck_arc) = mix.active_deck {
                if let Ok(mut deck) = deck_arc.lock() {
                    let clamped = if deck.duration_sec > 0.0 {
                        safe_target.min(deck.duration_sec)
                    } else {
                        safe_target
                    };
                    deck.pending_seek_sec = Some(clamped);
                    deck.pcm.clear();
                    deck.played_frames = (clamped * sr as f64).round() as u64;
                    deck.decoder_eof = false;
                }
            }
        }
        self.position_epoch.fetch_add(1, Ordering::Relaxed);
        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, false);
    }

    async fn resolve_input_for_track(
        app: &AppHandle,
        track: &NativeTrackMeta,
        quality: Option<&str>,
        resolved_proxy_url: Option<&str>,
        force_refresh: bool,
    ) -> Result<(OpenAudioInput, Option<ResolvedAudioStream>), String> {
        // 1. Local disk file via LocalMusicState (0-copy direct file decoding!)
        let local_state = app.state::<LocalMusicState>();
        if let Some(ref url) = track.external_stream_url {
            if url.contains("mussy-local") {
                if let Some(path) = local_state.resolve_allowed_local_url(url) {
                    let ext = path
                        .extension()
                        .and_then(|e| e.to_str())
                        .map(|s| s.to_ascii_lowercase());
                    if ext.as_deref() == Some("opus") {
                        return Err("UNSUPPORTED_CODEC_OPUS".to_string());
                    }
                    return Ok((OpenAudioInput::LocalFile { path, ext_hint: ext }, None));
                }
            }
        }
        if let Some(ref raw_path) = track.audio_path {
            let candidate = PathBuf::from(raw_path);
            if local_state.is_path_allowed(&candidate) {
                let ext = candidate
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|s| s.to_ascii_lowercase());
                if ext.as_deref() == Some("opus") {
                    return Err("UNSUPPORTED_CODEC_OPUS".to_string());
                }
                return Ok((
                    OpenAudioInput::LocalFile {
                        path: candidate,
                        ext_hint: ext,
                    },
                    None,
                ));
            }
        }

        let audio_state = app.state::<AudioStreamState>();

        // 2. If frontend passed an already-resolved proxy URL whose codec is Pure-Rust decodable (AAC/MP3/MP4)
        if let Some(proxy_url) = resolved_proxy_url {
            if let Some(src) = audio_state.get_cached_direct_source_by_proxy_url(proxy_url) {
                let codec_lower = src.resolved.codec.to_ascii_lowercase();
                if codec_lower != "opus" && !src.content_type.to_ascii_lowercase().contains("webm") {
                    return Ok((
                        OpenAudioInput::HttpStream {
                            url: src.upstream_url,
                            user_agent: src.user_agent,
                            mime_type: src.content_type,
                            content_length: src.content_length,
                        },
                        Some(src.resolved),
                    ));
                }
            }
        }

        // 3. YouTube videoId -> Pure-Rust M4A/AAC (itag 140) resolution via AudioStreamState
        if let Some(ref vid) = track.external_video_id {
            if !vid.trim().is_empty() {
                if let Some(src) = audio_state
                    .resolve_direct_source_for_native(app, vid, quality, force_refresh)
                    .await
                {
                    let codec_lower = src.resolved.codec.to_ascii_lowercase();
                    if codec_lower == "opus" || src.content_type.to_ascii_lowercase().contains("webm") {
                        return Err("UNSUPPORTED_CODEC_OPUS".to_string());
                    }
                    return Ok((
                        OpenAudioInput::HttpStream {
                            url: src.upstream_url,
                            user_agent: src.user_agent,
                            mime_type: src.content_type,
                            content_length: src.content_length,
                        },
                        Some(src.resolved),
                    ));
                }
                return Err("STREAM_RESOLVE_FAILED".to_string());
            }
        }

        // 4. External HTTPS direct audio URL (e.g. Jamendo/CC0 MP3/M4A/FLAC)
        if let Some(ref ext_url) = track.external_stream_url {
            if ext_url.starts_with("https://") {
                return Ok((
                    OpenAudioInput::HttpStream {
                        url: ext_url.clone(),
                        user_agent: "Mussy/1.0 (https://github.com/NguyenTaiPhat/MUSSY)".to_string(),
                        mime_type: "audio/mpeg".to_string(),
                        content_length: None,
                    },
                    None,
                ));
            }
        }

        Err("UNSUPPORTED_SOURCE".to_string())
    }

    fn spawn_decoder_for_input(
        app: &AppHandle,
        input: OpenAudioInput,
        track_id: String,
        fallback_duration_sec: f64,
        initial_position_sec: f64,
        device_sr: u32,
    ) -> Result<(Arc<Mutex<DeckRuntime>>, f64), String> {
        let cancel = Arc::new(AtomicBool::new(false));
        let mut hint = Hint::new();
        let mss: MediaSourceStream = match input {
            OpenAudioInput::LocalFile { path, ext_hint } => {
                if let Some(ref ext) = ext_hint {
                    hint.with_extension(ext);
                }
                let file = File::open(&path).map_err(|e| format!("Local file open failed: {e}"))?;
                MediaSourceStream::new(Box::new(file), Default::default())
            }
            OpenAudioInput::HttpStream {
                url,
                user_agent,
                mime_type,
                content_length,
            } => {
                let lower = mime_type.to_ascii_lowercase();
                if lower.contains("mp4") || lower.contains("m4a") || lower.contains("aac") {
                    hint.with_extension("m4a");
                } else if lower.contains("mpeg") || lower.contains("mp3") {
                    hint.with_extension("mp3");
                } else if lower.contains("flac") {
                    hint.with_extension("flac");
                } else if lower.contains("ogg") {
                    hint.with_extension("ogg");
                } else if lower.contains("wav") {
                    hint.with_extension("wav");
                }
                let client = app.state::<AudioStreamState>().http_client();
                let rt_handle = tokio::runtime::Handle::current();
                let source = HttpRangeMediaSource::open(
                    url,
                    user_agent,
                    client,
                    rt_handle,
                    content_length,
                    Arc::clone(&cancel),
                )?;
                MediaSourceStream::new(Box::new(source), Default::default())
            }
        };

        let probed = symphonia::default::get_probe()
            .format(
                &hint,
                mss,
                &FormatOptions {
                    enable_gapless: true,
                    ..Default::default()
                },
                &MetadataOptions::default(),
            )
            .map_err(|e| format!("UNSUPPORTED_CONTAINER: {e}"))?;

        let mut format = probed.format;
        let track = format
            .tracks()
            .iter()
            .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
            .ok_or_else(|| "No supported audio track found".to_string())?;
        let sym_track_id = track.id;
        let codec_params = track.codec_params.clone();

        let src_sr = codec_params.sample_rate.unwrap_or(44_100);
        let probed_dur = match (codec_params.n_frames, codec_params.time_base) {
            (Some(frames), Some(tb)) => {
                let t = tb.calc_time(frames);
                t.seconds as f64 + t.frac
            }
            (Some(frames), None) if src_sr > 0 => frames as f64 / src_sr as f64,
            _ => fallback_duration_sec,
        };
        let effective_duration = if probed_dur > 0.5 {
            probed_dur
        } else {
            fallback_duration_sec
        };

        let mut decoder = symphonia::default::get_codecs()
            .make(&codec_params, &DecoderOptions::default())
            .map_err(|e| format!("UNSUPPORTED_CODEC: {e}"))?;

        if initial_position_sec > 0.25 {
            let secs = initial_position_sec.floor() as u64;
            let frac = initial_position_sec - secs as f64;
            let _ = format.seek(
                SeekMode::Coarse,
                SeekTo::Time {
                    time: Time::new(secs, frac),
                    track_id: Some(sym_track_id),
                },
            );
            decoder.reset();
        }

        let mut deck_runtime = DeckRuntime::new(
            track_id,
            effective_duration,
            initial_position_sec,
            device_sr,
        );
        deck_runtime.cancel = Arc::clone(&cancel);
        let deck_arc = Arc::new(Mutex::new(deck_runtime));
        let worker_deck = Arc::clone(&deck_arc);

        std::thread::Builder::new()
            .name("mussy-audio-decoder".to_string())
            .spawn(move || {
                let mut sample_buf: Option<SampleBuffer<f32>> = None;
                let mut resample_frac = 0.0f64;
                let mut prev_l = 0.0f32;
                let mut prev_r = 0.0f32;
                let mut has_prev = false;

                loop {
                    if cancel.load(Ordering::Relaxed) {
                        break;
                    }

                    // Check for pending seek request or full PCM buffer backpressure
                    let (pending_seek, buffer_frames) = match worker_deck.lock() {
                        Ok(mut d) => (d.pending_seek_sec.take(), d.pcm.len() / 2),
                        Err(_) => break,
                    };

                    if let Some(seek_sec) = pending_seek {
                        let secs = seek_sec.max(0.0).floor() as u64;
                        let frac = seek_sec.max(0.0) - secs as f64;
                        if format
                            .seek(
                                SeekMode::Coarse,
                                SeekTo::Time {
                                    time: Time::new(secs, frac),
                                    track_id: Some(sym_track_id),
                                },
                            )
                            .is_ok()
                        {
                            decoder.reset();
                            resample_frac = 0.0;
                            has_prev = false;
                        }
                    }

                    if buffer_frames >= PCM_MAX_BUFFERED_FRAMES {
                        std::thread::sleep(Duration::from_millis(18));
                        continue;
                    }

                    let packet = match format.next_packet() {
                        Ok(pkt) => pkt,
                        Err(SymphoniaError::IoError(ref err))
                            if err.kind() == io::ErrorKind::UnexpectedEof =>
                        {
                            if let Ok(mut d) = worker_deck.lock() {
                                d.decoder_eof = true;
                            }
                            break;
                        }
                        Err(SymphoniaError::IoError(ref err))
                            if err.kind() == io::ErrorKind::Interrupted =>
                        {
                            break;
                        }
                        Err(SymphoniaError::ResetRequired) => {
                            decoder.reset();
                            continue;
                        }
                        Err(e) => {
                            if let Ok(mut d) = worker_deck.lock() {
                                d.decode_error = Some(e.to_string());
                                d.decoder_eof = true;
                            }
                            break;
                        }
                    };

                    if packet.track_id() != sym_track_id {
                        continue;
                    }

                    let decoded = match decoder.decode(&packet) {
                        Ok(buf) => buf,
                        Err(SymphoniaError::DecodeError(_)) => continue,
                        Err(SymphoniaError::IoError(_)) => break,
                        Err(_) => continue,
                    };

                    let spec = *decoded.spec();
                    let ch = spec.channels.count().max(1);
                    let in_sr = spec.rate.max(8000);
                    let frames = decoded.frames();
                    if frames == 0 {
                        continue;
                    }

                    let sbuf = sample_buf.get_or_insert_with(|| {
                        SampleBuffer::<f32>::new(decoded.capacity() as u64, spec)
                    });
                    if sbuf.capacity() < frames * ch {
                        *sbuf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
                    }
                    sbuf.copy_interleaved_ref(decoded);
                    let interleaved = sbuf.samples();

                    let mut out_chunk: Vec<f32> =
                        Vec::with_capacity(((frames as f64 * device_sr as f64 / in_sr as f64) as usize + 8) * 2);

                    if in_sr == device_sr {
                        for f in 0..frames {
                            let base = f * ch;
                            let l = interleaved[base];
                            let r = if ch >= 2 { interleaved[base + 1] } else { l };
                            out_chunk.push(l);
                            out_chunk.push(r);
                        }
                    } else {
                        let step = in_sr as f64 / device_sr as f64;
                        let mut pos = resample_frac;
                        while (pos as usize) < frames {
                            let idx = pos as usize;
                            let frac = (pos - idx as f64) as f32;
                            let (l0, r0) = if idx == 0 && has_prev {
                                (prev_l, prev_r)
                            } else {
                                let b0 = idx * ch;
                                let ll = interleaved[b0];
                                let rr = if ch >= 2 { interleaved[b0 + 1] } else { ll };
                                (ll, rr)
                            };
                            let next_idx = (idx + 1).min(frames - 1);
                            let b1 = next_idx * ch;
                            let l1 = interleaved[b1];
                            let r1 = if ch >= 2 { interleaved[b1 + 1] } else { l1 };
                            out_chunk.push(l0 + (l1 - l0) * frac);
                            out_chunk.push(r0 + (r1 - r0) * frac);
                            pos += step;
                        }
                        resample_frac = pos - frames as f64;
                        if resample_frac < 0.0 {
                            resample_frac = 0.0;
                        }
                        let last_base = (frames - 1) * ch;
                        prev_l = interleaved[last_base];
                        prev_r = if ch >= 2 {
                            interleaved[last_base + 1]
                        } else {
                            prev_l
                        };
                        has_prev = true;
                    }

                    if !out_chunk.is_empty() {
                        if let Ok(mut d) = worker_deck.lock() {
                            // Discard stale decoded samples if a seek arrived during decode
                            if d.pending_seek_sec.is_none() {
                                d.pcm.extend(out_chunk);
                            }
                        }
                    }
                }
            })
            .map_err(|e| format!("Failed to spawn decoder thread: {e}"))?;

        Ok((deck_arc, effective_duration))
    }

    pub async fn play_track_internal(
        &self,
        app: &AppHandle,
        req: NativePlayRequest,
        use_crossfade: bool,
    ) -> NativePlayResult {
        self.start_monitor(app);
        let device_sr = match self.ensure_audio_output() {
            Ok(sr) => sr,
            Err(e) => {
                return NativePlayResult {
                    ok: false,
                    fallback_reason: Some(e),
                    stream_info: None,
                    duration_sec: req.track.duration_sec,
                };
            }
        };

        let my_seq = match self.coord.lock() {
            Ok(mut c) => {
                c.load_seq += 1;
                c.load_seq
            }
            Err(_) => 0,
        };

        let initial_pos = req.initial_position_sec.unwrap_or(0.0).max(0.0);

        // Reuse preloaded standby deck if track matches and starting from 0
        let preloaded_match = if initial_pos < 0.5 && req.force_refresh != Some(true) {
            self.coord.lock().ok().and_then(|mut c| {
                if c.preloaded_track_id.as_deref() == Some(req.track.id.as_str()) {
                    let deck = c.preloaded_deck.take()?;
                    let info = c.preloaded_stream_info.take();
                    c.preloaded_track_id = None;
                    Some((deck, info))
                } else {
                    None
                }
            })
        } else {
            None
        };

        let (deck_arc, stream_info, effective_dur) = if let Some((deck, info)) = preloaded_match {
            let dur = deck
                .lock()
                .ok()
                .map(|g| g.duration_sec)
                .unwrap_or(req.track.duration_sec);
            (deck, info, dur)
        } else {
            let resolved_input = Self::resolve_input_for_track(
                app,
                &req.track,
                req.quality.as_deref(),
                req.resolved_proxy_url.as_deref(),
                req.force_refresh == Some(true),
            )
            .await;

            let (input, info) = match resolved_input {
                Ok(v) => v,
                Err(reason) => {
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(reason),
                        stream_info: None,
                        duration_sec: req.track.duration_sec,
                    };
                }
            };

            let app_clone = app.clone();
            let tid = req.track.id.clone();
            let fallback_dur = req.track.duration_sec;
            let spawned = tokio::task::spawn_blocking(move || {
                Self::spawn_decoder_for_input(
                    &app_clone,
                    input,
                    tid,
                    fallback_dur,
                    initial_pos,
                    device_sr,
                )
            })
            .await;

            let (deck, dur) = match spawned {
                Ok(Ok(v)) => v,
                Ok(Err(reason)) => {
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(reason),
                        stream_info: info,
                        duration_sec: req.track.duration_sec,
                    };
                }
                Err(e) => {
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(e.to_string()),
                        stream_info: info,
                        duration_sec: req.track.duration_sec,
                    };
                }
            };
            (deck, info, dur)
        };

        // Guard against superseded play requests
        let is_current = self
            .coord
            .lock()
            .map(|c| c.load_seq == my_seq)
            .unwrap_or(false);
        if !is_current {
            if let Ok(d) = deck_arc.lock() {
                d.cancel.store(true, Ordering::Relaxed);
            }
            return NativePlayResult {
                ok: false,
                fallback_reason: Some("SUPERSEDED".to_string()),
                stream_info: None,
                duration_sec: effective_dur,
            };
        }

        let crossfade_sec = self
            .coord
            .lock()
            .map(|c| if use_crossfade { c.crossfade_seconds } else { 0 })
            .unwrap_or(0);

        if let Ok(mut mix) = self.mixer.lock() {
            if crossfade_sec > 0 && mix.active_deck.is_some() && mix.is_playing {
                if let Some(old_out) = mix.outgoing_deck.take() {
                    if let Ok(g) = old_out.lock() {
                        g.cancel.store(true, Ordering::Relaxed);
                    }
                }
                mix.outgoing_deck = mix.active_deck.take();
                mix.crossfade_progress_frames = 0;
                mix.crossfade_total_frames = (crossfade_sec as u64) * (mix.device_sample_rate as u64);
            } else {
                if let Some(old) = mix.active_deck.take() {
                    if let Ok(g) = old.lock() {
                        g.cancel.store(true, Ordering::Relaxed);
                    }
                }
                if let Some(old_out) = mix.outgoing_deck.take() {
                    if let Ok(g) = old_out.lock() {
                        g.cancel.store(true, Ordering::Relaxed);
                    }
                }
                mix.crossfade_total_frames = 0;
                mix.crossfade_progress_frames = 0;
            }
            mix.active_deck = Some(deck_arc);
            mix.is_playing = true;
        }

        let (sb_enabled, sb_cats, video_id_for_sb) = match self.coord.lock() {
            Ok(mut c) => {
                c.active_mode = true;
                c.status = "playing".to_string();
                let mut updated_track = req.track.clone();
                if effective_dur > 0.5 {
                    updated_track.duration_sec = effective_dur;
                }
                if let Some(pos) = c.queue.iter().position(|t| t.id == updated_track.id) {
                    c.queue_index = pos;
                }
                c.active_track = Some(updated_track);
                c.active_stream_info = stream_info.clone();
                c.active_sponsor_segments.clear();
                c.skipped_sponsor_uuids.clear();
                c.last_skipped_sponsor = None;
                c.advancing_track = false;
                (
                    c.sponsor_block_enabled,
                    c.sponsor_block_categories.clone(),
                    req.track.external_video_id.clone(),
                )
            }
            Err(_) => (false, Vec::new(), None),
        };

        // Fetch SponsorBlock segments asynchronously in background
        if sb_enabled {
            if let Some(vid) = video_id_for_sb.filter(|v| !v.trim().is_empty()) {
                let app_sb = app.clone();
                let expected_tid = req.track.id.clone();
                tauri::async_runtime::spawn(async move {
                    let segments = app_sb
                        .state::<AudioStreamState>()
                        .fetch_sponsorblock_internal(&vid, &sb_cats)
                        .await;
                    let native = app_sb.state::<NativeAudioState>();
                    let changed = native
                        .coord
                        .lock()
                        .map(|mut c| {
                            if c.active_track.as_ref().map(|t| t.id.as_str())
                                == Some(expected_tid.as_str())
                            {
                                c.active_sponsor_segments = segments;
                                true
                            } else {
                                false
                            }
                        })
                        .unwrap_or(false);
                    if changed {
                        native.emit_state_if_awake(&app_sb, false, false);
                    }
                });
            }
        }

        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, true);

        NativePlayResult {
            ok: true,
            fallback_reason: None,
            stream_info,
            duration_sec: effective_dur,
        }
    }

    async fn on_monitor_tick(&self, app: &AppHandle) {
        let (is_active, is_playing, active_tid, sb_enabled, sb_segments, skipped_uuids, crossfade_sec, gapless, advancing) =
            match self.coord.lock() {
                Ok(c) => (
                    c.active_mode,
                    c.status == "playing",
                    c.active_track.as_ref().map(|t| t.id.clone()),
                    c.sponsor_block_enabled,
                    c.active_sponsor_segments.clone(),
                    c.skipped_sponsor_uuids.clone(),
                    c.crossfade_seconds,
                    c.gapless_enabled,
                    c.advancing_track,
                ),
                Err(_) => return,
            };

        if !is_active || active_tid.is_none() {
            return;
        }

        let (device_sr, deck_opt) = match self.mixer.lock() {
            Ok(m) => (m.device_sample_rate, m.active_deck.clone()),
            Err(_) => return,
        };

        let Some(deck_arc) = deck_opt else {
            return;
        };

        let (pos_sec, dur_sec, eof_reached) = match deck_arc.lock() {
            Ok(d) => (
                d.position_sec(device_sr),
                d.duration_sec,
                d.decoder_eof && d.pcm.len() < 2,
            ),
            Err(_) => return,
        };

        // 1. Autonomous SponsorBlock Auto-Skip inside Rust (works even while WebView2 sleeps in tray!)
        if is_playing && sb_enabled && !sb_segments.is_empty() {
            for seg in &sb_segments {
                if skipped_uuids.contains(&seg.uuid) {
                    continue;
                }
                if seg.end_sec - seg.start_sec < 0.4 {
                    continue;
                }
                if pos_sec >= seg.start_sec && pos_sec < seg.end_sec - 0.15 {
                    let target = if dur_sec > 0.0 {
                        seg.end_sec.min((dur_sec - 0.1).max(0.0))
                    } else {
                        seg.end_sec
                    };
                    if let Ok(mut c) = self.coord.lock() {
                        c.skipped_sponsor_uuids.insert(seg.uuid.clone());
                        c.last_skipped_sponsor = Some(seg.category.clone());
                    }
                    self.seek_internal(app, target);
                    break;
                }
            }
        }

        let remaining_sec = if dur_sec > 0.5 {
            (dur_sec - pos_sec).max(0.0)
        } else {
            999.0
        };

        // 2. Preload upcoming track when nearing track tail
        if is_playing && !advancing && (gapless || crossfade_sec > 0) {
            let preload_window = (crossfade_sec as f64 + 6.0).max(10.0);
            if remaining_sec <= preload_window && remaining_sec > 1.5 {
                self.maybe_preload_next(app);
            }
        }

        // 3. Auto-advance on crossfade window or EOF
        let should_crossfade_advance = is_playing
            && !advancing
            && crossfade_sec > 0
            && dur_sec > (crossfade_sec as f64 + 2.0)
            && remaining_sec <= (crossfade_sec as f64)
            && remaining_sec > 0.25;

        if !advancing && (eof_reached || should_crossfade_advance) {
            let reason = if should_crossfade_advance {
                "crossfade"
            } else {
                "ended"
            };
            self.advance_queue(app, 1, reason).await;
            return;
        }

        if is_playing {
            self.push_os_media_integrations(app, false);
            self.emit_state_if_awake(app, false, false);
        }
    }

    fn maybe_preload_next(&self, app: &AppHandle) {
        let next_candidate = self.coord.lock().ok().and_then(|mut c| {
            let next_idx = resolve_next_queue_index(
                c.queue.len(),
                c.queue_index,
                &c.repeat_mode,
                c.shuffle,
                &c.shuffled_order,
                1,
                "ended",
            )?;
            let next_track = c.queue.get(next_idx)?.clone();
            if c.preloaded_track_id.as_deref() == Some(next_track.id.as_str())
                || c.preloading_track_id.as_deref() == Some(next_track.id.as_str())
            {
                return None;
            }
            c.preloading_track_id = Some(next_track.id.clone());
            Some((next_track, c.audio_quality.clone()))
        });

        let Some((track, quality)) = next_candidate else {
            return;
        };

        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            let native = app_clone.state::<NativeAudioState>();
            let device_sr = native
                .mixer
                .lock()
                .map(|m| m.device_sample_rate)
                .unwrap_or(48_000);
            if let Ok((input, info)) =
                Self::resolve_input_for_track(&app_clone, &track, Some(&quality), None, false).await
            {
                let tid = track.id.clone();
                let dur = track.duration_sec;
                let app_for_dec = app_clone.clone();
                if let Ok(Ok((deck, _))) = tokio::task::spawn_blocking(move || {
                    Self::spawn_decoder_for_input(&app_for_dec, input, tid, dur, 0.0, device_sr)
                })
                .await
                {
                    if let Ok(mut c) = native.coord.lock() {
                        if let Some(old_pre) = c.preloaded_deck.take() {
                            if let Ok(g) = old_pre.lock() {
                                g.cancel.store(true, Ordering::Relaxed);
                            }
                        }
                        c.preloaded_track_id = Some(track.id.clone());
                        c.preloaded_deck = Some(deck);
                        c.preloaded_stream_info = info;
                        c.preloading_track_id = None;
                    }
                    return;
                }
            }
            if let Ok(mut c) = native.coord.lock() {
                if c.preloading_track_id.as_deref() == Some(track.id.as_str()) {
                    c.preloading_track_id = None;
                }
            };
        });
    }

    pub async fn advance_queue(&self, app: &AppHandle, delta: i32, reason: &str) {
        let next_info = match self.coord.lock() {
            Ok(mut c) => {
                if c.advancing_track {
                    return;
                }
                c.advancing_track = true;
                let idx_opt = resolve_next_queue_index(
                    c.queue.len(),
                    c.queue_index,
                    &c.repeat_mode,
                    c.shuffle,
                    &c.shuffled_order,
                    delta,
                    reason,
                );
                match idx_opt {
                    Some(idx) => {
                        let track = c.queue.get(idx).cloned();
                        track.map(|t| (idx, t, c.audio_quality.clone()))
                    }
                    None => None,
                }
            }
            Err(_) => return,
        };

        let Some((next_idx, next_track, quality)) = next_info else {
            // Reached end of queue with repeat off
            if let Ok(mut mix) = self.mixer.lock() {
                mix.is_playing = false;
            }
            if let Ok(mut c) = self.coord.lock() {
                c.status = "paused".to_string();
                c.advancing_track = false;
            }
            self.push_os_media_integrations(app, true);
            self.emit_state_if_awake(app, false, false);
            return;
        };

        if let Ok(mut c) = self.coord.lock() {
            c.queue_index = next_idx;
        }

        let res = self
            .play_track_internal(
                app,
                NativePlayRequest {
                    track: next_track.clone(),
                    initial_position_sec: Some(0.0),
                    quality: Some(quality),
                    resolved_proxy_url: None,
                    force_refresh: Some(false),
                },
                reason == "crossfade" || reason == "manual",
            )
            .await;

        if !res.ok {
            if let Ok(mut c) = self.coord.lock() {
                c.advancing_track = false;
                c.active_mode = false;
                c.status = "idle".to_string();
            }
            // Wake main WebView silently (staying hidden if in tray) so WebView/IFrame fallback takes over!
            crate::resume_main_webview(app, false);
            let _ = app.emit(
                "mussy:native-fallback-track",
                NativeFallbackTrackEvent {
                    track_id: next_track.id,
                    queue_index: next_idx,
                    reason: res
                        .fallback_reason
                        .unwrap_or_else(|| "NATIVE_UNAVAILABLE".to_string()),
                },
            );
        }
    }
}

pub fn resolve_next_queue_index(
    queue_len: usize,
    queue_index: usize,
    repeat_mode: &str,
    shuffle: bool,
    shuffled_order: &[usize],
    delta: i32,
    reason: &str,
) -> Option<usize> {
    if queue_len == 0 {
        return None;
    }
    if repeat_mode == "one" && reason == "ended" && delta > 0 {
        return Some(queue_index.min(queue_len - 1));
    }

    let order: Vec<usize> = if shuffle && shuffled_order.len() == queue_len {
        shuffled_order.to_vec()
    } else {
        (0..queue_len).collect()
    };

    let pos = order.iter().position(|&i| i == queue_index)?;
    if delta >= 0 {
        if pos + 1 < order.len() {
            Some(order[pos + 1])
        } else if repeat_mode == "all" {
            order.first().copied()
        } else {
            None
        }
    } else if pos > 0 {
        Some(order[pos - 1])
    } else if repeat_mode == "all" {
        order.last().copied()
    } else {
        Some(order[0])
    }
}

// -----------------------------------------------------------------------------
// Tauri Commands
// -----------------------------------------------------------------------------

#[tauri::command]
pub async fn native_audio_play_track(
    app: AppHandle,
    state: State<'_, NativeAudioState>,
    request: NativePlayRequest,
) -> Result<NativePlayResult, String> {
    Ok(state.play_track_internal(&app, request, false).await)
}

#[tauri::command]
pub async fn native_audio_pause(
    app: AppHandle,
    state: State<'_, NativeAudioState>,
) -> Result<(), String> {
    state.pause_internal(&app);
    Ok(())
}

#[tauri::command]
pub async fn native_audio_resume(
    app: AppHandle,
    state: State<'_, NativeAudioState>,
) -> Result<(), String> {
    state.resume_internal(&app);
    Ok(())
}

#[tauri::command]
pub async fn native_audio_stop(
    app: AppHandle,
    state: State<'_, NativeAudioState>,
) -> Result<(), String> {
    state.stop_internal(&app);
    Ok(())
}

#[tauri::command]
pub async fn native_audio_seek(
    app: AppHandle,
    state: State<'_, NativeAudioState>,
    position_sec: f64,
) -> Result<(), String> {
    state.seek_internal(&app, position_sec);
    Ok(())
}

#[tauri::command]
pub async fn native_audio_set_volume(
    state: State<'_, NativeAudioState>,
    volume: f32,
    is_muted: bool,
) -> Result<(), String> {
    if let Ok(mut mix) = state.mixer.lock() {
        mix.target_volume = volume.clamp(0.0, 1.0);
        mix.is_muted = is_muted;
    }
    Ok(())
}

#[tauri::command]
pub async fn native_audio_set_dsp(
    state: State<'_, NativeAudioState>,
    settings: NativeDspSettings,
) -> Result<(), String> {
    if let Ok(mut mix) = state.mixer.lock() {
        mix.soft_fade_enabled = settings.soft_fade_enabled;
        mix.dsp.update_settings(settings);
    }
    Ok(())
}

#[tauri::command]
pub async fn native_audio_sync_queue(
    state: State<'_, NativeAudioState>,
    payload: NativeQueueSyncPayload,
) -> Result<(), String> {
    if let Ok(mut c) = state.coord.lock() {
        c.queue = payload.queue;
        c.queue_index = payload.queue_index;
        c.repeat_mode = payload.repeat_mode;
        c.shuffle = payload.shuffle;
        c.shuffled_order = payload.shuffled_order;
        c.crossfade_seconds = payload.crossfade_seconds;
        c.gapless_enabled = payload.gapless_enabled;
        c.audio_quality = payload.audio_quality;
        c.sponsor_block_enabled = payload.sponsor_block_enabled;
        c.sponsor_block_categories = payload.sponsor_block_categories;
        c.discord_enabled = payload.discord_enabled;
    }
    Ok(())
}

#[tauri::command]
pub async fn native_audio_get_state(
    state: State<'_, NativeAudioState>,
) -> Result<NativeAudioEventPayload, String> {
    Ok(state.build_snapshot(true, false))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_queue_traversal_for_repeat_and_shuffle() {
        assert_eq!(
            resolve_next_queue_index(3, 0, "off", false, &[], 1, "ended"),
            Some(1)
        );
        assert_eq!(
            resolve_next_queue_index(3, 2, "off", false, &[], 1, "ended"),
            None
        );
        assert_eq!(
            resolve_next_queue_index(3, 2, "all", false, &[], 1, "ended"),
            Some(0)
        );
        assert_eq!(
            resolve_next_queue_index(3, 1, "one", false, &[], 1, "ended"),
            Some(1)
        );
        assert_eq!(
            resolve_next_queue_index(3, 1, "one", false, &[], 1, "manual"),
            Some(2)
        );
        // Shuffled order [2, 0, 1]
        assert_eq!(
            resolve_next_queue_index(3, 2, "off", true, &[2, 0, 1], 1, "ended"),
            Some(0)
        );
        assert_eq!(
            resolve_next_queue_index(3, 0, "off", true, &[2, 0, 1], -1, "manual"),
            Some(2)
        );
    }

    #[test]
    fn mixer_engine_crossfades_and_soft_mutes_without_nans() {
        let mut mix = MixerEngine::new(48_000);
        mix.soft_fade_enabled = false;
        mix.is_playing = true;
        mix.target_volume = 1.0;
        mix.current_volume = 1.0;

        let d1 = Arc::new(Mutex::new(DeckRuntime::new("t1".into(), 10.0, 0.0, 48_000)));
        let d2 = Arc::new(Mutex::new(DeckRuntime::new("t2".into(), 10.0, 0.0, 48_000)));
        {
            let mut g1 = d1.lock().unwrap();
            let mut g2 = d2.lock().unwrap();
            for _ in 0..200 {
                g1.pcm.push_back(0.6);
                g1.pcm.push_back(0.6);
                g2.pcm.push_back(0.4);
                g2.pcm.push_back(0.4);
            }
        }
        mix.active_deck = Some(d2);
        mix.outgoing_deck = Some(d1);
        mix.crossfade_total_frames = 100;
        mix.crossfade_progress_frames = 0;

        for _ in 0..120 {
            let (l, r) = mix.render_stereo_frame();
            assert!(l.is_finite() && r.is_finite());
        }
        assert!(mix.outgoing_deck.is_none());
    }
}
