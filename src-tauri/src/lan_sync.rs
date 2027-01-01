use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};
use url::Url;

const MAX_SYNC_BODY_BYTES: usize = 16 * 1024 * 1024;
const MAX_PLAYBACK_BODY_BYTES: usize = 256 * 1024;
const MAX_HEADER_BYTES: usize = 16 * 1024;
pub const LAN_DISCOVERY_UDP_PORT: u16 = 45679;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanSyncServerStatus {
    pub running: bool,
    pub local_ip: String,
    pub port: u16,
    pub pin: String,
    pub share_url: String,
    pub sync_endpoint_url: String,
    pub device_id: String,
    pub device_name: String,
    pub last_event_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredLanPeer {
    pub device_id: String,
    pub device_name: String,
    pub platform: String,
    pub ip: String,
    pub port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairedLanPeer {
    pub device_id: String,
    pub device_name: String,
    pub platform: String,
    pub ip: String,
    pub port: u16,
    pub pin: String,
    pub connected_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanConnectState {
    pub server: LanSyncServerStatus,
    pub paired_peer: Option<PairedLanPeer>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanPairResult {
    pub paired_peer: PairedLanPeer,
    pub remote_playback: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PairRequestBody {
    device_id: String,
    device_name: String,
    platform: String,
    ip: String,
    port: u16,
    pin: String,
    #[serde(default)]
    playback: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PairResponseBody {
    ok: bool,
    device_id: String,
    device_name: String,
    platform: String,
    #[serde(default)]
    playback: Option<serde_json::Value>,
}

struct LanServerInner {
    device_id: String,
    device_name: String,
    stop_flag: Option<Arc<AtomicBool>>,
    status: LanSyncServerStatus,
    bundle_json: Arc<Mutex<String>>,
    playback_snapshot_json: Arc<Mutex<Option<String>>>,
    paired_peer: Option<PairedLanPeer>,
}

pub struct LanSyncState {
    inner: Arc<Mutex<LanServerInner>>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn generate_device_id() -> String {
    let mut hasher = RandomState::new().build_hasher();
    hasher.write_u64(now_ms());
    hasher.write_u32(std::process::id());
    format!("mussy-pc-{:012x}", hasher.finish() & 0xffff_ffff_ffff)
}

fn detect_device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(|name| format!("PC ({name})"))
        .unwrap_or_else(|| "Mussy Windows PC".to_string())
}

impl LanSyncState {
    pub fn new() -> Self {
        let device_id = generate_device_id();
        let device_name = detect_device_name();
        Self {
            inner: Arc::new(Mutex::new(LanServerInner {
                device_id: device_id.clone(),
                device_name: device_name.clone(),
                stop_flag: None,
                status: LanSyncServerStatus {
                    device_id,
                    device_name,
                    ..LanSyncServerStatus::default()
                },
                bundle_json: Arc::new(Mutex::new("{}".to_string())),
                playback_snapshot_json: Arc::new(Mutex::new(None)),
                paired_peer: None,
            })),
        }
    }

    pub fn stop(&self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(flag) = guard.stop_flag.take() {
                flag.store(true, Ordering::SeqCst);
            }
            let device_id = guard.device_id.clone();
            let device_name = guard.device_name.clone();
            guard.status = LanSyncServerStatus {
                device_id,
                device_name,
                ..LanSyncServerStatus::default()
            };
            guard.paired_peer = None;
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

fn compute_broadcast_targets(local_ip: &str) -> Vec<SocketAddr> {
    let mut targets = vec![SocketAddr::new(
        IpAddr::V4(Ipv4Addr::BROADCAST),
        LAN_DISCOVERY_UDP_PORT,
    )];
    if let Ok(ip) = local_ip.parse::<Ipv4Addr>() {
        let [a, b, c, _] = ip.octets();
        if a != 127 {
            let subnet_bcast = SocketAddr::new(
                IpAddr::V4(Ipv4Addr::new(a, b, c, 255)),
                LAN_DISCOVERY_UDP_PORT,
            );
            if !targets.contains(&subnet_bcast) {
                targets.push(subnet_bcast);
            }
        }
    }
    targets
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
    if cleaned.starts_with("http://")
        || cleaned.starts_with("https://")
        || cleaned.starts_with("mussy://")
    {
        let normalized = if cleaned.starts_with("mussy://") {
            cleaned.replacen("mussy://", "http://", 1)
        } else {
            cleaned.to_string()
        };
        let parsed = Url::parse(&normalized).map_err(|_| "Đường dẫn LAN không hợp lệ".to_string())?;
        let query_ip = parsed
            .query_pairs()
            .find(|(k, _)| k == "ip")
            .map(|(_, v)| v.to_string());
        let query_port = parsed
            .query_pairs()
            .find(|(k, _)| k == "port")
            .and_then(|(_, v)| v.parse::<u16>().ok());
        let host = query_ip
            .filter(|s| !s.trim().is_empty())
            .or_else(|| parsed.host_str().map(|s| s.to_string()))
            .ok_or_else(|| "Thiếu địa chỉ IP trong đường dẫn".to_string())?;
        let port = query_port.unwrap_or_else(|| parsed.port_or_known_default().unwrap_or(80));
        let query_pin = parsed
            .query_pairs()
            .find(|(k, _)| k == "token" || k == "pin")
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

fn read_request_body(
    reader: &mut BufReader<TcpStream>,
    stream: &mut TcpStream,
    content_length: usize,
    max_bytes: usize,
) -> Option<String> {
    if content_length > max_bytes {
        write_http_response(
            stream,
            413,
            "application/json; charset=utf-8",
            br#"{"ok":false,"error":"Payload too large"}"#,
            &[],
        );
        return None;
    }
    let mut body = vec![0u8; content_length];
    if content_length > 0 && reader.read_exact(&mut body).is_err() {
        write_http_response(
            stream,
            400,
            "application/json; charset=utf-8",
            br#"{"ok":false,"error":"Incomplete body"}"#,
            &[],
        );
        return None;
    }
    match String::from_utf8(body) {
        Ok(s) => Some(s),
        Err(_) => {
            write_http_response(
                stream,
                400,
                "application/json; charset=utf-8",
                br#"{"ok":false,"error":"Invalid UTF-8"}"#,
                &[],
            );
            None
        }
    }
}

fn handle_client(
    mut stream: TcpStream,
    remote_ip: Option<String>,
    expected_pin: &str,
    bundle_json: Arc<Mutex<String>>,
    playback_snapshot_json: Arc<Mutex<Option<String>>>,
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

    let (path, query) = raw_target.split_once('?').unwrap_or((raw_target, ""));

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

    if method == "GET" && path == "/info" {
        let (device_id, device_name, port, ip) = inner
            .lock()
            .map(|g| {
                (
                    g.device_id.clone(),
                    g.device_name.clone(),
                    g.status.port,
                    g.status.local_ip.clone(),
                )
            })
            .unwrap_or_default();
        let payload = serde_json::json!({
            "type": "mussy_lan_info",
            "version": 2,
            "deviceId": device_id,
            "deviceName": device_name,
            "platform": "desktop",
            "ip": ip,
            "port": port,
        })
        .to_string();
        write_http_response(
            &mut stream,
            200,
            "application/json; charset=utf-8",
            payload.as_bytes(),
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
            let Some(raw_text) =
                read_request_body(&mut reader, &mut stream, content_length, MAX_SYNC_BODY_BYTES)
            else {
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
        ("POST", "/pair") => {
            let Some(raw_text) = read_request_body(
                &mut reader,
                &mut stream,
                content_length,
                MAX_PLAYBACK_BODY_BYTES,
            ) else {
                return;
            };
            let Ok(req_body) = serde_json::from_str::<PairRequestBody>(&raw_text) else {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Invalid pair payload"}"#,
                    &[],
                );
                return;
            };
            let resolved_ip = if !req_body.ip.trim().is_empty()
                && req_body.ip.trim() != "127.0.0.1"
                && is_private_lan_host(&req_body.ip)
            {
                req_body.ip.trim().to_string()
            } else if let Some(ref rip) = remote_ip {
                if is_private_lan_host(rip) {
                    rip.clone()
                } else {
                    req_body.ip.trim().to_string()
                }
            } else {
                req_body.ip.trim().to_string()
            };
            if !is_private_lan_host(&resolved_ip) || req_body.port == 0 || req_body.pin.trim().is_empty() {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Invalid peer callback endpoint"}"#,
                    &[],
                );
                return;
            }

            let paired = PairedLanPeer {
                device_id: req_body.device_id.clone(),
                device_name: if req_body.device_name.trim().is_empty() {
                    "Mussy Peer".to_string()
                } else {
                    req_body.device_name.trim().to_string()
                },
                platform: req_body.platform.clone(),
                ip: resolved_ip,
                port: req_body.port,
                pin: req_body.pin.trim().to_string(),
                connected_at_ms: now_ms(),
            };

            let (our_id, our_name, updated_status) = if let Ok(mut guard) = inner.lock() {
                guard.paired_peer = Some(paired.clone());
                guard.status.last_event_message =
                    Some(format!("Đã kết nối tức thời với {}", paired.device_name));
                (
                    guard.device_id.clone(),
                    guard.device_name.clone(),
                    Some(guard.status.clone()),
                )
            } else {
                (String::new(), "Mussy Windows PC".to_string(), None)
            };

            let our_playback = playback_snapshot_json
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok());

            let resp = PairResponseBody {
                ok: true,
                device_id: our_id,
                device_name: our_name,
                platform: "desktop".to_string(),
                playback: our_playback,
            };
            let resp_bytes = serde_json::to_vec(&resp).unwrap_or_else(|_| br#"{"ok":true}"#.to_vec());
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                &resp_bytes,
                &[],
            );

            if let Some(app_handle) = app.as_ref() {
                let _ = app_handle.emit("mussy:lan-peer-paired", paired);
                if let Some(status) = updated_status {
                    let _ = app_handle.emit("mussy:lan-sync-status", status);
                }
                if let Some(pb) = req_body.playback {
                    if let Ok(pb_str) = serde_json::to_string(&pb) {
                        let _ = app_handle.emit("mussy:lan-playback-sync", pb_str);
                    }
                }
            }
        }
        ("POST", "/unpair") => {
            let updated_status = if let Ok(mut guard) = inner.lock() {
                guard.paired_peer = None;
                guard.status.last_event_message = Some("Thiết bị đã ngắt kết nối LAN".to_string());
                Some(guard.status.clone())
            } else {
                None
            };
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                br#"{"ok":true}"#,
                &[],
            );
            if let Some(app_handle) = app.as_ref() {
                let _ = app_handle.emit("mussy:lan-peer-unpaired", true);
                if let Some(status) = updated_status {
                    let _ = app_handle.emit("mussy:lan-sync-status", status);
                }
            }
        }
        ("POST", "/playback") => {
            let Some(raw_text) = read_request_body(
                &mut reader,
                &mut stream,
                content_length,
                MAX_PLAYBACK_BODY_BYTES,
            ) else {
                return;
            };
            if serde_json::from_str::<serde_json::Value>(&raw_text).is_err() {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Invalid playback JSON"}"#,
                    &[],
                );
                return;
            }
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                br#"{"ok":true}"#,
                &[],
            );
            if let Some(app_handle) = app.as_ref() {
                let _ = app_handle.emit("mussy:lan-playback-sync", raw_text);
            }
        }
        ("POST", "/control") => {
            let Some(raw_text) = read_request_body(&mut reader, &mut stream, content_length, 8192)
            else {
                return;
            };
            let cmd = serde_json::from_str::<serde_json::Value>(&raw_text)
                .ok()
                .and_then(|v| v.get("command").and_then(|c| c.as_str()).map(|s| s.to_string()));
            let Some(command) = cmd else {
                write_http_response(
                    &mut stream,
                    400,
                    "application/json; charset=utf-8",
                    br#"{"ok":false,"error":"Missing command"}"#,
                    &[],
                );
                return;
            };
            write_http_response(
                &mut stream,
                200,
                "application/json; charset=utf-8",
                br#"{"ok":true}"#,
                &[],
            );
            if let Some(app_handle) = app.as_ref() {
                let _ = app_handle.emit("mussy:lan-remote-control", command);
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

fn raw_lan_http_post(
    host: &str,
    port: u16,
    path_with_query: &str,
    body_json: &str,
    timeout_secs: u64,
) -> Result<(u16, String), String> {
    let payload_bytes = body_json.as_bytes();
    if payload_bytes.len() > MAX_SYNC_BODY_BYTES {
        return Err("Gói dữ liệu vượt quá giới hạn 16 MB".to_string());
    }
    let addr = resolve_lan_socket_addr(host, port)?;
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(timeout_secs.min(5)))
        .map_err(|e| format!("Không kết nối được {host}:{port} ({e})"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(timeout_secs)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(timeout_secs)));

    let header = format!(
        "POST {path_with_query} HTTP/1.1\r\nHost: {host}:{port}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        payload_bytes.len()
    );
    stream
        .write_all(header.as_bytes())
        .and_then(|_| stream.write_all(payload_bytes))
        .and_then(|_| stream.flush())
        .map_err(|e| format!("Gửi dữ liệu LAN thất bại: {e}"))?;

    read_http_response_body(stream)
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
    let (status, body) = raw_lan_http_post(host, port, &format!("/sync?token={pin}"), bundle_json, 12)?;
    match status {
        200 => Ok(body),
        403 => Err("Sai mã PIN 6 chữ số trên thiết bị đích".to_string()),
        _ => Err(format!("Thiết bị đích trả lỗi khi nhận đồng bộ (HTTP {status})")),
    }
}

fn build_udp_beacon_bytes(device_id: &str, device_name: &str, ip: &str, port: u16) -> Vec<u8> {
    serde_json::json!({
        "type": "mussy_lan_beacon",
        "version": 2,
        "deviceId": device_id,
        "deviceName": device_name,
        "platform": "desktop",
        "ip": ip,
        "port": port,
    })
    .to_string()
    .into_bytes()
}

fn spawn_udp_discovery_responder(
    stop_flag: Arc<AtomicBool>,
    device_id: String,
    device_name: String,
    local_ip: String,
    port: u16,
) {
    std::thread::spawn(move || {
        let beacon_bytes = build_udp_beacon_bytes(&device_id, &device_name, &local_ip, port);
        let broadcast_targets = compute_broadcast_targets(&local_ip);

        // Try binding the well-known discovery port to answer probes immediately
        let listener = UdpSocket::bind(SocketAddr::new(
            IpAddr::V4(Ipv4Addr::UNSPECIFIED),
            LAN_DISCOVERY_UDP_PORT,
        ))
        .ok();
        if let Some(ref sock) = listener {
            let _ = sock.set_broadcast(true);
            let _ = sock.set_read_timeout(Some(Duration::from_millis(250)));
        }

        // Ephemeral sender socket for periodic proactive beacons even if 45679 is shared
        let sender = UdpSocket::bind("0.0.0.0:0").ok();
        if let Some(ref s) = sender {
            let _ = s.set_broadcast(true);
        }

        let mut last_broadcast = Instant::now() - Duration::from_secs(10);
        let mut buf = [0u8; 1024];

        while !stop_flag.load(Ordering::Relaxed) {
            if last_broadcast.elapsed() >= Duration::from_secs(2) {
                last_broadcast = Instant::now();
                let sock_ref = listener.as_ref().or(sender.as_ref());
                if let Some(s) = sock_ref {
                    for target in &broadcast_targets {
                        let _ = s.send_to(&beacon_bytes, target);
                    }
                }
            }

            if let Some(ref sock) = listener {
                match sock.recv_from(&mut buf) {
                    Ok((len, src_addr)) => {
                        if let Ok(text) = std::str::from_utf8(&buf[..len]) {
                            if text.contains("mussy_discover") {
                                let _ = sock.send_to(&beacon_bytes, src_addr);
                            }
                        }
                    }
                    Err(_) => {}
                }
            } else {
                std::thread::sleep(Duration::from_millis(250));
            }
        }
    });
}

pub fn discover_lan_peers_blocking(
    exclude_device_id: &str,
    listen_ms: u64,
) -> Vec<DiscoveredLanPeer> {
    let local_ip = detect_local_ipv4();
    let targets = compute_broadcast_targets(&local_ip);
    let probe = br#"{"type":"mussy_discover","version":2}"#;

    let Ok(sock) = UdpSocket::bind("0.0.0.0:0") else {
        return Vec::new();
    };
    let _ = sock.set_broadcast(true);
    let _ = sock.set_read_timeout(Some(Duration::from_millis(120)));

    for target in &targets {
        let _ = sock.send_to(probe, target);
    }

    let deadline = Instant::now() + Duration::from_millis(listen_ms.clamp(250, 2500));
    let mut second_probe_sent = false;
    let mut found: HashMap<String, DiscoveredLanPeer> = HashMap::new();
    let mut buf = [0u8; 2048];

    while Instant::now() < deadline {
        if !second_probe_sent && deadline.saturating_duration_since(Instant::now()) <= Duration::from_millis(listen_ms / 2) {
            second_probe_sent = true;
            for target in &targets {
                let _ = sock.send_to(probe, target);
            }
        }
        match sock.recv_from(&mut buf) {
            Ok((len, src_addr)) => {
                let Ok(text) = std::str::from_utf8(&buf[..len]) else {
                    continue;
                };
                let Ok(val) = serde_json::from_str::<serde_json::Value>(text) else {
                    continue;
                };
                if val.get("type").and_then(|v| v.as_str()) != Some("mussy_lan_beacon") {
                    continue;
                }
                let device_id = val
                    .get("deviceId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if device_id.is_empty() || device_id == exclude_device_id {
                    continue;
                }
                let port = val
                    .get("port")
                    .and_then(|v| v.as_u64())
                    .and_then(|p| u16::try_from(p).ok())
                    .unwrap_or(0);
                if port == 0 {
                    continue;
                }
                let advertised_ip = val
                    .get("ip")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                let ip = if is_private_lan_host(&advertised_ip) && advertised_ip != "127.0.0.1" {
                    advertised_ip
                } else {
                    src_addr.ip().to_string()
                };
                if !is_private_lan_host(&ip) {
                    continue;
                }
                let device_name = val
                    .get("deviceName")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Mussy Device")
                    .trim()
                    .to_string();
                let platform = val
                    .get("platform")
                    .and_then(|v| v.as_str())
                    .unwrap_or("android")
                    .trim()
                    .to_string();

                found.insert(
                    device_id.clone(),
                    DiscoveredLanPeer {
                        device_id,
                        device_name,
                        platform,
                        ip,
                        port,
                    },
                );
            }
            Err(_) => {}
        }
    }

    let mut list: Vec<DiscoveredLanPeer> = found.into_values().collect();
    list.sort_by(|a, b| a.device_name.cmp(&b.device_name));
    list
}

fn start_server_internal(
    inner: Arc<Mutex<LanServerInner>>,
    initial_bundle_json: String,
    app: Option<AppHandle>,
) -> Result<LanSyncServerStatus, String> {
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

    let stop_flag = Arc::new(AtomicBool::new(false));
    let (status, bundle_arc, playback_arc, device_id, device_name) = {
        let mut guard = inner.lock().map_err(|_| "Lock lỗi".to_string())?;
        if let Ok(mut b) = guard.bundle_json.lock() {
            *b = initial_bundle_json;
        }
        let status = LanSyncServerStatus {
            running: true,
            local_ip: local_ip.clone(),
            port,
            pin: pin.clone(),
            share_url,
            sync_endpoint_url,
            device_id: guard.device_id.clone(),
            device_name: guard.device_name.clone(),
            last_event_message: None,
        };
        guard.stop_flag = Some(Arc::clone(&stop_flag));
        guard.status = status.clone();
        (
            status,
            Arc::clone(&guard.bundle_json),
            Arc::clone(&guard.playback_snapshot_json),
            guard.device_id.clone(),
            guard.device_name.clone(),
        )
    };

    spawn_udp_discovery_responder(
        Arc::clone(&stop_flag),
        device_id,
        device_name,
        local_ip,
        port,
    );

    let inner_bg = Arc::clone(&inner);
    std::thread::spawn(move || {
        while !stop_flag.load(Ordering::Relaxed) {
            match listener.accept() {
                Ok((stream, addr)) => {
                    let pin_c = pin.clone();
                    let bundle_c = Arc::clone(&bundle_arc);
                    let playback_c = Arc::clone(&playback_arc);
                    let inner_c = Arc::clone(&inner_bg);
                    let app_c = app.clone();
                    let remote_ip = Some(addr.ip().to_string());
                    std::thread::spawn(move || {
                        handle_client(
                            stream,
                            remote_ip,
                            &pin_c,
                            bundle_c,
                            playback_c,
                            inner_c,
                            app_c,
                        );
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

fn ensure_server_running_for_pairing(
    inner: Arc<Mutex<LanServerInner>>,
    bundle_json: String,
    app: Option<AppHandle>,
) -> Result<LanSyncServerStatus, String> {
    if let Ok(guard) = inner.lock() {
        if guard.status.running && guard.status.port > 0 && !guard.status.pin.is_empty() {
            if let Ok(mut b) = guard.bundle_json.lock() {
                if !bundle_json.trim().is_empty() {
                    *b = bundle_json;
                }
            }
            return Ok(guard.status.clone());
        }
    }
    start_server_internal(inner, bundle_json, app)
}

fn attempt_pair_with_endpoint(
    our_status: &LanSyncServerStatus,
    host: &str,
    port: u16,
    remote_pin: &str,
    our_playback: Option<serde_json::Value>,
) -> Result<LanPairResult, (u16, String)> {
    let req = PairRequestBody {
        device_id: our_status.device_id.clone(),
        device_name: our_status.device_name.clone(),
        platform: "desktop".to_string(),
        ip: our_status.local_ip.clone(),
        port: our_status.port,
        pin: our_status.pin.clone(),
        playback: our_playback,
    };
    let req_json = serde_json::to_string(&req).map_err(|e| (0, e.to_string()))?;
    let (status, body) = raw_lan_http_post(
        host,
        port,
        &format!("/pair?token={remote_pin}"),
        &req_json,
        5,
    )
    .map_err(|e| (0, e))?;

    if status == 403 {
        return Err((403, "Sai mã PIN 6 chữ số".to_string()));
    }
    if status != 200 {
        return Err((status, format!("Thiết bị đích trả lỗi HTTP {status}")));
    }
    let parsed: PairResponseBody =
        serde_json::from_str(&body).map_err(|_| (500, "Phản hồi ghép đôi không hợp lệ".to_string()))?;
    if !parsed.ok {
        return Err((400, "Thiết bị đích từ chối ghép đôi".to_string()));
    }

    let paired_peer = PairedLanPeer {
        device_id: parsed.device_id,
        device_name: if parsed.device_name.trim().is_empty() {
            format!("{host}:{port}")
        } else {
            parsed.device_name
        },
        platform: parsed.platform,
        ip: host.to_string(),
        port,
        pin: remote_pin.to_string(),
        connected_at_ms: now_ms(),
    };
    Ok(LanPairResult {
        paired_peer,
        remote_playback: parsed.playback,
    })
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
    let prev_peer = state
        .inner
        .lock()
        .ok()
        .and_then(|g| g.paired_peer.clone());
    state.stop();
    if let Some(peer) = prev_peer {
        std::thread::spawn(move || {
            let _ = raw_lan_http_post(
                &peer.ip,
                peer.port,
                &format!("/unpair?token={}", peer.pin),
                "{}",
                3,
            );
        });
    }
    let _ = app.emit("mussy:lan-peer-unpaired", true);
    let _ = app.emit("mussy:lan-sync-status", lan_sync_status(state));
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
pub fn lan_sync_get_connect_state(state: State<'_, LanSyncState>) -> LanConnectState {
    state
        .inner
        .lock()
        .map(|g| LanConnectState {
            server: g.status.clone(),
            paired_peer: g.paired_peer.clone(),
        })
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
pub fn lan_sync_update_playback_snapshot(
    state: State<'_, LanSyncState>,
    playback_json: Option<String>,
) -> Result<(), String> {
    if let Some(ref s) = playback_json {
        if s.len() > MAX_PLAYBACK_BODY_BYTES {
            return Err("Gói trạng thái phát nhạc quá lớn".to_string());
        }
    }
    let guard = state.inner.lock().map_err(|_| "Lock lỗi".to_string())?;
    let mut p = guard
        .playback_snapshot_json
        .lock()
        .map_err(|_| "Lock lỗi".to_string())?;
    *p = playback_json;
    Ok(())
}

#[tauri::command]
pub async fn lan_sync_discover_peers(
    state: State<'_, LanSyncState>,
) -> Result<Vec<DiscoveredLanPeer>, String> {
    let exclude_id = state
        .inner
        .lock()
        .map(|g| g.device_id.clone())
        .unwrap_or_default();
    tokio::task::spawn_blocking(move || discover_lan_peers_blocking(&exclude_id, 900))
        .await
        .map_err(|e| format!("Lỗi dò tìm LAN: {e}"))
}

#[tauri::command]
pub async fn lan_sync_pair_by_pin(
    app: AppHandle,
    state: State<'_, LanSyncState>,
    pin: String,
    host_or_url: Option<String>,
    bundle_json: String,
    playback_json: Option<String>,
) -> Result<LanPairResult, String> {
    let inner_arc = Arc::clone(&state.inner);
    let app_for_server = app.clone();
    let result = tokio::task::spawn_blocking(move || -> Result<(LanSyncServerStatus, LanPairResult), String> {
        let our_status = ensure_server_running_for_pairing(
            Arc::clone(&inner_arc),
            bundle_json,
            Some(app_for_server),
        )?;

        let our_playback = playback_json
            .as_deref()
            .and_then(|s| serde_json::from_str::<serde_json::Value>(s).ok());

        // Path A: explicit IP:Port or QR URL provided
        if let Some(raw_target) = host_or_url.filter(|s| !s.trim().is_empty()) {
            let (host, port, token) = parse_peer_target(&raw_target, &pin)?;
            let clean_token = token.trim().to_string();
            if clean_token.len() < 4 {
                return Err("Vui lòng nhập đủ mã PIN 6 chữ số".to_string());
            }
            let pair_res = attempt_pair_with_endpoint(
                &our_status,
                &host,
                port,
                &clean_token,
                our_playback,
            )
            .map_err(|(_, msg)| msg)?;
            if let Ok(mut guard) = inner_arc.lock() {
                guard.paired_peer = Some(pair_res.paired_peer.clone());
                guard.status.last_event_message =
                    Some(format!("Đã kết nối tức thời với {}", pair_res.paired_peer.device_name));
            }
            return Ok((our_status, pair_res));
        }

        // Path B: Zero-config 6-digit PIN auto-discovery on Wi-Fi LAN!
        let clean_pin = pin.trim().to_string();
        if clean_pin.len() != 6 || !clean_pin.chars().all(|c| c.is_ascii_digit()) {
            return Err("Vui lòng nhập đúng mã PIN gồm 6 chữ số".to_string());
        }

        let peers = discover_lan_peers_blocking(&our_status.device_id, 1000);
        if peers.is_empty() {
            return Err(
                "Không tìm thấy thiết bị Mussy nào đang mở cổng LAN trên cùng Wi-Fi. Hãy mở 'Kết nối nhanh' trên điện thoại (hoặc nhập IP:Cổng)."
                    .to_string(),
            );
        }

        let mut saw_wrong_pin = false;
        for peer in peers {
            match attempt_pair_with_endpoint(
                &our_status,
                &peer.ip,
                peer.port,
                &clean_pin,
                our_playback.clone(),
            ) {
                Ok(pair_res) => {
                    if let Ok(mut guard) = inner_arc.lock() {
                        guard.paired_peer = Some(pair_res.paired_peer.clone());
                        guard.status.last_event_message = Some(format!(
                            "Đã kết nối tức thời với {}",
                            pair_res.paired_peer.device_name
                        ));
                    }
                    return Ok((our_status, pair_res));
                }
                Err((403, _)) => {
                    saw_wrong_pin = true;
                }
                Err(_) => {}
            }
        }

        if saw_wrong_pin {
            Err("Sai mã PIN 6 chữ số — hãy kiểm tra lại mã trên thiết bị kia".to_string())
        } else {
            Err("Tìm thấy thiết bị LAN nhưng không thể bắt tay (kiểm tra tường lửa Wi-Fi)".to_string())
        }
    })
    .await
    .map_err(|e| format!("Lỗi luồng ghép đôi LAN: {e}"))??;

    let (our_status, pair_res) = result;
    let _ = app.emit("mussy:lan-sync-status", our_status);
    let _ = app.emit("mussy:lan-peer-paired", pair_res.paired_peer.clone());
    Ok(pair_res)
}

#[tauri::command]
pub async fn lan_sync_unpair(
    app: AppHandle,
    state: State<'_, LanSyncState>,
) -> Result<(), String> {
    let prev_peer = state
        .inner
        .lock()
        .ok()
        .and_then(|mut g| g.paired_peer.take());
    if let Some(peer) = prev_peer {
        let _ = tokio::task::spawn_blocking(move || {
            let _ = raw_lan_http_post(
                &peer.ip,
                peer.port,
                &format!("/unpair?token={}", peer.pin),
                "{}",
                3,
            );
        })
        .await;
    }
    let _ = app.emit("mussy:lan-peer-unpaired", true);
    Ok(())
}

#[tauri::command]
pub async fn lan_sync_push_playback(
    state: State<'_, LanSyncState>,
    playback_json: String,
) -> Result<bool, String> {
    let peer_opt = state
        .inner
        .lock()
        .ok()
        .and_then(|g| g.paired_peer.clone());
    let Some(peer) = peer_opt else {
        return Ok(false);
    };
    tokio::task::spawn_blocking(move || {
        match raw_lan_http_post(
            &peer.ip,
            peer.port,
            &format!("/playback?token={}", peer.pin),
            &playback_json,
            4,
        ) {
            Ok((200, _)) => Ok(true),
            Ok((403, _)) => Err("Phiên kết nối LAN đã hết hạn PIN".to_string()),
            Ok((st, _)) => Err(format!("Thiết bị đích trả HTTP {st}")),
            Err(e) => Err(e),
        }
    })
    .await
    .map_err(|e| format!("Lỗi đẩy trạng thái phát nhạc: {e}"))?
}

#[tauri::command]
pub async fn lan_sync_send_control(
    state: State<'_, LanSyncState>,
    command: String,
) -> Result<bool, String> {
    let peer_opt = state
        .inner
        .lock()
        .ok()
        .and_then(|g| g.paired_peer.clone());
    let Some(peer) = peer_opt else {
        return Ok(false);
    };
    let body = serde_json::json!({ "command": command }).to_string();
    tokio::task::spawn_blocking(move || {
        match raw_lan_http_post(
            &peer.ip,
            peer.port,
            &format!("/control?token={}", peer.pin),
            &body,
            4,
        ) {
            Ok((200, _)) => Ok(true),
            Ok((st, _)) => Err(format!("Thiết bị đích trả HTTP {st}")),
            Err(e) => Err(e),
        }
    })
    .await
    .map_err(|e| format!("Lỗi gửi lệnh điều khiển LAN: {e}"))?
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
    fn peer_target_parser_handles_qr_url_mussy_uri_and_host_port() {
        let (h1, p1, t1) =
            parse_peer_target("http://192.168.1.25:43210/?token=654321", "").unwrap();
        assert_eq!(h1, "192.168.1.25");
        assert_eq!(p1, 43210);
        assert_eq!(t1, "654321");

        let (h2, p2, t2) = parse_peer_target("192.168.1.25:43210", "123456").unwrap();
        assert_eq!(h2, "192.168.1.25");
        assert_eq!(p2, 43210);
        assert_eq!(t2, "123456");

        let (h3, p3, t3) =
            parse_peer_target("mussy://pair?ip=192.168.1.33&port=55123&token=889900", "").unwrap();
        assert_eq!(h3, "192.168.1.33");
        assert_eq!(p3, 55123);
        assert_eq!(t3, "889900");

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

        let wrong_pin = if status.pin == "000000" { "999999" } else { "000000" };
        let denied = raw_lan_get_sync("127.0.0.1", status.port, wrong_pin);
        assert!(denied.is_err());

        let fetched = raw_lan_get_sync("127.0.0.1", status.port, &status.pin)
            .expect("GET /sync with valid PIN should succeed");
        assert_eq!(fetched, sample);

        let posted = raw_lan_post_sync("127.0.0.1", status.port, &status.pin, sample)
            .expect("POST /sync with valid PIN should succeed");
        assert!(posted.contains(r#""ok":true"#));
        assert!(posted.contains(r#""imported":1"#));

        state.stop();
    }

    #[test]
    fn loopback_mutual_pairing_playback_and_unpair_round_trip() {
        let pc_state = LanSyncState::new();
        let phone_state = LanSyncState::new();

        let pc_status =
            start_server_internal(Arc::clone(&pc_state.inner), "{}".to_string(), None).unwrap();
        let phone_status =
            start_server_internal(Arc::clone(&phone_state.inner), "{}".to_string(), None).unwrap();

        // Phone pairs to PC over loopback with PC's 6-digit PIN + active track snapshot
        let phone_playback = serde_json::json!({
            "eventId": "ev-1",
            "originDeviceId": phone_status.device_id,
            "originName": "Samsung Test",
            "sentAtMs": now_ms(),
            "action": "handoff",
            "track": {
                "id": "ytm-abPmZCZZrFA",
                "videoId": "abPmZCZZrFA",
                "title": "nếu lúc đó",
                "artistName": "tlinh",
                "durationSec": 264
            },
            "queue": [],
            "queueIndex": 0,
            "positionMs": 62000,
            "isPlaying": true,
            "autoPlay": true
        });

        let wrong_pin = if pc_status.pin == "000000" { "111111" } else { "000000" };
        let bad = attempt_pair_with_endpoint(&phone_status, "127.0.0.1", pc_status.port, wrong_pin, None);
        assert!(matches!(bad, Err((403, _))));

        let paired = attempt_pair_with_endpoint(
            &phone_status,
            "127.0.0.1",
            pc_status.port,
            &pc_status.pin,
            Some(phone_playback.clone()),
        )
        .expect("Valid PIN pair should succeed");
        assert_eq!(paired.paired_peer.platform, "desktop");
        assert_eq!(paired.paired_peer.device_id, pc_status.device_id);

        // PC must now have phone recorded as its paired peer
        let recorded = pc_state.inner.lock().unwrap().paired_peer.clone();
        assert!(recorded.is_some());
        assert_eq!(recorded.unwrap().device_id, phone_status.device_id);

        // Playback push with valid PIN succeeds; wrong PIN returns 403
        let (st_ok, _) = raw_lan_http_post(
            "127.0.0.1",
            pc_status.port,
            &format!("/playback?token={}", pc_status.pin),
            &phone_playback.to_string(),
            3,
        )
        .unwrap();
        assert_eq!(st_ok, 200);

        let (st_ctl, _) = raw_lan_http_post(
            "127.0.0.1",
            pc_status.port,
            &format!("/control?token={}", pc_status.pin),
            r#"{"command":"pause"}"#,
            3,
        )
        .unwrap();
        assert_eq!(st_ctl, 200);

        let (st_unpair, _) = raw_lan_http_post(
            "127.0.0.1",
            pc_status.port,
            &format!("/unpair?token={}", pc_status.pin),
            "{}",
            3,
        )
        .unwrap();
        assert_eq!(st_unpair, 200);
        assert!(pc_state.inner.lock().unwrap().paired_peer.is_none());

        pc_state.stop();
        phone_state.stop();
    }
}
