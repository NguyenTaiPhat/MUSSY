use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};
use url::Url;

const MAX_SYNC_BODY_BYTES: usize = 16 * 1024 * 1024;
const MAX_HEADER_BYTES: usize = 16 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanSyncServerStatus {
    pub running: bool,
    pub local_ip: String,
    pub port: u16,
    pub pin: String,
    pub share_url: String,
    pub sync_endpoint_url: String,
    pub last_event_message: Option<String>,
}

struct LanServerInner {
    stop_flag: Option<Arc<AtomicBool>>,
    status: LanSyncServerStatus,
    bundle_json: Arc<Mutex<String>>,
}

pub struct LanSyncState {
    inner: Arc<Mutex<LanServerInner>>,
}

impl LanSyncState {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(LanServerInner {
                stop_flag: None,
                status: LanSyncServerStatus::default(),
                bundle_json: Arc::new(Mutex::new("{}".to_string())),
            })),
        }
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(flag) = guard.stop_flag.take() {
                flag.store(true, Ordering::SeqCst);
            }
            guard.status = LanSyncServerStatus::default();
        }
    }
}

fn generate_six_digit_pin() -> String {
    let mut hasher = RandomState::new().build_hasher();
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    hasher.write_u128(nanos);
    hasher.write_u32(std::process::id());
    let num = (hasher.finish() % 1_000_000) as u32;
    format!("{num:06}")
}

pub fn detect_local_ipv4() -> String {
    let probes = ["1.1.1.1:80", "192.168.1.1:80", "10.0.0.1:80"];
    for target in probes {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(target).is_ok() {
                if let Ok(SocketAddr::V4(v4)) = sock.local_addr() {
                    let ip = v4.ip().to_string();
                    if !v4.ip().is_loopback() && is_private_lan_host(&ip) {
                        return ip;
                    }
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

pub fn is_private_lan_host(host: &str) -> bool {
    let trimmed = host.trim().trim_start_matches('[').trim_end_matches(']');
    if trimmed.eq_ignore_ascii_case("localhost") || trimmed == "127.0.0.1" {
        return true;
    }
    let Ok(ip) = trimmed.parse::<Ipv4Addr>() else {
        return false;
    };
    let [a, b, _, _] = ip.octets();
    a == 10 || (a == 172 && (16..=31).contains(&b)) || (a == 192 && b == 168) || a == 127
}

pub fn parse_peer_target(
    host_or_url: &str,
    fallback_pin: &str,
) -> Result<(String, u16, String), String> {
    let cleaned = host_or_url.trim();
    if cleaned.is_empty() {
        return Err("Vui lòng nhập địa chỉ IP:Cổng của thiết bị Mussy khác".to_string());
    }
    if cleaned.starts_with("http://") || cleaned.starts_with("https://") {
        let parsed = Url::parse(cleaned).map_err(|_| "Đường dẫn LAN không hợp lệ".to_string())?;
        let host = parsed
            .host_str()
            .ok_or_else(|| "Thiếu địa chỉ IP trong đường dẫn".to_string())?
            .to_string();
        let port = parsed.port_or_known_default().unwrap_or(80);
        let query_pin = parsed
            .query_pairs()
            .find(|(k, _)| k == "token")
            .map(|(_, v)| v.to_string())
            .unwrap_or_default();
        let pin = if query_pin.trim().is_empty() {
            fallback_pin.trim().to_string()
        } else {
            query_pin.trim().to_string()
        };
        return Ok((host, port, pin));
    }

    let (host, port_str) = cleaned
        .rsplit_once(':')
        .ok_or_else(|| "Vui lòng nhập dạng IP:Cổng (VD: 192.168.1.10:43210)".to_string())?;
    let host = host.trim().to_string();
    let port: u16 = port_str
        .trim()
        .parse()
        .map_err(|_| "Số cổng (port) không hợp lệ".to_string())?;
    if host.is_empty() || port == 0 {
        return Err("Địa chỉ IP hoặc cổng không hợp lệ".to_string());
    }
    Ok((host, port, fallback_pin.trim().to_string()))
}

fn count_bundle_items(value: &serde_json::Value) -> usize {
    let array_len = |key: &str| {
        value
            .get(key)
            .and_then(|v| v.as_array())
            .map(|a| a.len())
            .unwrap_or(0)
    };
    array_len("likedTracks")
        + array_len("playlists")
        + array_len("savedAlbums")
        + array_len("followedArtists")
        + array_len("recentlyPlayed")
        + array_len("importedTracks")
        + array_len("customLyrics")
}

fn extract_query_param(query: &str, name: &str) -> Option<String> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == name {
                return Some(percent_decode_str(v).decode_utf8_lossy().to_string());
            }
        }
    }
    None
}

fn write_http_response(
    stream: &mut TcpStream,
    status: u16,
    content_type: &str,
    body: &[u8],
    extra_headers: &[&str],
) {
    let status_text = match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        403 => "Forbidden",
        413 => "Payload Too Large",
        _ => "Not Found",
    };
    let mut header = format!(
        "HTTP/1.1 {status} {status_text}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n",
        body.len()
    );
    for h in extra_headers {
        header.push_str(h);
        header.push_str("\r\n");
    }
    header.push_str("Connection: close\r\n\r\n");
    let _ = stream.write_all(header.as_bytes());
    if !body.is_empty() {
        let _ = stream.write_all(body);
    }
    let _ = stream.flush();
}

fn build_web_portal_html(pin: &str) -> String {
    format!(
        r#"<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mussy Desktop LAN Sync</title>
<style>
  body{{margin:0;background:#111114;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px}}
  .card{{max-width:440px;width:100%;background:#1a1a1f;border:1px solid #2c2c34;border-radius:18px;padding:24px}}
  h1{{margin:0 0 6px;font-size:20px;color:#ff6b3d}}p{{margin:0 0 18px;color:#a1a1aa;font-size:13.5px;line-height:1.5}}
  .btn{{display:block;width:100%;padding:12px 16px;border-radius:11px;border:none;font-weight:600;font-size:14px;cursor:pointer;margin-bottom:10px;text-align:center;text-decoration:none;box-sizing:border-box}}
  .pri{{background:#ff6b3d;color:#fff}}.sec{{background:#26262e;color:#f5f5f7;border:1px solid #353540}}
  #status{{font-size:13px;color:#ff6b3d;margin-top:8px;min-height:18px}}
</style></head><body><div class="card">
<h1>Mussy Wi-Fi LAN Sync (Windows PC)</h1>
<p>Đồng bộ trực tiếp Thư viện, Playlist, Sound Studio DSP và Cài đặt giữa Mussy Windows & Android qua Wi-Fi nội bộ.</p>
<a class="btn pri" href="/sync?token={pin}" download="mussy-sync.json">Tải về .mussy-sync.json từ Windows PC</a>
<label class="btn sec">Gửi file .mussy-sync.json lên Windows PC<input id="f" type="file" accept=".json" style="display:none"></label>
<div id="status"></div>
<script>
document.getElementById('f').onchange=async(e)=>{{
  const file=e.target.files[0]; if(!file)return;
  const st=document.getElementById('status'); st.textContent='Đang đồng bộ...';
  const text=await file.text();
  const res=await fetch('/sync?token={pin}',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:text}});
  const data=await res.json();
  st.textContent=data.ok?('Hoàn tất! Đã gửi '+data.imported+' mục sang Mussy Windows.'):('Lỗi: '+(data.error||res.status));
}};
</script></div></body></html>"#
    )
}

fn handle_client(
    mut stream: TcpStream,
    expected_pin: &str,
    bundle_json: Arc<Mutex<String>>,
    inner: Arc<Mutex<LanServerInner>>,
    app: Option<AppHandle>,
) {
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));

    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0].to_ascii_uppercase();
    let raw_target = parts[1];

    let mut total_header_bytes = request_line.len();
    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line).unwrap_or(0);
        if n == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        total_header_bytes += n;
        if total_header_bytes > MAX_HEADER_BYTES {
            write_http_response(&mut stream, 400, "text/plain", b"Header too large", &[]);
            return;
        }
        if let Some((name, val)) = line.split_once(':') {
            if name.trim().eq_ignore_ascii_case("content-length") {
                content_length = val.trim().parse::<usize>().unwrap_or(0);
            }
        }
    }

    if method == "OPTIONS" {
        write_http_response(&mut stream, 204, "text/plain", &[], &[]);
        return;
    }

    let (path, query) = raw_target
        .split_once('?')
        .unwrap_or((raw_target, ""));

    if method == "GET" && (path == "/" || path == "/index.html") {
        let html = build_web_portal_html(expected_pin);
        write_http_response(
            &mut stream,
            200,
            "text/html; charset=utf-8",
            html.as_bytes(),
            &[],
        );
        return;
    }

    let token = extract_query_param(query, "token").unwrap_or_default();
    if token != expected_pin {
        write_http_response(
            &mut stream,
            403,
            "application/json; charset=utf-8",
            br#"{"error":"Invalid PIN token"}"#,
            &[],
        );
        return;
    }

    match (method.as_str(), path) {
        ("GET", "/sync") => {
            let payload = bundle_json
                .lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| "{}".to_string());
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                payload.as_bytes(),
                &["Content-Disposition: attachment; filename=\"mussy-sync.json\""],
            );
            let event_msg = "Thiết bị LAN đã tải xuống gói đồng bộ từ máy tính".to_string();
            let updated_status = if let Ok(mut guard) = inner.lock() {
                guard.status.last_event_message = Some(event_msg);
                Some(guard.status.clone())
            } else {
                None
            };
            if let (Some(app_handle), Some(status)) = (app.as_ref(), updated_status) {
                let _ = app_handle.emit("mussy:lan-sync-status", status);
            }
        }
        ("POST", "/sync") => {
            if content_length > MAX_SYNC_BODY_BYTES {
                write_http_response(
                    &mut stream,
                    413,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Payload exceeds 16 MB limit"}"#,
                    &[],
                );
                return;
            }
            let mut body = vec![0u8; content_length];
            if content_length > 0 && reader.read_exact(&mut body).is_err() {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Incomplete body"}"#,
                    &[],
                );
                return;
            }
            let Ok(raw_text) = String::from_utf8(body) else {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Invalid UTF-8"}"#,
                    &[],
                );
                return;
            };
            let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw_text) else {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Invalid JSON"}"#,
                    &[],
                );
                return;
            };
            let count = count_bundle_items(&parsed);
            let resp = format!(r#"{{"ok":true,"imported":{count}}}"#);
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                resp.as_bytes(),
                &[],
            );
            let event_msg = format!("Đã nhận {count} mục đồng bộ từ thiết bị LAN");
            let updated_status = if let Ok(mut guard) = inner.lock() {
                guard.status.last_event_message = Some(event_msg);
                Some(guard.status.clone())
            } else {
                None
            };
            if let Some(app_handle) = app.as_ref() {
                let _ = app_handle.emit("mussy:lan-sync-received", raw_text);
                if let Some(status) = updated_status {
                    let _ = app_handle.emit("mussy:lan-sync-status", status);
                }
            }
        }
        _ => {
            write_http_response(&mut stream, 404, "text/plain", b"Not Found", &[]);
        }
    }
}

fn resolve_lan_socket_addr(host: &str, port: u16) -> Result<SocketAddr, String> {
    if !is_private_lan_host(host) {
        return Err(
            "Chỉ hỗ trợ đồng bộ qua mạng Wi-Fi nội bộ (LAN 192.168.x.x / 10.x.x.x / 172.16–31.x.x)"
                .to_string(),
        );
    }
    let ip: IpAddr = if host.eq_ignore_ascii_case("localhost") {
        IpAddr::V4(Ipv4Addr::LOCALHOST)
    } else {
        host.parse::<Ipv4Addr>()
            .map(IpAddr::V4)
            .map_err(|_| "Địa chỉ IP LAN không hợp lệ".to_string())?
    };
    Ok(SocketAddr::new(ip, port))
}

fn read_http_response_body(stream: TcpStream) -> Result<(u16, String), String> {
    let mut raw = Vec::new();
    stream
        .take((MAX_SYNC_BODY_BYTES + MAX_HEADER_BYTES) as u64)
        .read_to_end(&mut raw)
        .map_err(|e| format!("Lỗi đọc phản hồi LAN: {e}"))?;
    let sep = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| "Phản hồi HTTP LAN không hợp lệ".to_string())?;
    let header_str = String::from_utf8_lossy(&raw[..sep]);
    let status_line = header_str.lines().next().unwrap_or("");
    let status_code = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(0);
    let body = String::from_utf8(raw[sep + 4..].to_vec())
        .map_err(|_| "Nội dung đồng bộ không phải UTF-8 hợp lệ".to_string())?;
    Ok((status_code, body))
}

pub fn raw_lan_get_sync(host: &str, port: u16, pin: &str) -> Result<String, String> {
    let addr = resolve_lan_socket_addr(host, port)?;
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(5))
        .map_err(|e| format!("Không kết nối được {host}:{port} ({e})"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(12)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(8)));

    let req = format!(
        "GET /sync?token={pin} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n"
    );
    stream
        .write_all(req.as_bytes())
        .and_then(|_| stream.flush())
        .map_err(|e| format!("Gửi yêu cầu LAN thất bại: {e}"))?;

    let (status, body) = read_http_response_body(stream)?;
    match status {
        200 => Ok(body),
        403 => Err("Sai mã PIN 6 chữ số trên thiết bị đích".to_string()),
        _ => Err(format!("Thiết bị đích từ chối kết nối (HTTP {status})")),
    }
}

pub fn raw_lan_post_sync(
    host: &str,
    port: u16,
    pin: &str,
    bundle_json: &str,
) -> Result<String, String> {
    let payload_bytes = bundle_json.as_bytes();
    if payload_bytes.len() > MAX_SYNC_BODY_BYTES {
        return Err("Gói đồng bộ vượt quá giới hạn 16 MB".to_string());
    }
    let addr = resolve_lan_socket_addr(host, port)?;
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(5))
        .map_err(|e| format!("Không kết nối được {host}:{port} ({e})"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(12)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(12)));

    let header = format!(
        "POST /sync?token={pin} HTTP/1.1\r\nHost: {host}:{port}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        payload_bytes.len()
    );
    stream
        .write_all(header.as_bytes())
        .and_then(|_| stream.write_all(payload_bytes))
        .and_then(|_| stream.flush())
        .map_err(|e| format!("Gửi dữ liệu đồng bộ LAN thất bại: {e}"))?;

    let (status, body) = read_http_response_body(stream)?;
    match status {
        200 => Ok(body),
        403 => Err("Sai mã PIN 6 chữ số trên thiết bị đích".to_string()),
        _ => Err(format!("Thiết bị đích trả lỗi khi nhận đồng bộ (HTTP {status})")),
    }
}

fn start_server_internal(
    inner: Arc<Mutex<LanServerInner>>,
    initial_bundle_json: String,
    app: Option<AppHandle>,
) -> Result<LanSyncServerStatus, String> {
    // Stop any previous listener cleanly
    if let Ok(mut guard) = inner.lock() {
        if let Some(flag) = guard.stop_flag.take() {
            flag.store(true, Ordering::SeqCst);
        }
    }

    let listener = TcpListener::bind("0.0.0.0:0")
        .map_err(|e| format!("Không mở được cổng LAN trên máy tính: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Không đọc được cổng mạng: {e}"))?
        .port();
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Lỗi cấu hình socket LAN: {e}"))?;

    let local_ip = detect_local_ipv4();
    let pin = generate_six_digit_pin();
    let share_url = format!("http://{local_ip}:{port}/?token={pin}");
    let sync_endpoint_url = format!("http://{local_ip}:{port}/sync?token={pin}");

    let status = LanSyncServerStatus {
        running: true,
        local_ip,
        port,
        pin: pin.clone(),
        share_url,
        sync_endpoint_url,
        last_event_message: None,
    };

    let stop_flag = Arc::new(AtomicBool::new(false));
    let bundle_arc = {
        let mut guard = inner.lock().map_err(|_| "Lock lỗi".to_string())?;
        if let Ok(mut b) = guard.bundle_json.lock() {
            *b = initial_bundle_json;
        }
        guard.stop_flag = Some(Arc::clone(&stop_flag));
        guard.status = status.clone();
        Arc::clone(&guard.bundle_json)
    };

    let inner_bg = Arc::clone(&inner);
    std::thread::spawn(move || {
        while !stop_flag.load(Ordering::Relaxed) {
            match listener.accept() {
                Ok((stream, _addr)) => {
                    let pin_c = pin.clone();
                    let bundle_c = Arc::clone(&bundle_arc);
                    let inner_c = Arc::clone(&inner_bg);
                    let app_c = app.clone();
                    std::thread::spawn(move || {
                        handle_client(stream, &pin_c, bundle_c, inner_c, app_c);
                    });
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(80));
                }
                Err(_) => break,
            }
        }
    });

    Ok(status)
}

#[tauri::command]
pub async fn lan_sync_start(
    app: AppHandle,
    state: State<'_, LanSyncState>,
    bundle_json: String,
) -> Result<LanSyncServerStatus, String> {
    let status = start_server_internal(Arc::clone(&state.inner), bundle_json, Some(app.clone()))?;
    let _ = app.emit("mussy:lan-sync-status", status.clone());
    Ok(status)
}

#[tauri::command]
pub fn lan_sync_stop(app: AppHandle, state: State<'_, LanSyncState>) -> Result<(), String> {
    state.stop();
    let _ = app.emit("mussy:lan-sync-status", LanSyncServerStatus::default());
    Ok(())
}

#[tauri::command]
pub fn lan_sync_status(state: State<'_, LanSyncState>) -> LanSyncServerStatus {
    state
        .inner
        .lock()
        .map(|g| g.status.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn lan_sync_update_snapshot(
    state: State<'_, LanSyncState>,
    bundle_json: String,
) -> Result<(), String> {
    if bundle_json.len() > MAX_SYNC_BODY_BYTES {
        return Err("Gói đồng bộ vượt quá 16 MB".to_string());
    }
    let guard = state.inner.lock().map_err(|_| "Lock lỗi".to_string())?;
    let mut b = guard.bundle_json.lock().map_err(|_| "Lock lỗi".to_string())?;
    *b = bundle_json;
    Ok(())
}

#[tauri::command]
pub async fn lan_sync_pull_from_peer(
    host_or_url: String,
    pin: String,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let (host, port, token) = parse_peer_target(&host_or_url, &pin)?;
        raw_lan_get_sync(&host, port, &token)
    })
    .await
    .map_err(|e| format!("Lỗi luồng LAN: {e}"))?
}

#[tauri::command]
pub async fn lan_sync_push_to_peer(
    host_or_url: String,
    pin: String,
    bundle_json: String,
) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let (host, port, token) = parse_peer_target(&host_or_url, &pin)?;
        raw_lan_post_sync(&host, port, &token, &bundle_json)
    })
    .await
    .map_err(|e| format!("Lỗi luồng LAN: {e}"))?
}

#[tauri::command]
pub async fn export_sync_bundle_file(
    json_content: String,
    default_name: Option<String>,
) -> Result<Option<String>, String> {
    let filename = default_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "mussy-backup.mussy-sync.json".to_string());
    tokio::task::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_title("Xuất tệp sao lưu Mussy (.mussy-sync.json)")
            .set_file_name(&filename)
            .add_filter("Mussy Sync JSON", &["json"])
            .save_file();
        let Some(path) = picked else {
            return Ok(None);
        };
        fs::write(&path, json_content.as_bytes())
            .map_err(|e| format!("Không thể ghi tệp sao lưu: {e}"))?;
        Ok(Some(path.to_string_lossy().to_string()))
    })
    .await
    .map_err(|e| format!("Lỗi hộp thoại lưu tệp: {e}"))?
}

#[tauri::command]
pub async fn import_sync_bundle_file() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_title("Chọn tệp sao lưu Mussy (.mussy-sync.json)")
            .add_filter("Mussy Sync JSON", &["json"])
            .pick_file();
        let Some(path) = picked else {
            return Ok(None);
        };
        let meta = fs::metadata(&path).map_err(|e| format!("Không đọc được thông tin tệp: {e}"))?;
        if meta.len() as usize > MAX_SYNC_BODY_BYTES {
            return Err("Tệp sao lưu vượt quá giới hạn 16 MB".to_string());
        }
        let content = fs::read_to_string(&path)
            .map_err(|e| format!("Không đọc được tệp .mussy-sync.json: {e}"))?;
        Ok(Some(content))
    })
    .await
    .map_err(|e| format!("Lỗi hộp thoại mở tệp: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lan_guard_allows_private_ips_and_blocks_public_hosts() {
        assert!(is_private_lan_host("192.168.1.42"));
        assert!(is_private_lan_host("10.0.0.5"));
        assert!(is_private_lan_host("172.16.4.12"));
        assert!(is_private_lan_host("127.0.0.1"));
        assert!(is_private_lan_host("localhost"));
        assert!(!is_private_lan_host("8.8.8.8"));
        assert!(!is_private_lan_host("172.32.0.1"));
        assert!(!is_private_lan_host("example.com"));
    }

    #[test]
    fn peer_target_parser_handles_qr_url_and_host_port() {
        let (h1, p1, t1) =
            parse_peer_target("http://192.168.1.25:43210/?token=654321", "").unwrap();
        assert_eq!(h1, "192.168.1.25");
        assert_eq!(p1, 43210);
        assert_eq!(t1, "654321");

        let (h2, p2, t2) = parse_peer_target("192.168.1.25:43210", "123456").unwrap();
        assert_eq!(h2, "192.168.1.25");
        assert_eq!(p2, 43210);
        assert_eq!(t2, "123456");

        assert!(parse_peer_target("192.168.1.25", "123456").is_err());
    }

    #[test]
    fn loopback_lan_server_enforces_pin_and_round_trips_sync_bundle() {
        let state = LanSyncState::new();
        let sample = r#"{"schemaVersion":1,"app":"mussy-desktop","likedTracks":[{"track":{"id":"ytm-abc12345678","title":"nếu lúc đó","artistName":"tlinh"},"likedAtMs":1700000000000}]}"#;
        let status = start_server_internal(Arc::clone(&state.inner), sample.to_string(), None)
            .expect("LAN server should bind loopback");
        assert!(status.running);
        assert_eq!(status.pin.len(), 6);

        // Wrong PIN must be rejected with 403
        let wrong_pin = if status.pin == "000000" { "999999" } else { "000000" };
        let denied = raw_lan_get_sync("127.0.0.1", status.port, wrong_pin);
        assert!(denied.is_err());

        // Valid PIN GET returns exact bundle JSON
        let fetched = raw_lan_get_sync("127.0.0.1", status.port, &status.pin)
            .expect("GET /sync with valid PIN should succeed");
        assert_eq!(fetched, sample);

        // Valid PIN POST validates & counts items
        let posted = raw_lan_post_sync("127.0.0.1", status.port, &status.pin, sample)
            .expect("POST /sync with valid PIN should succeed");
        assert!(posted.contains(r#""ok":true"#));
        assert!(posted.contains(r#""imported":1"#));

        state.stop();
    }
}
