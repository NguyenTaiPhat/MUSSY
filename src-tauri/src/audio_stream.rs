use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use percent_encoding::{percent_decode_str, utf8_percent_encode, NON_ALPHANUMERIC};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, COOKIE, ORIGIN, RANGE, REFERER, USER_AGENT};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{http, AppHandle, Manager, State, UriSchemeResponder};
use url::Url;

const MAX_PROXY_CHUNK_BYTES: u64 = 2 * 1024 * 1024;
const MAX_FULL_GET_BYTES: u64 = 48 * 1024 * 1024;
const STREAM_CACHE_MAX_ENTRIES: usize = 128;
const DIRECT_BLOCKED_TTL_SECS: u64 = 20 * 60;
const EOF_CLIFF_MIN_BYTES: u64 = 1_572_864;
const SPONSORBLOCK_CACHE_MAX_ENTRIES: usize = 256;
static STREAM_URL_EPOCH: AtomicU64 = AtomicU64::new(1);

fn next_stream_epoch() -> u64 {
    STREAM_URL_EPOCH.fetch_add(1, Ordering::Relaxed)
}

fn build_proxy_stream_url(encoded_key: &str, epoch: u64) -> String {
    #[cfg(any(target_os = "windows", target_os = "android"))]
    {
        format!("http://mussy-stream.localhost/audio?key={encoded_key}&v={epoch}")
    }
    #[cfg(not(any(target_os = "windows", target_os = "android")))]
    {
        format!("mussy-stream://localhost/audio?key={encoded_key}&v={epoch}")
    }
}
const AUTOEQ_INDEX_URL: &str =
    "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/INDEX.md";
const AUTOEQ_RESULTS_BASE: &str =
    "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/";

const EQ_FREQUENCIES_10: [f64; 10] = [
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

const ALLOWED_SPONSORBLOCK_CATEGORIES: &[&str] = &[
    "sponsor",
    "selfpromo",
    "interaction",
    "intro",
    "outro",
    "preview",
    "music_offtopic",
    "filler",
];

#[derive(Debug, Clone)]
struct CachedStreamEntry {
    upstream_url: String,
    content_type: String,
    user_agent: String,
    content_length: Option<u64>,
    expires_at_ms: Option<u64>,
    cached_at: Instant,
    resolved: ResolvedAudioStream,
}

#[derive(Debug, Clone)]
pub(crate) struct ResolvedDirectStreamSource {
    pub upstream_url: String,
    pub content_type: String,
    pub user_agent: String,
    pub content_length: Option<u64>,
    pub resolved: ResolvedAudioStream,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedAudioStream {
    pub stream_url: String,
    pub mime_type: String,
    pub bitrate_kbps: u32,
    pub itag: u32,
    pub codec: String,
    pub duration_sec: u64,
    pub expires_at_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SponsorBlockSegment {
    pub uuid: String,
    pub category: String,
    pub start_sec: f64,
    pub end_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoEqSearchResult {
    pub name: String,
    pub source: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoEqProfile {
    pub name: String,
    pub preamp_db: f32,
    pub bands: [f32; 10],
}

const MAX_RELAY_BODY_BYTES: usize = 512 * 1024;
const MAX_RELAY_RESPONSE_BYTES: usize = 8 * 1024 * 1024;
const ALLOWED_RELAY_HOSTS: &[&str] = &[
    "jnn-pa.googleapis.com",
    "www.youtube.com",
    "music.youtube.com",
    "youtubei.googleapis.com",
    "www.gstatic.com",
];
const ALLOWED_ARTWORK_GET_HOSTS: &[&str] = &[
    "lh3.googleusercontent.com",
    "lh4.googleusercontent.com",
    "lh5.googleusercontent.com",
    "lh6.googleusercontent.com",
    "yt3.googleusercontent.com",
    "yt3.ggpht.com",
    "i.ytimg.com",
    "i9.ytimg.com",
    "img.youtube.com",
];
const ALLOWED_RELAY_HEADERS: &[&str] = &[
    "accept",
    "accept-language",
    "content-type",
    "origin",
    "referer",
    "user-agent",
    "x-goog-api-key",
    "x-goog-visitor-id",
    "x-origin",
    "x-user-agent",
    "x-youtube-client-name",
    "x-youtube-client-version",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRelayResponse {
    pub status: u16,
    pub status_text: String,
    pub headers: HashMap<String, String>,
    pub body_base64: String,
}

#[derive(Clone)]
pub struct AudioStreamState {
    client: reqwest::Client,
    proxy_client: reqwest::Client,
    streams: Arc<Mutex<HashMap<String, CachedStreamEntry>>>,
    sponsorblock_cache: Arc<Mutex<HashMap<String, (Instant, Vec<SponsorBlockSegment>)>>>,
    autoeq_index: Arc<Mutex<Option<Vec<AutoEqSearchResult>>>>,
    visitor_data: Arc<Mutex<Option<(Instant, String)>>>,
    direct_blocked_until: Arc<Mutex<Option<Instant>>>,
}

impl AudioStreamState {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .connect_timeout(Duration::from_secs(8))
            .pool_max_idle_per_host(8)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        let proxy_client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(20))
            .connect_timeout(Duration::from_secs(8))
            .pool_max_idle_per_host(4)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        Self {
            client,
            proxy_client,
            streams: Arc::new(Mutex::new(HashMap::new())),
            sponsorblock_cache: Arc::new(Mutex::new(HashMap::new())),
            autoeq_index: Arc::new(Mutex::new(None)),
            visitor_data: Arc::new(Mutex::new(None)),
            direct_blocked_until: Arc::new(Mutex::new(None)),
        }
    }

    pub(crate) fn is_direct_blocked(&self) -> bool {
        if let Ok(guard) = self.direct_blocked_until.lock() {
            if let Some(until) = *guard {
                return Instant::now() < until;
            }
        }
        false
    }

    pub(crate) fn mark_direct_blocked(&self) {
        if let Ok(mut guard) = self.direct_blocked_until.lock() {
            *guard = Some(Instant::now() + Duration::from_secs(DIRECT_BLOCKED_TTL_SECS));
        }
    }

    pub(crate) fn clear_direct_blocked(&self) {
        if let Ok(mut guard) = self.direct_blocked_until.lock() {
            *guard = None;
        }
    }

    fn insert_stream(&self, key: String, entry: CachedStreamEntry) {
        if let Ok(mut map) = self.streams.lock() {
            if map.len() >= STREAM_CACHE_MAX_ENTRIES {
                // Evict oldest quarter of entries
                let mut by_age: Vec<(String, Instant)> =
                    map.iter().map(|(k, v)| (k.clone(), v.cached_at)).collect();
                by_age.sort_by_key(|(_, ts)| *ts);
                for (old_k, _) in by_age.into_iter().take(STREAM_CACHE_MAX_ENTRIES / 4) {
                    map.remove(&old_k);
                }
            }
            map.insert(key, entry);
        }
    }

    fn get_stream(&self, key: &str) -> Option<CachedStreamEntry> {
        let guard = self.streams.lock().ok()?;
        let entry = guard.get(key)?.clone();
        if let Some(exp) = entry.expires_at_ms {
            if now_ms() + 30_000 >= exp {
                return None;
            }
        }
        Some(entry)
    }

    fn update_content_length(&self, key: &str, total: u64) {
        if let Ok(mut map) = self.streams.lock() {
            if let Some(entry) = map.get_mut(key) {
                if entry.content_length.is_none() {
                    entry.content_length = Some(total);
                }
            }
        }
    }

    fn evict_stream(&self, key: &str) {
        if let Ok(mut map) = self.streams.lock() {
            map.remove(key);
        }
    }

    pub(crate) fn http_client(&self) -> reqwest::Client {
        self.client.clone()
    }

    pub(crate) fn get_cached_direct_source_by_proxy_url(
        &self,
        proxy_url: &str,
    ) -> Option<ResolvedDirectStreamSource> {
        let parsed = Url::parse(proxy_url).ok()?;
        let raw_key = parsed
            .query_pairs()
            .find_map(|(k, v)| if k == "key" { Some(v.into_owned()) } else { None })?;
        let entry = self.get_stream(&raw_key)?;
        Some(ResolvedDirectStreamSource {
            upstream_url: entry.upstream_url,
            content_type: entry.content_type,
            user_agent: entry.user_agent,
            content_length: entry.content_length,
            resolved: entry.resolved,
        })
    }

    /// Resolves a direct audio stream suited for Pure-Rust Symphonia decoding (strictly AAC/MP4,
    /// never Opus/WebM) directly from YouTube player profiles without requiring WebView JS/BotGuard.
    /// Uses a dedicated cache namespace (`{vid}_native_{tier}`) so Opus user caches are never poisoned.
    pub(crate) async fn resolve_direct_source_for_native(
        &self,
        app: &AppHandle,
        video_id: &str,
        quality: Option<&str>,
        force_refresh: bool,
    ) -> Option<ResolvedDirectStreamSource> {
        let trimmed = video_id.trim();
        if !is_safe_video_id(trimmed) {
            return None;
        }
        let native_tier = match quality.unwrap_or("high_aac") {
            "low" => "low",
            "medium" => "medium",
            _ => "high",
        };
        let cache_key = format!("{trimmed}_native_{native_tier}");
        if !force_refresh {
            if let Some(entry) = self.get_stream(&cache_key) {
                if is_native_decodable_entry(&entry) {
                    return Some(ResolvedDirectStreamSource {
                        upstream_url: entry.upstream_url,
                        content_type: entry.content_type,
                        user_agent: entry.user_agent,
                        content_length: entry.content_length,
                        resolved: entry.resolved,
                    });
                }
            }
            // Reuse any already-cached AAC stream (e.g. previously registered via WebPO)
            for alt_q in ["high_aac", "medium", "low"] {
                let alt_key = format!("{trimmed}_{alt_q}");
                if let Some(entry) = self.get_stream(&alt_key) {
                    if is_native_decodable_entry(&entry) {
                        return Some(ResolvedDirectStreamSource {
                            upstream_url: entry.upstream_url,
                            content_type: entry.content_type,
                            user_agent: entry.user_agent,
                            content_length: entry.content_length,
                            resolved: entry.resolved,
                        });
                    }
                }
            }
        }
        let resolved = resolve_native_aac_stream_inner(
            app,
            self,
            trimmed,
            native_tier,
            force_refresh,
        )
        .await?;
        let entry = self.get_stream(&cache_key)?;
        if !is_native_decodable_entry(&entry) {
            return None;
        }
        Some(ResolvedDirectStreamSource {
            upstream_url: entry.upstream_url,
            content_type: entry.content_type,
            user_agent: entry.user_agent,
            content_length: entry.content_length,
            resolved,
        })
    }

    pub(crate) async fn fetch_sponsorblock_internal(
        &self,
        video_id: &str,
        categories: &[String],
    ) -> Vec<SponsorBlockSegment> {
        fetch_sponsorblock_inner(self, video_id, categories).await
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn is_safe_video_id(video_id: &str) -> bool {
    let len = video_id.len();
    len >= 1
        && len <= 64
        && video_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn is_allowed_googlevideo_url(raw: &str) -> bool {
    let Ok(parsed) = Url::parse(raw) else {
        return false;
    };
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return false;
    }
    if parsed.port_or_known_default() != Some(443) {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let lower = host.to_ascii_lowercase();
    lower == "googlevideo.com" || lower.ends_with(".googlevideo.com")
}

fn is_allowed_relay_url(raw: &str, method: &str) -> Option<Url> {
    let parsed = Url::parse(raw).ok()?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    if parsed.port_or_known_default() != Some(443) {
        return None;
    }
    let host = parsed.host_str()?.to_ascii_lowercase();
    if ALLOWED_RELAY_HOSTS.iter().any(|allowed| *allowed == host) {
        return Some(parsed);
    }
    if method.eq_ignore_ascii_case("GET")
        && ALLOWED_ARTWORK_GET_HOSTS
            .iter()
            .any(|allowed| *allowed == host)
    {
        return Some(parsed);
    }
    None
}

fn parse_expire_ms_from_url(raw: &str) -> Option<u64> {
    let parsed = Url::parse(raw).ok()?;
    for (k, v) in parsed.query_pairs() {
        if k == "expire" {
            if let Ok(secs) = v.parse::<u64>() {
                return Some(secs.saturating_mul(1000));
            }
        }
    }
    None
}

fn normalize_content_type(raw_mime: &str) -> String {
    let base = raw_mime
        .split(';')
        .next()
        .unwrap_or("audio/webm")
        .trim()
        .to_ascii_lowercase();
    match base.as_str() {
        "audio/webm" | "audio/mp4" | "audio/mpeg" | "audio/ogg" | "audio/aac" => base,
        _ => "audio/webm".to_string(),
    }
}

#[derive(Debug, Clone)]
struct AudioCandidate {
    itag: u32,
    url: String,
    mime_type: String,
    codec: String,
    bitrate_bps: u64,
    content_length: Option<u64>,
    duration_sec: u64,
}

fn extract_audio_candidates(data: &Value) -> Vec<AudioCandidate> {
    let mut out = Vec::new();
    let fallback_duration = data
        .pointer("/videoDetails/lengthSeconds")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    let Some(formats) = data
        .pointer("/streamingData/adaptiveFormats")
        .and_then(|v| v.as_array())
    else {
        return out;
    };

    for fmt in formats {
        let Some(url) = fmt
            .get("url")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        if !is_allowed_googlevideo_url(url) {
            continue;
        }
        let mime = fmt
            .get("mimeType")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if !mime.starts_with("audio/") {
            continue;
        }

        let itag = fmt.get("itag").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        let bitrate_bps = fmt
            .get("averageBitrate")
            .or_else(|| fmt.get("bitrate"))
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let content_length = fmt
            .get("contentLength")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<u64>().ok())
            .or_else(|| fmt.get("contentLength").and_then(|v| v.as_u64()));
        let duration_sec = fmt
            .get("approxDurationMs")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<u64>().ok())
            .map(|ms| ms / 1000)
            .filter(|d| *d > 0)
            .unwrap_or(fallback_duration);

        let mime_lower = mime.to_ascii_lowercase();
        let codec = if mime_lower.contains("opus") {
            "opus".to_string()
        } else if mime_lower.contains("mp4a") || mime_lower.contains("aac") {
            "aac".to_string()
        } else {
            "audio".to_string()
        };

        out.push(AudioCandidate {
            itag,
            url: url.to_string(),
            mime_type: mime.to_string(),
            codec,
            bitrate_bps,
            content_length,
            duration_sec,
        });
    }

    out
}

fn is_native_decodable_entry(entry: &CachedStreamEntry) -> bool {
    let codec = entry.resolved.codec.to_ascii_lowercase();
    let ct = entry.content_type.to_ascii_lowercase();
    let mime = entry.resolved.mime_type.to_ascii_lowercase();
    codec != "opus" && !ct.contains("webm") && !mime.contains("webm") && !mime.contains("opus")
}

fn pick_best_native_aac_candidate(
    candidates: &[AudioCandidate],
    native_tier: &str,
) -> Option<AudioCandidate> {
    let aac_only: Vec<&AudioCandidate> = candidates
        .iter()
        .filter(|c| {
            let mime = c.mime_type.to_ascii_lowercase();
            c.codec == "aac" && !mime.contains("webm") && !mime.contains("opus")
        })
        .collect();
    if aac_only.is_empty() {
        return None;
    }

    let preferred_itags: &[u32] = match native_tier {
        "low" => &[139, 140, 141],
        "medium" => &[140, 139, 141],
        _ => &[141, 140, 139],
    };

    for &target in preferred_itags {
        if let Some(found) = aac_only.iter().find(|c| c.itag == target) {
            return Some((*found).clone());
        }
    }

    if native_tier == "low" {
        aac_only.into_iter().min_by_key(|c| c.bitrate_bps).cloned()
    } else {
        aac_only.into_iter().max_by_key(|c| c.bitrate_bps).cloned()
    }
}

fn pick_best_audio_candidate(candidates: &[AudioCandidate], quality: &str) -> Option<AudioCandidate> {
    if candidates.is_empty() {
        return None;
    }

    let preferred_itags: &[u32] = match quality {
        "low" => &[250, 249, 139, 251, 140],
        "medium" => &[251, 140, 250, 774, 141],
        "high_aac" => &[141, 140, 774, 251, 250],
        // default "high_opus"
        _ => &[774, 251, 141, 140, 250],
    };

    for &target in preferred_itags {
        if let Some(found) = candidates.iter().find(|c| c.itag == target) {
            return Some(found.clone());
        }
    }

    if quality == "low" {
        candidates
            .iter()
            .min_by_key(|c| c.bitrate_bps)
            .cloned()
    } else if quality == "high_aac" {
        candidates
            .iter()
            .filter(|c| c.codec == "aac")
            .max_by_key(|c| c.bitrate_bps)
            .or_else(|| candidates.iter().max_by_key(|c| c.bitrate_bps))
            .cloned()
    } else {
        candidates
            .iter()
            .filter(|c| c.codec == "opus")
            .max_by_key(|c| c.bitrate_bps)
            .or_else(|| candidates.iter().max_by_key(|c| c.bitrate_bps))
            .cloned()
    }
}

#[derive(Clone)]
struct PlayerClientProfile {
    name: &'static str,
    user_agent: &'static str,
    client_context: Value,
    use_auth: bool,
}

fn authed_android_music_profile() -> PlayerClientProfile {
    PlayerClientProfile {
        name: "ANDROID_MUSIC",
        user_agent: "com.google.android.apps.youtube.music/8.05.51 (Linux; U; Android 14; en_US; Pixel 8) gzip",
        client_context: json!({
            "clientName": "ANDROID_MUSIC",
            "clientVersion": "8.05.51",
            "androidSdkVersion": 34,
            "osName": "Android",
            "osVersion": "14",
            "hl": "en",
            "gl": "US"
        }),
        use_auth: true,
    }
}

fn unauthed_direct_profiles() -> [PlayerClientProfile; 2] {
    [
        PlayerClientProfile {
            name: "ANDROID_VR",
            user_agent: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
            client_context: json!({
                "clientName": "ANDROID_VR",
                "clientVersion": "1.65.10",
                "androidSdkVersion": 32,
                "deviceMake": "Oculus",
                "deviceModel": "Quest 3",
                "osName": "Android",
                "osVersion": "12L",
                "hl": "en",
                "gl": "US"
            }),
            use_auth: false,
        },
        PlayerClientProfile {
            name: "IOS",
            user_agent: "com.google.ios.youtube/20.14.2 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
            client_context: json!({
                "clientName": "IOS",
                "clientVersion": "20.14.2",
                "deviceMake": "Apple",
                "deviceModel": "iPhone16,2",
                "osName": "iPhone",
                "osVersion": "18.3.2.22D82",
                "hl": "en",
                "gl": "US"
            }),
            use_auth: false,
        },
    ]
}

fn compute_preflight_eof_range(content_length: u64) -> Option<String> {
    if content_length > EOF_CLIFF_MIN_BYTES {
        Some(format!("bytes={}-{}", content_length - 2, content_length - 1))
    } else {
        None
    }
}

async fn probe_stream_range(
    client: &reqwest::Client,
    url: &str,
    user_agent: &str,
    range_header: &str,
) -> Result<(u16, Option<u64>), u16> {
    let resp = match client
        .get(url)
        .timeout(Duration::from_secs(5))
        .header(USER_AGENT, user_agent)
        .header(RANGE, range_header)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return Err(0),
    };
    let status = resp.status().as_u16();
    if status >= 400 {
        return Err(status);
    }
    let total_len = resp
        .headers()
        .get("content-range")
        .and_then(|v| v.to_str().ok())
        .and_then(parse_total_from_content_range)
        .or_else(|| if status == 200 { resp.content_length() } else { None });
    Ok((status, total_len))
}

fn extract_visitor_data_from_html(html: &str) -> Option<String> {
    let marker = "\"visitorData\":\"";
    let start = html.find(marker)? + marker.len();
    let rest = &html[start..];
    let end = rest.find('"')?;
    let val = &rest[..end];
    if !val.is_empty() && val.len() <= 1024 {
        Some(val.to_string())
    } else {
        None
    }
}

async fn get_or_fetch_visitor_data(state: &AudioStreamState) -> Option<String> {
    if let Ok(guard) = state.visitor_data.lock() {
        if let Some((ts, ref vd)) = *guard {
            if ts.elapsed() < Duration::from_secs(30 * 60) && !vd.is_empty() {
                return Some(vd.clone());
            }
        }
    }

    let resp = state
        .client
        .get("https://www.youtube.com/")
        .timeout(Duration::from_secs(5))
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        .send()
        .await
        .ok()?;
    let html = resp.text().await.ok()?;
    let vd = extract_visitor_data_from_html(&html)?;

    if let Ok(mut guard) = state.visitor_data.lock() {
        *guard = Some((Instant::now(), vd.clone()));
    }
    Some(vd)
}

/// Validates a GoogleVideo stream URL against YouTube's 1 MB and 1.5 MB..EOF PoToken cliffs.
/// When `expected_content_length > 1.5 MB`, probes EOF FIRST so PoToken-blocked streams
/// fail fast in a single HTTP round-trip (~120ms) instead of 3-4 sequential requests.
async fn preflight_stream_url(
    client: &reqwest::Client,
    url: &str,
    user_agent: &str,
    expected_content_length: Option<u64>,
) -> Result<Option<u64>, u16> {
    if let Some(eof_range) = expected_content_length.and_then(compute_preflight_eof_range) {
        match probe_stream_range(client, url, user_agent, &eof_range).await {
            Ok(_) => {}
            Err(416) => {}
            Err(st) => return Err(st),
        }
        let (head_res, mb_res) = tokio::join!(
            probe_stream_range(client, url, user_agent, "bytes=0-1"),
            probe_stream_range(client, url, user_agent, "bytes=1048576-1048577"),
        );
        let (_, head_total) = head_res?;
        match mb_res {
            Ok(_) | Err(416) => {}
            Err(st) => return Err(st),
        }
        return Ok(head_total.or(expected_content_length));
    }

    let (_, head_total) = probe_stream_range(client, url, user_agent, "bytes=0-1").await?;
    let total_len = head_total.or(expected_content_length);

    if let Some(eof_range) = total_len.and_then(compute_preflight_eof_range) {
        let (eof_res, mb_res) = tokio::join!(
            probe_stream_range(client, url, user_agent, &eof_range),
            probe_stream_range(client, url, user_agent, "bytes=1048576-1048577"),
        );
        match eof_res {
            Ok(_) | Err(416) => {}
            Err(st) => return Err(st),
        }
        match mb_res {
            Ok(_) | Err(416) => {}
            Err(st) => return Err(st),
        }
        return Ok(total_len);
    }

    if total_len.is_some_and(|t| t > 1_048_577) {
        match probe_stream_range(client, url, user_agent, "bytes=1048576-1048577").await {
            Ok(_) | Err(416) => {}
            Err(st) => return Err(st),
        }
    } else if total_len.is_some_and(|t| t > 524_289) {
        match probe_stream_range(client, url, user_agent, "bytes=524288-524289").await {
            Ok(_) | Err(416) => {}
            Err(st) => return Err(st),
        }
    }

    Ok(total_len)
}

async fn fetch_player_candidates(
    client: &reqwest::Client,
    app: &AppHandle,
    video_id: &str,
    profile: &PlayerClientProfile,
    visitor_data: Option<&str>,
) -> Vec<AudioCandidate> {
    let mut headers = HeaderMap::new();
    if let Ok(ua) = HeaderValue::from_str(profile.user_agent) {
        headers.insert(USER_AGENT, ua);
    }
    headers.insert("Content-Type", HeaderValue::from_static("application/json"));
    if let Some(vd) = visitor_data {
        if let Ok(val) = HeaderValue::from_str(vd) {
            headers.insert("X-Goog-Visitor-Id", val);
        }
    }

    if profile.use_auth {
        if let Some(cookies) = crate::ytmusic::load_cookies(app) {
            headers.insert(ORIGIN, HeaderValue::from_static("https://music.youtube.com"));
            headers.insert(REFERER, HeaderValue::from_static("https://music.youtube.com/"));
            headers.insert("X-Origin", HeaderValue::from_static("https://music.youtube.com"));
            headers.insert("X-Goog-AuthUser", HeaderValue::from_static("0"));
            if let Ok(val) = HeaderValue::from_str(&cookies) {
                headers.insert(COOKIE, val);
            }
            if let Some(auth) = crate::ytmusic::compute_sapisidhash(&cookies) {
                if let Ok(val) = HeaderValue::from_str(&auth) {
                    headers.insert(AUTHORIZATION, val);
                }
            }
        }
    }

    let mut client_ctx = profile.client_context.clone();
    if let Some(vd) = visitor_data {
        if let Some(obj) = client_ctx.as_object_mut() {
            obj.insert("visitorData".to_string(), Value::String(vd.to_string()));
        }
    }

    let body = json!({
        "videoId": video_id,
        "contentCheckOk": true,
        "racyCheckOk": true,
        "context": {
            "client": client_ctx
        }
    });

    let endpoint = if profile.name == "ANDROID_MUSIC" {
        "https://music.youtube.com/youtubei/v1/player?prettyPrint=false"
    } else {
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
    };

    let Ok(resp) = client
        .post(endpoint)
        .headers(headers)
        .json(&body)
        .send()
        .await
    else {
        eprintln!("[audio_stream] {} request error for {}", profile.name, video_id);
        return Vec::new();
    };
    let status = resp.status();
    if !status.is_success() {
        eprintln!("[audio_stream] {} HTTP {} for {}", profile.name, status.as_u16(), video_id);
        return Vec::new();
    }
    let Ok(data) = resp.json::<Value>().await else {
        return Vec::new();
    };
    let out = extract_audio_candidates(&data);
    if out.is_empty() {
        let play_status = data
            .pointer("/playabilityStatus/status")
            .and_then(|v| v.as_str())
            .unwrap_or("UNKNOWN");
        let reason = data
            .pointer("/playabilityStatus/reason")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        eprintln!(
            "[audio_stream] {} returned 0 direct audio formats for {} (playability={} reason={})",
            profile.name, video_id, play_status, reason
        );
    }
    out
}

#[tauri::command]
pub async fn ytm_resolve_audio_stream(
    app: AppHandle,
    state: State<'_, AudioStreamState>,
    video_id: String,
    quality: Option<String>,
    force_refresh: Option<bool>,
) -> Result<Option<ResolvedAudioStream>, String> {
    let trimmed = video_id.trim();
    if !is_safe_video_id(trimmed) {
        return Ok(None);
    }

    let quality_key = match quality.as_deref().unwrap_or("high_opus") {
        "low" => "low",
        "medium" => "medium",
        "high_aac" => "high_aac",
        _ => "high_opus",
    };

    Ok(resolve_ytm_audio_stream_inner(
        &app,
        &state,
        trimmed,
        quality_key,
        force_refresh == Some(true),
    )
    .await)
}

async fn resolve_ytm_audio_stream_inner(
    app: &AppHandle,
    state: &AudioStreamState,
    trimmed: &str,
    quality_key: &str,
    force_refresh: bool,
) -> Option<ResolvedAudioStream> {
    let cache_key = format!("{trimmed}_{quality_key}");
    let encoded_key = utf8_percent_encode(&cache_key, NON_ALPHANUMERIC).to_string();

    if !force_refresh {
        if let Some(cached) = state.get_stream(&cache_key) {
            return Some(cached.resolved);
        }
    } else {
        state.evict_stream(&cache_key);
    }

    let wants_premium = quality_key == "high_opus" || quality_key == "high_aac";
    let has_cookies = crate::ytmusic::load_cookies(app).is_some();

    // Circuit-breaker fast path: if YouTube recently enforced the 1.5MB/EOF PoToken cliff on
    // unauthenticated direct mobile clients, bail in <0.1ms so warm WebPO resolves immediately.
    if !has_cookies && state.is_direct_blocked() {
        return None;
    }

    let proxy_url = build_proxy_stream_url(&encoded_key, next_stream_epoch());
    let visitor_data = get_or_fetch_visitor_data(state).await;

    let finalize_candidate = |best: AudioCandidate, profile: &PlayerClientProfile, preflight_total: Option<u64>| {
        let expires_at_ms = parse_expire_ms_from_url(&best.url);
        let content_type = normalize_content_type(&best.mime_type);
        let bitrate_kbps = (best.bitrate_bps / 1000) as u32;
        let resolved = ResolvedAudioStream {
            stream_url: proxy_url.clone(),
            mime_type: best.mime_type,
            bitrate_kbps,
            itag: best.itag,
            codec: best.codec,
            duration_sec: best.duration_sec,
            expires_at_ms,
        };
        eprintln!(
            "[audio_stream] resolved {} ({}) via {}: itag={} codec={} bitrate={}kbps len={:?}",
            trimmed,
            quality_key,
            profile.name,
            resolved.itag,
            resolved.codec,
            resolved.bitrate_kbps,
            preflight_total.or(best.content_length)
        );
        state.insert_stream(
            cache_key.clone(),
            CachedStreamEntry {
                upstream_url: best.url,
                content_type,
                user_agent: profile.user_agent.to_string(),
                content_length: preflight_total.or(best.content_length),
                expires_at_ms,
                cached_at: Instant::now(),
                resolved: resolved.clone(),
            },
        );
        resolved
    };

    if wants_premium && has_cookies {
        let auth_profile = authed_android_music_profile();
        let candidates = fetch_player_candidates(
            &state.client,
            app,
            trimmed,
            &auth_profile,
            visitor_data.as_deref(),
        )
        .await;
        if let Some(best) = pick_best_audio_candidate(&candidates, quality_key) {
            match preflight_stream_url(&state.client, &best.url, auth_profile.user_agent, best.content_length).await {
                Ok(total) => return Some(finalize_candidate(best, &auth_profile, total)),
                Err(status) => {
                    eprintln!(
                        "[audio_stream] preflight failed on {} itag={} for {}: status={}",
                        auth_profile.name, best.itag, trimmed, status
                    );
                }
            }
        }
    }

    if state.is_direct_blocked() {
        return None;
    }

    let [vr_profile, ios_profile] = unauthed_direct_profiles();
    let (vr_candidates, ios_candidates) = tokio::join!(
        fetch_player_candidates(&state.client, app, trimmed, &vr_profile, visitor_data.as_deref()),
        fetch_player_candidates(&state.client, app, trimmed, &ios_profile, visitor_data.as_deref()),
    );

    let vr_best = pick_best_audio_candidate(&vr_candidates, quality_key);
    let ios_best = pick_best_audio_candidate(&ios_candidates, quality_key);

    let (vr_preflight, ios_preflight) = tokio::join!(
        async {
            match vr_best.as_ref() {
                Some(b) => Some(preflight_stream_url(&state.client, &b.url, vr_profile.user_agent, b.content_length).await),
                None => None,
            }
        },
        async {
            match ios_best.as_ref() {
                Some(b) => Some(preflight_stream_url(&state.client, &b.url, ios_profile.user_agent, b.content_length).await),
                None => None,
            }
        },
    );

    let mut saw_forbidden = false;
    for (profile, best_opt, preflight_opt) in [
        (&vr_profile, vr_best, vr_preflight),
        (&ios_profile, ios_best, ios_preflight),
    ] {
        if let (Some(best), Some(res)) = (best_opt, preflight_opt) {
            match res {
                Ok(total) => return Some(finalize_candidate(best, profile, total)),
                Err(status) => {
                    if status == 403 || status == 410 {
                        saw_forbidden = true;
                    }
                    eprintln!(
                        "[audio_stream] preflight failed on {} itag={} for {}: status={}",
                        profile.name, best.itag, trimmed, status
                    );
                }
            }
        }
    }

    if saw_forbidden {
        eprintln!("[audio_stream] direct clients hit HTTP 403/410 cliff — tripping 20m direct circuit breaker");
        state.mark_direct_blocked();
    }

    eprintln!("[audio_stream] all player profiles failed for {} ({})", trimmed, quality_key);
    None
}

async fn resolve_native_aac_stream_inner(
    app: &AppHandle,
    state: &AudioStreamState,
    trimmed: &str,
    native_tier: &str,
    force_refresh: bool,
) -> Option<ResolvedAudioStream> {
    let cache_key = format!("{trimmed}_native_{native_tier}");
    let encoded_key = utf8_percent_encode(&cache_key, NON_ALPHANUMERIC).to_string();

    if !force_refresh {
        if let Some(cached) = state.get_stream(&cache_key) {
            if is_native_decodable_entry(&cached) {
                return Some(cached.resolved);
            }
        }
    } else {
        state.evict_stream(&cache_key);
    }

    let wants_premium = native_tier == "high";
    let has_cookies = crate::ytmusic::load_cookies(app).is_some();

    if !has_cookies && state.is_direct_blocked() {
        return None;
    }

    let proxy_url = build_proxy_stream_url(&encoded_key, next_stream_epoch());
    let visitor_data = get_or_fetch_visitor_data(state).await;

    let finalize_native = |best: AudioCandidate, profile: &PlayerClientProfile, preflight_total: Option<u64>| {
        let expires_at_ms = parse_expire_ms_from_url(&best.url);
        let content_type = normalize_content_type(&best.mime_type);
        let bitrate_kbps = (best.bitrate_bps / 1000) as u32;
        let resolved = ResolvedAudioStream {
            stream_url: proxy_url.clone(),
            mime_type: best.mime_type,
            bitrate_kbps,
            itag: best.itag,
            codec: best.codec,
            duration_sec: best.duration_sec,
            expires_at_ms,
        };
        state.insert_stream(
            cache_key.clone(),
            CachedStreamEntry {
                upstream_url: best.url,
                content_type,
                user_agent: profile.user_agent.to_string(),
                content_length: preflight_total.or(best.content_length),
                expires_at_ms,
                cached_at: Instant::now(),
                resolved: resolved.clone(),
            },
        );
        resolved
    };

    if wants_premium && has_cookies {
        let auth_profile = authed_android_music_profile();
        let candidates = fetch_player_candidates(
            &state.client,
            app,
            trimmed,
            &auth_profile,
            visitor_data.as_deref(),
        )
        .await;
        if let Some(best) = pick_best_native_aac_candidate(&candidates, native_tier) {
            match preflight_stream_url(&state.client, &best.url, auth_profile.user_agent, best.content_length).await {
                Ok(total) => return Some(finalize_native(best, &auth_profile, total)),
                Err(status) => {
                    eprintln!(
                        "[audio_stream] native preflight failed on {} itag={} for {}: status={}",
                        auth_profile.name, best.itag, trimmed, status
                    );
                }
            }
        }
    }

    if state.is_direct_blocked() {
        return None;
    }

    let [vr_profile, ios_profile] = unauthed_direct_profiles();
    let (vr_candidates, ios_candidates) = tokio::join!(
        fetch_player_candidates(&state.client, app, trimmed, &vr_profile, visitor_data.as_deref()),
        fetch_player_candidates(&state.client, app, trimmed, &ios_profile, visitor_data.as_deref()),
    );

    let vr_best = pick_best_native_aac_candidate(&vr_candidates, native_tier);
    let ios_best = pick_best_native_aac_candidate(&ios_candidates, native_tier);

    let (vr_preflight, ios_preflight) = tokio::join!(
        async {
            match vr_best.as_ref() {
                Some(b) => Some(preflight_stream_url(&state.client, &b.url, vr_profile.user_agent, b.content_length).await),
                None => None,
            }
        },
        async {
            match ios_best.as_ref() {
                Some(b) => Some(preflight_stream_url(&state.client, &b.url, ios_profile.user_agent, b.content_length).await),
                None => None,
            }
        },
    );

    let mut saw_forbidden = false;
    for (profile, best_opt, preflight_opt) in [
        (&vr_profile, vr_best, vr_preflight),
        (&ios_profile, ios_best, ios_preflight),
    ] {
        if let (Some(best), Some(res)) = (best_opt, preflight_opt) {
            match res {
                Ok(total) => return Some(finalize_native(best, profile, total)),
                Err(status) => {
                    if status == 403 || status == 410 {
                        saw_forbidden = true;
                    }
                    eprintln!(
                        "[audio_stream] native preflight failed on {} itag={} for {}: status={}",
                        profile.name, best.itag, trimmed, status
                    );
                }
            }
        }
    }

    if saw_forbidden {
        eprintln!("[audio_stream] native direct clients hit HTTP 403/410 cliff — tripping 20m direct circuit breaker");
        state.mark_direct_blocked();
    }

    eprintln!("[audio_stream] all native AAC profiles failed for {} ({})", trimmed, native_tier);
    None
}

fn empty_cors_response(status: u16) -> http::Response<Vec<u8>> {
    http::Response::builder()
        .status(status)
        .header("Access-Control-Allow-Origin", "*")
        .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        .header("Access-Control-Allow-Headers", "Range, Content-Type")
        .header(
            "Access-Control-Expose-Headers",
            "Content-Range, Content-Length, Accept-Ranges",
        )
        .body(Vec::new())
        .unwrap_or_else(|_| http::Response::new(Vec::new()))
}

fn parse_client_range(header: &str, known_total: Option<u64>) -> Option<(u64, Option<u64>)> {
    let spec = header.strip_prefix("bytes=")?;
    let first = spec.split(',').next()?.trim();
    let (start_str, end_str) = first.split_once('-')?;

    if start_str.is_empty() {
        let total = known_total?;
        let suffix: u64 = end_str.parse().ok()?;
        if suffix == 0 || total == 0 {
            return None;
        }
        let start = total.saturating_sub(suffix);
        return Some((start, Some(total - 1)));
    }

    let start: u64 = start_str.parse().ok()?;
    if let Some(total) = known_total {
        if start >= total {
            return None;
        }
    }

    let end = if end_str.is_empty() {
        known_total.map(|t| (start + MAX_PROXY_CHUNK_BYTES - 1).min(t - 1))
    } else {
        let parsed_end = end_str.parse::<u64>().ok()?;
        if parsed_end < start {
            return None;
        }
        let capped = parsed_end.min(start + MAX_PROXY_CHUNK_BYTES - 1);
        Some(match known_total {
            Some(t) => capped.min(t - 1),
            None => capped,
        })
    };

    Some((start, end))
}

fn parse_total_from_content_range(header: &str) -> Option<u64> {
    let (_, total_str) = header.rsplit_once('/')?;
    if total_str == "*" {
        return None;
    }
    total_str.trim().parse::<u64>().ok()
}

pub fn handle_audio_stream_protocol(
    state: AudioStreamState,
    request: http::Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    if request.method() == http::Method::OPTIONS {
        responder.respond(empty_cors_response(204));
        return;
    }

    let query = request.uri().query().unwrap_or("");
    let raw_key = query
        .split('&')
        .find_map(|kv| kv.strip_prefix("key="))
        .map(|v| percent_decode_str(v).decode_utf8_lossy().to_string());

    let Some(key) = raw_key.filter(|k| !k.is_empty()) else {
        responder.respond(empty_cors_response(400));
        return;
    };

    let Some(entry) = state.get_stream(&key) else {
        responder.respond(empty_cors_response(404));
        return;
    };

    let is_head = request.method() == http::Method::HEAD;
    let client_range_hdr = request
        .headers()
        .get("range")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    tauri::async_runtime::spawn(async move {
        if is_head {
            if let Some(total) = entry.content_length {
                let resp = http::Response::builder()
                    .status(200)
                    .header("Content-Type", &entry.content_type)
                    .header("Accept-Ranges", "bytes")
                    .header("Content-Length", total.to_string())
                    .header("Access-Control-Allow-Origin", "*")
                    .header(
                        "Access-Control-Expose-Headers",
                        "Content-Range, Content-Length, Accept-Ranges",
                    )
                    .header("Cache-Control", "private, max-age=300")
                    .body(Vec::new())
                    .unwrap_or_else(|_| empty_cors_response(200));
                responder.respond(resp);
                return;
            }

            let upstream_resp = match state
                .client
                .get(&entry.upstream_url)
                .header(USER_AGENT, &entry.user_agent)
                .header(RANGE, "bytes=0-0")
                .send()
                .await
            {
                Ok(r) => r,
                Err(_) => {
                    responder.respond(empty_cors_response(502));
                    return;
                }
            };

            let status = upstream_resp.status().as_u16();
            if status == 403 || status == 410 {
                state.evict_stream(&key);
                responder.respond(empty_cors_response(status));
                return;
            }
            if status >= 400 {
                responder.respond(empty_cors_response(status));
                return;
            }

            let total_len = upstream_resp
                .headers()
                .get("content-range")
                .and_then(|v| v.to_str().ok())
                .and_then(parse_total_from_content_range)
                .or_else(|| if status == 200 { upstream_resp.content_length() } else { None })
                .or(entry.content_length);
            if let Some(t) = total_len {
                state.update_content_length(&key, t);
            }

            let mut builder = http::Response::builder()
                .status(200)
                .header("Content-Type", &entry.content_type)
                .header("Accept-Ranges", "bytes")
                .header("Access-Control-Allow-Origin", "*")
                .header(
                    "Access-Control-Expose-Headers",
                    "Content-Range, Content-Length, Accept-Ranges",
                )
                .header("Cache-Control", "private, max-age=300");
            if let Some(t) = total_len {
                builder = builder.header("Content-Length", t.to_string());
            }
            responder.respond(
                builder
                    .body(Vec::new())
                    .unwrap_or_else(|_| empty_cors_response(200)),
            );
            return;
        }

        let requested_range = if let Some(ref raw_range) = client_range_hdr {
            match parse_client_range(raw_range, entry.content_length) {
                Some(pair) => Some(pair),
                None => {
                    responder.respond(empty_cors_response(416));
                    return;
                }
            }
        } else {
            None
        };

        if let Some((start, maybe_end)) = requested_range {
            let upstream_end = maybe_end
                .unwrap_or(start + MAX_PROXY_CHUNK_BYTES - 1)
                .min(start + MAX_PROXY_CHUNK_BYTES - 1);
            let upstream_range = format!("bytes={start}-{upstream_end}");
            let upstream_resp = match state
                .client
                .get(&entry.upstream_url)
                .header(USER_AGENT, &entry.user_agent)
                .header(RANGE, &upstream_range)
                .send()
                .await
            {
                Ok(r) => r,
                Err(_) => {
                    responder.respond(empty_cors_response(502));
                    return;
                }
            };

            let status = upstream_resp.status().as_u16();
            if status == 403 || status == 410 {
                state.evict_stream(&key);
                responder.respond(empty_cors_response(status));
                return;
            }
            if status >= 400 {
                responder.respond(empty_cors_response(status));
                return;
            }

            let upstream_content_range = upstream_resp
                .headers()
                .get("content-range")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());

            let total_len = upstream_content_range
                .as_deref()
                .and_then(parse_total_from_content_range)
                .or(entry.content_length);

            if let Some(t) = total_len {
                state.update_content_length(&key, t);
            }

            let bytes = match upstream_resp.bytes().await {
                Ok(b) => b.to_vec(),
                Err(_) => {
                    responder.respond(empty_cors_response(502));
                    return;
                }
            };

            let body_len = bytes.len() as u64;
            let out_status = if body_len > 0 { 206 } else { 200 };
            let mut builder = http::Response::builder()
                .status(out_status)
                .header("Content-Type", &entry.content_type)
                .header("Accept-Ranges", "bytes")
                .header("Content-Length", body_len.to_string())
                .header("Access-Control-Allow-Origin", "*")
                .header(
                    "Access-Control-Expose-Headers",
                    "Content-Range, Content-Length, Accept-Ranges",
                )
                .header("Cache-Control", "private, max-age=300");

            if out_status == 206 {
                let actual_end = start + body_len - 1;
                let cr = match total_len {
                    Some(total) => format!("bytes {start}-{actual_end}/{total}"),
                    None => upstream_content_range
                        .unwrap_or_else(|| format!("bytes {start}-{actual_end}/*")),
                };
                builder = builder.header("Content-Range", cr);
            }

            responder.respond(
                builder
                    .body(bytes)
                    .unwrap_or_else(|_| empty_cors_response(500)),
            );
            return;
        }

        // Un-ranged GET: stitch sequential <=512KB ranges (never un-ranged GET upstream)
        let first_end = entry
            .content_length
            .map(|len| (MAX_PROXY_CHUNK_BYTES - 1).min(len.saturating_sub(1)))
            .unwrap_or(MAX_PROXY_CHUNK_BYTES - 1);
        let first_resp = match state
            .client
            .get(&entry.upstream_url)
            .header(USER_AGENT, &entry.user_agent)
            .header(RANGE, format!("bytes=0-{first_end}"))
            .send()
            .await
        {
            Ok(r) => r,
            Err(_) => {
                responder.respond(empty_cors_response(502));
                return;
            }
        };

        let first_status = first_resp.status().as_u16();
        if first_status == 403 || first_status == 410 {
            state.evict_stream(&key);
            responder.respond(empty_cors_response(first_status));
            return;
        }
        if first_status >= 400 {
            responder.respond(empty_cors_response(first_status));
            return;
        }

        let first_cr = first_resp
            .headers()
            .get("content-range")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let total_len = first_cr
            .as_deref()
            .and_then(parse_total_from_content_range)
            .or_else(|| {
                if first_status == 200 {
                    first_resp.content_length()
                } else {
                    None
                }
            })
            .or(entry.content_length);

        if let Some(t) = total_len {
            state.update_content_length(&key, t);
            if t > MAX_FULL_GET_BYTES {
                responder.respond(empty_cors_response(413));
                return;
            }
        }

        let mut assembled = match first_resp.bytes().await {
            Ok(b) => b.to_vec(),
            Err(_) => {
                responder.respond(empty_cors_response(502));
                return;
            }
        };

        if let Some(total) = total_len {
            let mut cursor = assembled.len() as u64;
            while cursor < total && cursor < MAX_FULL_GET_BYTES {
                let next_end = (cursor + MAX_PROXY_CHUNK_BYTES - 1).min(total - 1);
                let chunk_resp = match state
                    .client
                    .get(&entry.upstream_url)
                    .header(USER_AGENT, &entry.user_agent)
                    .header(RANGE, format!("bytes={cursor}-{next_end}"))
                    .send()
                    .await
                {
                    Ok(r) => r,
                    Err(_) => {
                        responder.respond(empty_cors_response(502));
                        return;
                    }
                };
                let cst = chunk_resp.status().as_u16();
                if cst == 403 || cst == 410 {
                    state.evict_stream(&key);
                    responder.respond(empty_cors_response(cst));
                    return;
                }
                if cst >= 400 {
                    responder.respond(empty_cors_response(cst));
                    return;
                }
                let Ok(chunk_bytes) = chunk_resp.bytes().await else {
                    responder.respond(empty_cors_response(502));
                    return;
                };
                if chunk_bytes.is_empty() {
                    break;
                }
                assembled.extend_from_slice(&chunk_bytes);
                cursor = assembled.len() as u64;
            }
        }

        let builder = http::Response::builder()
            .status(200)
            .header("Content-Type", &entry.content_type)
            .header("Accept-Ranges", "bytes")
            .header("Content-Length", assembled.len().to_string())
            .header("Access-Control-Allow-Origin", "*")
            .header(
                "Access-Control-Expose-Headers",
                "Content-Range, Content-Length, Accept-Ranges",
            )
            .header("Cache-Control", "private, max-age=300");

        responder.respond(
            builder
                .body(assembled)
                .unwrap_or_else(|_| empty_cors_response(500)),
        );
    });
}

#[tauri::command]
pub async fn ytm_proxy_http(
    state: State<'_, AudioStreamState>,
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
    body_base64: Option<String>,
) -> Result<HttpRelayResponse, String> {
    let method_upper = method
        .as_deref()
        .unwrap_or("GET")
        .trim()
        .to_ascii_uppercase();
    let req_method = match method_upper.as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        _ => return Err("Unsupported HTTP method".into()),
    };
    let target = is_allowed_relay_url(&url, &method_upper)
        .ok_or_else(|| "Disallowed HTTP relay target host".to_string())?;

    let host_lower = target
        .host_str()
        .map(|h| h.to_ascii_lowercase())
        .unwrap_or_default();
    let is_innertube_req = target.path().starts_with("/youtubei/");
    let default_origin = if host_lower == "music.youtube.com" {
        "https://music.youtube.com"
    } else {
        "https://www.youtube.com"
    };

    let mut req_builder = state.proxy_client.request(req_method.clone(), target);
    let mut has_ua = false;
    let mut has_origin = false;
    let mut has_referer = false;
    if let Some(hdrs) = headers {
        for (k, v) in hdrs {
            let lower = k.to_ascii_lowercase();
            if ALLOWED_RELAY_HEADERS.iter().any(|allowed| *allowed == lower)
                && v.len() <= 4096
                && !v.contains('\r')
                && !v.contains('\n')
            {
                if lower == "user-agent" {
                    has_ua = true;
                } else if lower == "origin" {
                    has_origin = true;
                } else if lower == "referer" {
                    has_referer = true;
                }
                if let (Ok(name), Ok(val)) = (
                    HeaderName::from_bytes(k.as_bytes()),
                    HeaderValue::from_str(&v),
                ) {
                    req_builder = req_builder.header(name, val);
                }
            }
        }
    }
    if is_innertube_req && !has_ua {
        req_builder = req_builder.header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
        );
    }
    if is_innertube_req && !has_origin {
        req_builder = req_builder.header(ORIGIN, default_origin);
    }
    if is_innertube_req && !has_referer {
        req_builder = req_builder.header(REFERER, format!("{default_origin}/"));
    }

    if req_method == reqwest::Method::POST {
        if let Some(b64) = body_base64 {
            let decoded = BASE64_STANDARD
                .decode(b64.as_bytes())
                .map_err(|e| format!("Invalid body_base64: {e}"))?;
            if decoded.len() > MAX_RELAY_BODY_BYTES {
                return Err("Request body exceeds cap".into());
            }
            req_builder = req_builder.body(decoded);
        } else if let Some(text_body) = body {
            if text_body.len() > MAX_RELAY_BODY_BYTES {
                return Err("Request body exceeds cap".into());
            }
            req_builder = req_builder.body(text_body);
        }
    }

    let resp = req_builder
        .send()
        .await
        .map_err(|e| format!("Relay request failed: {e}"))?;

    let status = resp.status().as_u16();
    let status_text = resp
        .status()
        .canonical_reason()
        .unwrap_or("")
        .to_string();
    let mut out_headers = HashMap::new();
    for (k, v) in resp.headers() {
        let lower = k.as_str().to_ascii_lowercase();
        if lower != "set-cookie" {
            if let Ok(val) = v.to_str() {
                out_headers.insert(lower, val.to_string());
            }
        }
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Relay body read failed: {e}"))?;
    if bytes.len() > MAX_RELAY_RESPONSE_BYTES {
        return Err("Relay response exceeded 8MB cap".into());
    }

    Ok(HttpRelayResponse {
        status,
        status_text,
        headers: out_headers,
        body_base64: BASE64_STANDARD.encode(&bytes),
    })
}

#[tauri::command]
pub async fn ytm_register_resolved_stream(
    state: State<'_, AudioStreamState>,
    video_id: String,
    quality: Option<String>,
    upstream_url: String,
    mime_type: Option<String>,
    itag: Option<u32>,
    bitrate_kbps: Option<u32>,
    content_length: Option<u64>,
    duration_sec: Option<u64>,
    codec: Option<String>,
    user_agent: Option<String>,
) -> Result<ResolvedAudioStream, String> {
    let trimmed_id = video_id.trim();
    if !is_safe_video_id(trimmed_id) {
        return Err("Invalid video_id".into());
    }
    let trimmed_url = upstream_url.trim().to_string();
    if !is_allowed_googlevideo_url(&trimmed_url) {
        return Err("Disallowed upstream stream host".into());
    }
    let q = quality
        .unwrap_or_else(|| "high_opus".to_string())
        .trim()
        .to_ascii_lowercase();
    let mime = mime_type
        .filter(|m| !m.trim().is_empty())
        .unwrap_or_else(|| "audio/webm; codecs=\"opus\"".to_string());
    let resolved_codec = codec
        .filter(|c| !c.trim().is_empty())
        .unwrap_or_else(|| {
            let lower = mime.to_ascii_lowercase();
            if lower.contains("opus") {
                "opus".to_string()
            } else if lower.contains("mp4a") || lower.contains("aac") {
                "aac".to_string()
            } else {
                "audio".to_string()
            }
        });
    let resolved_ua = user_agent
        .filter(|u| !u.trim().is_empty() && !u.contains('\r') && !u.contains('\n'))
        .unwrap_or_else(|| {
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36".to_string()
        });

    let preflight_total = preflight_stream_url(
        &state.client,
        &trimmed_url,
        &resolved_ua,
        content_length,
    )
    .await
    .map_err(|status| format!("Registered stream preflight failed (HTTP {status})"))?;

    let expires_at_ms = parse_expire_ms_from_url(&trimmed_url);
    let key = format!("{}_{}", trimmed_id, q);
    let encoded_key = utf8_percent_encode(&key, NON_ALPHANUMERIC).to_string();
    let resolved = ResolvedAudioStream {
        stream_url: build_proxy_stream_url(&encoded_key, next_stream_epoch()),
        mime_type: mime.clone(),
        bitrate_kbps: bitrate_kbps.unwrap_or(0),
        itag: itag.unwrap_or(0),
        codec: resolved_codec,
        duration_sec: duration_sec.unwrap_or(0),
        expires_at_ms,
    };

    state.insert_stream(
        key,
        CachedStreamEntry {
            upstream_url: trimmed_url,
            content_type: normalize_content_type(&mime),
            user_agent: resolved_ua,
            content_length: preflight_total.or(content_length),
            expires_at_ms,
            cached_at: Instant::now(),
            resolved: resolved.clone(),
        },
    );

    Ok(resolved)
}

// -----------------------------------------------------------------------------
// SponsorBlock
// -----------------------------------------------------------------------------

#[tauri::command]
pub async fn fetch_sponsorblock_segments(
    state: State<'_, AudioStreamState>,
    video_id: String,
    categories: Vec<String>,
) -> Result<Vec<SponsorBlockSegment>, String> {
    Ok(fetch_sponsorblock_inner(&state, &video_id, &categories).await)
}

async fn fetch_sponsorblock_inner(
    state: &AudioStreamState,
    video_id: &str,
    categories: &[String],
) -> Vec<SponsorBlockSegment> {
    let trimmed = video_id.trim();
    if !is_safe_video_id(trimmed) {
        return Vec::new();
    }

    let mut clean_cats: Vec<String> = categories
        .iter()
        .map(|c| c.trim().to_ascii_lowercase())
        .filter(|c| ALLOWED_SPONSORBLOCK_CATEGORIES.contains(&c.as_str()))
        .collect();
    clean_cats.sort();
    clean_cats.dedup();

    if clean_cats.is_empty() {
        return Vec::new();
    }

    let cache_key = format!("{trimmed}:{}", clean_cats.join(","));
    if let Ok(guard) = state.sponsorblock_cache.lock() {
        if let Some((cached_at, segments)) = guard.get(&cache_key) {
            if cached_at.elapsed() < Duration::from_secs(30 * 60) {
                return segments.clone();
            }
        }
    }

    let cats_json = serde_json::to_string(&clean_cats).unwrap_or_else(|_| "[]".to_string());
    let encoded_cats = utf8_percent_encode(&cats_json, NON_ALPHANUMERIC).to_string();
    let url = format!(
        "https://sponsor.ajay.app/api/skipSegments?videoID={trimmed}&categories={encoded_cats}"
    );

    let segments = match state
        .client
        .get(&url)
        .timeout(Duration::from_secs(5))
        .header(USER_AGENT, "Mussy/1.0 (https://github.com/NguyenTaiPhat/MUSSY)")
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            let raw: Value = resp.json().await.unwrap_or(Value::Null);
            parse_sponsorblock_json(&raw)
        }
        _ => Vec::new(),
    };

    if let Ok(mut guard) = state.sponsorblock_cache.lock() {
        if guard.len() >= SPONSORBLOCK_CACHE_MAX_ENTRIES {
            guard.clear();
        }
        guard.insert(cache_key, (Instant::now(), segments.clone()));
    }

    segments
}

fn parse_sponsorblock_json(raw: &Value) -> Vec<SponsorBlockSegment> {
    let Some(arr) = raw.as_array() else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for item in arr {
        let Some(seg) = item.get("segment").and_then(|v| v.as_array()) else {
            continue;
        };
        if seg.len() < 2 {
            continue;
        }
        let Some(start_sec) = seg[0].as_f64() else {
            continue;
        };
        let Some(end_sec) = seg[1].as_f64() else {
            continue;
        };
        if !start_sec.is_finite() || !end_sec.is_finite() || end_sec <= start_sec + 0.4 {
            continue;
        }
        let category = item
            .get("category")
            .and_then(|v| v.as_str())
            .unwrap_or("sponsor")
            .to_string();
        let uuid = item
            .get("UUID")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("{category}-{start_sec:.2}-{end_sec:.2}"));
        out.push(SponsorBlockSegment {
            uuid,
            category,
            start_sec,
            end_sec,
        });
    }
    out.sort_by(|a, b| a.start_sec.total_cmp(&b.start_sec));
    out
}

// -----------------------------------------------------------------------------
// AutoEQ Headphone Database (jaakkopasanen/AutoEq)
// -----------------------------------------------------------------------------

fn parse_autoeq_index(markdown: &str) -> Vec<AutoEqSearchResult> {
    let mut out = Vec::new();
    for line in markdown.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with("- [") {
            continue;
        }
        let Some(close_bracket) = trimmed.find("](") else {
            continue;
        };
        let name = trimmed[3..close_bracket].trim();
        let rest = &trimmed[close_bracket + 2..];
        let Some(close_paren) = rest.find(')') else {
            continue;
        };
        let raw_path = rest[..close_paren].trim();
        let path = raw_path.strip_prefix("./").unwrap_or(raw_path);
        if name.is_empty() || path.is_empty() || path.contains("..") {
            continue;
        }
        let after = rest[close_paren + 1..].trim();
        let source = after
            .strip_prefix("by ")
            .unwrap_or(after)
            .trim()
            .to_string();

        out.push(AutoEqSearchResult {
            name: name.to_string(),
            source,
            path: path.to_string(),
        });
    }
    out
}

async fn load_or_fetch_autoeq_index(
    app: &AppHandle,
    state: &AudioStreamState,
) -> Result<Vec<AutoEqSearchResult>, String> {
    if let Ok(guard) = state.autoeq_index.lock() {
        if let Some(ref cached) = *guard {
            return Ok(cached.clone());
        }
    }

    let cache_file = app
        .path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("autoeq-index.md"));

    // Use disk cache if less than 7 days old
    if let Some(ref p) = cache_file {
        if let Ok(meta) = std::fs::metadata(p) {
            if let Ok(modified) = meta.modified() {
                if modified
                    .elapsed()
                    .map(|e| e < Duration::from_secs(7 * 86400))
                    .unwrap_or(false)
                {
                    if let Ok(text) = std::fs::read_to_string(p) {
                        let parsed = parse_autoeq_index(&text);
                        if !parsed.is_empty() {
                            if let Ok(mut guard) = state.autoeq_index.lock() {
                                *guard = Some(parsed.clone());
                            }
                            return Ok(parsed);
                        }
                    }
                }
            }
        }
    }

    let resp = state
        .client
        .get(AUTOEQ_INDEX_URL)
        .timeout(Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("AutoEQ index fetch failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("AutoEQ index HTTP {}", resp.status()));
    }
    let text = resp
        .text()
        .await
        .map_err(|e| format!("AutoEQ index read failed: {e}"))?;

    if let Some(ref p) = cache_file {
        if let Some(parent) = p.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let _ = std::fs::write(p, &text);
    }

    let parsed = parse_autoeq_index(&text);
    if let Ok(mut guard) = state.autoeq_index.lock() {
        *guard = Some(parsed.clone());
    }
    Ok(parsed)
}

#[tauri::command]
pub async fn search_autoeq_profiles(
    app: AppHandle,
    state: State<'_, AudioStreamState>,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<AutoEqSearchResult>, String> {
    let q = query.trim().to_ascii_lowercase();
    if q.len() < 2 {
        return Ok(Vec::new());
    }
    let max_results = limit.unwrap_or(20).clamp(1, 50);
    let tokens: Vec<&str> = q.split_whitespace().collect();
    let index = load_or_fetch_autoeq_index(&app, &state).await?;

    let mut scored: Vec<(i32, &AutoEqSearchResult)> = Vec::new();
    for item in &index {
        let name_lower = item.name.to_ascii_lowercase();
        let src_lower = item.source.to_ascii_lowercase();
        if !tokens
            .iter()
            .all(|tok| name_lower.contains(tok) || src_lower.contains(tok))
        {
            continue;
        }
        let mut score = 0;
        if name_lower == q {
            score += 100;
        } else if name_lower.starts_with(&q) {
            score += 60;
        } else if name_lower.contains(&q) {
            score += 35;
        }
        // Prefer well-known reference databases
        if src_lower.contains("oratory1990") {
            score += 12;
        } else if src_lower.contains("crinacle") || src_lower.contains("rtings") {
            score += 8;
        }
        scored.push((score, item));
    }

    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.name.len().cmp(&b.1.name.len())));
    Ok(scored
        .into_iter()
        .take(max_results)
        .map(|(_, item)| item.clone())
        .collect())
}

fn parse_fixed_band_eq_txt(name: &str, text: &str) -> Option<AutoEqProfile> {
    let mut preamp_db: f32 = 0.0;
    let mut band_pairs: Vec<(f64, f32)> = Vec::new();

    for line in text.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Preamp:") {
            let val_str = rest.trim().trim_end_matches("dB").trim();
            if let Ok(v) = val_str.parse::<f32>() {
                preamp_db = v.clamp(-12.0, 12.0);
            }
            continue;
        }
        if !trimmed.starts_with("Filter ") {
            continue;
        }
        // Format: Filter 1: ON PK Fc 31 Hz Gain 2.5 dB Q 1.41
        let tokens: Vec<&str> = trimmed.split_whitespace().collect();
        let mut freq: Option<f64> = None;
        let mut gain: Option<f32> = None;
        for i in 0..tokens.len() {
            if tokens[i] == "Fc" && i + 1 < tokens.len() {
                freq = tokens[i + 1].parse::<f64>().ok();
            } else if tokens[i] == "Gain" && i + 1 < tokens.len() {
                gain = tokens[i + 1].parse::<f32>().ok();
            }
        }
        if let (Some(f), Some(g)) = (freq, gain) {
            if f > 0.0 && g.is_finite() {
                band_pairs.push((f, g.clamp(-12.0, 12.0)));
            }
        }
    }

    if band_pairs.is_empty() {
        return None;
    }

    let mut bands = [0.0f32; 10];
    for (idx, &target_freq) in EQ_FREQUENCIES_10.iter().enumerate() {
        let log_target = target_freq.ln();
        if let Some((_, g)) = band_pairs.iter().min_by(|a, b| {
            (a.0.ln() - log_target)
                .abs()
                .total_cmp(&(b.0.ln() - log_target).abs())
        }) {
            bands[idx] = (*g * 10.0).round() / 10.0;
        }
    }

    Some(AutoEqProfile {
        name: name.to_string(),
        preamp_db: (preamp_db * 10.0).round() / 10.0,
        bands,
    })
}

fn parse_graphic_eq_txt(name: &str, text: &str) -> Option<AutoEqProfile> {
    let raw = text
        .lines()
        .find_map(|l| l.trim().strip_prefix("GraphicEQ:"))?;
    let mut points: Vec<(f64, f64)> = Vec::new();
    for pair in raw.split(';') {
        let mut it = pair.split_whitespace();
        let Some(f_str) = it.next() else { continue };
        let Some(g_str) = it.next() else { continue };
        if let (Ok(f), Ok(g)) = (f_str.parse::<f64>(), g_str.parse::<f64>()) {
            if f > 0.0 && g.is_finite() {
                points.push((f, g));
            }
        }
    }
    if points.len() < 2 {
        return None;
    }
    points.sort_by(|a, b| a.0.total_cmp(&b.0));

    let mut bands = [0.0f32; 10];
    let mut max_gain = 0.0f32;
    for (idx, &target) in EQ_FREQUENCIES_10.iter().enumerate() {
        let g = if target <= points[0].0 {
            points[0].1
        } else if target >= points[points.len() - 1].0 {
            points[points.len() - 1].1
        } else {
            let mut val = 0.0;
            for w in points.windows(2) {
                if target >= w[0].0 && target <= w[1].0 {
                    let denom = (w[1].0.ln() - w[0].0.ln()).max(1e-9);
                    let t = (target.ln() - w[0].0.ln()) / denom;
                    val = w[0].1 + (w[1].1 - w[0].1) * t;
                    break;
                }
            }
            val
        };
        let clamped = (g as f32).clamp(-12.0, 12.0);
        if clamped > max_gain {
            max_gain = clamped;
        }
        bands[idx] = (clamped * 10.0).round() / 10.0;
    }

    let preamp_db = if max_gain > 0.5 {
        ((-max_gain * 10.0).round() / 10.0).clamp(-12.0, 0.0)
    } else {
        0.0
    };

    Some(AutoEqProfile {
        name: name.to_string(),
        preamp_db,
        bands,
    })
}

#[tauri::command]
pub async fn fetch_autoeq_profile(
    state: State<'_, AudioStreamState>,
    path: String,
    name: String,
) -> Result<Option<AutoEqProfile>, String> {
    let trimmed_path = path.trim().trim_start_matches("./").trim_matches('/');
    if trimmed_path.is_empty()
        || trimmed_path.contains("..")
        || trimmed_path.contains('\\')
        || trimmed_path.starts_with("http")
    {
        return Err("Invalid AutoEQ profile path".to_string());
    }

    let leaf = trimmed_path
        .rsplit('/')
        .next()
        .unwrap_or(name.trim());
    let decoded_leaf = percent_decode_str(leaf).decode_utf8_lossy().to_string();
    let encoded_fixed = format!(
        "{AUTOEQ_RESULTS_BASE}{trimmed_path}/{}%20FixedBandEQ.txt",
        utf8_percent_encode(&decoded_leaf, NON_ALPHANUMERIC)
    );
    let encoded_graphic = format!(
        "{AUTOEQ_RESULTS_BASE}{trimmed_path}/{}%20GraphicEQ.txt",
        utf8_percent_encode(&decoded_leaf, NON_ALPHANUMERIC)
    );

    // 1. Prefer FixedBandEQ (matches our exact 10-band EQ frequencies)
    if let Ok(resp) = state
        .client
        .get(&encoded_fixed)
        .timeout(Duration::from_secs(10))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(text) = resp.text().await {
                if let Some(profile) = parse_fixed_band_eq_txt(&name, &text) {
                    return Ok(Some(profile));
                }
            }
        }
    }

    // 2. Fallback to GraphicEQ interpolated to 10 bands
    if let Ok(resp) = state
        .client
        .get(&encoded_graphic)
        .timeout(Duration::from_secs(10))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(text) = resp.text().await {
                if let Some(profile) = parse_graphic_eq_txt(&name, &text) {
                    return Ok(Some(profile));
                }
            }
        }
    }

    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_fixed_band_eq_correctly() {
        let sample = "\
Preamp: -4.2 dB
Filter 1: ON PK Fc 31 Hz Gain 3.5 dB Q 1.41
Filter 2: ON PK Fc 62 Hz Gain 2.0 dB Q 1.41
Filter 3: ON PK Fc 125 Hz Gain -1.5 dB Q 1.41
Filter 4: ON PK Fc 250 Hz Gain -2.0 dB Q 1.41
Filter 5: ON PK Fc 500 Hz Gain 0.5 dB Q 1.41
Filter 6: ON PK Fc 1000 Hz Gain 1.0 dB Q 1.41
Filter 7: ON PK Fc 2000 Hz Gain 2.5 dB Q 1.41
Filter 8: ON PK Fc 4000 Hz Gain 4.0 dB Q 1.41
Filter 9: ON PK Fc 8000 Hz Gain -1.0 dB Q 1.41
Filter 10: ON PK Fc 16000 Hz Gain 0.0 dB Q 1.41
";
        let profile = parse_fixed_band_eq_txt("Sony WH-1000XM4", sample).expect("profile");
        assert_eq!(profile.preamp_db, -4.2);
        assert_eq!(profile.bands[0], 3.5);
        assert_eq!(profile.bands[7], 4.0);
        assert_eq!(profile.bands[9], 0.0);
    }

    #[test]
    fn parses_sponsorblock_and_filters_short_segments() {
        let raw = json!([
            { "segment": [10.0, 22.5], "category": "intro", "UUID": "u1" },
            { "segment": [5.0, 5.1], "category": "sponsor", "UUID": "too-short" },
            { "segment": [120.0, 145.0], "category": "outro", "UUID": "u2" }
        ]);
        let segs = parse_sponsorblock_json(&raw);
        assert_eq!(segs.len(), 2);
        assert_eq!(segs[0].uuid, "u1");
        assert_eq!(segs[1].category, "outro");
    }

    #[test]
    fn picks_preferred_itag_with_fallback() {
        let candidates = vec![
            AudioCandidate {
                itag: 250,
                url: "https://rr1---sn.googlevideo.com/videoplayback".into(),
                mime_type: "audio/webm; codecs=\"opus\"".into(),
                codec: "opus".into(),
                bitrate_bps: 66_000,
                content_length: Some(1_000_000),
                duration_sec: 180,
            },
            AudioCandidate {
                itag: 251,
                url: "https://rr1---sn.googlevideo.com/videoplayback".into(),
                mime_type: "audio/webm; codecs=\"opus\"".into(),
                codec: "opus".into(),
                bitrate_bps: 132_000,
                content_length: Some(2_000_000),
                duration_sec: 180,
            },
            AudioCandidate {
                itag: 140,
                url: "https://rr1---sn.googlevideo.com/videoplayback".into(),
                mime_type: "audio/mp4; codecs=\"mp4a.40.2\"".into(),
                codec: "aac".into(),
                bitrate_bps: 128_000,
                content_length: Some(1_950_000),
                duration_sec: 180,
            },
        ];

        assert_eq!(pick_best_audio_candidate(&candidates, "low").unwrap().itag, 250);
        assert_eq!(pick_best_audio_candidate(&candidates, "medium").unwrap().itag, 251);
        assert_eq!(pick_best_audio_candidate(&candidates, "high_opus").unwrap().itag, 251);
        assert_eq!(pick_best_audio_candidate(&candidates, "high_aac").unwrap().itag, 140);
    }

    #[test]
    fn validates_googlevideo_hosts_and_blocks_ssrf() {
        assert!(is_allowed_googlevideo_url("https://rr3---sn-4g5ednsd.googlevideo.com/videoplayback?id=1"));
        assert!(!is_allowed_googlevideo_url("http://rr3.googlevideo.com/videoplayback"));
        assert!(!is_allowed_googlevideo_url("https://evilgooglevideo.com/videoplayback"));
        assert!(!is_allowed_googlevideo_url("https://127.0.0.1/secret"));
        assert!(!is_allowed_googlevideo_url("https://user@rr3.googlevideo.com/videoplayback"));
    }

    #[test]
    fn validates_relay_hosts_strictly() {
        assert!(is_allowed_relay_url("https://jnn-pa.googleapis.com/$rpc/google.internal.waa.v1.Waa/Create", "POST").is_some());
        assert!(is_allowed_relay_url("https://www.youtube.com/youtubei/v1/player", "POST").is_some());
        assert!(is_allowed_relay_url("https://lh3.googleusercontent.com/abc=w800-h800", "GET").is_some());
        assert!(is_allowed_relay_url("https://lh3.googleusercontent.com/abc=w800-h800", "POST").is_none());
        assert!(is_allowed_relay_url("http://www.youtube.com/", "GET").is_none());
        assert!(is_allowed_relay_url("https://127.0.0.1:8080/", "GET").is_none());
        assert!(is_allowed_relay_url("https://evil.com/", "GET").is_none());
    }

    #[test]
    fn builds_platform_valid_proxy_stream_url() {
        let url = build_proxy_stream_url("abc_high_opus", 42);
        #[cfg(target_os = "windows")]
        assert_eq!(url, "http://mussy-stream.localhost/audio?key=abc_high_opus&v=42");
        assert!(url.contains("key=abc_high_opus&v=42"));
    }

    #[test]
    fn parses_client_range_and_caps_open_range() {
        let (s, e) = parse_client_range("bytes=0-", Some(10_000_000)).unwrap();
        assert_eq!(s, 0);
        assert_eq!(e, Some(MAX_PROXY_CHUNK_BYTES - 1));
        assert_eq!(MAX_PROXY_CHUNK_BYTES, 2 * 1024 * 1024);

        let (s2, e2) = parse_client_range("bytes=500-999", Some(10_000_000)).unwrap();
        assert_eq!(s2, 500);
        assert_eq!(e2, Some(999));
    }

    #[test]
    fn native_aac_selector_never_picks_opus_and_respects_quality_tier() {
        let opus_only = vec![AudioCandidate {
            itag: 251,
            url: "https://rr1.googlevideo.com/videoplayback".into(),
            mime_type: "audio/webm; codecs=\"opus\"".into(),
            codec: "opus".into(),
            bitrate_bps: 160_000,
            content_length: Some(2_000_000),
            duration_sec: 180,
        }];
        assert!(pick_best_native_aac_candidate(&opus_only, "high").is_none());

        let mixed = vec![
            opus_only[0].clone(),
            AudioCandidate {
                itag: 139,
                url: "https://rr1.googlevideo.com/videoplayback?itag=139".into(),
                mime_type: "audio/mp4; codecs=\"mp4a.40.5\"".into(),
                codec: "aac".into(),
                bitrate_bps: 48_000,
                content_length: Some(900_000),
                duration_sec: 180,
            },
            AudioCandidate {
                itag: 140,
                url: "https://rr1.googlevideo.com/videoplayback?itag=140".into(),
                mime_type: "audio/mp4; codecs=\"mp4a.40.2\"".into(),
                codec: "aac".into(),
                bitrate_bps: 129_000,
                content_length: Some(2_400_000),
                duration_sec: 180,
            },
            AudioCandidate {
                itag: 141,
                url: "https://rr1.googlevideo.com/videoplayback?itag=141".into(),
                mime_type: "audio/mp4; codecs=\"mp4a.40.2\"".into(),
                codec: "aac".into(),
                bitrate_bps: 256_000,
                content_length: Some(4_800_000),
                duration_sec: 180,
            },
        ];
        assert_eq!(pick_best_native_aac_candidate(&mixed, "low").unwrap().itag, 139);
        assert_eq!(pick_best_native_aac_candidate(&mixed, "medium").unwrap().itag, 140);
        assert_eq!(pick_best_native_aac_candidate(&mixed, "high").unwrap().itag, 141);
    }

    #[test]
    fn direct_blocked_circuit_breaker_toggles_cleanly() {
        let state = AudioStreamState::new();
        assert!(!state.is_direct_blocked());
        state.mark_direct_blocked();
        assert!(state.is_direct_blocked());
        state.clear_direct_blocked();
        assert!(!state.is_direct_blocked());
    }

    #[test]
    fn computes_eof_preflight_range_only_above_1_5mb_cliff() {
        assert_eq!(compute_preflight_eof_range(500_000), None);
        assert_eq!(compute_preflight_eof_range(EOF_CLIFF_MIN_BYTES), None);
        assert_eq!(
            compute_preflight_eof_range(3_200_000).as_deref(),
            Some("bytes=3199998-3199999")
        );
    }
}
