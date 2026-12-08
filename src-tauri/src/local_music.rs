use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::probe::Probe;
use lofty::tag::Accessor;
use percent_encoding::{percent_decode_str, utf8_percent_encode, NON_ALPHANUMERIC};
use serde::Serialize;
use sha1::{Digest, Sha1};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::http;
use tauri::State;

const ALLOWED_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "m4a", "ogg", "aac", "opus"];
const MAX_SCAN_DEPTH: usize = 4;
const MAX_COVER_BYTES: usize = 400 * 1024;

pub struct LocalMusicState {
    allowed_folders: Mutex<Vec<PathBuf>>,
}

impl LocalMusicState {
    pub fn new() -> Self {
        Self {
            allowed_folders: Mutex::new(Vec::new()),
        }
    }

    pub fn add_folder(&self, folder: &Path) {
        let Ok(canon) = fs::canonicalize(folder) else {
            return;
        };
        if let Ok(mut guard) = self.allowed_folders.lock() {
            if !guard.iter().any(|existing| existing == &canon) {
                guard.push(canon);
            }
        }
    }

    pub fn is_path_allowed(&self, file_path: &Path) -> bool {
        let Ok(canon) = fs::canonicalize(file_path) else {
            return false;
        };
        let Some(ext) = canon.extension().and_then(|e| e.to_str()) else {
            return false;
        };
        if !ALLOWED_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()) {
            return false;
        }
        let Ok(guard) = self.allowed_folders.lock() else {
            return false;
        };
        guard.iter().any(|root| canon.starts_with(root))
    }

    pub(crate) fn resolve_allowed_local_url(&self, raw_url: &str) -> Option<PathBuf> {
        let query = raw_url.split_once('?')?.1;
        let encoded_path = query.split('&').find_map(|kv| kv.strip_prefix("path="))?;
        let decoded = percent_decode_str(encoded_path).decode_utf8_lossy().to_string();
        let candidate = PathBuf::from(decoded.trim());
        if self.is_path_allowed(&candidate) {
            fs::canonicalize(candidate).ok()
        } else {
            None
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalAudioTrack {
    pub id: String,
    pub file_path: String,
    pub stream_url: String,
    pub title: String,
    pub artist_name: String,
    pub album_title: Option<String>,
    pub duration_sec: u64,
    pub cover_url: Option<String>,
    pub format: String,
}

fn stable_track_id(path: &Path) -> String {
    let mut hasher = Sha1::new();
    hasher.update(path.to_string_lossy().as_bytes());
    let digest = hasher.finalize();
    let hex: String = digest.iter().take(8).map(|b| format!("{b:02x}")).collect();
    format!("local:file:{hex}")
}

fn parse_filename_fallback(path: &Path) -> (String, String) {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown Track")
        .trim();
    if let Some((left, right)) = stem.split_once(" - ") {
        let artist = left.trim();
        let title = right.trim();
        if !artist.is_empty() && !title.is_empty() {
            return (title.to_string(), artist.to_string());
        }
    }
    (stem.to_string(), "Nhạc trong máy".to_string())
}

fn extract_audio_track(path: &Path) -> Option<LocalAudioTrack> {
    let canon = fs::canonicalize(path).ok()?;
    let ext = canon.extension()?.to_str()?.to_ascii_lowercase();
    if !ALLOWED_EXTENSIONS.contains(&ext.as_str()) {
        return None;
    }

    let (fallback_title, fallback_artist) = parse_filename_fallback(&canon);
    let mut title = fallback_title;
    let mut artist_name = fallback_artist;
    let mut album_title: Option<String> = None;
    let mut duration_sec: u64 = 0;
    let mut cover_url: Option<String> = None;

    if let Ok(tagged) = Probe::open(&canon).and_then(|p| p.read()) {
        duration_sec = tagged.properties().duration().as_secs();
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(t) = tag.title() {
                let s = t.trim();
                if !s.is_empty() {
                    title = s.to_string();
                }
            }
            if let Some(a) = tag.artist() {
                let s = a.trim();
                if !s.is_empty() {
                    artist_name = s.to_string();
                }
            }
            if let Some(al) = tag.album() {
                let s = al.trim();
                if !s.is_empty() {
                    album_title = Some(s.to_string());
                }
            }
            if let Some(pic) = tag.pictures().first() {
                if pic.data().len() <= MAX_COVER_BYTES {
                    let mime = pic
                        .mime_type()
                        .map(|m| m.as_str())
                        .unwrap_or("image/jpeg");
                    if matches!(mime, "image/jpeg" | "image/jpg" | "image/png" | "image/webp") {
                        let encoded = BASE64.encode(pic.data());
                        cover_url = Some(format!("data:{mime};base64,{encoded}"));
                    }
                }
            }
        }
    }

    let path_str = canon.to_string_lossy().to_string();
    let encoded_path = utf8_percent_encode(&path_str, NON_ALPHANUMERIC).to_string();
    let stream_url = format!("http://mussy-local.localhost/file?path={encoded_path}");

    Some(LocalAudioTrack {
        id: stable_track_id(&canon),
        file_path: path_str,
        stream_url,
        title,
        artist_name,
        album_title,
        duration_sec,
        cover_url,
        format: ext.to_uppercase(),
    })
}

fn collect_audio_files(dir: &Path, depth: usize, seen: &mut HashSet<PathBuf>, out: &mut Vec<LocalAudioTrack>) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_audio_files(&path, depth + 1, seen, out);
        } else if path.is_file() {
            if let Ok(canon) = fs::canonicalize(&path) {
                if seen.insert(canon.clone()) {
                    if let Some(track) = extract_audio_track(&canon) {
                        out.push(track);
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub async fn pick_local_music_folder() -> Result<Option<String>, String> {
    let picked = rfd::AsyncFileDialog::new()
        .set_title("Chọn thư mục nhạc")
        .pick_folder()
        .await;
    Ok(picked.map(|handle| handle.path().to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn register_local_music_folders(
    state: State<'_, LocalMusicState>,
    folders: Vec<String>,
) -> Result<(), String> {
    for folder in folders {
        let trimmed = folder.trim();
        if !trimmed.is_empty() {
            state.add_folder(Path::new(trimmed));
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn scan_local_music_folder(
    state: State<'_, LocalMusicState>,
    folder_path: String,
) -> Result<Vec<LocalAudioTrack>, String> {
    let root = PathBuf::from(folder_path.trim());
    if !root.is_dir() {
        return Err("Thư mục không tồn tại hoặc không hợp lệ.".to_string());
    }
    state.add_folder(&root);

    let tracks = tokio::task::spawn_blocking(move || {
        let mut seen = HashSet::new();
        let mut list = Vec::new();
        collect_audio_files(&root, 0, &mut seen, &mut list);
        list.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
        list
    })
    .await
    .map_err(|e| e.to_string())?;

    Ok(tracks)
}

fn content_type_for(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("mp3") => "audio/mpeg",
        Some("flac") => "audio/flac",
        Some("wav") => "audio/wav",
        Some("m4a") | Some("aac") => "audio/mp4",
        Some("ogg") | Some("opus") => "audio/ogg",
        _ => "application/octet-stream",
    }
}

fn parse_range_header(header: &str, total_len: u64) -> Option<(u64, u64)> {
    let bytes_spec = header.strip_prefix("bytes=")?;
    let first = bytes_spec.split(',').next()?.trim();
    let (start_str, end_str) = first.split_once('-')?;
    if start_str.is_empty() {
        let suffix: u64 = end_str.parse().ok()?;
        if suffix == 0 || total_len == 0 {
            return None;
        }
        let start = total_len.saturating_sub(suffix);
        return Some((start, total_len - 1));
    }
    let start: u64 = start_str.parse().ok()?;
    if start >= total_len {
        return None;
    }
    let end = if end_str.is_empty() {
        total_len - 1
    } else {
        end_str.parse::<u64>().ok()?.min(total_len - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

fn empty_response(status: u16) -> http::Response<Vec<u8>> {
    http::Response::builder()
        .status(status)
        .header("Access-Control-Allow-Origin", "*")
        .body(Vec::new())
        .unwrap_or_else(|_| http::Response::new(Vec::new()))
}

pub fn handle_local_audio_protocol(
    state: &LocalMusicState,
    request: &http::Request<Vec<u8>>,
) -> http::Response<Vec<u8>> {
    if request.method() == http::Method::OPTIONS {
        return http::Response::builder()
            .status(204)
            .header("Access-Control-Allow-Origin", "*")
            .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
            .header("Access-Control-Allow-Headers", "Range, Content-Type")
            .body(Vec::new())
            .unwrap_or_else(|_| empty_response(204));
    }

    let query = request.uri().query().unwrap_or("");
    let raw_path = query
        .split('&')
        .find_map(|kv| kv.strip_prefix("path="))
        .map(|v| percent_decode_str(v).decode_utf8_lossy().to_string());

    let Some(path_str) = raw_path else {
        return empty_response(400);
    };

    let file_path = PathBuf::from(path_str);
    if !state.is_path_allowed(&file_path) {
        return empty_response(403);
    }

    let Ok(mut file) = File::open(&file_path) else {
        return empty_response(404);
    };
    let Ok(meta) = file.metadata() else {
        return empty_response(404);
    };
    let total_len = meta.len();
    let mime = content_type_for(&file_path);

    if let Some(range_val) = request.headers().get("range").and_then(|v| v.to_str().ok()) {
        if let Some((start, end)) = parse_range_header(range_val, total_len) {
            let chunk_len = (end - start + 1).min(4 * 1024 * 1024);
            let actual_end = start + chunk_len - 1;
            let mut buf = vec![0u8; chunk_len as usize];
            if file.seek(SeekFrom::Start(start)).is_ok() && file.read_exact(&mut buf).is_ok() {
                return http::Response::builder()
                    .status(206)
                    .header("Content-Type", mime)
                    .header("Accept-Ranges", "bytes")
                    .header("Content-Length", chunk_len.to_string())
                    .header(
                        "Content-Range",
                        format!("bytes {start}-{actual_end}/{total_len}"),
                    )
                    .header("Access-Control-Allow-Origin", "*")
                    .header(
                        "Access-Control-Expose-Headers",
                        "Content-Range, Content-Length, Accept-Ranges",
                    )
                    .body(buf)
                    .unwrap_or_else(|_| empty_response(500));
            }
        }
    }

    let mut buf = Vec::with_capacity(total_len.min(64 * 1024 * 1024) as usize);
    if file.read_to_end(&mut buf).is_err() {
        return empty_response(500);
    }

    http::Response::builder()
        .status(200)
        .header("Content-Type", mime)
        .header("Accept-Ranges", "bytes")
        .header("Content-Length", buf.len().to_string())
        .header("Access-Control-Allow-Origin", "*")
        .header(
            "Access-Control-Expose-Headers",
            "Content-Range, Content-Length, Accept-Ranges",
        )
        .body(buf)
        .unwrap_or_else(|_| empty_response(500))
}
