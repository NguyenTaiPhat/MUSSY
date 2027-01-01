use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, COOKIE, ORIGIN, REFERER, USER_AGENT};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const YTM_ORIGIN: &str = "https://music.youtube.com";
const YTM_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ESSENTIAL_COOKIES: &[&str] = &[
    "SAPISID",
    "APISID",
    "HSID",
    "SSID",
    "SID",
    "SIDCC",
    "LOGIN_INFO",
    "PREF",
    "VISITOR_INFO1_LIVE",
    "__Secure-1PAPISID",
    "__Secure-3PAPISID",
    "__Secure-1PSID",
    "__Secure-3PSID",
    "__Secure-1PSIDTS",
    "__Secure-3PSIDTS",
    "__Secure-1PSIDCC",
    "__Secure-3PSIDCC",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmAccountStatus {
    pub authenticated: bool,
    pub name: Option<String>,
    pub email: Option<String>,
    pub avatar_url: Option<String>,
    pub channel_handle: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmTrackItem {
    pub video_id: String,
    pub title: String,
    pub artist_name: String,
    pub album_title: Option<String>,
    pub duration_sec: u32,
    pub cover_url: Option<String>,
    #[serde(default)]
    pub release_year: Option<String>,
    #[serde(default)]
    pub play_count: Option<u64>,
    #[serde(default)]
    pub play_count_text: Option<String>,
    #[serde(default)]
    pub release_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmSearchPage {
    pub tracks: Vec<YtmTrackItem>,
    pub continuation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmPlaylistSummary {
    pub playlist_id: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub cover_url: Option<String>,
    pub track_count: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmHomeSection {
    pub title: String,
    pub tracks: Vec<YtmTrackItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmArtistRelease {
    pub id: String,
    pub title: String,
    pub release_type: String,
    pub year: Option<String>,
    pub subtitle: Option<String>,
    pub cover_url: Option<String>,
    pub browse_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmRelatedArtist {
    pub id: String,
    pub name: String,
    pub subtitle: Option<String>,
    pub avatar_url: Option<String>,
    pub browse_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmArtistDetail {
    pub browse_id: String,
    pub name: String,
    pub avatar_url: Option<String>,
    pub banner_url: Option<String>,
    pub subscriber_count: Option<String>,
    pub hero_video_id: Option<String>,
    pub bio: Option<String>,
    pub tracks: Vec<YtmTrackItem>,
    pub videos: Vec<YtmTrackItem>,
    pub albums: Vec<YtmArtistRelease>,
    pub singles: Vec<YtmArtistRelease>,
    pub related_artists: Vec<YtmRelatedArtist>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RustLyricsResponse {
    pub format: String,
    pub content: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YtmPlaybackSession {
    pub video_id: String,
    pub cpn: String,
    pub watchtime_url: Option<String>,
    pub playback_reported: bool,
}

static CPN_COUNTER: AtomicU64 = AtomicU64::new(1);

fn authenticated_cookie_header(app: &AppHandle) -> Option<String> {
    let cookies = load_cookies(app)?;
    compute_sapisidhash(&cookies)?;
    Some(cookies)
}

fn apply_ytm_auth_headers(headers: &mut HeaderMap, cookies: &str) {
    headers.insert(ORIGIN, HeaderValue::from_static(YTM_ORIGIN));
    headers.insert(REFERER, HeaderValue::from_static("https://music.youtube.com/"));
    headers.insert("X-Origin", HeaderValue::from_static(YTM_ORIGIN));
    headers.insert("X-Goog-AuthUser", HeaderValue::from_static("0"));
    if let Ok(val) = HeaderValue::from_str(cookies) {
        headers.insert(COOKIE, val);
    }
    if let Some(auth) = compute_sapisidhash(cookies) {
        if let Ok(val) = HeaderValue::from_str(&auth) {
            headers.insert(AUTHORIZATION, val);
        }
    }
}

fn is_valid_ytm_id_token(raw: &str, min_len: usize, max_len: usize) -> bool {
    let len = raw.len();
    len >= min_len
        && len <= max_len
        && raw
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn generate_cpn() -> String {
    const ALPHABET: &[u8] =
        b"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x5A17_9E23_1B4F_0C8D);
    let seq = CPN_COUNTER.fetch_add(1, Ordering::Relaxed);
    let mut state = nanos ^ seq.wrapping_mul(0x9E37_79B9_7F4A_7C15);
    let mut out = String::with_capacity(16);
    for _ in 0..16 {
        // SplitMix64 step so every character spreads cleanly across the 64-char alphabet
        state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^= z >> 31;
        out.push(ALPHABET[(z as usize) % ALPHABET.len()] as char);
    }
    out
}

fn rewrite_stats_url(
    raw_url: &str,
    expected_path_prefix: &str,
    params: &[(&str, String)],
) -> Option<String> {
    let mut parsed = url::Url::parse(raw_url.trim()).ok()?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    let host = parsed.host_str()?.to_ascii_lowercase();
    if host != "music.youtube.com" && host != "www.youtube.com" && host != "s.youtube.com" {
        return None;
    }
    if !parsed.path().starts_with(expected_path_prefix) {
        return None;
    }
    parsed.set_host(Some("music.youtube.com")).ok()?;

    if !params.is_empty() {
        let replace_keys: std::collections::HashSet<&str> =
            params.iter().map(|(k, _)| *k).collect();
        let kept: Vec<(String, String)> = parsed
            .query_pairs()
            .filter(|(k, _)| !replace_keys.contains(k.as_ref()))
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        {
            let mut qp = parsed.query_pairs_mut();
            qp.clear();
            for (k, v) in kept {
                qp.append_pair(&k, &v);
            }
            for (k, v) in params {
                qp.append_pair(k, v);
            }
        }
    }

    Some(parsed.to_string())
}

fn session_file_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_local_data_dir().ok()?;
    let _ = std::fs::create_dir_all(&dir);
    Some(dir.join("ytm-session.dat"))
}

fn save_cookies(app: &AppHandle, cookie_header: &str) -> Result<(), String> {
    let path = session_file_path(app).ok_or_else(|| "Cannot resolve app data dir".to_string())?;
    std::fs::write(&path, cookie_header).map_err(|e| e.to_string())
}

pub(crate) fn load_cookies(app: &AppHandle) -> Option<String> {
    let path = session_file_path(app)?;
    std::fs::read_to_string(&path)
        .ok()
        .filter(|s| !s.trim().is_empty())
}

fn delete_cookies(app: &AppHandle) {
    if let Some(path) = session_file_path(app) {
        let _ = std::fs::remove_file(path);
    }
}

fn extract_cookie_value(cookie_header: &str, name: &str) -> Option<String> {
    for part in cookie_header.split(';') {
        let trimmed = part.trim();
        if let Some((k, v)) = trimmed.split_once('=') {
            if k.trim() == name {
                let val = v.trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

pub(crate) fn compute_sapisidhash(cookie_header: &str) -> Option<String> {
    let sapisid = extract_cookie_value(cookie_header, "__Secure-3PAPISID")
        .or_else(|| extract_cookie_value(cookie_header, "SAPISID"))?;
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()?
        .as_secs();
    let raw = format!("{ts} {sapisid} {YTM_ORIGIN}");
    let mut hasher = Sha1::new();
    hasher.update(raw.as_bytes());
    let digest = hasher.finalize();
    let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    Some(format!("SAPISIDHASH {ts}_{hex}"))
}

async fn innertube_post(
    app: &AppHandle,
    endpoint: &str,
    mut payload: Value,
    use_auth: bool,
) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static(YTM_USER_AGENT));
    headers.insert(ORIGIN, HeaderValue::from_static(YTM_ORIGIN));
    headers.insert(REFERER, HeaderValue::from_static("https://music.youtube.com/"));
    headers.insert("X-Origin", HeaderValue::from_static(YTM_ORIGIN));
    headers.insert("X-Goog-AuthUser", HeaderValue::from_static("0"));
    headers.insert(
        "X-YouTube-Client-Name",
        HeaderValue::from_static("67"),
    );
    headers.insert(
        "X-YouTube-Client-Version",
        HeaderValue::from_static("1.20260101.01.00"),
    );

    if use_auth {
        if let Some(cookies) = load_cookies(app) {
            apply_ytm_auth_headers(&mut headers, &cookies);
        }
    }

    if let Some(obj) = payload.as_object_mut() {
        obj.insert(
            "context".to_string(),
            json!({
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20260101.01.00",
                    "hl": "vi",
                    "gl": "VN"
                }
            }),
        );
    }

    let url = format!("{YTM_ORIGIN}/youtubei/v1/{endpoint}?prettyPrint=false");
    let resp = client
        .post(&url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("InnerTube HTTP {}", resp.status()));
    }

    resp.json::<Value>().await.map_err(|e| e.to_string())
}

fn parse_duration_text(text: &str) -> u32 {
    let parts: Vec<&str> = text.trim().split(':').collect();
    match parts.len() {
        2 => {
            let m = parts[0].parse::<u32>().unwrap_or(0);
            let s = parts[1].parse::<u32>().unwrap_or(0);
            m * 60 + s
        }
        3 => {
            let h = parts[0].parse::<u32>().unwrap_or(0);
            let m = parts[1].parse::<u32>().unwrap_or(0);
            let s = parts[2].parse::<u32>().unwrap_or(0);
            h * 3600 + m * 60 + s
        }
        _ => 0,
    }
}

fn extract_year_token(text: &str) -> Option<String> {
    text.split(|c: char| !c.is_ascii_digit())
        .find(|tok| {
            tok.len() == 4
                && (tok.starts_with("19") || tok.starts_with("20"))
                && tok.chars().all(|c| c.is_ascii_digit())
        })
        .map(|s| s.to_string())
}

fn is_standalone_year(text: &str) -> bool {
    let t = text.trim();
    t.len() == 4 && (t.starts_with("19") || t.starts_with("20")) && t.chars().all(|c| c.is_ascii_digit())
}

fn fold_vietnamese_char(c: char) -> char {
    match c {
        'à' | 'á' | 'ả' | 'ã' | 'ạ' | 'ă' | 'ằ' | 'ắ' | 'ẳ' | 'ẵ' | 'ặ' | 'â' | 'ầ' | 'ấ' | 'ẩ' | 'ẫ' | 'ậ' => 'a',
        'đ' => 'd',
        'è' | 'é' | 'ẻ' | 'ẽ' | 'ẹ' | 'ê' | 'ề' | 'ế' | 'ể' | 'ễ' | 'ệ' => 'e',
        'ì' | 'í' | 'ỉ' | 'ĩ' | 'ị' => 'i',
        'ò' | 'ó' | 'ỏ' | 'õ' | 'ọ' | 'ô' | 'ồ' | 'ố' | 'ổ' | 'ỗ' | 'ộ' | 'ơ' | 'ờ' | 'ớ' | 'ở' | 'ỡ' | 'ợ' => 'o',
        'ù' | 'ú' | 'ủ' | 'ũ' | 'ụ' | 'ư' | 'ừ' | 'ứ' | 'ử' | 'ữ' | 'ự' => 'u',
        'ỳ' | 'ý' | 'ỷ' | 'ỹ' | 'ỵ' => 'y',
        _ => c,
    }
}

fn runs_text(val: &Value) -> String {
    if let Some(s) = val.get("simpleText").and_then(|v| v.as_str()) {
        return s.to_string();
    }
    if let Some(runs) = val.get("runs").and_then(|v| v.as_array()) {
        return runs
            .iter()
            .filter_map(|r| r.get("text").and_then(|t| t.as_str()))
            .collect::<Vec<_>>()
            .join("");
    }
    String::new()
}

fn upscale_thumbnail_url(url: &str, is_banner: bool) -> String {
    if !(url.contains("googleusercontent.com/") || url.contains("ggpht.com/")) {
        return url.to_string();
    }
    let Some(eq_idx) = url.rfind('=') else {
        return url.to_string();
    };
    let (prefix, params) = (&url[..eq_idx], &url[eq_idx + 1..]);
    if params.is_empty() || params.contains('/') {
        return url.to_string();
    }

    let mut tokens: Vec<String> = params.split('-').map(|s| s.to_string()).collect();
    let mut changed = false;

    for i in 0..tokens.len() {
        if i + 1 < tokens.len()
            && tokens[i].starts_with('w')
            && tokens[i + 1].starts_with('h')
        {
            if let (Ok(w), Ok(h)) = (
                tokens[i][1..].parse::<u32>(),
                tokens[i + 1][1..].parse::<u32>(),
            ) {
                if w > 0 && h > 0 {
                    let is_ultra_wide = (w as f64) > (h as f64) * 2.0;
                    if is_banner || is_ultra_wide {
                        let target_w = 1600u32;
                        if w < target_w {
                            let new_h = ((h as f64) * (target_w as f64) / (w as f64))
                                .round()
                                .max(1.0) as u32;
                            tokens[i] = format!("w{target_w}");
                            tokens[i + 1] = format!("h{new_h}");
                            changed = true;
                        }
                    } else {
                        let target = 800u32;
                        let longest = w.max(h);
                        if longest < target {
                            let scale = (target as f64) / (longest as f64);
                            let new_w = ((w as f64) * scale).round().max(1.0) as u32;
                            let new_h = ((h as f64) * scale).round().max(1.0) as u32;
                            tokens[i] = format!("w{new_w}");
                            tokens[i + 1] = format!("h{new_h}");
                            changed = true;
                        }
                    }
                    break;
                }
            }
        }
    }

    if !changed {
        for tok in &mut tokens {
            if let Some(rest) = tok.strip_prefix('s') {
                if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
                    if let Ok(s) = rest.parse::<u32>() {
                        let target = if is_banner { 1600u32 } else { 544u32 };
                        if s > 0 && s < target {
                            *tok = format!("s{target}");
                            changed = true;
                        }
                    }
                    break;
                }
            }
        }
    }

    if changed {
        format!("{prefix}={}", tokens.join("-"))
    } else {
        url.to_string()
    }
}

fn best_thumbnail(val: &Value) -> Option<String> {
    let thumbs = val
        .get("thumbnail")
        .and_then(|t| t.get("musicThumbnailRenderer"))
        .and_then(|r| r.get("thumbnail"))
        .and_then(|t| t.get("thumbnails"))
        .or_else(|| val.get("thumbnails"))
        .and_then(|a| a.as_array())?;
    thumbs
        .last()
        .and_then(|t| t.get("url"))
        .and_then(|u| u.as_str())
        .map(|s| upscale_thumbnail_url(s, false))
}

/// Parses English & Vietnamese YouTube Music play/view count labels into an integer count.
/// Supports formats like:
/// - EN: `"1.2M plays"`, `"12M views"`, `"450K plays"`, `"1.5B views"`, `"1,234 plays"`, `"123,456 views"`, `"1 play"`
/// - VI: `"1,2 Tr lượt phát"`, `"450 N lượt xem"`, `"1,5 T lượt xem"`, `"12.345 lượt phát"`, `"980 lượt xem"`
fn parse_play_count_text(raw: &str) -> Option<u64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let normalized = trimmed.replace('\u{00a0}', " ");
    let lower = normalized.to_lowercase();

    let suffix_match = [
        "lượt phát",
        "lượt xem",
        "plays",
        "play",
        "views",
        "view",
    ]
    .iter()
    .find(|kw| lower.ends_with(*kw))?;

    let prefix = lower
        .strip_suffix(suffix_match)?
        .trim();
    if prefix.is_empty() {
        return None;
    }

    // Separate numeric token from optional magnitude unit ("K", "M", "B", "N", "Tr", "T", "nghìn", "triệu", "tỷ")
    let mut num_end = 0usize;
    for (idx, ch) in prefix.char_indices() {
        if ch.is_ascii_digit() || ch == '.' || ch == ',' {
            num_end = idx + ch.len_utf8();
        } else {
            break;
        }
    }
    if num_end == 0 {
        return None;
    }
    let num_part = prefix[..num_end].trim();
    let unit_part = prefix[num_end..].trim().to_lowercase();

    let multiplier: f64 = match unit_part.as_str() {
        "" => 1.0,
        "k" | "n" | "nghìn" | "nghin" | "ngàn" | "ngan" => 1_000.0,
        "m" | "tr" | "triệu" | "trieu" => 1_000_000.0,
        "b" | "t" | "tỷ" | "ty" | "tỉ" | "ti" => 1_000_000_000.0,
        _ => return None,
    };

    let value: f64 = if multiplier > 1.0 {
        // Magnitude-scaled values use '.' or ',' as a decimal separator (e.g. "1.2M", "1,2 Tr")
        let normalized_num = if num_part.contains(',') && num_part.contains('.') {
            let last_comma = num_part.rfind(',').unwrap_or(0);
            let last_dot = num_part.rfind('.').unwrap_or(0);
            if last_comma > last_dot {
                num_part.replace('.', "").replace(',', ".")
            } else {
                num_part.replace(',', "")
            }
        } else if num_part.contains(',') {
            num_part.replace(',', ".")
        } else {
            num_part.to_string()
        };
        normalized_num.parse::<f64>().ok()?
    } else {
        // Exact integer counts: "," or "." are thousands separators (e.g. "12,345", "12.345", "1.234.567")
        let digits: String = num_part.chars().filter(|c| c.is_ascii_digit()).collect();
        if digits.is_empty() {
            return None;
        }
        digits.parse::<u64>().ok()? as f64
    };

    if !value.is_finite() || value < 0.0 {
        return None;
    }
    let scaled = (value * multiplier).round();
    if scaled <= 0.0 || scaled > u64::MAX as f64 {
        return None;
    }
    Some(scaled as u64)
}

fn is_valid_iso_date(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let year: u32 = match s[0..4].parse() {
        Ok(v) if (1900..=2099).contains(&v) => v,
        _ => return false,
    };
    let month: u32 = match s[5..7].parse() {
        Ok(v) if (1..=12).contains(&v) => v,
        _ => return false,
    };
    let day: u32 = match s[8..10].parse() {
        Ok(v) if (1..=31).contains(&v) => v,
        _ => return false,
    };
    let _ = (year, month, day);
    true
}

fn extract_iso_date_token(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if is_valid_iso_date(trimmed) {
        return Some(trimmed.to_string());
    }
    for tok in trimmed.split(|c: char| c.is_whitespace() || c == '•' || c == '·' || c == '|') {
        let cleaned = tok.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '-');
        if is_valid_iso_date(cleaned) {
            return Some(cleaned.to_string());
        }
    }
    None
}

fn is_generic_artist_name(name: &str) -> bool {
    let t = name.trim();
    t.is_empty() || t.eq_ignore_ascii_case("YouTube Music")
}

/// Merges metadata from an incoming duplicate `YtmTrackItem` (same `video_id`) into an existing entry,
/// preserving non-None / real values instead of clobbering with `None` or `0`.
fn merge_track_metadata(existing: &mut YtmTrackItem, incoming: &YtmTrackItem) {
    if is_generic_artist_name(&existing.artist_name) && !is_generic_artist_name(&incoming.artist_name) {
        existing.artist_name = incoming.artist_name.clone();
    } else if incoming.artist_name.len() > existing.artist_name.len()
        && incoming
            .artist_name
            .to_lowercase()
            .contains(&existing.artist_name.to_lowercase())
    {
        // Keep richer collaboration credits (e.g. "Artist A ft. Artist B" over "Artist A")
        existing.artist_name = incoming.artist_name.clone();
    }
    if existing.album_title.is_none() && incoming.album_title.is_some() {
        existing.album_title = incoming.album_title.clone();
    }
    if existing.duration_sec == 0 && incoming.duration_sec > 0 {
        existing.duration_sec = incoming.duration_sec;
    }
    if existing.cover_url.is_none() && incoming.cover_url.is_some() {
        existing.cover_url = incoming.cover_url.clone();
    }
    if existing.release_year.is_none() && incoming.release_year.is_some() {
        existing.release_year = incoming.release_year.clone();
    }
    if existing.release_date.is_none() && incoming.release_date.is_some() {
        existing.release_date = incoming.release_date.clone();
    }
    match (existing.play_count, incoming.play_count) {
        (None, Some(c)) => {
            existing.play_count = Some(c);
            if existing.play_count_text.is_none() {
                existing.play_count_text = incoming.play_count_text.clone();
            }
        }
        (Some(cur), Some(inc)) if inc > cur => {
            existing.play_count = Some(inc);
            if incoming.play_count_text.is_some() {
                existing.play_count_text = incoming.play_count_text.clone();
            }
        }
        _ => {
            if existing.play_count_text.is_none() && incoming.play_count_text.is_some() {
                existing.play_count_text = incoming.play_count_text.clone();
            }
        }
    }
}

fn upsert_track(out: &mut Vec<YtmTrackItem>, track: YtmTrackItem, limit: usize) {
    if let Some(existing) = out.iter_mut().find(|t| t.video_id == track.video_id) {
        merge_track_metadata(existing, &track);
        return;
    }
    if out.len() < limit {
        out.push(track);
    }
}

fn parse_responsive_item(item: &Value) -> Option<YtmTrackItem> {
    let video_id = item
        .pointer("/playlistItemData/videoId")
        .or_else(|| item.pointer("/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId"))
        .or_else(|| item.pointer("/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs/0/navigationEndpoint/watchEndpoint/videoId"))
        .and_then(|v| v.as_str())?
        .to_string();

    if video_id.is_empty() {
        return None;
    }

    let flex_cols = item.get("flexColumns").and_then(|v| v.as_array())?;
    let title = flex_cols
        .first()
        .and_then(|c| c.pointer("/musicResponsiveListItemFlexColumnRenderer/text"))
        .map(runs_text)
        .unwrap_or_default();

    if title.is_empty() {
        return None;
    }

    let mut artist_name = String::from("YouTube Music");
    let mut album_title: Option<String> = None;
    let mut duration_sec: u32 = 0;
    let mut release_year: Option<String> = None;
    let mut release_date: Option<String> = None;
    let mut play_count: Option<u64> = None;
    let mut play_count_text: Option<String> = None;

    fn is_meta_noise(s: &str) -> bool {
        let lower = s.trim().to_lowercase();
        lower.is_empty()
            || lower == "song"
            || lower == "bài hát"
            || lower == "video"
            || lower == "single"
            || lower == "đĩa đơn"
            || lower == "ep"
            || lower == "album"
            || lower == "và"
            || lower == "and"
            || lower == "&"
            || lower == ","
            || lower.ends_with("plays")
            || lower.ends_with("play")
            || lower.ends_with("views")
            || lower.ends_with("view")
            || lower.ends_with("lượt phát")
            || lower.ends_with("lượt xem")
            || lower.ends_with("người nghe")
            || lower.ends_with("listeners")
    }

    if let Some(col1) = flex_cols.get(1) {
        if let Some(runs) = col1
            .pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs")
            .and_then(|v| v.as_array())
        {
            // Group runs separated by bullet ("•" / "·") so multi-artist collabs like
            // ["Mr.A", " và ", "Wxrdie"] stay joined as "Mr.A và Wxrdie" instead of
            // splitting "và" into album_title.
            let mut segments: Vec<String> = Vec::new();
            let mut current = String::new();
            for r in runs {
                if let Some(text) = r.get("text").and_then(|t| t.as_str()) {
                    let trimmed = text.trim();
                    if trimmed == "•" || trimmed == "·" {
                        let seg = current.trim().to_string();
                        if !seg.is_empty() {
                            segments.push(seg);
                        }
                        current.clear();
                    } else {
                        current.push_str(text);
                    }
                }
            }
            let tail = current.trim().to_string();
            if !tail.is_empty() {
                segments.push(tail);
            }

            let mut filtered: Vec<String> = Vec::new();
            for seg in segments {
                if seg.contains(':') && parse_duration_text(&seg) > 0 {
                    duration_sec = parse_duration_text(&seg);
                } else if let Some(parsed_count) = parse_play_count_text(&seg) {
                    if play_count.is_none() {
                        play_count = Some(parsed_count);
                        play_count_text = Some(seg.trim().to_string());
                    }
                } else if is_standalone_year(&seg) {
                    if release_year.is_none() {
                        release_year = Some(seg.trim().to_string());
                    }
                } else if !is_meta_noise(&seg) {
                    if release_date.is_none() {
                        if let Some(d) = extract_iso_date_token(&seg) {
                            if release_year.is_none() {
                                release_year = Some(d[0..4].to_string());
                            }
                            release_date = Some(d);
                        }
                    }
                    if release_year.is_none() {
                        if let Some(y) = extract_year_token(&seg) {
                            release_year = Some(y);
                        }
                    }
                    filtered.push(seg);
                }
            }
            if let Some(first) = filtered.first() {
                artist_name = first.clone();
            }
            if filtered.len() >= 2 {
                album_title = Some(filtered[1].clone());
            }
        }
    }

    // Artist pages often place play counts, album link, or release year in flexColumns[2..].
    // Capture play_count/play_count_text BEFORE filtering out meta noise so album_title stays clean.
    for col in flex_cols.iter().skip(2) {
        if let Some(runs) = col
            .pointer("/musicResponsiveListItemFlexColumnRenderer/text/runs")
            .and_then(|v| v.as_array())
        {
            let full_text = col
                .pointer("/musicResponsiveListItemFlexColumnRenderer/text")
                .map(runs_text)
                .unwrap_or_default();
            let trimmed = full_text.trim();
            if trimmed.is_empty() {
                continue;
            }
            if play_count.is_none() {
                if let Some(parsed_count) = parse_play_count_text(trimmed) {
                    play_count = Some(parsed_count);
                    play_count_text = Some(trimmed.to_string());
                    continue;
                }
                for seg in trimmed.split(['•', '·']) {
                    let s = seg.trim();
                    if let Some(parsed_count) = parse_play_count_text(s) {
                        play_count = Some(parsed_count);
                        play_count_text = Some(s.to_string());
                        break;
                    }
                }
            }
            if release_date.is_none() {
                if let Some(d) = extract_iso_date_token(trimmed) {
                    if release_year.is_none() {
                        release_year = Some(d[0..4].to_string());
                    }
                    release_date = Some(d);
                }
            }
            if release_year.is_none() {
                if is_standalone_year(trimmed) {
                    release_year = Some(trimmed.to_string());
                } else if !is_meta_noise(trimmed) {
                    if let Some(y) = extract_year_token(trimmed) {
                        release_year = Some(y);
                    }
                }
            }
            if album_title.is_none() && !is_standalone_year(trimmed) {
                let has_album_link = runs.iter().any(|r| {
                    r.pointer("/navigationEndpoint/browseEndpoint/browseId")
                        .and_then(|v| v.as_str())
                        .map(|bid| bid.starts_with("MPREb_"))
                        .unwrap_or(false)
                });
                if has_album_link && !is_meta_noise(trimmed) {
                    album_title = Some(trimmed.to_string());
                }
            }
        }
    }

    if duration_sec == 0 {
        if let Some(fixed_cols) = item.get("fixedColumns").and_then(|v| v.as_array()) {
            for col in fixed_cols {
                if let Some(t) = col.pointer("/musicResponsiveListItemFixedColumnRenderer/text") {
                    let d = parse_duration_text(&runs_text(t));
                    if d > 0 {
                        duration_sec = d;
                        break;
                    }
                }
            }
        }
    }

    let cover_url = best_thumbnail(item);

    Some(YtmTrackItem {
        video_id,
        title,
        artist_name,
        album_title,
        duration_sec,
        cover_url,
        release_year,
        play_count,
        play_count_text,
        release_date,
    })
}

fn parse_two_row_item(item: &Value) -> Option<YtmTrackItem> {
    let video_id = item
        .pointer("/navigationEndpoint/watchEndpoint/videoId")
        .or_else(|| item.pointer("/thumbnailOverlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId"))
        .and_then(|v| v.as_str())?
        .to_string();

    if video_id.is_empty() {
        return None;
    }

    let title = item.get("title").map(runs_text).unwrap_or_default();
    if title.is_empty() {
        return None;
    }

    let subtitle = item.get("subtitle").map(runs_text).unwrap_or_default();
    let mut release_year: Option<String> = None;
    let mut release_date = extract_iso_date_token(&subtitle);
    if let Some(ref d) = release_date {
        release_year = Some(d[0..4].to_string());
    }
    let mut play_count: Option<u64> = None;
    let mut play_count_text: Option<String> = None;
    let mut artist_candidates: Vec<String> = Vec::new();

    for raw_seg in subtitle.split(['•', '·']) {
        let seg = raw_seg.trim();
        if seg.is_empty() {
            continue;
        }
        if let Some(parsed_count) = parse_play_count_text(seg) {
            if play_count.is_none() {
                play_count = Some(parsed_count);
                play_count_text = Some(seg.to_string());
            }
            continue;
        }
        if is_standalone_year(seg) {
            if release_year.is_none() {
                release_year = Some(seg.to_string());
            }
            continue;
        }
        let lower = seg.to_lowercase();
        let is_kind = matches!(
            lower.as_str(),
            "song" | "bài hát" | "video" | "single" | "đĩa đơn" | "ep" | "album"
        );
        if !is_kind {
            if release_year.is_none() {
                if let Some(y) = extract_year_token(seg) {
                    release_year = Some(y);
                }
            }
            artist_candidates.push(seg.to_string());
        }
    }
    if release_year.is_none() {
        release_year = extract_year_token(&subtitle);
    }
    if release_date.is_none() {
        if let Some(sub2) = item.get("secondTitle").map(runs_text) {
            release_date = extract_iso_date_token(&sub2);
        }
    }
    let artist_name = artist_candidates
        .into_iter()
        .next()
        .unwrap_or_else(|| "YouTube Music".to_string());

    let cover_url = item
        .get("thumbnailRenderer")
        .and_then(|r| r.get("musicThumbnailRenderer"))
        .and_then(|r| r.get("thumbnail"))
        .and_then(|t| t.get("thumbnails"))
        .and_then(|a| a.as_array())
        .and_then(|a| a.last())
        .and_then(|t| t.get("url"))
        .and_then(|u| u.as_str())
        .map(|s| upscale_thumbnail_url(s, false));

    Some(YtmTrackItem {
        video_id,
        title,
        artist_name,
        album_title: None,
        duration_sec: 0,
        cover_url,
        release_year,
        play_count,
        play_count_text,
        release_date,
    })
}

fn collect_tracks_recursive(val: &Value, out: &mut Vec<YtmTrackItem>, limit: usize) {
    match val {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicResponsiveListItemRenderer") {
                if let Some(track) = parse_responsive_item(renderer) {
                    upsert_track(out, track, limit);
                    return;
                }
            }
            if let Some(renderer) = map.get("musicTwoRowItemRenderer") {
                if let Some(track) = parse_two_row_item(renderer) {
                    upsert_track(out, track, limit);
                    return;
                }
            }
            for v in map.values() {
                collect_tracks_recursive(v, out, limit);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_tracks_recursive(item, out, limit);
            }
        }
        _ => {}
    }
}

fn collect_playlists_recursive(val: &Value, out: &mut Vec<YtmPlaylistSummary>, limit: usize) {
    if out.len() >= limit {
        return;
    }
    match val {
        Value::Object(map) => {
            if let Some(r) = map.get("musicTwoRowItemRenderer") {
                if let Some(browse_id) = r
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                {
                    if browse_id.starts_with("VL") || browse_id.starts_with("PL") {
                        let playlist_id = browse_id.trim_start_matches("VL").to_string();
                        let title = r.get("title").map(runs_text).unwrap_or_default();
                        if !title.is_empty() && !out.iter().any(|p| p.playlist_id == playlist_id) {
                            let subtitle = r.get("subtitle").map(runs_text);
                            let cover_url = r
                                .pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails")
                                .and_then(|a| a.as_array())
                                .and_then(|a| a.last())
                                .and_then(|t| t.get("url"))
                                .and_then(|u| u.as_str())
                                .map(|s| upscale_thumbnail_url(s, false));
                            out.push(YtmPlaylistSummary {
                                playlist_id,
                                title,
                                subtitle,
                                cover_url,
                                track_count: None,
                            });
                        }
                    }
                }
                return;
            }
            for v in map.values() {
                collect_playlists_recursive(v, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_playlists_recursive(item, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        _ => {}
    }
}

fn find_key_recursive<'a>(val: &'a Value, target_key: &str) -> Option<&'a Value> {
    match val {
        Value::Object(map) => {
            if let Some(found) = map.get(target_key) {
                return Some(found);
            }
            for v in map.values() {
                if let Some(found) = find_key_recursive(v, target_key) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for item in arr {
                if let Some(found) = find_key_recursive(item, target_key) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

#[tauri::command]
pub async fn ytm_open_login(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("ytm-auth") {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let url = url::Url::parse("https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F")
        .map_err(|e| e.to_string())?;
    let auth_win = WebviewWindowBuilder::new(&app, "ytm-auth", WebviewUrl::External(url))
        .title("Đăng nhập YouTube Music — Mussy")
        .inner_size(520.0, 720.0)
        .center()
        .build()
        .map_err(|e| e.to_string())?;

    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let target_url = url::Url::parse("https://music.youtube.com/").unwrap();
        for _ in 0..300 {
            tokio::time::sleep(Duration::from_millis(1000)).await;
            let Some(win) = app_handle.get_webview_window("ytm-auth") else {
                break;
            };
            let on_ytm = win
                .url()
                .ok()
                .and_then(|u| u.host_str().map(|h| h.contains("music.youtube.com")))
                .unwrap_or(false);
            if !on_ytm {
                continue;
            }
            if let Ok(cookies) = win.cookies_for_url(target_url.clone()) {
                let has_sapisid = cookies
                    .iter()
                    .any(|c| c.name() == "SAPISID" || c.name() == "__Secure-3PAPISID");
                let has_sid = cookies
                    .iter()
                    .any(|c| c.name() == "SID" || c.name() == "__Secure-3PSID");
                if has_sapisid && has_sid {
                    let header = cookies
                        .iter()
                        .filter(|c| ESSENTIAL_COOKIES.contains(&c.name()))
                        .map(|c| format!("{}={}", c.name(), c.value()))
                        .collect::<Vec<_>>()
                        .join("; ");
                    if save_cookies(&app_handle, &header).is_ok() {
                        if let Some(audio_state) =
                            app_handle.try_state::<crate::audio_stream::AudioStreamState>()
                        {
                            audio_state.clear_direct_blocked();
                        }
                        let _ = win.close();
                        let _ = app_handle.emit("ytm:auth-changed", true);
                        break;
                    }
                }
            }
        }
    });

    let _ = auth_win.set_focus();
    Ok(())
}

#[tauri::command]
pub async fn ytm_get_status(app: AppHandle) -> Result<YtmAccountStatus, String> {
    let Some(cookies) = load_cookies(&app) else {
        return Ok(YtmAccountStatus {
            authenticated: false,
            name: None,
            email: None,
            avatar_url: None,
            channel_handle: None,
        });
    };

    if compute_sapisidhash(&cookies).is_none() {
        return Ok(YtmAccountStatus {
            authenticated: false,
            name: None,
            email: None,
            avatar_url: None,
            channel_handle: None,
        });
    }

    match innertube_post(&app, "account/account_menu", json!({}), true).await {
        Ok(data) => {
            if let Some(h) = find_key_recursive(&data, "activeAccountHeaderRenderer") {
                let name = h.get("accountName").map(runs_text).filter(|s| !s.is_empty());
                let channel_handle = h
                    .get("channelHandle")
                    .map(runs_text)
                    .filter(|s| !s.is_empty());
                let email = h.get("email").map(runs_text).filter(|s| !s.is_empty());
                let avatar_url = h
                    .pointer("/accountPhoto/thumbnails")
                    .and_then(|a| a.as_array())
                    .and_then(|a| a.last())
                    .and_then(|t| t.get("url"))
                    .and_then(|u| u.as_str())
                    .map(|s| upscale_thumbnail_url(s, false));

                return Ok(YtmAccountStatus {
                    authenticated: true,
                    name,
                    email,
                    avatar_url,
                    channel_handle,
                });
            }
            Ok(YtmAccountStatus {
                authenticated: true,
                name: Some("YouTube Music".to_string()),
                email: None,
                avatar_url: None,
                channel_handle: None,
            })
        }
        Err(_) => Ok(YtmAccountStatus {
            authenticated: false,
            name: None,
            email: None,
            avatar_url: None,
            channel_handle: None,
        }),
    }
}

#[tauri::command]
pub async fn ytm_logout(app: AppHandle) -> Result<(), String> {
    delete_cookies(&app);
    if let Some(audio_state) = app.try_state::<crate::audio_stream::AudioStreamState>() {
        audio_state.clear_direct_blocked();
    }
    let _ = app.emit("ytm:auth-changed", false);
    Ok(())
}

fn extract_continuation_token_recursive(val: &Value) -> Option<String> {
    match val {
        Value::Object(map) => {
            if let Some(conts) = map.get("continuations").and_then(|v| v.as_array()) {
                for c in conts {
                    if let Some(tok) = c
                        .pointer("/nextContinuationData/continuation")
                        .and_then(|v| v.as_str())
                    {
                        if !tok.is_empty() {
                            return Some(tok.to_string());
                        }
                    }
                }
            }
            if let Some(tok) = val
                .pointer("/continuationItemRenderer/continuationEndpoint/continuationCommand/token")
                .and_then(|v| v.as_str())
            {
                if !tok.is_empty() {
                    return Some(tok.to_string());
                }
            }
            for v in map.values() {
                if let Some(found) = extract_continuation_token_recursive(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for item in arr {
                if let Some(found) = extract_continuation_token_recursive(item) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

#[tauri::command]
pub async fn ytm_search(
    app: AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<YtmTrackItem>, String> {
    let max_items = limit.unwrap_or(30).clamp(1, 80);
    let data = innertube_post(
        &app,
        "search",
        json!({
            "query": query,
            "params": "EgWKAQIIAWoMEAMQBBAJEAoQBRAT"
        }),
        true,
    )
    .await?;

    let mut tracks = Vec::new();
    collect_tracks_recursive(&data, &mut tracks, max_items);
    let mut token = extract_continuation_token_recursive(&data);
    let mut pages = 0;
    while tracks.len() < max_items && pages < 2 {
        let Some(tok) = token else {
            break;
        };
        pages += 1;
        let Ok(next_data) =
            innertube_post(&app, "search", json!({ "continuation": tok }), true).await
        else {
            break;
        };
        let prev_len = tracks.len();
        collect_tracks_recursive(&next_data, &mut tracks, max_items);
        if tracks.len() == prev_len {
            break;
        }
        token = extract_continuation_token_recursive(&next_data);
    }
    Ok(tracks)
}

const SEARCH_CONT_GENERAL_MARKER: &str = "__GENERAL__";
const SEARCH_CONT_GENERAL_PREFIX: &str = "__GEN__:";

#[tauri::command]
pub async fn ytm_search_paged(
    app: AppHandle,
    query: String,
    continuation: Option<String>,
    limit: Option<usize>,
) -> Result<YtmSearchPage, String> {
    let max_items = limit.unwrap_or(30).clamp(1, 60);
    let trimmed_cont = continuation
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let (data, is_general_mode) = match trimmed_cont {
        Some(SEARCH_CONT_GENERAL_MARKER) => {
            let d = innertube_post(&app, "search", json!({ "query": query }), true).await?;
            (d, true)
        }
        Some(raw_tok) => {
            if let Some(tok) = raw_tok.strip_prefix(SEARCH_CONT_GENERAL_PREFIX) {
                let d = innertube_post(&app, "search", json!({ "continuation": tok }), true).await?;
                (d, true)
            } else {
                let d = innertube_post(&app, "search", json!({ "continuation": raw_tok }), true).await?;
                (d, false)
            }
        }
        None => {
            let d = innertube_post(
                &app,
                "search",
                json!({
                    "query": query,
                    "params": "EgWKAQIIAWoMEAMQBBAJEAoQBRAT"
                }),
                true,
            )
            .await?;
            (d, false)
        }
    };

    let mut tracks = Vec::new();
    collect_tracks_recursive(&data, &mut tracks, max_items);
    let next_raw = extract_continuation_token_recursive(&data);

    let next_cont = if is_general_mode {
        next_raw.map(|t| format!("{SEARCH_CONT_GENERAL_PREFIX}{t}"))
    } else if let Some(tok) = next_raw {
        Some(tok)
    } else {
        // Songs filter exhausted: allow one more "Tìm thêm" hop into unfiltered YTM search (covers, live, OSTs)
        Some(SEARCH_CONT_GENERAL_MARKER.to_string())
    };

    Ok(YtmSearchPage {
        tracks,
        continuation: next_cont,
    })
}

#[tauri::command]
pub async fn ytm_get_home(app: AppHandle) -> Result<Vec<YtmHomeSection>, String> {
    let data = innertube_post(&app, "browse", json!({ "browseId": "FEmusic_home" }), true).await?;
    let mut sections = Vec::new();

    if let Some(contents) = data
        .pointer("/contents/singleColumnBrowseResultsRenderer/tabs/0/tabRenderer/content/sectionListRenderer/contents")
        .and_then(|v| v.as_array())
    {
        for shelf in contents {
            let renderer = shelf
                .get("musicCarouselShelfRenderer")
                .or_else(|| shelf.get("musicShelfRenderer"));
            if let Some(r) = renderer {
                let title = r
                    .pointer("/header/musicCarouselShelfBasicHeaderRenderer/title")
                    .or_else(|| r.get("title"))
                    .map(runs_text)
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Đề xuất cho bạn".to_string());
                let mut tracks = Vec::new();
                collect_tracks_recursive(r, &mut tracks, 16);
                if !tracks.is_empty() {
                    sections.push(YtmHomeSection { title, tracks });
                }
            }
        }
    }

    Ok(sections)
}

#[tauri::command]
pub async fn ytm_get_liked_songs(app: AppHandle) -> Result<Vec<YtmTrackItem>, String> {
    let data = innertube_post(
        &app,
        "browse",
        json!({ "browseId": "FEmusic_liked_videos" }),
        true,
    )
    .await?;
    let mut tracks = Vec::new();
    collect_tracks_recursive(&data, &mut tracks, 80);
    Ok(tracks)
}

#[tauri::command]
pub async fn ytm_get_playlists(app: AppHandle) -> Result<Vec<YtmPlaylistSummary>, String> {
    let data = innertube_post(
        &app,
        "browse",
        json!({ "browseId": "FEmusic_liked_playlists" }),
        true,
    )
    .await?;
    let mut playlists = Vec::new();
    collect_playlists_recursive(&data, &mut playlists, 50);
    Ok(playlists)
}

#[tauri::command]
pub async fn ytm_get_album_tracks(
    app: AppHandle,
    browse_id: Option<String>,
    playlist_id: Option<String>,
    album_title: Option<String>,
    artist_name: Option<String>,
    cover_url: Option<String>,
) -> Result<Vec<YtmTrackItem>, String> {
    let target_browse = browse_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .or_else(|| {
            playlist_id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|p| {
                    if p.starts_with("VL") {
                        p.to_string()
                    } else {
                        format!("VL{p}")
                    }
                })
        });

    let mut tracks = Vec::new();

    if let Some(bid) = target_browse {
        if let Ok(data) = innertube_post(&app, "browse", json!({ "browseId": bid }), true).await {
            let header = find_key_recursive(&data, "musicResponsiveHeaderRenderer")
                .or_else(|| find_key_recursive(&data, "musicDetailHeaderRenderer"));
            let header_cover = header
                .and_then(|h| {
                    h.pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
                        .and_then(|a| a.as_array())
                        .and_then(|a| a.last())
                        .and_then(|t| t.get("url"))
                        .and_then(|u| u.as_str())
                        .map(|s| upscale_thumbnail_url(s, false))
                })
                .or_else(|| cover_url.clone());
            let header_year = header.and_then(|h| {
                h.get("subtitle")
                    .map(runs_text)
                    .and_then(|s| extract_year_token(&s))
                    .or_else(|| {
                        h.get("secondSubtitle")
                            .map(runs_text)
                            .and_then(|s| extract_year_token(&s))
                    })
            });

            collect_tracks_recursive(&data, &mut tracks, 60);

            for t in &mut tracks {
                if t.cover_url.is_none() {
                    t.cover_url = header_cover.clone();
                }
                if t.release_year.is_none() {
                    t.release_year = header_year.clone();
                }
                if (t.artist_name.is_empty() || t.artist_name == "YouTube Music")
                    && artist_name.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false)
                {
                    t.artist_name = artist_name.clone().unwrap();
                }
                if t.album_title.is_none() {
                    t.album_title = album_title.clone();
                }
            }
        }
    }

    // Fallback: search album title + artist if browse returned empty
    if tracks.is_empty() {
        let q = format!(
            "{} {}",
            album_title.as_deref().unwrap_or(""),
            artist_name.as_deref().unwrap_or("")
        )
        .trim()
        .to_string();
        if !q.is_empty() {
            if let Ok(data) = innertube_post(
                &app,
                "search",
                json!({
                    "query": q,
                    "params": "EgWKAQIIAWoMEAMQBBAJEAoQBRAT"
                }),
                true,
            )
            .await
            {
                let mut raw = Vec::new();
                collect_tracks_recursive(&data, &mut raw, 15);
                let artist_norm = artist_name
                    .as_deref()
                    .map(normalize_match_key)
                    .unwrap_or_default();
                let title_norm = album_title
                    .as_deref()
                    .map(normalize_match_key)
                    .unwrap_or_default();
                for item in raw {
                    let a_norm = normalize_match_key(&item.artist_name);
                    let t_norm = normalize_match_key(&item.title);
                    let alb_norm = item
                        .album_title
                        .as_deref()
                        .map(normalize_match_key)
                        .unwrap_or_default();
                    let matches_artist =
                        artist_norm.is_empty() || a_norm.contains(&artist_norm);
                    let matches_release = title_norm.is_empty()
                        || t_norm.contains(&title_norm)
                        || alb_norm.contains(&title_norm);
                    if matches_artist && matches_release {
                        tracks.push(item);
                    }
                }
            }
        }
    }

    Ok(tracks)
}

#[tauri::command]
pub async fn ytm_get_playlist_tracks(
    app: AppHandle,
    playlist_id: String,
) -> Result<Vec<YtmTrackItem>, String> {
    let browse_id = if playlist_id.starts_with("VL") {
        playlist_id
    } else {
        format!("VL{playlist_id}")
    };
    let data = innertube_post(&app, "browse", json!({ "browseId": browse_id }), true).await?;
    let mut tracks = Vec::new();
    collect_tracks_recursive(&data, &mut tracks, 100);
    Ok(tracks)
}

#[tauri::command]
pub async fn ytm_get_history(app: AppHandle) -> Result<Vec<YtmTrackItem>, String> {
    let data = innertube_post(&app, "browse", json!({ "browseId": "FEmusic_history" }), true).await?;
    let mut tracks = Vec::new();
    collect_tracks_recursive(&data, &mut tracks, 50);
    Ok(tracks)
}

#[tauri::command]
pub async fn ytm_set_like(
    app: AppHandle,
    video_id: String,
    liked: bool,
) -> Result<(), String> {
    if authenticated_cookie_header(&app).is_none() {
        return Ok(());
    }
    let endpoint = if liked { "like/like" } else { "like/removelike" };
    let _ = innertube_post(
        &app,
        endpoint,
        json!({
            "target": {
                "videoId": video_id
            }
        }),
        true,
    )
    .await?;
    Ok(())
}

#[tauri::command]
pub async fn ytm_report_playback_start(
    app: AppHandle,
    video_id: String,
    playlist_id: Option<String>,
) -> Result<Option<YtmPlaybackSession>, String> {
    let Some(cookies) = authenticated_cookie_header(&app) else {
        return Ok(None);
    };
    let clean_vid = video_id.trim().to_string();
    if !is_valid_ytm_id_token(&clean_vid, 1, 64) {
        return Ok(None);
    }

    let cpn = generate_cpn();
    let mut payload = serde_json::Map::new();
    payload.insert("videoId".to_string(), json!(clean_vid));
    payload.insert("cpn".to_string(), json!(cpn));
    payload.insert("contentCheckOk".to_string(), json!(true));
    payload.insert("racyCheckOk".to_string(), json!(true));
    payload.insert(
        "playbackContext".to_string(),
        json!({
            "contentPlaybackContext": {
                "html5Preference": "HTML5_PREF_WANTS"
            }
        }),
    );
    if let Some(pl) = playlist_id
        .as_deref()
        .map(str::trim)
        .filter(|s| is_valid_ytm_id_token(s, 2, 96))
    {
        payload.insert("playlistId".to_string(), json!(pl));
    }

    let player_json = innertube_post(&app, "player", Value::Object(payload), true).await?;

    let raw_playback_url = player_json
        .pointer("/playbackTracking/videostatsPlaybackUrl/baseUrl")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let raw_watchtime_url = player_json
        .pointer("/playbackTracking/videostatsWatchtimeUrl/baseUrl")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let watchtime_url = raw_watchtime_url
        .and_then(|u| rewrite_stats_url(u, "/api/stats/watchtime", &[]));

    let playback_reported = if let Some(pb_url) = raw_playback_url.and_then(|u| {
        rewrite_stats_url(
            u,
            "/api/stats/playback",
            &[
                ("ver", "2".to_string()),
                ("c", "web_remix".to_string()),
                ("cver", "1.20260101.01.00".to_string()),
                ("cbrver", "1.20260101.01.00".to_string()),
                ("cpn", cpn.clone()),
                ("fmt", "251".to_string()),
                ("rtn", "0".to_string()),
                ("rt", "0".to_string()),
            ],
        )
    }) {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .map_err(|e| e.to_string())?;
        let mut headers = HeaderMap::new();
        headers.insert(USER_AGENT, HeaderValue::from_static(YTM_USER_AGENT));
        apply_ytm_auth_headers(&mut headers, &cookies);
        match client.get(&pb_url).headers(headers).send().await {
            Ok(resp) => resp.status().is_success(),
            Err(_) => false,
        }
    } else {
        false
    };

    Ok(Some(YtmPlaybackSession {
        video_id: clean_vid,
        cpn,
        watchtime_url,
        playback_reported,
    }))
}

#[tauri::command]
pub async fn ytm_report_watchtime(
    app: AppHandle,
    watchtime_url: String,
    cpn: String,
    start_sec: f64,
    current_sec: f64,
    is_final: bool,
) -> Result<bool, String> {
    let Some(cookies) = authenticated_cookie_header(&app) else {
        return Ok(false);
    };
    let clean_cpn = cpn.trim().to_string();
    if !is_valid_ytm_id_token(&clean_cpn, 8, 32) {
        return Ok(false);
    }

    let safe_start = if start_sec.is_finite() {
        start_sec.clamp(0.0, 86_400.0)
    } else {
        0.0
    };
    let safe_current = if current_sec.is_finite() {
        current_sec.clamp(safe_start, 86_400.0)
    } else {
        safe_start
    };

    let mut params = vec![
        ("ver", "2".to_string()),
        ("c", "web_remix".to_string()),
        ("cver", "1.20260101.01.00".to_string()),
        ("cbrver", "1.20260101.01.00".to_string()),
        ("cpn", clean_cpn),
        ("st", format!("{safe_start:.3}")),
        ("et", format!("{safe_current:.3}")),
        ("cmt", format!("{safe_current:.3}")),
        ("fmt", "251".to_string()),
    ];
    if is_final {
        params.push(("final", "1".to_string()));
    } else {
        params.push(("state", "playing".to_string()));
    }

    let Some(target_url) = rewrite_stats_url(&watchtime_url, "/api/stats/watchtime", &params)
    else {
        return Ok(false);
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let mut headers = HeaderMap::new();
    headers.insert(USER_AGENT, HeaderValue::from_static(YTM_USER_AGENT));
    apply_ytm_auth_headers(&mut headers, &cookies);

    match client.get(&target_url).headers(headers).send().await {
        Ok(resp) => Ok(resp.status().is_success()),
        Err(_) => Ok(false),
    }
}

fn normalize_match_key(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(fold_vietnamese_char)
        .filter(|c| c.is_alphanumeric())
        .collect()
}

fn track_matches_artist(track: &YtmTrackItem, artist_name: &str) -> bool {
    let target = normalize_match_key(artist_name);
    if target.len() < 2 {
        return false;
    }
    let normalized_credits = track
        .artist_name
        .to_lowercase()
        .replace("featuring", ",")
        .replace("feat.", ",")
        .replace("ft.", ",")
        .replace(" và ", ",")
        .replace(" x ", ",");
    for part in normalized_credits.split(&[',', '&', '/', '•', '·', '+', ';'][..]) {
        let part_norm = normalize_match_key(part);
        if part_norm.is_empty() {
            continue;
        }
        if part_norm == target || (target.len() >= 6 && part_norm.contains(&target)) {
            return true;
        }
    }
    false
}

fn find_best_artist_in_search(val: &Value, query: &str) -> Option<YtmRelatedArtist> {
    let mut candidates: Vec<YtmRelatedArtist> = Vec::new();
    collect_artist_candidates_from_search(val, &mut candidates, 12);
    if candidates.is_empty() {
        return None;
    }
    let q_norm = normalize_match_key(query);
    candidates.sort_by_key(|a| {
        let n = normalize_match_key(&a.name);
        if n == q_norm {
            0
        } else if n.starts_with(&q_norm) || q_norm.starts_with(&n) {
            1
        } else if n.contains(&q_norm) {
            2
        } else {
            3
        }
    });
    candidates.into_iter().next()
}

fn collect_artist_candidates_from_search(
    val: &Value,
    out: &mut Vec<YtmRelatedArtist>,
    limit: usize,
) {
    if out.len() >= limit {
        return;
    }
    match val {
        Value::Object(map) => {
            // Top result card (musicCardShelfRenderer)
            if let Some(card) = map.get("musicCardShelfRenderer") {
                if let Some(bid) = card
                    .pointer("/title/runs/0/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                {
                    if bid.starts_with("UC") {
                        let name = card.get("title").map(runs_text).unwrap_or_default();
                        if !name.is_empty() && !out.iter().any(|a| a.id == bid) {
                            let subtitle =
                                card.get("subtitle").map(runs_text).filter(|s| !s.is_empty());
                            let avatar_url = best_thumbnail(card);
                            out.push(YtmRelatedArtist {
                                id: bid.to_string(),
                                name,
                                subtitle,
                                avatar_url,
                                browse_id: Some(bid.to_string()),
                            });
                        }
                    }
                }
            }

            // Artist list row (musicResponsiveListItemRenderer with browseEndpoint UC...)
            if let Some(row) = map.get("musicResponsiveListItemRenderer") {
                if let Some(bid) = row
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                {
                    if bid.starts_with("UC") {
                        let name = row
                            .pointer("/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text")
                            .map(runs_text)
                            .unwrap_or_default();
                        if !name.is_empty() && !out.iter().any(|a| a.id == bid) {
                            let subtitle = row
                                .pointer("/flexColumns/1/musicResponsiveListItemFlexColumnRenderer/text")
                                .map(runs_text)
                                .filter(|s| !s.is_empty());
                            let avatar_url = best_thumbnail(row);
                            out.push(YtmRelatedArtist {
                                id: bid.to_string(),
                                name,
                                subtitle,
                                avatar_url,
                                browse_id: Some(bid.to_string()),
                            });
                        }
                    }
                }
                // Also inspect artist runs inside song rows (for emerging artists without top card)
                if let Some(runs) = row
                    .pointer("/flexColumns/1/musicResponsiveListItemFlexColumnRenderer/text/runs")
                    .and_then(|v| v.as_array())
                {
                    for run in runs {
                        if let Some(bid) = run
                            .pointer("/navigationEndpoint/browseEndpoint/browseId")
                            .and_then(|v| v.as_str())
                        {
                            if bid.starts_with("UC") {
                                let name = run
                                    .get("text")
                                    .and_then(|t| t.as_str())
                                    .unwrap_or("")
                                    .trim()
                                    .to_string();
                                if !name.is_empty() && !out.iter().any(|a| a.id == bid) {
                                    out.push(YtmRelatedArtist {
                                        id: bid.to_string(),
                                        name,
                                        subtitle: Some("Nghệ sĩ".to_string()),
                                        avatar_url: best_thumbnail(row),
                                        browse_id: Some(bid.to_string()),
                                    });
                                }
                            }
                        }
                    }
                }
                return;
            }

            for v in map.values() {
                collect_artist_candidates_from_search(v, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_artist_candidates_from_search(item, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        _ => {}
    }
}

fn value_contains_browse_id(val: &Value, target_browse_id: &str) -> bool {
    match val {
        Value::Object(map) => {
            if let Some(bid) = map.get("browseId").and_then(|v| v.as_str()) {
                if bid == target_browse_id {
                    return true;
                }
            }
            map.values()
                .any(|v| value_contains_browse_id(v, target_browse_id))
        }
        Value::Array(arr) => arr
            .iter()
            .any(|item| value_contains_browse_id(item, target_browse_id)),
        _ => false,
    }
}

fn collect_tracks_for_exact_artist(
    val: &Value,
    target_browse_id: &str,
    artist_name: Option<&str>,
    out: &mut Vec<YtmTrackItem>,
    limit: usize,
) {
    if out.len() >= limit {
        return;
    }
    match val {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicResponsiveListItemRenderer") {
                if let Some(mut track) = parse_responsive_item(renderer) {
                    let matched = value_contains_browse_id(renderer, target_browse_id)
                        || artist_name
                            .map(|name| track_matches_artist(&track, name))
                            .unwrap_or(false);
                    if matched {
                        if track.artist_name == "YouTube Music" {
                            if let Some(name) = artist_name.filter(|n| !n.trim().is_empty()) {
                                track.artist_name = name.to_string();
                            }
                        }
                        upsert_track(out, track, limit);
                    }
                }
                return;
            }
            if let Some(renderer) = map.get("musicTwoRowItemRenderer") {
                let nav_bid = renderer
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if !nav_bid.starts_with("MPREb_") && !nav_bid.starts_with("UC") {
                    if let Some(mut track) = parse_two_row_item(renderer) {
                        let matched = value_contains_browse_id(renderer, target_browse_id)
                            || artist_name
                                .map(|name| track_matches_artist(&track, name))
                                .unwrap_or(false);
                        if matched {
                            if track.artist_name == "YouTube Music" {
                                if let Some(name) = artist_name.filter(|n| !n.trim().is_empty()) {
                                    track.artist_name = name.to_string();
                                }
                            }
                            upsert_track(out, track, limit);
                        }
                    }
                }
                return;
            }
            for v in map.values() {
                collect_tracks_for_exact_artist(v, target_browse_id, artist_name, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_tracks_for_exact_artist(item, target_browse_id, artist_name, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        _ => {}
    }
}

#[tauri::command]
pub async fn ytm_search_artists(
    app: AppHandle,
    query: String,
) -> Result<Vec<YtmRelatedArtist>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let data = innertube_post(&app, "search", json!({ "query": trimmed }), true).await?;
    let mut artists = Vec::new();
    collect_artist_candidates_from_search(&data, &mut artists, 8);
    let q_norm = normalize_match_key(trimmed);
    artists.sort_by_key(|a| {
        let n = normalize_match_key(&a.name);
        if n == q_norm {
            0
        } else if n.starts_with(&q_norm) || q_norm.starts_with(&n) {
            1
        } else if n.contains(&q_norm) {
            2
        } else {
            3
        }
    });
    Ok(artists)
}

#[derive(Copy, Clone, PartialEq, Eq)]
enum ReleaseShelfKind {
    Auto,
    Albums,
    Singles,
}

fn collect_artist_releases(
    val: &Value,
    albums: &mut Vec<YtmArtistRelease>,
    singles: &mut Vec<YtmArtistRelease>,
    shelf_kind: ReleaseShelfKind,
) {
    match val {
        Value::Object(map) => {
            if let Some(r) = map.get("musicTwoRowItemRenderer") {
                let bid = r
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(|s| s.to_string())
                    .or_else(|| {
                        r.pointer("/thumbnailOverlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchPlaylistEndpoint/playlistId")
                            .or_else(|| r.pointer("/navigationEndpoint/watchPlaylistEndpoint/playlistId"))
                            .and_then(|v| v.as_str())
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(|s| s.to_string())
                    });
                if let Some(bid) = bid {
                    if bid.starts_with("MPREb_")
                        || bid.starts_with("OLAK")
                        || bid.starts_with("VL")
                        || bid.starts_with("PL")
                    {
                        let title = r.get("title").map(runs_text).unwrap_or_default();
                        if !title.is_empty() {
                            let subtitle = r.get("subtitle").map(runs_text).filter(|s| !s.is_empty());
                            let cover_url = r
                                .pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails")
                                .and_then(|a| a.as_array())
                                .and_then(|a| a.last())
                                .and_then(|t| t.get("url"))
                                .and_then(|u| u.as_str())
                                .map(|s| upscale_thumbnail_url(s, false));
                            let sub_raw = subtitle.as_deref().unwrap_or("").trim();
                            let sub_lower = sub_raw.to_lowercase();
                            let explicit_single = sub_lower.contains("single")
                                || sub_lower.contains("đĩa đơn")
                                || sub_lower.contains("nhạc lẻ")
                                || sub_lower.contains("ep");
                            let explicit_album = sub_lower.contains("album");
                            let is_ep = sub_lower.contains("ep");
                            let is_single = explicit_single
                                || (shelf_kind == ReleaseShelfKind::Singles && !explicit_album);
                            let release_type = if is_ep {
                                "ep"
                            } else if is_single {
                                "single"
                            } else {
                                "album"
                            };
                            let year = extract_year_token(sub_raw);
                            let entry = YtmArtistRelease {
                                id: bid.clone(),
                                title,
                                release_type: release_type.to_string(),
                                year,
                                subtitle,
                                cover_url,
                                browse_id: Some(bid),
                            };
                            let target = if is_single { singles } else { albums };
                            if !target.iter().any(|x| x.id == entry.id) && target.len() < 60 {
                                target.push(entry);
                            }
                        }
                    }
                }
                return;
            }
            for v in map.values() {
                collect_artist_releases(v, albums, singles, shelf_kind);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_artist_releases(item, albums, singles, shelf_kind);
            }
        }
        _ => {}
    }
}

fn extract_browse_target(node: &Value) -> Option<(String, Option<String>)> {
    let bid = node
        .get("browseId")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())?
        .to_string();
    let params = node
        .get("params")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    Some((bid, params))
}

async fn browse_with_optional_params(
    app: &AppHandle,
    browse_id: &str,
    params: Option<&str>,
) -> Result<Value, String> {
    let mut payload = serde_json::Map::new();
    payload.insert("browseId".to_string(), json!(browse_id));
    if let Some(p) = params {
        payload.insert("params".to_string(), json!(p));
    }
    innertube_post(app, "browse", Value::Object(payload), true).await
}

fn extract_music_video_type(val: &Value) -> Option<&str> {
    val.pointer("/navigationEndpoint/watchEndpoint/watchEndpointMusicSupportedConfigs/watchEndpointMusicConfig/musicVideoType")
        .or_else(|| {
            val.pointer("/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/watchEndpointMusicSupportedConfigs/watchEndpointMusicConfig/musicVideoType")
        })
        .or_else(|| {
            val.pointer("/thumbnailOverlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/watchEndpointMusicSupportedConfigs/watchEndpointMusicConfig/musicVideoType")
        })
        .and_then(|v| v.as_str())
}

fn collect_videos_from_shelf(val: &Value, artist_name: &str, out: &mut Vec<YtmTrackItem>, limit: usize) {
    match val {
        Value::Object(map) => {
            if let Some(r) = map.get("musicTwoRowItemRenderer") {
                let video_type = extract_music_video_type(r).unwrap_or("");
                if video_type != "MUSIC_VIDEO_TYPE_ATV" {
                    if let Some(mut item) = parse_two_row_item(r) {
                        if item.artist_name == "YouTube Music" && !artist_name.is_empty() {
                            item.artist_name = artist_name.to_string();
                        }
                        upsert_track(out, item, limit);
                    }
                }
                return;
            }
            if let Some(r) = map.get("musicResponsiveListItemRenderer") {
                let video_type = extract_music_video_type(r).unwrap_or("");
                if video_type != "MUSIC_VIDEO_TYPE_ATV" {
                    if let Some(mut item) = parse_responsive_item(r) {
                        if item.artist_name == "YouTube Music" && !artist_name.is_empty() {
                            item.artist_name = artist_name.to_string();
                        }
                        upsert_track(out, item, limit);
                    }
                }
                return;
            }
            for v in map.values() {
                collect_videos_from_shelf(v, artist_name, out, limit);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_videos_from_shelf(item, artist_name, out, limit);
            }
        }
        _ => {}
    }
}

fn collect_related_artists(val: &Value, out: &mut Vec<YtmRelatedArtist>, limit: usize) {
    if out.len() >= limit {
        return;
    }
    match val {
        Value::Object(map) => {
            if let Some(r) = map.get("musicTwoRowItemRenderer") {
                if let Some(bid) = r
                    .pointer("/navigationEndpoint/browseEndpoint/browseId")
                    .and_then(|v| v.as_str())
                {
                    if bid.starts_with("UC") {
                        let name = r.get("title").map(runs_text).unwrap_or_default();
                        if !name.is_empty() && !out.iter().any(|a| a.id == bid) {
                            let subtitle = r.get("subtitle").map(runs_text).filter(|s| !s.is_empty());
                            let avatar_url = r
                                .pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails")
                                .and_then(|a| a.as_array())
                                .and_then(|a| a.last())
                                .and_then(|t| t.get("url"))
                                .and_then(|u| u.as_str())
                                .map(|s| upscale_thumbnail_url(s, false));
                            out.push(YtmRelatedArtist {
                                id: bid.to_string(),
                                name,
                                subtitle,
                                avatar_url,
                                browse_id: Some(bid.to_string()),
                            });
                        }
                    }
                }
                return;
            }
            for v in map.values() {
                collect_related_artists(v, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_related_artists(item, out, limit);
                if out.len() >= limit {
                    break;
                }
            }
        }
        _ => {}
    }
}

fn score_mv_candidate(item: &YtmTrackItem) -> i32 {
    let lower = item.title.to_lowercase();
    let mut score = 0;
    if lower.contains("official mv")
        || lower.contains("official music video")
        || lower.contains("m/v")
        || lower.contains("(mv)")
        || lower.contains("| mv")
    {
        score += 30;
    }
    if lower.contains("trailer")
        || lower.contains("teaser")
        || lower.contains("audio")
        || lower.contains("lyric")
        || lower.contains("behind the scenes")
        || lower.contains("making")
    {
        score -= 25;
    }
    score
}

#[tauri::command]
pub async fn ytm_get_artist(
    app: AppHandle,
    id_or_name: String,
) -> Result<Option<YtmArtistDetail>, String> {
    let trimmed = id_or_name.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let browse_id = if trimmed.starts_with("UC") && trimmed.len() >= 18 {
        trimmed.to_string()
    } else {
        // General search finds both major & indie/emerging YouTube Music artist channels reliably
        let general_data = innertube_post(
            &app,
            "search",
            json!({ "query": trimmed }),
            true,
        )
        .await?;
        match find_best_artist_in_search(&general_data, trimmed).and_then(|a| a.browse_id) {
            Some(bid) => bid,
            None => return Ok(None),
        }
    };

    let data = innertube_post(&app, "browse", json!({ "browseId": browse_id }), true).await?;

    let header = find_key_recursive(&data, "musicImmersiveHeaderRenderer")
        .or_else(|| find_key_recursive(&data, "musicVisualHeaderRenderer"))
        .or_else(|| find_key_recursive(&data, "musicHeaderRenderer"));

    let name = header
        .and_then(|h| h.get("title"))
        .map(runs_text)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| trimmed.to_string());

    let bio = header
        .and_then(|h| h.get("description"))
        .map(runs_text)
        .filter(|s| !s.is_empty());

    let subscriber_count = header
        .and_then(|h| {
            h.pointer("/subscriptionButton/subscribeButtonRenderer/subscriberCountText")
                .or_else(|| h.pointer("/subscriptionButton/subscribeButtonRenderer/longSubscriberCountText"))
        })
        .map(runs_text)
        .filter(|s| !s.is_empty());

    let banner_thumbs = header
        .and_then(|h| {
            h.pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
                .or_else(|| h.pointer("/foregroundThumbnail/musicThumbnailRenderer/thumbnail/thumbnails"))
        })
        .and_then(|v| v.as_array());

    let fg_thumbs = header
        .and_then(|h| h.pointer("/foregroundThumbnail/musicThumbnailRenderer/thumbnail/thumbnails"))
        .and_then(|v| v.as_array());

    let banner_url = banner_thumbs
        .and_then(|a| a.last())
        .and_then(|t| t.get("url"))
        .and_then(|u| u.as_str())
        .map(|s| upscale_thumbnail_url(s, true));

    let avatar_url = fg_thumbs
        .or(banner_thumbs)
        .and_then(|a| a.last())
        .and_then(|t| t.get("url"))
        .and_then(|u| u.as_str())
        .map(|s| upscale_thumbnail_url(s, false))
        .or_else(|| banner_url.clone());

    let mut tracks = Vec::new();
    let mut videos = Vec::new();
    let mut albums = Vec::new();
    let mut singles = Vec::new();
    let mut related_artists = Vec::new();

    let mut songs_see_all_target: Option<(String, Option<String>)> = None;
    let mut release_more_targets: Vec<(String, Option<String>, ReleaseShelfKind)> = Vec::new();

    if let Some(sections) = data
        .pointer("/contents/singleColumnBrowseResultsRenderer/tabs/0/tabRenderer/content/sectionListRenderer/contents")
        .and_then(|v| v.as_array())
    {
        for sec in sections {
            if let Some(shelf) = sec.get("musicShelfRenderer") {
                collect_tracks_recursive(shelf, &mut tracks, 120);
                if songs_see_all_target.is_none() {
                    songs_see_all_target = shelf
                        .pointer("/bottomEndpoint/browseEndpoint")
                        .and_then(extract_browse_target);
                }
            } else if let Some(carousel) = sec.get("musicCarouselShelfRenderer") {
                let shelf_title = carousel
                    .pointer("/header/musicCarouselShelfBasicHeaderRenderer/title")
                    .map(runs_text)
                    .unwrap_or_default()
                    .to_lowercase();

                if shelf_title.contains("video") {
                    collect_videos_from_shelf(carousel, &name, &mut videos, 30);
                } else if shelf_title.contains("fans")
                    || shelf_title.contains("người hâm mộ")
                    || shelf_title.contains("nghệ sĩ")
                    || shelf_title.contains("related")
                {
                    collect_related_artists(carousel, &mut related_artists, 12);
                } else {
                    let shelf_kind = if shelf_title.contains("single")
                        || shelf_title.contains("đĩa đơn")
                        || shelf_title.contains("nhạc lẻ")
                        || shelf_title.contains("ep")
                    {
                        ReleaseShelfKind::Singles
                    } else if shelf_title.contains("album") {
                        ReleaseShelfKind::Albums
                    } else {
                        ReleaseShelfKind::Auto
                    };
                    collect_artist_releases(carousel, &mut albums, &mut singles, shelf_kind);
                    if let Some((rel_bid, rel_params)) = carousel
                        .pointer("/header/musicCarouselShelfBasicHeaderRenderer/moreContentButton/buttonRenderer/navigationEndpoint/browseEndpoint")
                        .or_else(|| carousel.pointer("/header/musicCarouselShelfBasicHeaderRenderer/title/runs/0/navigationEndpoint/browseEndpoint"))
                        .or_else(|| carousel.pointer("/bottomEndpoint/browseEndpoint"))
                        .and_then(extract_browse_target)
                    {
                        release_more_targets.push((rel_bid, rel_params, shelf_kind));
                    }
                }
            }
        }
    }

    // Follow "See all" Songs playlist on the artist page to load full top songs + continuations
    if let Some((songs_bid, songs_params)) = songs_see_all_target {
        if let Ok(full_songs_data) =
            browse_with_optional_params(&app, &songs_bid, songs_params.as_deref()).await
        {
            collect_tracks_recursive(&full_songs_data, &mut tracks, 120);
            let mut token = extract_continuation_token_recursive(&full_songs_data);
            let mut pages = 0;
            while tracks.len() < 120 && pages < 3 {
                let Some(tok) = token else {
                    break;
                };
                pages += 1;
                let Ok(next_data) =
                    innertube_post(&app, "browse", json!({ "continuation": tok }), true).await
                else {
                    break;
                };
                let prev_len = tracks.len();
                collect_tracks_recursive(&next_data, &mut tracks, 120);
                if tracks.len() == prev_len {
                    break;
                }
                token = extract_continuation_token_recursive(&next_data);
            }
        }
    }

    // Follow "More" Albums & Singles discography pages + continuations
    for (rel_bid, rel_params, shelf_kind) in release_more_targets {
        if let Ok(rel_data) =
            browse_with_optional_params(&app, &rel_bid, rel_params.as_deref()).await
        {
            collect_artist_releases(&rel_data, &mut albums, &mut singles, shelf_kind);
            let mut token = extract_continuation_token_recursive(&rel_data);
            let mut pages = 0;
            while pages < 2 {
                let Some(tok) = token else {
                    break;
                };
                pages += 1;
                let Ok(next_data) =
                    innertube_post(&app, "browse", json!({ "continuation": tok }), true).await
                else {
                    break;
                };
                let prev_count = albums.len() + singles.len();
                collect_artist_releases(&next_data, &mut albums, &mut singles, shelf_kind);
                if albums.len() + singles.len() == prev_count {
                    break;
                }
                token = extract_continuation_token_recursive(&next_data);
            }
        }
    }

    // Enrich with distributed official songs & singles matching browse_id OR artist credit (including Vietnamese diacritics folding)
    if tracks.len() < 60 {
        if let Ok(song_search) = innertube_post(
            &app,
            "search",
            json!({
                "query": name,
                "params": "EgWKAQIIAWoMEAMQBBAJEAoQBRAT"
            }),
            true,
        )
        .await
        {
            collect_tracks_for_exact_artist(&song_search, &browse_id, Some(&name), &mut tracks, 100);
            let mut token = extract_continuation_token_recursive(&song_search);
            let mut pages = 0;
            while tracks.len() < 100 && pages < 2 {
                let Some(tok) = token else {
                    break;
                };
                pages += 1;
                let Ok(next_data) =
                    innertube_post(&app, "search", json!({ "continuation": tok }), true).await
                else {
                    break;
                };
                let prev_len = tracks.len();
                collect_tracks_for_exact_artist(
                    &next_data,
                    &browse_id,
                    Some(&name),
                    &mut tracks,
                    100,
                );
                if tracks.len() == prev_len {
                    break;
                }
                token = extract_continuation_token_recursive(&next_data);
            }
        }
    }

    // Fallback to unfiltered YTM search for OSTs / independent singles / channel uploads when needed
    if tracks.len() < 40 {
        if let Ok(general_search) = innertube_post(
            &app,
            "search",
            json!({ "query": name }),
            true,
        )
        .await
        {
            collect_tracks_for_exact_artist(&general_search, &browse_id, Some(&name), &mut tracks, 100);
            if tracks.len() < 60 {
                if let Some(tok) = extract_continuation_token_recursive(&general_search) {
                    if let Ok(next_data) =
                        innertube_post(&app, "search", json!({ "continuation": tok }), true).await
                    {
                        collect_tracks_for_exact_artist(
                            &next_data,
                            &browse_id,
                            Some(&name),
                            &mut tracks,
                            100,
                        );
                    }
                }
            }
        }
    }

    // For indie/channel artists whose uploads live on the Video shelf, or merge matching video metadata
    // (such as view counts / release years) into existing tracks by video_id or normalized title.
    if tracks.is_empty() && !videos.is_empty() {
        tracks = videos.clone();
    } else if !videos.is_empty() {
        for v in &videos {
            if let Some(existing) = tracks.iter_mut().find(|t| t.video_id == v.video_id) {
                merge_track_metadata(existing, v);
            } else if tracks.len() < 15 {
                tracks.push(v.clone());
            } else {
                // Backfill missing play_count/release_year on tracks whose clean title matches an MV
                let v_key = normalize_match_key(&clean_lyrics_title(&v.title));
                if !v_key.is_empty() {
                    if let Some(existing) = tracks
                        .iter_mut()
                        .find(|t| normalize_match_key(&clean_lyrics_title(&t.title)) == v_key)
                    {
                        if existing.play_count.is_none() && v.play_count.is_some() {
                            existing.play_count = v.play_count;
                            existing.play_count_text = v.play_count_text.clone();
                        }
                        if existing.release_year.is_none() && v.release_year.is_some() {
                            existing.release_year = v.release_year.clone();
                        }
                        if existing.release_date.is_none() && v.release_date.is_some() {
                            existing.release_date = v.release_date.clone();
                        }
                    }
                }
            }
        }
    }

    // Backfill track release_year (and album_title for singles) from discovered artist releases
    let release_lookup: Vec<(String, String, Option<String>)> = albums
        .iter()
        .chain(singles.iter())
        .filter(|r| r.year.is_some())
        .map(|r| (normalize_match_key(&r.title), r.title.clone(), r.year.clone()))
        .collect();
    if !release_lookup.is_empty() {
        for track in &mut tracks {
            if track.release_year.is_some() {
                continue;
            }
            if let Some(alb) = track.album_title.as_deref() {
                let alb_key = normalize_match_key(alb);
                if let Some((_, _, year)) = release_lookup
                    .iter()
                    .find(|(rk, _, _)| !rk.is_empty() && *rk == alb_key)
                {
                    track.release_year = year.clone();
                    continue;
                }
            }
            let title_key = normalize_match_key(&track.title);
            if let Some((_, rel_title, year)) = release_lookup
                .iter()
                .find(|(rk, _, _)| !rk.is_empty() && *rk == title_key)
            {
                track.release_year = year.clone();
                if track.album_title.is_none() {
                    track.album_title = Some(rel_title.clone());
                }
            }
        }
    }

    // Prioritize real Official MVs over trailers/teasers/lyric videos
    videos.sort_by(|a, b| score_mv_candidate(b).cmp(&score_mv_candidate(a)));

    let hero_video_id = videos.first().map(|v| v.video_id.clone());

    Ok(Some(YtmArtistDetail {
        browse_id,
        name,
        avatar_url,
        banner_url,
        subscriber_count,
        hero_video_id,
        bio,
        tracks,
        videos,
        albums,
        singles,
        related_artists,
    }))
}

fn strip_bracket_noise(input: &str, open: char, close: char) -> String {
    const NOISE_KEYWORDS: &[&str] = &[
        "official", "mv", "music video", "lyric", "visualizer", "audio",
        "ft.", "feat.", "featuring", "prod.", "live", "version", "remaster",
        "hd", "4k", "full", "ost", "soundtrack",
    ];
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find(open) {
        out.push_str(&rest[..start]);
        let after = &rest[start + open.len_utf8()..];
        if let Some(end) = after.find(close) {
            let inside = &after[..end];
            let lower = inside.to_ascii_lowercase();
            if !NOISE_KEYWORDS.iter().any(|kw| lower.contains(kw)) {
                out.push(open);
                out.push_str(inside);
                out.push(close);
            }
            rest = &after[end + close.len_utf8()..];
        } else {
            out.push_str(&rest[start..]);
            rest = "";
            break;
        }
    }
    out.push_str(rest);
    out
}

fn clean_lyrics_title(raw: &str) -> String {
    let mut s = strip_bracket_noise(raw, '(', ')');
    s = strip_bracket_noise(&s, '[', ']');
    s = strip_bracket_noise(&s, '【', '】');
    for sep in [" | ", " // ", " - Official", " - OFFICIAL"] {
        if let Some(idx) = s.find(sep) {
            s.truncate(idx);
        }
    }
    for feat in [" ft. ", " ft ", " feat. ", " feat ", " featuring "] {
        let lower = s.to_ascii_lowercase();
        if let Some(idx) = lower.find(feat) {
            s.truncate(idx);
        }
    }
    let cleaned: String = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = cleaned.trim().to_string();
    if trimmed.is_empty() {
        raw.trim().to_string()
    } else {
        trimmed
    }
}

fn primary_lyrics_artist(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    for sep in [" ft. ", " ft ", " feat. ", " feat ", " featuring ", " x ", " & ", ",", " và "] {
        let lower = s.to_ascii_lowercase();
        if let Some(idx) = lower.find(sep) {
            s.truncate(idx);
        }
    }
    let cleaned = s.trim().to_string();
    if cleaned.is_empty() {
        raw.trim().to_string()
    } else {
        cleaned
    }
}

fn is_lrc_line_tag(line: &str) -> bool {
    let t = line.trim_start();
    let bytes = t.as_bytes();
    bytes.len() >= 7
        && bytes[0] == b'['
        && bytes[1].is_ascii_digit()
        && bytes[2].is_ascii_digit()
        && bytes[3] == b':'
        && bytes[4].is_ascii_digit()
        && bytes[5].is_ascii_digit()
}

fn is_yrc_line(line: &str) -> bool {
    let t = line.trim_start();
    let Some(rest_after_open) = t.strip_prefix('[') else {
        return false;
    };
    let Some(close_idx) = rest_after_open.find(']') else {
        return false;
    };
    let header = &rest_after_open[..close_idx];
    let Some((a, b)) = header.split_once(',') else {
        return false;
    };
    if a.is_empty() || b.is_empty() || !a.bytes().all(|c| c.is_ascii_digit()) || !b.bytes().all(|c| c.is_ascii_digit()) {
        return false;
    }
    let body = &rest_after_open[close_idx + 1..];
    // Confirm presence of at least one `(startMs,durMs,` YRC word token
    for (idx, _) in body.match_indices('(') {
        if let Some(end) = body[idx + 1..].find(')') {
            let inner = &body[idx + 1..idx + 1 + end];
            let mut parts = inner.split(',');
            if let (Some(p1), Some(p2), Some(_p3)) = (parts.next(), parts.next(), parts.next()) {
                if !p1.is_empty()
                    && !p2.is_empty()
                    && p1.bytes().all(|c| c.is_ascii_digit())
                    && p2.bytes().all(|c| c.is_ascii_digit())
                {
                    return true;
                }
            }
        }
    }
    false
}

fn is_enhanced_lrc_line(line: &str) -> bool {
    if !is_lrc_line_tag(line) {
        return false;
    }
    let body = line.trim_start();
    for (idx, _) in body.match_indices('<') {
        let after = &body[idx + 1..];
        let Some(end) = after.find('>') else {
            continue;
        };
        let tag = &after[..end];
        if let Some((mins, sec_part)) = tag.split_once(':') {
            let sec_main = sec_part.split('.').next().unwrap_or("");
            if !mins.is_empty()
                && mins.len() <= 3
                && mins.bytes().all(|c| c.is_ascii_digit())
                && sec_main.len() == 2
                && sec_main.bytes().all(|c| c.is_ascii_digit())
            {
                return true;
            }
        }
    }
    false
}

fn has_word_timing_timestamps(text: &str) -> bool {
    text.lines().any(|raw| {
        let t = raw.trim();
        !t.starts_with('{') && (is_yrc_line(t) || is_enhanced_lrc_line(t))
    })
}

fn has_lrc_timestamps(text: &str) -> bool {
    text.lines().any(|raw| {
        let t = raw.trim();
        !t.starts_with('{') && (is_lrc_line_tag(t) || is_yrc_line(t))
    })
}

fn strip_lyric_timing_tags(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let chars: Vec<char> = raw.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c == '[' || c == '<' || c == '(' {
            let close = match c {
                '[' => ']',
                '<' => '>',
                _ => ')',
            };
            if let Some(rel_end) = chars[i + 1..].iter().position(|&ch| ch == close) {
                let inner: String = chars[i + 1..i + 1 + rel_end].iter().collect();
                let is_timing = if c == '(' {
                    let mut p = inner.split(',');
                    matches!(
                        (p.next(), p.next(), p.next()),
                        (Some(a), Some(b), Some(_))
                            if !a.is_empty()
                                && !b.is_empty()
                                && a.chars().all(|ch| ch.is_ascii_digit())
                                && b.chars().all(|ch| ch.is_ascii_digit())
                    )
                } else {
                    inner.contains(':') || inner.split_once(',').is_some_and(|(a, b)| {
                        !a.is_empty()
                            && !b.is_empty()
                            && a.chars().all(|ch| ch.is_ascii_digit())
                            && b.chars().all(|ch| ch.is_ascii_digit())
                    })
                };
                if is_timing {
                    i += rel_end + 2;
                    continue;
                }
            }
        }
        out.push(c);
        i += 1;
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn build_lyrics_preview(content: &str) -> String {
    content
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !(l.starts_with('{') && l.ends_with('}')))
        .map(strip_lyric_timing_tags)
        .filter(|l| !l.is_empty())
        .take(2)
        .collect::<Vec<_>>()
        .join(" · ")
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsCandidate {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub duration_sec: u32,
    pub format: String,
    pub content: String,
    pub preview: String,
    pub source: String,
    pub has_word_timing: bool,
}

#[derive(Debug, Clone)]
struct NetEaseFetchedLyric {
    song_id: u64,
    title: String,
    artist: String,
    album: Option<String>,
    duration_sec: u32,
    duration_diff: u32,
    strict_match: bool,
    has_word_timing: bool,
    content: String,
}

async fn fetch_netease_lyrics_matches(
    client: &reqwest::Client,
    free_q: &str,
    expected_title: &str,
    expected_artist: &str,
    target_duration: Option<u32>,
    max_songs: usize,
) -> Vec<NetEaseFetchedLyric> {
    if free_q.trim().is_empty() || max_songs == 0 {
        return Vec::new();
    }

    let Ok(resp) = client
        .get("https://music.163.com/api/search/get/web")
        .query(&[("s", free_q), ("type", "1"), ("limit", "6")])
        .header(REFERER, "https://music.163.com/")
        .timeout(Duration::from_secs(4))
        .send()
        .await
    else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(json) = resp.json::<Value>().await else {
        return Vec::new();
    };
    let Some(songs) = json.pointer("/result/songs").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    let exp_title_key = normalize_match_key(expected_title);
    let exp_artist_key = normalize_match_key(expected_artist);

    struct RankedSong {
        sort_key: (u8, u32),
        id: u64,
        title: String,
        artist: String,
        album: Option<String>,
        duration_sec: u32,
        duration_diff: u32,
        strict_match: bool,
    }

    let mut ranked_songs: Vec<RankedSong> = Vec::new();
    for s in songs {
        let Some(id) = s.get("id").and_then(|v| v.as_u64()) else {
            continue;
        };
        let song_title = s
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or(expected_title)
            .trim()
            .to_string();
        let artist_names: Vec<String> = s
            .get("artists")
            .or_else(|| s.get("ar"))
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|a| a.get("name").and_then(|n| n.as_str()).map(str::trim))
                    .filter(|n| !n.is_empty())
                    .map(|n| n.to_string())
                    .collect()
            })
            .unwrap_or_default();
        let artist_joined = if artist_names.is_empty() {
            expected_artist.to_string()
        } else {
            artist_names.join(", ")
        };
        let album_opt = s
            .pointer("/album/name")
            .or_else(|| s.pointer("/al/name"))
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|a| !a.is_empty())
            .map(|a| a.to_string());
        let dur_sec = s
            .get("duration")
            .or_else(|| s.get("dt"))
            .and_then(|v| v.as_u64())
            .map(|ms| (ms / 1000) as u32)
            .unwrap_or(0);
        let diff = match target_duration {
            Some(td) if td > 0 && dur_sec > 0 => td.abs_diff(dur_sec),
            _ => 0,
        };

        let cand_title_key = normalize_match_key(&song_title);
        let title_matches = !exp_title_key.is_empty()
            && !cand_title_key.is_empty()
            && (cand_title_key == exp_title_key
                || cand_title_key.contains(&exp_title_key)
                || exp_title_key.contains(&cand_title_key));
        let artist_matches = exp_artist_key.is_empty()
            || artist_names.iter().any(|name| {
                let ak = normalize_match_key(name);
                !ak.is_empty()
                    && (ak == exp_artist_key
                        || ak.contains(&exp_artist_key)
                        || exp_artist_key.contains(&ak))
            });
        let strict_match = title_matches && artist_matches;
        let tier = if strict_match {
            0
        } else if title_matches {
            1
        } else {
            2
        };

        ranked_songs.push(RankedSong {
            sort_key: (tier, diff),
            id,
            title: song_title,
            artist: artist_joined,
            album: album_opt,
            duration_sec: dur_sec,
            duration_diff: diff,
            strict_match,
        });
    }

    ranked_songs.sort_by_key(|r| r.sort_key);

    let mut results: Vec<NetEaseFetchedLyric> = Vec::new();
    for song in ranked_songs.into_iter().take(max_songs) {
        let Ok(lrc_resp) = client
            .get("https://music.163.com/api/song/lyric")
            .query(&[
                ("id", song.id.to_string()),
                ("lv", "1".to_string()),
                ("yv", "1".to_string()),
                ("tv", "-1".to_string()),
            ])
            .header(REFERER, "https://music.163.com/")
            .timeout(Duration::from_secs(4))
            .send()
            .await
        else {
            continue;
        };
        if !lrc_resp.status().is_success() {
            continue;
        }
        let Ok(lrc_json) = lrc_resp.json::<Value>().await else {
            continue;
        };

        if let Some(yrc) = lrc_json.pointer("/yrc/lyric").and_then(|v| v.as_str()) {
            if !yrc.trim().is_empty() && has_word_timing_timestamps(yrc) {
                results.push(NetEaseFetchedLyric {
                    song_id: song.id,
                    title: song.title.clone(),
                    artist: song.artist.clone(),
                    album: song.album.clone(),
                    duration_sec: song.duration_sec,
                    duration_diff: song.duration_diff,
                    strict_match: song.strict_match,
                    has_word_timing: true,
                    content: yrc.to_string(),
                });
                continue;
            }
        }

        if let Some(lyric) = lrc_json.pointer("/lrc/lyric").and_then(|v| v.as_str()) {
            if !lyric.trim().is_empty() && has_lrc_timestamps(lyric) {
                results.push(NetEaseFetchedLyric {
                    song_id: song.id,
                    title: song.title,
                    artist: song.artist,
                    album: song.album,
                    duration_sec: song.duration_sec,
                    duration_diff: song.duration_diff,
                    strict_match: song.strict_match,
                    has_word_timing: has_word_timing_timestamps(lyric),
                    content: lyric.to_string(),
                });
            }
        }
    }

    results
}

fn lrc_quality_score(text: &str) -> u32 {
    let mut total_lines: u32 = 0;
    let mut fine_lines: u32 = 0;
    let mut starts_at_zero = false;

    for raw in text.lines() {
        let t = raw.trim();
        let bytes = t.as_bytes();
        if bytes.len() >= 9
            && bytes[0] == b'['
            && bytes[1].is_ascii_digit()
            && bytes[2].is_ascii_digit()
            && bytes[3] == b':'
            && bytes[4].is_ascii_digit()
            && bytes[5].is_ascii_digit()
        {
            if total_lines == 0 && t.starts_with("[00:00.00]") {
                starts_at_zero = true;
            }
            total_lines += 1;
            if let Some(close_idx) = t.find(']') {
                let ts = &t[..=close_idx];
                if !ts.ends_with(".00]") && !ts.ends_with(".50]") {
                    fine_lines += 1;
                }
            }
        }
    }

    if total_lines == 0 {
        return 0;
    }

    let precision_pct = (fine_lines * 100) / total_lines;
    let count_bonus = if total_lines >= 12 { 30 } else { total_lines * 2 };
    let zero_penalty = if starts_at_zero { 25 } else { 0 };
    (precision_pct + count_bonus).saturating_sub(zero_penalty)
}

fn rank_lrclib_entry(
    item: &Value,
    is_synced: bool,
    target_duration: Option<u32>,
) -> Option<(u8, u32, u32, u64, bool, String)> {
    let field = if is_synced { "syncedLyrics" } else { "plainLyrics" };
    let text = item.get(field).and_then(|v| v.as_str())?.trim();
    if text.is_empty() || (is_synced && !has_lrc_timestamps(text)) {
        return None;
    }
    let item_dur = item
        .get("duration")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0)
        .round() as u32;
    let diff = match target_duration {
        Some(td) if td > 0 && item_dur > 0 => td.abs_diff(item_dur),
        _ => 0,
    };
    let bucket = match (is_synced, target_duration.filter(|&d| d > 0)) {
        (true, Some(_)) if diff <= 3 => 0,
        (true, Some(_)) if diff <= 10 => 1,
        (true, Some(_)) if diff <= 25 => 2,
        (true, _) => 3,
        (false, Some(_)) if diff <= 15 => 4,
        (false, _) => 5,
    };
    let quality = if is_synced { lrc_quality_score(text) } else { 0 };
    let id = item.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
    Some((bucket, u32::MAX - quality, diff, u64::MAX - id, is_synced, text.to_string()))
}

fn pick_best_lrclib_hit(list: &[Value], target_duration: Option<u32>) -> Option<(bool, String)> {
    let mut best: Option<(u8, u32, u32, u64, bool, String)> = None;
    for item in list {
        for is_synced in [true, false] {
            if let Some(cand) = rank_lrclib_entry(item, is_synced, target_duration) {
                let replace = match &best {
                    None => true,
                    Some(cur) => (cand.0, cand.1, cand.2, cand.3) < (cur.0, cur.1, cur.2, cur.3),
                };
                if replace {
                    best = Some(cand);
                }
            }
        }
    }
    best.map(|(_, _, _, _, is_synced, text)| (is_synced, text))
}

fn find_ytm_lyrics_browse_id(node: &Value) -> Option<String> {
    match node {
        Value::Object(map) => {
            if let Some(bid) = map.get("browseId").and_then(|v| v.as_str()) {
                if bid.starts_with("MPLYt") {
                    return Some(bid.to_string());
                }
            }
            for v in map.values() {
                if let Some(found) = find_ytm_lyrics_browse_id(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = find_ytm_lyrics_browse_id(v) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn extract_ytm_lyrics_text(node: &Value) -> Option<String> {
    match node {
        Value::Object(map) => {
            if let Some(shelf) = map.get("musicDescriptionShelfRenderer") {
                if let Some(desc) = shelf.get("description") {
                    let text = runs_text(desc);
                    if !text.trim().is_empty() {
                        return Some(text);
                    }
                }
            }
            for v in map.values() {
                if let Some(found) = extract_ytm_lyrics_text(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = extract_ytm_lyrics_text(v) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

#[tauri::command]
pub async fn fetch_lyrics_remote(
    app: AppHandle,
    title: String,
    artist: String,
    duration_sec: Option<u32>,
    video_id: Option<String>,
) -> Result<Option<RustLyricsResponse>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(7))
        .user_agent("MussyWindows/1.0 (https://github.com/NguyenTaiPhat/MUSSY)")
        .build()
        .map_err(|e| e.to_string())?;

    let clean_title = clean_lyrics_title(&title);
    let clean_artist = primary_lyrics_artist(&artist);
    let free_q = if clean_artist.is_empty() {
        clean_title.clone()
    } else {
        format!("{clean_title} {clean_artist}")
    };
    let vid_clean = video_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let mut plain_fallback: Option<RustLyricsResponse> = None;

    // --- Tier 1: SimpMusic Lyrics API (matches exact YouTube videoId timing) ---
    if let Some(vid) = vid_clean {
        let simp_url = format!("https://api-lyrics.simpmusic.org/v1/{vid}");
        if let Ok(resp) = client
            .get(&simp_url)
            .timeout(Duration::from_secs(4))
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(json) = resp.json::<Value>().await {
                    let entries: Vec<&Value> = match json.get("data") {
                        Some(Value::Array(arr)) => arr.iter().collect(),
                        Some(obj @ Value::Object(_)) => vec![obj],
                        _ => vec![&json],
                    };
                    for item in entries {
                        if let Some(rich) = item
                            .get("richSyncLyrics")
                            .or_else(|| item.get("rich_sync_lyrics"))
                            .and_then(|v| v.as_str())
                        {
                            if !rich.trim().is_empty() && has_lrc_timestamps(rich) {
                                return Ok(Some(RustLyricsResponse {
                                    format: "lrc".to_string(),
                                    content: rich.to_string(),
                                    source: "simpmusic".to_string(),
                                }));
                            }
                        }
                        if let Some(synced) = item
                            .get("syncedLyrics")
                            .or_else(|| item.get("synced_lyrics"))
                            .and_then(|v| v.as_str())
                        {
                            if !synced.trim().is_empty() && has_lrc_timestamps(synced) {
                                return Ok(Some(RustLyricsResponse {
                                    format: "lrc".to_string(),
                                    content: synced.to_string(),
                                    source: "simpmusic".to_string(),
                                }));
                            }
                        }
                        if plain_fallback.is_none() {
                            if let Some(plain) = item
                                .get("plainLyrics")
                                .or_else(|| item.get("plain_lyrics"))
                                .and_then(|v| v.as_str())
                            {
                                if !plain.trim().is_empty() {
                                    plain_fallback = Some(RustLyricsResponse {
                                        format: "plain".to_string(),
                                        content: plain.to_string(),
                                        source: "simpmusic".to_string(),
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // --- Tier 2A (LRCLIB structured) + Tier 3 (NetEase lv=1 & yv=1 YRC) concurrently ---
    let lrclib_fut = async {
        if let Ok(resp) = client
            .get("https://lrclib.net/api/search")
            .query(&[
                ("track_name", clean_title.as_str()),
                ("artist_name", clean_artist.as_str()),
            ])
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(list) = resp.json::<Vec<Value>>().await {
                    return pick_best_lrclib_hit(&list, duration_sec);
                }
            }
        }
        None
    };

    let netease_fut = fetch_netease_lyrics_matches(
        &client,
        &free_q,
        &clean_title,
        &clean_artist,
        duration_sec,
        1,
    );

    let (lrclib_hit, netease_hits) = tokio::join!(lrclib_fut, netease_fut);
    let netease_best = netease_hits.into_iter().next();

    if let Some((true, ref text)) = lrclib_hit {
        if has_word_timing_timestamps(text) {
            return Ok(Some(RustLyricsResponse {
                format: "lrc".to_string(),
                content: text.clone(),
                source: "lrclib".to_string(),
            }));
        }
    }

    // Prefer NetEase exact word-synced YRC when song metadata and duration match tightly (<= 4s)
    if let Some(ref ne) = netease_best {
        if ne.has_word_timing && ne.strict_match && ne.duration_diff <= 4 {
            return Ok(Some(RustLyricsResponse {
                format: "lrc".to_string(),
                content: ne.content.clone(),
                source: "netease".to_string(),
            }));
        }
    }

    if let Some((is_synced, text)) = lrclib_hit {
        if is_synced {
            return Ok(Some(RustLyricsResponse {
                format: "lrc".to_string(),
                content: text,
                source: "lrclib".to_string(),
            }));
        }
        if plain_fallback.is_none() {
            plain_fallback = Some(RustLyricsResponse {
                format: "plain".to_string(),
                content: text,
                source: "lrclib".to_string(),
            });
        }
    }

    // --- Tier 2B: LRCLIB free-text query `q` ---
    if let Ok(resp) = client
        .get("https://lrclib.net/api/search")
        .query(&[("q", free_q.as_str())])
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(list) = resp.json::<Vec<Value>>().await {
                if let Some((is_synced, text)) = pick_best_lrclib_hit(&list, duration_sec) {
                    if is_synced {
                        return Ok(Some(RustLyricsResponse {
                            format: "lrc".to_string(),
                            content: text,
                            source: "lrclib".to_string(),
                        }));
                    }
                    if plain_fallback.is_none() {
                        plain_fallback = Some(RustLyricsResponse {
                            format: "plain".to_string(),
                            content: text,
                            source: "lrclib".to_string(),
                        });
                    }
                }
            }
        }
    }

    // --- Tier 3 fallback: NetEase matched YRC or regular LRC ---
    if let Some(ne) = netease_best {
        if ne.duration_diff <= 20 || duration_sec.is_none() {
            return Ok(Some(RustLyricsResponse {
                format: "lrc".to_string(),
                content: ne.content,
                source: "netease".to_string(),
            }));
        }
    }

    if let Some(fallback) = plain_fallback {
        return Ok(Some(fallback));
    }

    // --- Tier 4: YouTube Music Native Lyrics (InnerTube next -> browse MPLYt...) ---
    if let Some(vid) = vid_clean {
        if let Ok(next_json) = innertube_post(
            &app,
            "next",
            json!({ "videoId": vid, "isAudioOnly": true }),
            false,
        )
        .await
        {
            if let Some(browse_id) = find_ytm_lyrics_browse_id(&next_json) {
                if let Ok(browse_json) =
                    innertube_post(&app, "browse", json!({ "browseId": browse_id }), false).await
                {
                    if let Some(text) = extract_ytm_lyrics_text(&browse_json) {
                        return Ok(Some(RustLyricsResponse {
                            format: "plain".to_string(),
                            content: text,
                            source: "ytmusic".to_string(),
                        }));
                    }
                }
            }
        }
    }

    Ok(None)
}

#[tauri::command]
pub async fn search_lyrics_candidates(
    title: String,
    artist: String,
    duration_sec: Option<u32>,
) -> Result<Vec<LyricsCandidate>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(7))
        .user_agent("MussyWindows/1.0 (https://github.com/NguyenTaiPhat/MUSSY)")
        .build()
        .map_err(|e| e.to_string())?;

    let clean_title = clean_lyrics_title(&title);
    let clean_artist = primary_lyrics_artist(&artist);
    let free_q = if clean_artist.is_empty() {
        clean_title.clone()
    } else {
        format!("{clean_title} {clean_artist}")
    };

    let lrclib_search_fut = async {
        let mut raw_list: Vec<Value> = Vec::new();
        if let Ok(resp) = client
            .get("https://lrclib.net/api/search")
            .query(&[
                ("track_name", clean_title.as_str()),
                ("artist_name", clean_artist.as_str()),
            ])
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(list) = resp.json::<Vec<Value>>().await {
                    raw_list = list;
                }
            }
        }
        if raw_list.is_empty() {
            if let Ok(resp) = client
                .get("https://lrclib.net/api/search")
                .query(&[("q", free_q.as_str())])
                .send()
                .await
            {
                if resp.status().is_success() {
                    if let Ok(list) = resp.json::<Vec<Value>>().await {
                        raw_list = list;
                    }
                }
            }
        }
        raw_list
    };

    let netease_fut = fetch_netease_lyrics_matches(
        &client,
        &free_q,
        &clean_title,
        &clean_artist,
        duration_sec,
        2,
    );

    let (raw_list, netease_hits) = tokio::join!(lrclib_search_fut, netease_fut);

    let mut ranked: Vec<((u8, u8, u32, u32, u64), LyricsCandidate)> = Vec::new();
    let mut seen_content = std::collections::HashSet::new();

    for ne in netease_hits {
        if !seen_content.insert(ne.content.clone()) {
            continue;
        }
        let preview = build_lyrics_preview(&ne.content);
        let bucket = match (ne.strict_match, duration_sec.filter(|&d| d > 0)) {
            (true, Some(_)) if ne.duration_diff <= 4 => 0,
            (true, Some(_)) if ne.duration_diff <= 12 => 1,
            (_, Some(_)) if ne.duration_diff <= 20 => 2,
            _ => 3,
        };
        let word_rank = if ne.has_word_timing { 0 } else { 1 };
        ranked.push((
            (bucket, word_rank, 0, ne.duration_diff, u64::MAX - ne.song_id),
            LyricsCandidate {
                id: format!("netease-{}", ne.song_id),
                title: ne.title,
                artist: ne.artist,
                album: ne.album,
                duration_sec: ne.duration_sec,
                format: "lrc".to_string(),
                content: ne.content,
                preview,
                source: "netease".to_string(),
                has_word_timing: ne.has_word_timing,
            },
        ));
    }

    for item in raw_list {
        let id_num = item.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
        let title_str = item
            .get("trackName")
            .and_then(|v| v.as_str())
            .unwrap_or(clean_title.as_str())
            .to_string();
        let artist_str = item
            .get("artistName")
            .and_then(|v| v.as_str())
            .unwrap_or(clean_artist.as_str())
            .to_string();
        let album_str = item
            .get("albumName")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
        let dur = item
            .get("duration")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0)
            .round() as u32;

        if let Some((bucket, inv_q, diff, inv_id, is_synced, content)) = rank_lrclib_entry(&item, true, duration_sec)
            .or_else(|| rank_lrclib_entry(&item, false, duration_sec))
        {
            if !seen_content.insert(content.clone()) {
                continue;
            }
            let has_wt = has_word_timing_timestamps(&content);
            let word_rank = if has_wt { 0 } else { 1 };
            let preview = build_lyrics_preview(&content);
            ranked.push((
                (bucket, word_rank, inv_q, diff, inv_id),
                LyricsCandidate {
                    id: format!("lrclib-{id_num}"),
                    title: title_str,
                    artist: artist_str,
                    album: album_str,
                    duration_sec: dur,
                    format: if is_synced { "lrc" } else { "plain" }.to_string(),
                    content,
                    preview,
                    source: "lrclib".to_string(),
                    has_word_timing: has_wt,
                },
            ));
        }
    }

    ranked.sort_by_key(|(key, _)| *key);
    Ok(ranked.into_iter().take(10).map(|(_, cand)| cand).collect())
}

#[tauri::command]
pub async fn import_link_remote(url: String) -> Result<Option<YtmTrackItem>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get("https://www.youtube.com/oembed")
        .query(&[("url", url.as_str()), ("format", "json")])
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Ok(None);
    }

    let json = resp.json::<Value>().await.map_err(|e| e.to_string())?;
    let title = json
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("YouTube Track")
        .to_string();
    let artist_name = json
        .get("author_name")
        .and_then(|v| v.as_str())
        .unwrap_or("YouTube Music")
        .to_string();
    let cover_url = json
        .get("thumbnail_url")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Ok(Some(YtmTrackItem {
        video_id: String::new(),
        title,
        artist_name,
        album_title: None,
        duration_sec: 210,
        cover_url,
        release_year: None,
        play_count: None,
        play_count_text: None,
        release_date: None,
    }))
}

fn collect_panel_videos(node: &Value, out: &mut Vec<Value>) {
    match node {
        Value::Object(map) => {
            if let Some(renderer) = map.get("playlistPanelVideoRenderer") {
                out.push(renderer.clone());
            }
            for v in map.values() {
                collect_panel_videos(v, out);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                collect_panel_videos(v, out);
            }
        }
        _ => {}
    }
}

#[tauri::command]
pub async fn ytm_get_radio(
    app: AppHandle,
    video_id: String,
    limit: Option<usize>,
) -> Result<Vec<YtmTrackItem>, String> {
    let seed = video_id.trim();
    if seed.is_empty() {
        return Ok(Vec::new());
    }
    let max_items = limit.unwrap_or(15).clamp(1, 30);
    let payload = json!({
        "videoId": seed,
        "playlistId": format!("RDAMVM{seed}"),
        "isAudioOnly": true,
    });
    let json = innertube_post(&app, "next", payload, false).await?;

    let mut renderers = Vec::new();
    collect_panel_videos(&json, &mut renderers);

    let mut seen = std::collections::HashSet::new();
    seen.insert(seed.to_string());

    let mut tracks = Vec::new();
    for item in renderers {
        let Some(vid) = item.get("videoId").and_then(|v| v.as_str()) else {
            continue;
        };
        if vid.is_empty() || !seen.insert(vid.to_string()) {
            continue;
        }
        let title = item
            .get("title")
            .map(runs_text)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Unknown Track".to_string());

        let mut artist_parts: Vec<String> = Vec::new();
        let mut album_title: Option<String> = None;
        let mut release_year: Option<String> = None;
        let mut duration_sec = item
            .get("lengthText")
            .map(runs_text)
            .map(|t| parse_duration_text(&t))
            .unwrap_or(0);

        let mut play_count: Option<u64> = None;
        let mut play_count_text: Option<String> = None;
        let mut release_date: Option<String> = None;
        if let Some(runs) = item
            .pointer("/longBylineText/runs")
            .or_else(|| item.pointer("/shortBylineText/runs"))
            .and_then(|v| v.as_array())
        {
            for r in runs {
                let text = r.get("text").and_then(|t| t.as_str()).unwrap_or("").trim();
                if text.is_empty() || text == "•" || text == "·" || text == "," || text == "&" || text == "và" {
                    continue;
                }
                let page_type = r
                    .pointer("/navigationEndpoint/browseEndpoint/browseEndpointContextSupportedConfigs/browseEndpointContextMusicConfig/pageType")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if page_type == "MUSIC_PAGE_TYPE_ALBUM" {
                    if album_title.is_none() {
                        album_title = Some(text.to_string());
                    }
                    continue;
                }
                if duration_sec == 0 && text.contains(':') {
                    let parsed = parse_duration_text(text);
                    if parsed > 0 {
                        duration_sec = parsed;
                        continue;
                    }
                }
                if let Some(parsed_count) = parse_play_count_text(text) {
                    if play_count.is_none() {
                        play_count = Some(parsed_count);
                        play_count_text = Some(text.to_string());
                    }
                    continue;
                }
                if release_date.is_none() {
                    if let Some(d) = extract_iso_date_token(text) {
                        if release_year.is_none() {
                            release_year = Some(d[0..4].to_string());
                        }
                        release_date = Some(d);
                        continue;
                    }
                }
                if release_year.is_none() && is_standalone_year(text) {
                    release_year = Some(text.to_string());
                    continue;
                }
                if !text.chars().all(|c| c.is_ascii_digit())
                    && !text.to_lowercase().ends_with("lượt xem")
                    && !text.to_lowercase().ends_with("lượt phát")
                    && !text.to_lowercase().ends_with("views")
                    && !text.to_lowercase().ends_with("plays")
                {
                    if artist_parts.is_empty() || page_type == "MUSIC_PAGE_TYPE_ARTIST" {
                        artist_parts.push(text.to_string());
                    }
                }
            }
        }

        let artist_name = if artist_parts.is_empty() {
            item.get("shortBylineText")
                .map(runs_text)
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "YouTube Music".to_string())
        } else {
            artist_parts.join(" ft. ")
        };

        let cover_url = best_thumbnail(&item);

        tracks.push(YtmTrackItem {
            video_id: vid.to_string(),
            title,
            artist_name,
            album_title,
            duration_sec: if duration_sec > 0 { duration_sec } else { 210 },
            cover_url,
            release_year,
            play_count,
            play_count_text,
            release_date,
        });

        if tracks.len() >= max_items {
            break;
        }
    }

    Ok(tracks)
}

#[tauri::command]
pub async fn ytm_get_hero_video_stream(video_id: String) -> Result<Option<String>, String> {
    let trimmed = video_id.trim();
    if trimmed.is_empty()
        || trimmed.len() > 64
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Ok(None);
    }

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
    {
        Ok(c) => c,
        Err(_) => return Ok(None),
    };

    let body = json!({
        "videoId": trimmed,
        "context": {
            "client": {
                "clientName": "ANDROID_VR",
                "clientVersion": "1.60.19",
                "androidSdkVersion": 32,
                "hl": "en",
                "gl": "US"
            }
        }
    });

    let resp = match client
        .post("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => r,
        _ => return Ok(None),
    };

    let data: Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return Ok(None),
    };

    let mut candidates: Vec<(bool, u64, String)> = Vec::new();
    for list_key in ["adaptiveFormats", "formats"] {
        if let Some(arr) = data
            .pointer(&format!("/streamingData/{list_key}"))
            .and_then(|v| v.as_array())
        {
            for fmt in arr {
                let Some(url) = fmt
                    .get("url")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                else {
                    continue;
                };
                let mime = fmt
                    .get("mimeType")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if !mime.starts_with("video/mp4") {
                    continue;
                }
                let height = fmt.get("height").and_then(|v| v.as_u64()).unwrap_or(0);
                let is_avc1 = mime.contains("avc1");
                candidates.push((is_avc1, height, url.to_string()));
            }
        }
    }

    if candidates.is_empty() {
        return Ok(None);
    }

    let best = candidates
        .iter()
        .find(|(avc, h, _)| *avc && *h == 720)
        .or_else(|| {
            candidates
                .iter()
                .filter(|(avc, h, _)| *avc && (720..=1080).contains(h))
                .min_by_key(|(_, h, _)| *h)
        })
        .or_else(|| {
            candidates
                .iter()
                .filter(|(avc, h, _)| *avc && *h <= 1080)
                .max_by_key(|(_, h, _)| *h)
        })
        .or_else(|| {
            candidates
                .iter()
                .filter(|(_, h, _)| *h <= 1080)
                .max_by_key(|(_, h, _)| *h)
        })
        .or_else(|| candidates.first());

    Ok(best.map(|(_, _, url)| url.clone()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn extracts_release_year_tokens_cleanly() {
        assert_eq!(extract_year_token("2022"), Some("2022".to_string()));
        assert_eq!(
            extract_year_token("Single • 2024 • 3:45"),
            Some("2024".to_string())
        );
        assert_eq!(extract_year_token("12 lượt xem"), None);
        assert!(is_standalone_year("1999"));
        assert!(is_standalone_year(" 2026 "));
        assert!(!is_standalone_year("2026 hits"));
    }

    #[test]
    fn vietnamese_normalization_matches_artist_variants() {
        assert_eq!(normalize_match_key("Dương Hoàng Yến"), "duonghoangyen");
        assert_eq!(normalize_match_key("Duong Hoang Yen"), "duonghoangyen");

        let make_track = |artist: &str| YtmTrackItem {
            video_id: "vid1".to_string(),
            title: "Bướm Dối Gian".to_string(),
            artist_name: artist.to_string(),
            album_title: None,
            duration_sec: 240,
            cover_url: None,
            release_year: None,
            play_count: None,
            play_count_text: None,
            release_date: None,
        };

        assert!(track_matches_artist(
            &make_track("Dương Hoàng Yến"),
            "Duong Hoang Yen"
        ));
        assert!(track_matches_artist(
            &make_track("Bùi Anh Tuấn ft. Dương Hoàng Yến"),
            "Dương Hoàng Yến"
        ));
        assert!(track_matches_artist(
            &make_track("Dương Hoàng Yến Official"),
            "Dương Hoàng Yến"
        ));
        assert!(!track_matches_artist(&make_track("Mina"), "Min"));
        assert!(track_matches_artist(&make_track("Trúc Nhân ft. MIN"), "Min"));
    }

    #[test]
    fn singles_shelf_classifies_year_only_subtitles_as_single() {
        let carousel = json!({
            "musicTwoRowItemRenderer": {
                "title": { "runs": [{ "text": "Xe Anh Đến Đâu, Em Theo Đến Đó" }] },
                "subtitle": { "runs": [{ "text": "2022" }] },
                "navigationEndpoint": {
                    "browseEndpoint": { "browseId": "MPREb_single_2022" }
                }
            }
        });
        let mut albums = Vec::new();
        let mut singles = Vec::new();
        collect_artist_releases(&carousel, &mut albums, &mut singles, ReleaseShelfKind::Singles);
        assert!(albums.is_empty());
        assert_eq!(singles.len(), 1);
        assert_eq!(singles[0].release_type, "single");
        assert_eq!(singles[0].year.as_deref(), Some("2022"));
    }

    #[test]
    fn extracts_continuation_token_from_both_formats() {
        let v1 = json!({
            "continuations": [
                { "nextContinuationData": { "continuation": "tok_next_1" } }
            ]
        });
        let v2 = json!({
            "contents": [
                { "continuationItemRenderer": { "continuationEndpoint": { "continuationCommand": { "token": "tok_cmd_2" } } } }
            ]
        });
        assert_eq!(
            extract_continuation_token_recursive(&v1).as_deref(),
            Some("tok_next_1")
        );
        assert_eq!(
            extract_continuation_token_recursive(&v2).as_deref(),
            Some("tok_cmd_2")
        );
    }

    #[test]
    fn responsive_item_separates_year_from_album_title() {
        let item = json!({
            "playlistItemData": { "videoId": "abc123" },
            "flexColumns": [
                { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Không Phải Em Đúng Không" }] } } },
                {
                    "musicResponsiveListItemFlexColumnRenderer": {
                        "text": {
                            "runs": [
                                {
                                    "text": "Dương Hoàng Yến",
                                    "navigationEndpoint": {
                                        "browseEndpoint": {
                                            "browseId": "UC12345",
                                            "browseEndpointContextSupportedConfigs": {
                                                "browseEndpointContextMusicConfig": {
                                                    "pageType": "MUSIC_PAGE_TYPE_ARTIST"
                                                }
                                            }
                                        }
                                    }
                                },
                                { "text": " • " },
                                {
                                    "text": "Không Phải Em Đúng Không (Single)",
                                    "navigationEndpoint": {
                                        "browseEndpoint": {
                                            "browseId": "MPREb_999",
                                            "browseEndpointContextSupportedConfigs": {
                                                "browseEndpointContextMusicConfig": {
                                                    "pageType": "MUSIC_PAGE_TYPE_ALBUM"
                                                }
                                            }
                                        }
                                    }
                                },
                                { "text": " • " },
                                { "text": "2019" },
                                { "text": " • " },
                                { "text": "4:21" }
                            ]
                        }
                    }
                }
            ]
        });
        let parsed = parse_responsive_item(&item).expect("track parsed");
        assert_eq!(parsed.video_id, "abc123");
        assert_eq!(parsed.artist_name, "Dương Hoàng Yến");
        assert_eq!(
            parsed.album_title.as_deref(),
            Some("Không Phải Em Đúng Không (Single)")
        );
        assert_eq!(parsed.release_year.as_deref(), Some("2019"));
        assert_eq!(parsed.duration_sec, 261);
    }

    #[test]
    fn generate_cpn_produces_unique_16_char_tokens() {
        let a = generate_cpn();
        let b = generate_cpn();
        assert_eq!(a.len(), 16);
        assert_eq!(b.len(), 16);
        assert_ne!(a, b);
        assert!(is_valid_ytm_id_token(&a, 16, 16));
    }

    #[test]
    fn rewrite_stats_url_preserves_signed_params_and_normalizes_host() {
        let out = rewrite_stats_url(
            "https://s.youtube.com/api/stats/playback?ns=yt&el=detailpage&docid=abc&ei=xyz",
            "/api/stats/playback",
            &[
                ("cpn", "TEST_CPN_1234567".to_string()),
                ("c", "web_remix".to_string()),
                ("ver", "2".to_string()),
            ],
        )
        .expect("rewritten");
        assert!(out.starts_with("https://music.youtube.com/api/stats/playback?"));
        assert!(out.contains("docid=abc"));
        assert!(out.contains("ei=xyz"));
        assert!(out.contains("cpn=TEST_CPN_1234567"));
        assert!(out.contains("c=web_remix"));
    }

    #[test]
    fn rewrite_stats_url_blocks_ssrf_and_invalid_paths() {
        assert!(rewrite_stats_url(
            "https://evil.example.com/api/stats/playback?docid=abc",
            "/api/stats/playback",
            &[]
        )
        .is_none());
        assert!(rewrite_stats_url(
            "http://s.youtube.com/api/stats/playback?docid=abc",
            "/api/stats/playback",
            &[]
        )
        .is_none());
        assert!(rewrite_stats_url(
            "https://music.youtube.com/wrong/path",
            "/api/stats/watchtime",
            &[]
        )
        .is_none());
    }

    #[test]
    fn recognizes_yrc_and_enhanced_lrc_word_timing_and_cleans_preview() {
        let yrc = "{\"t\":0,\"c\":[]}\n[11460,2730](11460,210,0)I (11670,180,0)do (11850,120,0)the (11970,540,0)same";
        assert!(has_lrc_timestamps(yrc));
        assert!(has_word_timing_timestamps(yrc));
        assert_eq!(build_lyrics_preview(yrc), "I do the same");

        let enhanced = "[00:10.00]<00:10.00>Anh <00:10.40>yêu <00:10.90>em";
        assert!(has_lrc_timestamps(enhanced));
        assert!(has_word_timing_timestamps(enhanced));
        assert_eq!(build_lyrics_preview(enhanced), "Anh yêu em");

        let plain_lrc = "[00:10.00]Anh yêu em\n[00:14.00]Rất nhiều";
        assert!(has_lrc_timestamps(plain_lrc));
        assert!(!has_word_timing_timestamps(plain_lrc));
    }

    #[test]
    fn parses_en_and_vi_play_count_text_variants() {
        assert_eq!(parse_play_count_text("1.2M plays"), Some(1_200_000));
        assert_eq!(parse_play_count_text("450K views"), Some(450_000));
        assert_eq!(parse_play_count_text("1.5B views"), Some(1_500_000_000));
        assert_eq!(parse_play_count_text("12,345 plays"), Some(12_345));
        assert_eq!(parse_play_count_text("980 views"), Some(980));
        assert_eq!(parse_play_count_text("1,2 Tr lượt phát"), Some(1_200_000));
        assert_eq!(parse_play_count_text("450 N lượt xem"), Some(450_000));
        assert_eq!(parse_play_count_text("2,5 T lượt xem"), Some(2_500_000_000));
        assert_eq!(parse_play_count_text("12.345 lượt phát"), Some(12_345));
        assert_eq!(parse_play_count_text("3.456.789 lượt xem"), Some(3_456_789));
        assert_eq!(parse_play_count_text("1,2\u{00a0}Tr lượt phát"), Some(1_200_000));
        assert_eq!(parse_play_count_text("1,2 Tr LƯỢT PHÁT"), Some(1_200_000));
        assert_eq!(parse_play_count_text("250K VİEWS"), None);
        assert_eq!(parse_play_count_text("250K VIEWS"), Some(250_000));
        assert_eq!(parse_play_count_text("2024"), None);
        assert_eq!(parse_play_count_text("4:21"), None);
        assert_eq!(parse_play_count_text("Album Title"), None);
    }

    #[test]
    fn responsive_and_two_row_items_extract_play_count_without_polluting_artist_or_album() {
        // Artist Top Songs shelf places play count in flexColumns[2] and album in flexColumns[3]
        let responsive = json!({
            "playlistItemData": { "videoId": "vid_top_1" },
            "flexColumns": [
                { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Chúng Ta Của Hiện Tại" }] } } },
                { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Sơn Tùng M-TP" }] } } },
                { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "120 Tr lượt phát" }] } } },
                {
                    "musicResponsiveListItemFlexColumnRenderer": {
                        "text": {
                            "runs": [{
                                "text": "Chúng Ta Của Hiện Tại (Single)",
                                "navigationEndpoint": { "browseEndpoint": { "browseId": "MPREb_single_1" } }
                            }]
                        }
                    }
                }
            ],
            "fixedColumns": [
                { "musicResponsiveListItemFixedColumnRenderer": { "text": { "runs": [{ "text": "5:01" }] } } }
            ]
        });
        let parsed = parse_responsive_item(&responsive).expect("responsive track");
        assert_eq!(parsed.artist_name, "Sơn Tùng M-TP");
        assert_eq!(parsed.album_title.as_deref(), Some("Chúng Ta Của Hiện Tại (Single)"));
        assert_eq!(parsed.play_count, Some(120_000_000));
        assert_eq!(parsed.play_count_text.as_deref(), Some("120 Tr lượt phát"));
        assert_eq!(parsed.duration_sec, 301);

        // Two-row video shelf item with views in subtitle
        let two_row = json!({
            "navigationEndpoint": { "watchEndpoint": { "videoId": "vid_mv_1" } },
            "title": { "runs": [{ "text": "Lạc Trôi (Official MV)" }] },
            "subtitle": { "runs": [{ "text": "Sơn Tùng M-TP • 265M views • 2017" }] }
        });
        let parsed_mv = parse_two_row_item(&two_row).expect("two-row item");
        assert_eq!(parsed_mv.artist_name, "Sơn Tùng M-TP");
        assert_eq!(parsed_mv.play_count, Some(265_000_000));
        assert_eq!(parsed_mv.play_count_text.as_deref(), Some("265M views"));
        assert_eq!(parsed_mv.release_year.as_deref(), Some("2017"));
    }

    #[test]
    fn artist_track_merge_preserves_play_count_dates_album_and_duration() {
        let mut tracks = vec![YtmTrackItem {
            video_id: "vid_merge_1".into(),
            title: "Song A".into(),
            artist_name: "Artist A".into(),
            album_title: None,
            duration_sec: 0,
            cover_url: Some("https://img/top.jpg".into()),
            release_year: None,
            play_count: Some(15_400_000),
            play_count_text: Some("15.4M plays".into()),
            release_date: None,
        }];

        // Second source ("See all" playlist) has duration, album, year & ISO date, but NO play_count
        let from_playlist = YtmTrackItem {
            video_id: "vid_merge_1".into(),
            title: "Song A".into(),
            artist_name: "Artist A ft. Guest".into(),
            album_title: Some("Debut Album".into()),
            duration_sec: 215,
            cover_url: None,
            release_year: Some("2023".into()),
            play_count: None,
            play_count_text: None,
            release_date: Some("2023-08-14".into()),
        };

        upsert_track(&mut tracks, from_playlist, 120);
        assert_eq!(tracks.len(), 1);
        let merged = &tracks[0];
        assert_eq!(merged.play_count, Some(15_400_000));
        assert_eq!(merged.play_count_text.as_deref(), Some("15.4M plays"));
        assert_eq!(merged.album_title.as_deref(), Some("Debut Album"));
        assert_eq!(merged.duration_sec, 215);
        assert_eq!(merged.release_year.as_deref(), Some("2023"));
        assert_eq!(merged.release_date.as_deref(), Some("2023-08-14"));
        assert_eq!(merged.artist_name, "Artist A ft. Guest");
        assert_eq!(merged.cover_url.as_deref(), Some("https://img/top.jpg"));

        // Verify camelCase serde serialization matches TS YtmTrackItem contract
        let serialized = serde_json::to_value(merged).expect("serialize YtmTrackItem");
        assert_eq!(serialized["playCount"], 15_400_000);
        assert_eq!(serialized["playCountText"], "15.4M plays");
        assert_eq!(serialized["releaseYear"], "2023");
        assert_eq!(serialized["releaseDate"], "2023-08-14");
    }
}
