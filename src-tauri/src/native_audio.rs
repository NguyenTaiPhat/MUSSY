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
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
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
const HTTP_MAX_FULL_BODY_BYTES: usize = 64 * 1024 * 1024;
const PCM_MAX_BUFFERED_FRAMES: usize = 48_000 * 2; // ~2s stereo f32 ring (~768 KB)
const MONITOR_INTERVAL_MS: u64 = 200;

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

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
    #[serde(default)]
    pub initial_position_sec: Option<f64>,
    #[serde(default)]
    pub quality: Option<String>,
    #[serde(default)]
    pub resolved_proxy_url: Option<String>,
    #[serde(default)]
    pub force_refresh: Option<bool>,
    #[serde(default)]
    pub use_crossfade: Option<bool>,
    #[serde(default)]
    pub queue_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativePlayResult {
    pub ok: bool,
    pub fallback_reason: Option<String>,
    pub stream_info: Option<ResolvedAudioStream>,
    pub duration_sec: f64,
    pub load_seq: u64,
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
    #[serde(default)]
    pub sleep_after_track: Option<bool>,
    #[serde(default)]
    pub sleep_timer_ends_at: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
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
    pub load_seq: u64,
    pub pending_track_id: Option<String>,
    pub transition_reason: Option<String>,
    pub sleep_timer_triggered: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeFallbackTrackEvent {
    pub track_id: String,
    pub queue_index: usize,
    pub reason: String,
}

/// Bounded LRU chunked HTTP Range reader implementing `symphonia::core::io::MediaSource`.
/// Streams audio incrementally (~6 MB ceiling) with instant random-access seek support,
/// short-chunk recovery, HTTP 200 full-body fallback, cancellable I/O, and transient retries.
struct HttpRangeMediaSource {
    url: String,
    user_agent: String,
    client: reqwest::Client,
    rt_handle: tokio::runtime::Handle,
    pos: u64,
    total_len: u64,
    cache: HashMap<u64, Vec<u8>>,
    cache_order: VecDeque<u64>,
    full_body: Option<Vec<u8>>,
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
            full_body: None,
            cancel,
        };

        // Prime first chunk and determine exact total byte length if unknown
        let first_end = if src.total_len > 0 {
            (HTTP_CHUNK_BYTES - 1).min(src.total_len - 1)
        } else {
            HTTP_CHUNK_BYTES - 1
        };

        let (bytes, discovered_total, status) = src
            .fetch_range(0, first_end)
            .map_err(|e| format!("Stream open failed: {e}"))?;
        if status == 200 && bytes.len() as u64 > HTTP_CHUNK_BYTES {
            // Upstream ignored Range header and sent the full payload
            src.total_len = bytes.len() as u64;
            src.full_body = Some(bytes);
        } else {
            if let Some(total) = discovered_total {
                src.total_len = total;
            } else if src.total_len == 0 && (status == 200 || (bytes.len() as u64) < HTTP_CHUNK_BYTES) {
                src.total_len = bytes.len() as u64;
            }
            src.store_chunk(0, bytes);
        }
        Ok(src)
    }

    fn fetch_range(&self, start: u64, end: u64) -> io::Result<(Vec<u8>, Option<u64>, u16)> {
        let retry_delays_ms = [0u64, 150, 350];
        let mut last_err: Option<io::Error> = None;

        for (attempt, &delay_ms) in retry_delays_ms.iter().enumerate() {
            if self.cancel.load(Ordering::Relaxed) {
                return Err(io::Error::new(io::ErrorKind::Interrupted, "cancelled"));
            }
            if delay_ms > 0 {
                let mut waited = 0u64;
                while waited < delay_ms {
                    if self.cancel.load(Ordering::Relaxed) {
                        return Err(io::Error::new(io::ErrorKind::Interrupted, "cancelled"));
                    }
                    let step = 40u64.min(delay_ms - waited);
                    std::thread::sleep(Duration::from_millis(step));
                    waited += step;
                }
            }

            let client = self.client.clone();
            let url = self.url.clone();
            let ua = self.user_agent.clone();
            let cancel = Arc::clone(&self.cancel);

            let res = self.rt_handle.block_on(async move {
                let cancel_fut = async {
                    loop {
                        if cancel.load(Ordering::Relaxed) {
                            break;
                        }
                        tokio::time::sleep(Duration::from_millis(40)).await;
                    }
                };
                let req_fut = async {
                    let resp = client
                        .get(&url)
                        .header(USER_AGENT, &ua)
                        .header(RANGE, format!("bytes={start}-{end}"))
                        .timeout(Duration::from_secs(12))
                        .send()
                        .await
                        .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?;

                    let status = resp.status().as_u16();
                    if status == 416 {
                        return Ok((Vec::new(), None, 416u16));
                    }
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
                        .and_then(|(_, tot)| {
                            let t = tot.trim();
                            if t == "*" { None } else { t.parse::<u64>().ok() }
                        })
                        .or_else(|| if status == 200 { resp.content_length() } else { None });
                    let data = resp
                        .bytes()
                        .await
                        .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?
                        .to_vec();
                    if data.len() > HTTP_MAX_FULL_BODY_BYTES {
                        return Err(io::Error::new(
                            io::ErrorKind::InvalidData,
                            "HTTP body exceeds safety cap",
                        ));
                    }
                    Ok((data, total, status))
                };

                tokio::select! {
                    _ = cancel_fut => Err(io::Error::new(io::ErrorKind::Interrupted, "cancelled")),
                    out = req_fut => out,
                }
            });

            match res {
                Ok(ok) => return Ok(ok),
                Err(err) if err.kind() == io::ErrorKind::Interrupted => return Err(err),
                Err(err) => {
                    let msg = err.to_string();
                    let retryable = attempt + 1 < retry_delays_ms.len()
                        && !msg.contains("HTTP 403")
                        && !msg.contains("HTTP 404")
                        && !msg.contains("HTTP 410");
                    last_err = Some(err);
                    if !retryable {
                        break;
                    }
                }
            }
        }

        Err(last_err.unwrap_or_else(|| io::Error::new(io::ErrorKind::Other, "range fetch failed")))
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
        if self.full_body.is_some() || self.cache.contains_key(&chunk_idx) {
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
        let (bytes, total, status) = self.fetch_range(start, end)?;
        if status == 416 {
            if self.total_len == 0 {
                self.total_len = start;
            }
            return Ok(());
        }
        if status == 200 {
            // Upstream ignored Range header and returned the entire resource from byte 0
            self.total_len = bytes.len() as u64;
            self.full_body = Some(bytes);
            self.cache.clear();
            self.cache_order.clear();
            return Ok(());
        }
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

        if let Some(ref body) = self.full_body {
            let p = self.pos as usize;
            if p >= body.len() {
                return Ok(0);
            }
            let to_copy = (body.len() - p).min(buf.len());
            buf[..to_copy].copy_from_slice(&body[p..p + to_copy]);
            self.pos += to_copy as u64;
            return Ok(to_copy);
        }

        let chunk_idx = self.pos / HTTP_CHUNK_BYTES;
        let offset = (self.pos % HTTP_CHUNK_BYTES) as usize;
        self.ensure_chunk(chunk_idx)?;

        if let Some(ref body) = self.full_body {
            let p = self.pos as usize;
            if p >= body.len() {
                return Ok(0);
            }
            let to_copy = (body.len() - p).min(buf.len());
            buf[..to_copy].copy_from_slice(&body[p..p + to_copy]);
            self.pos += to_copy as u64;
            return Ok(to_copy);
        }

        // If a previous range request returned a short partial chunk before EOF, fetch the missing tail
        let needs_tail = self
            .cache
            .get(&chunk_idx)
            .map(|c| offset >= c.len())
            .unwrap_or(false);
        if needs_tail {
            if self.total_len > 0 && self.pos >= self.total_len {
                return Ok(0);
            }
            let chunk_end = (chunk_idx + 1) * HTTP_CHUNK_BYTES - 1;
            let req_end = if self.total_len > 0 {
                chunk_end.min(self.total_len - 1)
            } else {
                chunk_end
            };
            if self.pos > req_end {
                return Ok(0);
            }
            let (extra, total, status) = self.fetch_range(self.pos, req_end)?;
            if status == 416 || extra.is_empty() {
                if self.total_len == 0 {
                    self.total_len = self.pos;
                }
                return Ok(0);
            }
            if status == 200 {
                self.total_len = extra.len() as u64;
                let p = self.pos as usize;
                let to_copy = extra.len().saturating_sub(p).min(buf.len());
                if to_copy > 0 {
                    buf[..to_copy].copy_from_slice(&extra[p..p + to_copy]);
                    self.pos += to_copy as u64;
                }
                self.full_body = Some(extra);
                self.cache.clear();
                self.cache_order.clear();
                return Ok(to_copy);
            }
            if let Some(t) = total {
                if t > self.total_len {
                    self.total_len = t;
                }
            }
            if let Some(existing) = self.cache.get_mut(&chunk_idx) {
                if existing.len() == offset {
                    existing.extend_from_slice(&extra);
                } else {
                    let to_copy = extra.len().min(buf.len());
                    buf[..to_copy].copy_from_slice(&extra[..to_copy]);
                    self.pos += to_copy as u64;
                    return Ok(to_copy);
                }
            }
        }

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
        self.pos = if self.total_len > 0 {
            (next as u64).min(self.total_len)
        } else {
            next as u64
        };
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

#[derive(Clone)]
struct DeckHandle {
    runtime: Arc<Mutex<DeckRuntime>>,
    cancel: Arc<AtomicBool>,
}

impl DeckHandle {
    fn new(runtime: DeckRuntime) -> Self {
        let cancel = Arc::clone(&runtime.cancel);
        Self {
            runtime: Arc::new(Mutex::new(runtime)),
            cancel,
        }
    }

    fn cancel(&self) {
        self.cancel.store(true, Ordering::Relaxed);
    }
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
    active_deck: Option<DeckHandle>,
    outgoing_deck: Option<DeckHandle>,
    crossfade_progress_frames: u64,
    crossfade_total_frames: u64,
    crossfade_wait_frames: u64,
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
            crossfade_wait_frames: 0,
            is_playing: false,
            target_volume: 0.85,
            current_volume: 0.85,
            is_muted: false,
            soft_fade_enabled: true,
            pause_fade: 0.0,
            dsp: NativeDspProcessor::new(device_sample_rate),
        }
    }

    fn reconfigure_sample_rate(&mut self, sample_rate: u32) {
        if self.device_sample_rate == sample_rate {
            return;
        }
        let saved_dsp = self.dsp.settings();
        self.device_sample_rate = sample_rate;
        let mut next_dsp = NativeDspProcessor::new(sample_rate);
        next_dsp.update_settings(saved_dsp);
        self.dsp = next_dsp;
    }

    fn render_stereo_frame(&mut self) -> (f32, f32) {
        let target_fade = if self.is_playing { 1.0f32 } else { 0.0f32 };
        let fade_step = if self.soft_fade_enabled {
            1.0 / (0.120 * self.device_sample_rate as f32).max(1.0)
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
            // Wait briefly for incoming deck's first PCM packet before fading outgoing deck out
            let mut hold_waiting = false;
            if self.crossfade_progress_frames == 0 {
                let incoming_ready = self
                    .active_deck
                    .as_ref()
                    .and_then(|d| d.runtime.try_lock().ok().map(|g| g.pcm.len() >= 2 || g.decoder_eof))
                    .unwrap_or(true);
                let max_wait = (self.device_sample_rate as u64) * 2;
                if !incoming_ready && self.crossfade_wait_frames < max_wait {
                    self.crossfade_wait_frames += 1;
                    hold_waiting = true;
                    active_gain = 0.0;
                    outgoing_gain = 1.0;
                }
            }

            if !hold_waiting {
                let ratio = (self.crossfade_progress_frames as f32
                    / self.crossfade_total_frames as f32)
                    .clamp(0.0, 1.0);
                let angle = ratio * std::f32::consts::FRAC_PI_2;
                active_gain = angle.sin();
                outgoing_gain = angle.cos();
                self.crossfade_progress_frames += 1;
                if self.crossfade_progress_frames >= self.crossfade_total_frames {
                    if let Some(out) = self.outgoing_deck.take() {
                        // Lock-free atomic cancel on real-time WASAPI callback thread
                        out.cancel();
                    }
                    self.crossfade_total_frames = 0;
                    self.crossfade_progress_frames = 0;
                    self.crossfade_wait_frames = 0;
                }
            }
        }

        if active_gain > 0.0005 {
            if let Some(ref deck_handle) = self.active_deck {
                if let Ok(mut deck) = deck_handle.runtime.try_lock() {
                    if deck.pcm.len() >= 2 {
                        let dl = deck.pcm.pop_front().unwrap_or(0.0);
                        let dr = deck.pcm.pop_front().unwrap_or(0.0);
                        deck.played_frames += 1;
                        l += dl * active_gain;
                        r += dr * active_gain;
                    }
                }
            }
        }

        let mut outgoing_exhausted = false;
        if outgoing_gain > 0.0005 {
            if let Some(ref out_handle) = self.outgoing_deck {
                if let Ok(mut out_deck) = out_handle.runtime.try_lock() {
                    if out_deck.pcm.len() >= 2 {
                        let ol = out_deck.pcm.pop_front().unwrap_or(0.0);
                        let or = out_deck.pcm.pop_front().unwrap_or(0.0);
                        out_deck.played_frames += 1;
                        l += ol * outgoing_gain;
                        r += or * outgoing_gain;
                    } else if out_deck.decoder_eof {
                        outgoing_exhausted = true;
                    }
                }
            }
        }
        if outgoing_exhausted {
            if let Some(out) = self.outgoing_deck.take() {
                out.cancel();
            }
            self.crossfade_total_frames = 0;
            self.crossfade_progress_frames = 0;
            self.crossfade_wait_frames = 0;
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
    pending_track_id: Option<String>,
    pending_queue_index: Option<usize>,
    pause_requested_seq: Option<u64>,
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
    sleep_after_track: bool,
    sleep_timer_ends_at: Option<u64>,
    sleep_timer_triggered: bool,
    last_transition_reason: Option<String>,
    preloaded_track_id: Option<String>,
    preloaded_deck: Option<DeckHandle>,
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
            pending_track_id: None,
            pending_queue_index: None,
            pause_requested_seq: None,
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
            sleep_after_track: false,
            sleep_timer_ends_at: None,
            sleep_timer_triggered: false,
            last_transition_reason: None,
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

impl CoordinatorState {
    fn cancel_and_clear_preload(&mut self) {
        if let Some(pd) = self.preloaded_deck.take() {
            pd.cancel();
        }
        self.preloaded_track_id = None;
        self.preloaded_stream_info = None;
        self.preloading_track_id = None;
    }
}

pub struct NativeAudioState {
    mixer: Arc<Mutex<MixerEngine>>,
    output: Mutex<Option<OutputStreamHolder>>,
    output_broken: Arc<AtomicBool>,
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
            output_broken: Arc::new(AtomicBool::new(false)),
            coord: Arc::new(Mutex::new(CoordinatorState::default())),
            main_suspended,
            monitor_started: AtomicBool::new(false),
            position_epoch: AtomicU64::new(0),
        }
    }

    pub fn is_native_active(&self) -> bool {
        self.coord
            .lock()
            .map(|c| c.active_mode && (c.active_track.is_some() || c.pending_track_id.is_some()))
            .unwrap_or(false)
    }

    fn ensure_audio_output(&self) -> Result<u32, String> {
        let mut guard = self.output.lock().map_err(|_| "Output lock poisoned".to_string())?;
        if self.output_broken.swap(false, Ordering::SeqCst) {
            // Drop dead WASAPI stream so we transparently rebuild on current default device
            *guard = None;
        }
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
            // Preserve ALL user Sound Studio DSP settings across sample-rate reconfiguration
            mix.reconfigure_sample_rate(sample_rate);
        }

        let mixer_ref = Arc::clone(&self.mixer);
        let broken_flag = Arc::clone(&self.output_broken);
        let err_fn = move |err| {
            eprintln!("[native_audio] output stream error (marking for rebuild): {err}");
            broken_flag.store(true, Ordering::SeqCst);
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
                d.runtime
                    .lock()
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
                load_seq: 0,
                pending_track_id: None,
                transition_reason: None,
                sleep_timer_triggered: false,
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
            load_seq: c.load_seq,
            pending_track_id: c.pending_track_id.clone(),
            transition_reason: c.last_transition_reason.clone(),
            sleep_timer_triggered: c.sleep_timer_triggered,
        }
    }

    pub fn emit_state_if_awake(&self, app: &AppHandle, is_resync: bool, track_changed: bool) {
        if !is_resync && self.main_suspended.load(Ordering::SeqCst) {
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
            "play" => {
                let currently_playing = self
                    .coord
                    .lock()
                    .map(|c| c.status == "playing" || c.status == "loading")
                    .unwrap_or(false);
                if !currently_playing {
                    self.resume_internal(app);
                }
                true
            }
            "pause" | "stop" => {
                let currently_playing = self
                    .coord
                    .lock()
                    .map(|c| c.status == "playing" || c.status == "loading")
                    .unwrap_or(false);
                if currently_playing {
                    self.pause_internal(app);
                }
                true
            }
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
                    s.advance_queue(&h, 1, "manual", false).await;
                });
                true
            }
            "prev" | "previous" => {
                let snap = self.build_snapshot(false, false);
                if snap.position_sec > 3.0 {
                    self.seek_internal(app, 0.0);
                } else {
                    let h = app.clone();
                    tauri::async_runtime::spawn(async move {
                        let s = h.state::<NativeAudioState>();
                        s.advance_queue(&h, -1, "manual", false).await;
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
            if c.pending_track_id.is_some() {
                c.pause_requested_seq = Some(c.load_seq);
            }
            if c.active_mode && (c.active_track.is_some() || c.pending_track_id.is_some()) {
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
            c.pause_requested_seq = None;
            c.sleep_timer_triggered = false;
            if c.active_mode && c.active_track.is_some() {
                c.status = "playing".to_string();
            }
        }
        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, false);
    }

    fn stop_mixer_decks(&self, reset_dsp: bool) {
        if let Ok(mut mix) = self.mixer.lock() {
            mix.is_playing = false;
            if let Some(d) = mix.active_deck.take() {
                d.cancel();
            }
            if let Some(d) = mix.outgoing_deck.take() {
                d.cancel();
            }
            mix.crossfade_total_frames = 0;
            mix.crossfade_progress_frames = 0;
            mix.crossfade_wait_frames = 0;
            if reset_dsp {
                mix.dsp.reset_tails();
            }
        }
    }

    pub fn stop_internal(&self, app: &AppHandle) {
        self.stop_mixer_decks(true);
        if let Ok(mut c) = self.coord.lock() {
            c.load_seq += 1;
            c.active_mode = false;
            c.status = "idle".to_string();
            c.active_track = None;
            c.pending_track_id = None;
            c.pending_queue_index = None;
            c.pause_requested_seq = None;
            c.active_stream_info = None;
            c.active_sponsor_segments.clear();
            c.skipped_sponsor_uuids.clear();
            c.last_skipped_sponsor = None;
            c.advancing_track = false;
            c.sleep_timer_triggered = false;
            c.last_transition_reason = None;
            c.cancel_and_clear_preload();
        }
        self.emit_state_if_awake(app, false, false);
    }

    pub fn seek_internal(&self, app: &AppHandle, target_sec: f64) {
        let safe_target = if target_sec.is_finite() {
            target_sec.max(0.0)
        } else {
            0.0
        };
        if let Ok(mut mix) = self.mixer.lock() {
            // Seeking cancels any in-progress outgoing crossfade tail cleanly
            if let Some(out) = mix.outgoing_deck.take() {
                out.cancel();
            }
            mix.crossfade_total_frames = 0;
            mix.crossfade_progress_frames = 0;
            mix.crossfade_wait_frames = 0;
            mix.dsp.reset_tails();

            let sr = mix.device_sample_rate;
            if let Some(ref deck_handle) = mix.active_deck {
                if let Ok(mut deck) = deck_handle.runtime.lock() {
                    let clamped = if deck.duration_sec > 0.0 {
                        safe_target.min(deck.duration_sec)
                    } else {
                        safe_target
                    };
                    deck.pending_seek_sec = Some(clamped);
                    deck.pcm.clear();
                    deck.played_frames = (clamped * sr as f64).round() as u64;
                    deck.decoder_eof = false;
                    deck.decode_error = None;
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
                return Err("NATIVE_RESOLVE_FAILED".to_string());
            }
        }

        // 4. External HTTPS direct audio URL (e.g. Jamendo/CC0 MP3/M4A/FLAC)
        if let Some(ref ext_url) = track.external_stream_url {
            if ext_url.starts_with("https://") {
                let lower_path = Url::parse(ext_url)
                    .map(|u| u.path().to_ascii_lowercase())
                    .unwrap_or_default();
                let mime_type = if lower_path.ends_with(".m4a") || lower_path.ends_with(".mp4") || lower_path.ends_with(".aac") {
                    "audio/mp4"
                } else if lower_path.ends_with(".flac") {
                    "audio/flac"
                } else if lower_path.ends_with(".ogg") {
                    "audio/ogg"
                } else if lower_path.ends_with(".wav") {
                    "audio/wav"
                } else {
                    "audio/mpeg"
                };
                return Ok((
                    OpenAudioInput::HttpStream {
                        url: ext_url.clone(),
                        user_agent: "Mussy/1.0 (https://github.com/NguyenTaiPhat/MUSSY)".to_string(),
                        mime_type: mime_type.to_string(),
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
        cancel: Arc<AtomicBool>,
    ) -> Result<(DeckHandle, f64), String> {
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
        let time_base = codec_params.time_base;

        let src_sr = codec_params.sample_rate.unwrap_or(44_100);
        let probed_dur = match (codec_params.n_frames, time_base) {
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

        let mut start_pos_sec = initial_position_sec;
        if initial_position_sec > 0.25 {
            let secs = initial_position_sec.floor() as u64;
            let frac = initial_position_sec - secs as f64;
            let seek_res = format
                .seek(
                    SeekMode::Accurate,
                    SeekTo::Time {
                        time: Time::new(secs, frac),
                        track_id: Some(sym_track_id),
                    },
                )
                .or_else(|_| {
                    format.seek(
                        SeekMode::Coarse,
                        SeekTo::Time {
                            time: Time::new(secs, frac),
                            track_id: Some(sym_track_id),
                        },
                    )
                });
            if let Ok(seeked) = seek_res {
                decoder.reset();
                if let Some(tb) = time_base {
                    let t = tb.calc_time(seeked.actual_ts);
                    start_pos_sec = (t.seconds as f64 + t.frac).max(0.0);
                }
            } else {
                start_pos_sec = 0.0;
            }
        }

        let mut deck_runtime = DeckRuntime::new(
            track_id,
            effective_duration,
            start_pos_sec,
            device_sr,
        );
        deck_runtime.cancel = Arc::clone(&cancel);
        let deck_handle = DeckHandle::new(deck_runtime);
        let worker_deck = Arc::clone(&deck_handle.runtime);

        std::thread::Builder::new()
            .name("mussy-audio-decoder".to_string())
            .spawn(move || {
                let mut sample_buf: Option<SampleBuffer<f32>> = None;
                let mut resample_frac = 0.0f64;
                let mut prev_l = 0.0f32;
                let mut prev_r = 0.0f32;
                let mut has_prev = false;
                let mut at_eof = false;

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
                        at_eof = false;
                        let secs = seek_sec.max(0.0).floor() as u64;
                        let frac = seek_sec.max(0.0) - secs as f64;
                        let seek_res = format
                            .seek(
                                SeekMode::Accurate,
                                SeekTo::Time {
                                    time: Time::new(secs, frac),
                                    track_id: Some(sym_track_id),
                                },
                            )
                            .or_else(|_| {
                                format.seek(
                                    SeekMode::Coarse,
                                    SeekTo::Time {
                                        time: Time::new(secs, frac),
                                        track_id: Some(sym_track_id),
                                    },
                                )
                            });
                        if let Ok(seeked) = seek_res {
                            decoder.reset();
                            resample_frac = 0.0;
                            has_prev = false;
                            if let Ok(mut d) = worker_deck.lock() {
                                d.decoder_eof = false;
                                d.decode_error = None;
                                if d.pending_seek_sec.is_none() {
                                    if let Some(tb) = time_base {
                                        let t = tb.calc_time(seeked.actual_ts);
                                        let actual_sec = (t.seconds as f64 + t.frac).max(0.0);
                                        d.played_frames =
                                            (actual_sec * device_sr as f64).round() as u64;
                                    }
                                }
                            }
                        } else if let Ok(mut d) = worker_deck.lock() {
                            d.decoder_eof = false;
                        }
                    }

                    // Stay parked after EOF so seeks in the final 2s or Repeat-One revive seamlessly
                    if at_eof {
                        std::thread::sleep(Duration::from_millis(20));
                        continue;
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
                            at_eof = true;
                            continue;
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
                            at_eof = true;
                            continue;
                        }
                    };

                    if packet.track_id() != sym_track_id {
                        continue;
                    }

                    let decoded = match decoder.decode(&packet) {
                        Ok(buf) => buf,
                        Err(SymphoniaError::DecodeError(_)) => continue,
                        Err(SymphoniaError::IoError(ref err))
                            if err.kind() == io::ErrorKind::Interrupted =>
                        {
                            break;
                        }
                        Err(SymphoniaError::IoError(ref err))
                            if err.kind() == io::ErrorKind::UnexpectedEof =>
                        {
                            if let Ok(mut d) = worker_deck.lock() {
                                d.decoder_eof = true;
                            }
                            at_eof = true;
                            continue;
                        }
                        Err(SymphoniaError::IoError(e)) => {
                            if let Ok(mut d) = worker_deck.lock() {
                                d.decode_error = Some(e.to_string());
                                d.decoder_eof = true;
                            }
                            at_eof = true;
                            continue;
                        }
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

                    let mut out_chunk: Vec<f32> = Vec::with_capacity(
                        ((frames as f64 * device_sr as f64 / in_sr as f64) as usize + 8) * 2,
                    );
                    resample_interleaved_packet(
                        interleaved,
                        ch,
                        frames,
                        in_sr,
                        device_sr,
                        &mut resample_frac,
                        &mut prev_l,
                        &mut prev_r,
                        &mut has_prev,
                        &mut out_chunk,
                    );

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

        Ok((deck_handle, effective_duration))
    }

    pub async fn play_track_internal(
        &self,
        app: &AppHandle,
        req: NativePlayRequest,
        use_crossfade_arg: bool,
        transition_reason: Option<String>,
    ) -> NativePlayResult {
        self.start_monitor(app);
        let use_crossfade = use_crossfade_arg || req.use_crossfade == Some(true);

        let (my_seq, effective_crossfade_sec) = match self.coord.lock() {
            Ok(mut c) => {
                c.load_seq += 1;
                let seq = c.load_seq;
                c.pending_track_id = Some(req.track.id.clone());
                c.pending_queue_index = req.queue_index;
                c.pause_requested_seq = None;
                c.sleep_timer_triggered = false;
                // Evict stale preloaded deck if it doesn't match the requested track
                if c.preloaded_track_id.as_deref() != Some(req.track.id.as_str()) {
                    c.cancel_and_clear_preload();
                }
                let cf = if use_crossfade { c.crossfade_seconds } else { 0 };
                if cf == 0 {
                    c.status = "loading".to_string();
                }
                (seq, cf)
            }
            Err(_) => (0, 0),
        };

        // For non-crossfade track switches, immediately silence old audio so stale ticks/audio never bleed
        if effective_crossfade_sec == 0 {
            self.stop_mixer_decks(true);
        }

        let device_sr = match self.ensure_audio_output() {
            Ok(sr) => sr,
            Err(e) => {
                self.cleanup_failed_load(app, my_seq);
                return NativePlayResult {
                    ok: false,
                    fallback_reason: Some(e),
                    stream_info: None,
                    duration_sec: req.track.duration_sec,
                    load_seq: my_seq,
                };
            }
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

        let (deck_handle, stream_info, effective_dur) = if let Some((deck, info)) = preloaded_match {
            let dur = deck
                .runtime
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

            // Abort early if superseded during network resolve
            if !self.is_load_seq_current(my_seq) {
                return NativePlayResult {
                    ok: false,
                    fallback_reason: Some("SUPERSEDED".to_string()),
                    stream_info: None,
                    duration_sec: req.track.duration_sec,
                    load_seq: my_seq,
                };
            }

            let (input, info) = match resolved_input {
                Ok(v) => v,
                Err(reason) => {
                    self.cleanup_failed_load(app, my_seq);
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(reason),
                        stream_info: None,
                        duration_sec: req.track.duration_sec,
                        load_seq: my_seq,
                    };
                }
            };

            let app_clone = app.clone();
            let tid = req.track.id.clone();
            let fallback_dur = req.track.duration_sec;
            let cancel_token = Arc::new(AtomicBool::new(false));
            let spawn_cancel = Arc::clone(&cancel_token);
            let spawned = tokio::task::spawn_blocking(move || {
                Self::spawn_decoder_for_input(
                    &app_clone,
                    input,
                    tid,
                    fallback_dur,
                    initial_pos,
                    device_sr,
                    spawn_cancel,
                )
            })
            .await;

            let (deck, dur) = match spawned {
                Ok(Ok(v)) => v,
                Ok(Err(reason)) => {
                    cancel_token.store(true, Ordering::Relaxed);
                    if !self.is_load_seq_current(my_seq) {
                        return NativePlayResult {
                            ok: false,
                            fallback_reason: Some("SUPERSEDED".to_string()),
                            stream_info: None,
                            duration_sec: req.track.duration_sec,
                            load_seq: my_seq,
                        };
                    }
                    self.cleanup_failed_load(app, my_seq);
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(reason),
                        stream_info: info,
                        duration_sec: req.track.duration_sec,
                        load_seq: my_seq,
                    };
                }
                Err(e) => {
                    cancel_token.store(true, Ordering::Relaxed);
                    if !self.is_load_seq_current(my_seq) {
                        return NativePlayResult {
                            ok: false,
                            fallback_reason: Some("SUPERSEDED".to_string()),
                            stream_info: None,
                            duration_sec: req.track.duration_sec,
                            load_seq: my_seq,
                        };
                    }
                    self.cleanup_failed_load(app, my_seq);
                    return NativePlayResult {
                        ok: false,
                        fallback_reason: Some(e.to_string()),
                        stream_info: info,
                        duration_sec: req.track.duration_sec,
                        load_seq: my_seq,
                    };
                }
            };
            (deck, info, dur)
        };

        // Guard against superseded play requests
        if !self.is_load_seq_current(my_seq) {
            deck_handle.cancel();
            return NativePlayResult {
                ok: false,
                fallback_reason: Some("SUPERSEDED".to_string()),
                stream_info: None,
                duration_sec: effective_dur,
                load_seq: my_seq,
            };
        }

        let (crossfade_sec, start_paused) = self
            .coord
            .lock()
            .map(|c| {
                (
                    if use_crossfade { c.crossfade_seconds } else { 0 },
                    c.pause_requested_seq == Some(my_seq),
                )
            })
            .unwrap_or((0, false));

        if let Ok(mut mix) = self.mixer.lock() {
            if crossfade_sec > 0 && !start_paused && mix.active_deck.is_some() && mix.is_playing {
                if let Some(old_out) = mix.outgoing_deck.take() {
                    old_out.cancel();
                }
                mix.outgoing_deck = mix.active_deck.take();
                mix.crossfade_progress_frames = 0;
                mix.crossfade_wait_frames = 0;
                mix.crossfade_total_frames = (crossfade_sec as u64) * (mix.device_sample_rate as u64);
            } else {
                if let Some(old) = mix.active_deck.take() {
                    old.cancel();
                }
                if let Some(old_out) = mix.outgoing_deck.take() {
                    old_out.cancel();
                }
                mix.crossfade_total_frames = 0;
                mix.crossfade_progress_frames = 0;
                mix.crossfade_wait_frames = 0;
                mix.dsp.reset_tails();
            }
            mix.active_deck = Some(deck_handle);
            mix.is_playing = !start_paused;
        }

        let (sb_enabled, sb_cats, video_id_for_sb) = match self.coord.lock() {
            Ok(mut c) => {
                c.active_mode = true;
                c.status = if start_paused {
                    "paused".to_string()
                } else {
                    "playing".to_string()
                };
                c.pending_track_id = None;
                c.pending_queue_index = None;
                c.pause_requested_seq = None;
                c.last_transition_reason = transition_reason;
                let mut updated_track = req.track.clone();
                if effective_dur > 0.5 {
                    updated_track.duration_sec = effective_dur;
                }
                // Preserve exact queueIndex for duplicate track IDs in queue
                if let Some(req_idx) = req.queue_index {
                    if c.queue.get(req_idx).map(|t| t.id.as_str()) == Some(updated_track.id.as_str()) {
                        c.queue_index = req_idx;
                    } else if let Some(pos) = c.queue.iter().position(|t| t.id == updated_track.id) {
                        c.queue_index = pos;
                    }
                } else if c.queue.get(c.queue_index).map(|t| t.id.as_str())
                    != Some(updated_track.id.as_str())
                {
                    if let Some(pos) = c.queue.iter().position(|t| t.id == updated_track.id) {
                        c.queue_index = pos;
                    }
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
                Self::spawn_sponsorblock_fetch(app, req.track.id.clone(), vid, sb_cats);
            }
        }

        self.push_os_media_integrations(app, true);
        self.emit_state_if_awake(app, false, true);

        NativePlayResult {
            ok: true,
            fallback_reason: None,
            stream_info,
            duration_sec: effective_dur,
            load_seq: my_seq,
        }
    }

    fn is_load_seq_current(&self, seq: u64) -> bool {
        self.coord
            .lock()
            .map(|c| c.load_seq == seq)
            .unwrap_or(false)
    }

    fn cleanup_failed_load(&self, app: &AppHandle, my_seq: u64) {
        let should_cleanup = self
            .coord
            .lock()
            .map(|mut c| {
                if c.load_seq != my_seq {
                    return false;
                }
                c.pending_track_id = None;
                c.pending_queue_index = None;
                c.pause_requested_seq = None;
                c.advancing_track = false;
                c.active_mode = false;
                c.status = "idle".to_string();
                c.active_track = None;
                c.active_stream_info = None;
                c.active_sponsor_segments.clear();
                c.skipped_sponsor_uuids.clear();
                c.last_skipped_sponsor = None;
                true
            })
            .unwrap_or(false);
        if should_cleanup {
            self.stop_mixer_decks(true);
            self.emit_state_if_awake(app, false, false);
        }
    }

    fn spawn_sponsorblock_fetch(
        app: &AppHandle,
        expected_tid: String,
        vid: String,
        sb_cats: Vec<String>,
    ) {
        let app_sb = app.clone();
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

    async fn on_monitor_tick(&self, app: &AppHandle) {
        let (
            is_active,
            is_playing,
            active_tid,
            has_pending,
            sb_enabled,
            sb_segments,
            skipped_uuids,
            crossfade_sec,
            gapless,
            advancing,
            repeat_mode,
            sleep_after_track,
            sleep_timer_ends_at,
            has_distinct_next,
            queue_index,
        ) = match self.coord.lock() {
            Ok(c) => {
                let next_idx = resolve_next_queue_index(
                    c.queue.len(),
                    c.queue_index,
                    &c.repeat_mode,
                    c.shuffle,
                    &c.shuffled_order,
                    1,
                    "ended",
                );
                let distinct_next = next_idx
                    .and_then(|idx| c.queue.get(idx))
                    .map(|next_t| {
                        c.active_track
                            .as_ref()
                            .map(|cur| cur.id != next_t.id || next_idx != Some(c.queue_index))
                            .unwrap_or(true)
                    })
                    .unwrap_or(false);
                (
                    c.active_mode,
                    c.status == "playing",
                    c.active_track.as_ref().map(|t| t.id.clone()),
                    c.pending_track_id.is_some(),
                    c.sponsor_block_enabled,
                    c.active_sponsor_segments.clone(),
                    c.skipped_sponsor_uuids.clone(),
                    c.crossfade_seconds,
                    c.gapless_enabled,
                    c.advancing_track,
                    c.repeat_mode.clone(),
                    c.sleep_after_track,
                    c.sleep_timer_ends_at,
                    distinct_next,
                    c.queue_index,
                )
            }
            Err(_) => return,
        };

        if !is_active || active_tid.is_none() || has_pending {
            return;
        }

        // Auto-recover WASAPI stream after headphone/Bluetooth device switch
        if is_playing && self.output_broken.load(Ordering::SeqCst) {
            let _ = self.ensure_audio_output();
        }

        // Enforce timed sleep timer even while WebView2 sleeps in Tray
        if is_playing {
            if let Some(ends_at_ms) = sleep_timer_ends_at {
                if now_epoch_ms() >= ends_at_ms {
                    if let Ok(mut mix) = self.mixer.lock() {
                        mix.is_playing = false;
                    }
                    if let Ok(mut c) = self.coord.lock() {
                        c.sleep_timer_ends_at = None;
                        c.status = "paused".to_string();
                        c.sleep_timer_triggered = true;
                    }
                    self.push_os_media_integrations(app, true);
                    self.emit_state_if_awake(app, false, false);
                    return;
                }
            }
        }

        let (device_sr, deck_opt) = match self.mixer.lock() {
            Ok(m) => (m.device_sample_rate, m.active_deck.clone()),
            Err(_) => return,
        };

        let Some(deck_handle) = deck_opt else {
            return;
        };

        let (pos_sec, dur_sec, eof_reached, decode_err) = match deck_handle.runtime.lock() {
            Ok(d) => (
                d.position_sec(device_sr),
                d.duration_sec,
                d.decoder_eof && d.pcm.len() < 2,
                if d.pcm.len() < 2 {
                    d.decode_error.clone()
                } else {
                    None
                },
            ),
            Err(_) => return,
        };

        // Surface mid-track decode/network errors as fallback instead of silently skipping via fake EOF
        if let Some(err_msg) = decode_err {
            eprintln!("[native_audio] mid-track decode error -> fallback: {err_msg}");
            if let Some(tid) = active_tid {
                self.stop_mixer_decks(true);
                if let Ok(mut c) = self.coord.lock() {
                    c.active_mode = false;
                    c.status = "idle".to_string();
                    c.active_track = None;
                    c.advancing_track = false;
                }
                crate::resume_main_webview(app, false);
                let _ = app.emit(
                    "mussy:native-fallback-track",
                    NativeFallbackTrackEvent {
                        track_id: tid,
                        queue_index,
                        reason: "NATIVE_DECODE_ERROR".to_string(),
                    },
                );
            }
            return;
        }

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

        // 2. Preload upcoming track when nearing track tail (skip when repeat-one or sleep-after-track)
        if is_playing
            && !advancing
            && repeat_mode != "one"
            && !sleep_after_track
            && has_distinct_next
            && (gapless || crossfade_sec > 0)
        {
            let preload_window = (crossfade_sec as f64 + 6.0).max(10.0);
            if remaining_sec <= preload_window && remaining_sec > 1.5 {
                self.maybe_preload_next(app);
            }
        }

        // 3. Handle Sleep-After-Track and Repeat-One cleanly at real EOF (never cut off early by crossfade!)
        if eof_reached && !advancing {
            if sleep_after_track {
                if let Ok(mut mix) = self.mixer.lock() {
                    mix.is_playing = false;
                }
                if let Ok(mut c) = self.coord.lock() {
                    c.sleep_after_track = false;
                    c.status = "paused".to_string();
                    c.sleep_timer_triggered = true;
                }
                self.push_os_media_integrations(app, true);
                self.emit_state_if_awake(app, false, false);
                return;
            }
            if repeat_mode == "one" {
                self.seek_internal(app, 0.0);
                return;
            }
        }

        // 4. Auto-advance on crossfade window (ONLY when a distinct next track exists) or EOF
        let should_crossfade_advance = is_playing
            && !advancing
            && crossfade_sec > 0
            && repeat_mode != "one"
            && !sleep_after_track
            && has_distinct_next
            && dur_sec > (crossfade_sec as f64 + 2.0)
            && remaining_sec <= (crossfade_sec as f64)
            && remaining_sec > 0.25;

        if !advancing && (eof_reached || should_crossfade_advance) {
            let reason = if should_crossfade_advance {
                "crossfade"
            } else {
                "ended"
            };
            if let Ok(mut c) = self.coord.lock() {
                if c.advancing_track {
                    return;
                }
                c.advancing_track = true;
            }
            // Spawn off the 200ms monitor loop so network/probe never freezes progress/SMTC ticks
            let h = app.clone();
            tauri::async_runtime::spawn(async move {
                let s = h.state::<NativeAudioState>();
                s.advance_queue(&h, 1, reason, true).await;
            });
            return;
        }

        if is_playing {
            self.push_os_media_integrations(app, false);
            self.emit_state_if_awake(app, false, false);
        }
    }

    fn maybe_preload_next(&self, app: &AppHandle) {
        let next_candidate = self.coord.lock().ok().and_then(|mut c| {
            if c.repeat_mode == "one" || c.sleep_after_track {
                return None;
            }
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
            if c.active_track.as_ref().map(|t| t.id.as_str()) == Some(next_track.id.as_str()) {
                return None;
            }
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
                let cancel_tok = Arc::new(AtomicBool::new(false));
                let spawn_cancel = Arc::clone(&cancel_tok);
                if let Ok(Ok((deck, _))) = tokio::task::spawn_blocking(move || {
                    Self::spawn_decoder_for_input(
                        &app_for_dec,
                        input,
                        tid,
                        dur,
                        0.0,
                        device_sr,
                        spawn_cancel,
                    )
                })
                .await
                {
                    let mut keep = false;
                    if let Ok(mut c) = native.coord.lock() {
                        // Re-validate that native playback is active and this track is STILL next up
                        let still_next = c.active_mode
                            && c.preloading_track_id.as_deref() == Some(track.id.as_str())
                            && resolve_next_queue_index(
                                c.queue.len(),
                                c.queue_index,
                                &c.repeat_mode,
                                c.shuffle,
                                &c.shuffled_order,
                                1,
                                "ended",
                            )
                            .and_then(|idx| c.queue.get(idx))
                            .map(|t| t.id.as_str())
                                == Some(track.id.as_str());
                        if still_next {
                            if let Some(old_pre) = c.preloaded_deck.take() {
                                old_pre.cancel();
                            }
                            c.preloaded_track_id = Some(track.id.clone());
                            c.preloaded_deck = Some(deck.clone());
                            c.preloaded_stream_info = info;
                            c.preloading_track_id = None;
                            keep = true;
                        } else if c.preloading_track_id.as_deref() == Some(track.id.as_str()) {
                            c.preloading_track_id = None;
                        }
                    }
                    if !keep {
                        deck.cancel();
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

    pub async fn advance_queue(
        &self,
        app: &AppHandle,
        delta: i32,
        reason: &str,
        already_marked_advancing: bool,
    ) {
        let is_manual = reason == "manual";
        let decision = match self.coord.lock() {
            Ok(mut c) => {
                if !already_marked_advancing {
                    // Auto-advances deduplicate, while manual Next/Prev can supersede rapid skips
                    if !is_manual && c.advancing_track {
                        return;
                    }
                    c.advancing_track = true;
                }
                let base_index = c.pending_queue_index.unwrap_or(c.queue_index);
                // Pressing Previous at index 0 with repeat != "all" restarts current track (no self-crossfade)
                if delta < 0 && c.repeat_mode != "all" {
                    let order: Vec<usize> = if c.shuffle && c.shuffled_order.len() == c.queue.len() {
                        c.shuffled_order.clone()
                    } else {
                        (0..c.queue.len()).collect()
                    };
                    if order.iter().position(|&i| i == base_index) == Some(0) {
                        c.advancing_track = false;
                        return self.seek_internal(app, 0.0);
                    }
                }
                let idx_opt = resolve_next_queue_index(
                    c.queue.len(),
                    base_index,
                    &c.repeat_mode,
                    c.shuffle,
                    &c.shuffled_order,
                    delta,
                    reason,
                );
                match idx_opt {
                    Some(idx) => c.queue.get(idx).cloned().map(|t| {
                        c.pending_queue_index = Some(idx);
                        (idx, t, c.audio_quality.clone(), c.crossfade_seconds)
                    }),
                    None => None,
                }
            }
            Err(_) => return,
        };

        let Some((next_idx, next_track, quality, crossfade_sec)) = decision else {
            // Reached end of queue with repeat off
            if let Ok(mut mix) = self.mixer.lock() {
                mix.is_playing = false;
            }
            if let Ok(mut c) = self.coord.lock() {
                c.status = "paused".to_string();
                c.advancing_track = false;
                c.pending_queue_index = None;
            }
            self.push_os_media_integrations(app, true);
            self.emit_state_if_awake(app, false, false);
            return;
        };

        let use_crossfade =
            reason == "crossfade" || (reason == "manual" && delta > 0 && crossfade_sec > 0);
        let res = self
            .play_track_internal(
                app,
                NativePlayRequest {
                    track: next_track.clone(),
                    initial_position_sec: Some(0.0),
                    quality: Some(quality),
                    resolved_proxy_url: None,
                    force_refresh: Some(false),
                    use_crossfade: Some(use_crossfade),
                    queue_index: Some(next_idx),
                },
                use_crossfade,
                Some(reason.to_string()),
            )
            .await;

        if !res.ok {
            // CRITICAL: Never wipe state or emit fallback when superseded by a newer track switch
            if res.fallback_reason.as_deref() == Some("SUPERSEDED") {
                return;
            }
            // Real failure: `play_track_internal` already stopped mixer decks & cleared active_mode
            crate::resume_main_webview(app, false);
            let _ = app.emit(
                "mussy:native-fallback-track",
                NativeFallbackTrackEvent {
                    track_id: next_track.id,
                    queue_index: next_idx,
                    reason: res
                        .fallback_reason
                        .unwrap_or_else(|| "NATIVE_RESOLVE_FAILED".to_string()),
                },
            );
        }
    }
}

fn resample_interleaved_packet(
    interleaved: &[f32],
    ch: usize,
    frames: usize,
    in_sr: u32,
    device_sr: u32,
    resample_frac: &mut f64,
    prev_l: &mut f32,
    prev_r: &mut f32,
    has_prev: &mut bool,
    out_chunk: &mut Vec<f32>,
) {
    if frames == 0 || ch == 0 {
        return;
    }
    if in_sr == device_sr {
        for f in 0..frames {
            let base = f * ch;
            let l = interleaved[base];
            let r = if ch >= 2 { interleaved[base + 1] } else { l };
            out_chunk.push(l);
            out_chunk.push(r);
        }
        return;
    }

    let step = in_sr as f64 / device_sr.max(1) as f64;
    let use_prev = *has_prev;
    let v_len = if use_prev { frames + 1 } else { frames };
    let limit = (v_len - 1) as f64;
    let mut pos = *resample_frac;

    let read_virt = |virt_idx: usize| -> (f32, f32) {
        if use_prev {
            if virt_idx == 0 {
                (*prev_l, *prev_r)
            } else {
                let base = (virt_idx - 1) * ch;
                let l = interleaved[base];
                let r = if ch >= 2 { interleaved[base + 1] } else { l };
                (l, r)
            }
        } else {
            let base = virt_idx * ch;
            let l = interleaved[base];
            let r = if ch >= 2 { interleaved[base + 1] } else { l };
            (l, r)
        }
    };

    while pos < limit {
        let i0 = pos.floor() as usize;
        let i1 = i0 + 1;
        let frac = (pos - i0 as f64) as f32;
        let (l0, r0) = read_virt(i0);
        let (l1, r1) = read_virt(i1);
        out_chunk.push(l0 + (l1 - l0) * frac);
        out_chunk.push(r0 + (r1 - r0) * frac);
        pos += step;
    }

    *resample_frac = (pos - limit).max(0.0);
    let last_base = (frames - 1) * ch;
    *prev_l = interleaved[last_base];
    *prev_r = if ch >= 2 {
        interleaved[last_base + 1]
    } else {
        *prev_l
    };
    *has_prev = true;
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
    if repeat_mode == "one" && (reason == "ended" || reason == "crossfade") && delta > 0 {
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
    let use_cf = request.use_crossfade == Some(true);
    let reason = if use_cf {
        Some("crossfade".to_string())
    } else {
        Some("manual".to_string())
    };
    Ok(state.play_track_internal(&app, request, use_cf, reason).await)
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
    app: AppHandle,
    state: State<'_, NativeAudioState>,
    payload: NativeQueueSyncPayload,
) -> Result<(), String> {
    let mut refetch_sb: Option<(String, String, Vec<String>)> = None;

    if let Ok(mut c) = state.coord.lock() {
        let sb_changed = c.sponsor_block_enabled != payload.sponsor_block_enabled
            || c.sponsor_block_categories != payload.sponsor_block_categories;
        let quality_changed = c.audio_quality != payload.audio_quality;

        // Guard queue_index so syncing a new queue doesn't prematurely shift the active playing
        // track's index to a different track while a load is pending or before play_track arrives.
        let resolved_queue_index = if c.active_mode && c.pending_track_id.is_none() {
            if let Some(ref active) = c.active_track {
                if payload.queue.get(payload.queue_index).map(|t| t.id.as_str())
                    == Some(active.id.as_str())
                {
                    payload.queue_index
                } else if let Some(pos) = payload.queue.iter().position(|t| t.id == active.id) {
                    pos
                } else {
                    payload.queue_index
                }
            } else {
                payload.queue_index
            }
        } else {
            payload.queue_index
        };

        c.queue = payload.queue;
        c.queue_index = resolved_queue_index;
        c.repeat_mode = payload.repeat_mode;
        c.shuffle = payload.shuffle;
        c.shuffled_order = payload.shuffled_order;
        c.crossfade_seconds = payload.crossfade_seconds;
        c.gapless_enabled = payload.gapless_enabled;
        c.audio_quality = payload.audio_quality;
        c.sponsor_block_enabled = payload.sponsor_block_enabled;
        c.sponsor_block_categories = payload.sponsor_block_categories;
        c.discord_enabled = payload.discord_enabled;
        if let Some(sleep_after) = payload.sleep_after_track {
            c.sleep_after_track = sleep_after;
        }
        c.sleep_timer_ends_at = payload
            .sleep_timer_ends_at
            .filter(|v| v.is_finite() && *v > 0.0)
            .map(|v| v.round() as u64);
        if !c.sleep_after_track && c.sleep_timer_ends_at.is_none() {
            c.sleep_timer_triggered = false;
        }

        // Invalidate preloaded deck whenever upcoming track or audio quality changed
        let expected_next_id = if c.repeat_mode == "one" || c.sleep_after_track {
            None
        } else {
            resolve_next_queue_index(
                c.queue.len(),
                c.queue_index,
                &c.repeat_mode,
                c.shuffle,
                &c.shuffled_order,
                1,
                "ended",
            )
            .and_then(|idx| c.queue.get(idx))
            .map(|t| t.id.clone())
        };
        if quality_changed
            || (c.preloaded_track_id.is_some() && c.preloaded_track_id != expected_next_id)
            || (c.preloading_track_id.is_some() && c.preloading_track_id != expected_next_id)
        {
            c.cancel_and_clear_preload();
        }

        if sb_changed {
            c.active_sponsor_segments.clear();
            c.skipped_sponsor_uuids.clear();
            c.last_skipped_sponsor = None;
            if c.sponsor_block_enabled {
                if let Some(ref active) = c.active_track {
                    if let Some(ref vid) = active.external_video_id {
                        if !vid.trim().is_empty() {
                            refetch_sb = Some((
                                active.id.clone(),
                                vid.clone(),
                                c.sponsor_block_categories.clone(),
                            ));
                        }
                    }
                }
            }
        }
    }

    if let Some((tid, vid, cats)) = refetch_sb {
        NativeAudioState::spawn_sponsorblock_fetch(&app, tid, vid, cats);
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
        // Repeat One MUST also repeat (never skip!) if reason is "crossfade"
        assert_eq!(
            resolve_next_queue_index(3, 1, "one", false, &[], 1, "crossfade"),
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
    fn mixer_engine_crossfades_waits_for_incoming_pcm_and_cancels_lock_free() {
        let mut mix = MixerEngine::new(48_000);
        mix.soft_fade_enabled = false;
        mix.is_playing = true;
        mix.target_volume = 1.0;
        mix.current_volume = 1.0;

        let d1 = DeckHandle::new(DeckRuntime::new("t1".into(), 10.0, 0.0, 48_000));
        let d2 = DeckHandle::new(DeckRuntime::new("t2".into(), 10.0, 0.0, 48_000));
        {
            let mut g1 = d1.runtime.lock().unwrap();
            for _ in 0..250 {
                g1.pcm.push_back(0.6);
                g1.pcm.push_back(0.6);
            }
        }
        mix.active_deck = Some(d2.clone());
        mix.outgoing_deck = Some(d1.clone());
        mix.crossfade_total_frames = 100;
        mix.crossfade_progress_frames = 0;

        // While incoming deck has 0 PCM frames, crossfade must hold at progress 0 & play outgoing at full gain
        for _ in 0..20 {
            let (l, r) = mix.render_stereo_frame();
            assert!(l > 0.5 && r > 0.5);
        }
        assert_eq!(mix.crossfade_progress_frames, 0);

        // Once incoming PCM arrives, crossfade advances cleanly and cancels outgoing via atomic
        {
            let mut g2 = d2.runtime.lock().unwrap();
            for _ in 0..200 {
                g2.pcm.push_back(0.4);
                g2.pcm.push_back(0.4);
            }
        }
        for _ in 0..120 {
            let (l, r) = mix.render_stereo_frame();
            assert!(l.is_finite() && r.is_finite());
        }
        assert!(mix.outgoing_deck.is_none());
        assert!(d1.cancel.load(Ordering::Relaxed));
    }

    #[test]
    fn mixer_reconfigure_sample_rate_preserves_dsp_settings() {
        let mut mix = MixerEngine::new(48_000);
        let mut s = NativeDspSettings::default();
        s.eight_d_enabled = true;
        s.reverb_enabled = true;
        s.reverb_preset = "cathedral".to_string();
        s.delay_enabled = true;
        s.delay_time_ms = 350.0;
        s.spatial_enabled = true;
        s.spatial_width = 1.75;
        s.balance = -0.3;
        s.loudness_enabled = true;
        s.preamp_db = -2.5;
        s.bands[0] = 5.0;
        mix.dsp.update_settings(s);

        // Simulate Windows WASAPI device running at 44.1kHz or 96kHz
        mix.reconfigure_sample_rate(44_100);
        let kept = mix.dsp.settings();
        assert!(kept.eight_d_enabled);
        assert!(kept.reverb_enabled);
        assert_eq!(kept.reverb_preset, "cathedral");
        assert!(kept.delay_enabled);
        assert_eq!(kept.delay_time_ms, 350.0);
        assert!(kept.spatial_enabled);
        assert_eq!(kept.spatial_width, 1.75);
        assert_eq!(kept.balance, -0.3);
        assert!(kept.loudness_enabled);
        assert_eq!(kept.preamp_db, -2.5);
        assert_eq!(kept.bands[0], 5.0);
    }

    #[test]
    fn resampler_44100_to_48000_has_zero_packet_boundary_discontinuity() {
        let in_sr = 44_100u32;
        let out_sr = 48_000u32;
        let freq = 440.0f64;
        let packet_frames = 1024usize;
        let total_packets = 20usize;

        let mut frac = 0.0f64;
        let mut prev_l = 0.0f32;
        let mut prev_r = 0.0f32;
        let mut has_prev = false;
        let mut output = Vec::new();

        for p in 0..total_packets {
            let mut pkt = Vec::with_capacity(packet_frames * 2);
            for i in 0..packet_frames {
                let sample_idx = (p * packet_frames + i) as f64;
                let v = (2.0 * std::f64::consts::PI * freq * sample_idx / in_sr as f64).sin() as f32 * 0.5;
                pkt.push(v);
                pkt.push(-v);
            }
            resample_interleaved_packet(
                &pkt,
                2,
                packet_frames,
                in_sr,
                out_sr,
                &mut frac,
                &mut prev_l,
                &mut prev_r,
                &mut has_prev,
                &mut output,
            );
        }

        // Max per-sample delta of a 0.5-amp 440Hz sine at 48kHz is 0.5 * 2*pi*440/48000 ≈ 0.0288.
        // Any skipped/repeated packet-boundary sample would jump > 0.055!
        let mut max_step = 0.0f32;
        let out_frames = output.len() / 2;
        assert!(out_frames > 20_000);
        for f in 1..out_frames {
            let dl = (output[f * 2] - output[(f - 1) * 2]).abs();
            let dr = (output[f * 2 + 1] - output[(f - 1) * 2 + 1]).abs();
            max_step = max_step.max(dl).max(dr);
        }
        assert!(
            max_step < 0.035,
            "resampler discontinuity detected across packet boundary: max_step={max_step}"
        );
    }

    #[test]
    fn serde_camel_case_roundtrip_matches_ts_contract() {
        let play_req_json = r#"{
            "track": {
                "id": "ytm-abc",
                "title": "Test Song",
                "artistName": "Artist",
                "albumTitle": "Album",
                "coverUrl": "https://example.com/a.jpg",
                "durationSec": 210.5,
                "audioSourceType": "youtube_embed",
                "sourceProvider": "youtube_music",
                "externalVideoId": "abc12345678",
                "externalStreamUrl": null,
                "audioPath": null
            },
            "initialPositionSec": 12.5,
            "quality": "high_aac",
            "forceRefresh": true,
            "useCrossfade": true,
            "queueIndex": 3
        }"#;
        let req: NativePlayRequest = serde_json::from_str(play_req_json).expect("NativePlayRequest");
        assert_eq!(req.use_crossfade, Some(true));
        assert_eq!(req.queue_index, Some(3));
        assert_eq!(req.force_refresh, Some(true));

        let queue_sync_json = r#"{
            "queue": [],
            "queueIndex": 2,
            "repeatMode": "all",
            "shuffle": true,
            "shuffledOrder": [2, 0, 1],
            "crossfadeSeconds": 5,
            "gaplessEnabled": true,
            "audioQuality": "high_opus",
            "sponsorBlockEnabled": true,
            "sponsorBlockCategories": ["sponsor", "intro"],
            "discordEnabled": true,
            "sleepAfterTrack": true,
            "sleepTimerEndsAt": 1735521000000
        }"#;
        let q: NativeQueueSyncPayload =
            serde_json::from_str(queue_sync_json).expect("NativeQueueSyncPayload");
        assert_eq!(q.sleep_after_track, Some(true));
        assert_eq!(q.sleep_timer_ends_at, Some(1735521000000.0));

        let ev = NativeAudioEventPayload {
            active: true,
            track_id: Some("ytm-abc".into()),
            queue_index: 3,
            status: "playing".into(),
            position_sec: 42.0,
            duration_sec: 210.0,
            buffered_sec: 44.0,
            stream_info: None,
            sponsor_segments: Vec::new(),
            last_skipped_sponsor: None,
            is_resync: false,
            track_changed: true,
            load_seq: 7,
            pending_track_id: None,
            transition_reason: Some("crossfade".into()),
            sleep_timer_triggered: false,
        };
        let serialized = serde_json::to_value(&ev).expect("serialize NativeAudioEventPayload");
        assert_eq!(serialized["loadSeq"], 7);
        assert_eq!(serialized["queueIndex"], 3);
        assert_eq!(serialized["transitionReason"], "crossfade");
        assert_eq!(serialized["sleepTimerTriggered"], false);
        assert!(serialized.get("pendingTrackId").is_some());

        let res = NativePlayResult {
            ok: false,
            fallback_reason: Some("NATIVE_RESOLVE_FAILED".into()),
            stream_info: None,
            duration_sec: 210.0,
            load_seq: 7,
        };
        let res_val = serde_json::to_value(&res).expect("serialize NativePlayResult");
        assert_eq!(res_val["loadSeq"], 7);
        assert_eq!(res_val["fallbackReason"], "NATIVE_RESOLVE_FAILED");
    }

    #[test]
    fn decoder_thread_stays_alive_after_eof_and_revives_on_seek() {
        // Build a minimal valid 48kHz stereo 16-bit PCM WAV (~0.1s = 4800 frames) in memory
        let sample_rate = 48_000u32;
        let frames = 4800u32;
        let data_bytes = frames * 4;
        let mut wav = Vec::with_capacity(44 + data_bytes as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&2u16.to_le_bytes()); // stereo
        wav.extend_from_slice(&sample_rate.to_le_bytes());
        wav.extend_from_slice(&(sample_rate * 4).to_le_bytes());
        wav.extend_from_slice(&4u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_bytes.to_le_bytes());
        for i in 0..frames {
            let s = ((i as f32 * 0.05).sin() * 12_000.0) as i16;
            wav.extend_from_slice(&s.to_le_bytes());
            wav.extend_from_slice(&s.to_le_bytes());
        }

        let tmp = std::env::temp_dir().join("mussy_test_eof_seek.wav");
        std::fs::write(&tmp, &wav).expect("write temp wav");

        // Probe & decode with Symphonia using the same EOF-parked seek pattern
        let mut hint = Hint::new();
        hint.with_extension("wav");
        let file = File::open(&tmp).expect("open temp wav");
        let mss = MediaSourceStream::new(Box::new(file), Default::default());
        let probed = symphonia::default::get_probe()
            .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
            .expect("probe wav");
        let mut format = probed.format;
        let track = format.tracks().iter().find(|t| t.codec_params.codec != CODEC_TYPE_NULL).unwrap();
        let tid = track.id;
        let mut decoder = symphonia::default::get_codecs()
            .make(&track.codec_params, &DecoderOptions::default())
            .unwrap();

        let deck = DeckHandle::new(DeckRuntime::new("wav-1".into(), 0.1, 0.0, sample_rate));
        let worker_deck = Arc::clone(&deck.runtime);
        let cancel = Arc::clone(&deck.cancel);

        let handle = std::thread::spawn(move || {
            let mut at_eof = false;
            let mut sample_buf: Option<SampleBuffer<f32>> = None;
            loop {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                let pending = worker_deck.lock().unwrap().pending_seek_sec.take();
                if let Some(sec) = pending {
                    at_eof = false;
                    let _ = format.seek(
                        SeekMode::Accurate,
                        SeekTo::Time { time: Time::new(sec as u64, 0.0), track_id: Some(tid) },
                    );
                    decoder.reset();
                    worker_deck.lock().unwrap().decoder_eof = false;
                }
                if at_eof {
                    std::thread::sleep(Duration::from_millis(5));
                    continue;
                }
                match format.next_packet() {
                    Ok(pkt) => {
                        if let Ok(decoded) = decoder.decode(&pkt) {
                            let spec = *decoded.spec();
                            let sbuf = sample_buf.get_or_insert_with(|| SampleBuffer::<f32>::new(decoded.capacity() as u64, spec));
                            sbuf.copy_interleaved_ref(decoded);
                            worker_deck.lock().unwrap().pcm.extend(sbuf.samples().iter().copied());
                        }
                    }
                    Err(SymphoniaError::IoError(ref e)) if e.kind() == io::ErrorKind::UnexpectedEof => {
                        worker_deck.lock().unwrap().decoder_eof = true;
                        at_eof = true;
                    }
                    Err(_) => break,
                }
            }
        });

        // 1. Wait until initial pass reaches EOF
        for _ in 0..100 {
            if deck.runtime.lock().unwrap().decoder_eof {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        assert!(deck.runtime.lock().unwrap().decoder_eof);
        assert!(deck.runtime.lock().unwrap().pcm.len() >= 4800 * 2);

        // 2. Drain PCM & seek back to 0.0 AFTER EOF -> parked thread must revive and refill PCM!
        {
            let mut g = deck.runtime.lock().unwrap();
            g.pcm.clear();
            g.pending_seek_sec = Some(0.0);
            g.decoder_eof = false;
        }
        for _ in 0..100 {
            if deck.runtime.lock().unwrap().pcm.len() >= 4800 * 2 {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        assert!(
            deck.runtime.lock().unwrap().pcm.len() >= 4800 * 2,
            "decoder thread did not revive on seek after EOF"
        );

        deck.cancel();
        let _ = handle.join();
        let _ = std::fs::remove_file(&tmp);
    }

    #[test]
    fn coordinator_preload_clear_cancels_standby_deck_atomically() {
        let mut c = CoordinatorState::default();
        let standby = DeckHandle::new(DeckRuntime::new("next-1".into(), 180.0, 0.0, 48_000));
        c.preloaded_track_id = Some("next-1".into());
        c.preloaded_deck = Some(standby.clone());
        c.preloading_track_id = Some("next-2".into());

        c.cancel_and_clear_preload();
        assert!(standby.cancel.load(Ordering::Relaxed));
        assert!(c.preloaded_deck.is_none());
        assert!(c.preloaded_track_id.is_none());
        assert!(c.preloading_track_id.is_none());
    }

    #[test]
    fn sleep_timer_triggered_persists_across_resync_snapshots_until_cleared() {
        let state = NativeAudioState::new(Arc::new(AtomicBool::new(false)));
        {
            let mut c = state.coord.lock().unwrap();
            c.active_mode = true;
            c.status = "paused".to_string();
            c.sleep_after_track = false;
            c.sleep_timer_ends_at = None;
            c.sleep_timer_triggered = true;
        }

        // Pre-thaw resync, 140ms delayed resync, and explicit native_audio_get_state() must ALL observe true
        let s1 = state.build_snapshot(true, false);
        let s2 = state.build_snapshot(true, false);
        let s3 = state.build_snapshot(false, false);
        assert!(s1.sleep_timer_triggered);
        assert!(s2.sleep_timer_triggered);
        assert!(s3.sleep_timer_triggered);

        // Once TS syncs cleared sleep flags (or playback resumes/starts/stops), flag resets cleanly
        {
            let mut c = state.coord.lock().unwrap();
            if !c.sleep_after_track && c.sleep_timer_ends_at.is_none() {
                c.sleep_timer_triggered = false;
            }
        }
        assert!(!state.build_snapshot(true, false).sleep_timer_triggered);
    }
}
