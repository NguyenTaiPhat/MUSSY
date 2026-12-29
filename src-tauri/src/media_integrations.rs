use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use serde::{Deserialize, Serialize};
use std::sync::{mpsc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(target_os = "windows")]
use souvlaki::{MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig};

const DISCORD_CLIENT_ID: &str = "1348573241891655712";

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeMediaPayload {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub cover_url: Option<String>,
    pub is_playing: bool,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub discord_enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
struct RemoteCmd {
    action: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    value: Option<f64>,
}

enum MediaWorkerMsg {
    Update(NativeMediaPayload),
    Clear,
}

pub struct MediaIntegrationState {
    tx: Mutex<Option<mpsc::Sender<MediaWorkerMsg>>>,
}

impl MediaIntegrationState {
    pub fn new() -> Self {
        Self {
            tx: Mutex::new(None),
        }
    }

    pub fn start(&self, app: &AppHandle) {
        let (tx, rx) = mpsc::channel::<MediaWorkerMsg>();
        if let Ok(mut guard) = self.tx.lock() {
            *guard = Some(tx);
        }

        let app_handle = app.clone();
        std::thread::Builder::new()
            .name("mussy-media-integrations".to_string())
            .spawn(move || {
                run_media_worker(app_handle, rx);
            })
            .ok();
    }

    pub fn push_update(&self, payload: NativeMediaPayload) {
        if let Ok(guard) = self.tx.lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(MediaWorkerMsg::Update(payload));
            }
        }
    }

    pub fn push_clear(&self) {
        if let Ok(guard) = self.tx.lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(MediaWorkerMsg::Clear);
            }
        }
    }
}

fn dispatch_media_action(app: &AppHandle, action: &str, value: Option<f64>) {
    if !crate::should_accept_media_action(app, action) {
        return;
    }
    let native = app.state::<crate::native_audio::NativeAudioState>();
    if native.handle_remote_action(app, action, value) {
        return;
    }
    crate::wake_webview_for_remote_if_suspended(app);
    emit_remote(app, action, value);
}

fn emit_remote(app: &AppHandle, action: &str, value: Option<f64>) {
    let _ = app.emit(
        "mussy:remote-command",
        RemoteCmd {
            action: action.to_string(),
            value,
        },
    );
}

#[cfg(target_os = "windows")]
fn init_smtc(app: &AppHandle) -> Option<MediaControls> {
    let win = app.get_webview_window("main")?;
    let hwnd = win.hwnd().ok()?;
    let config = PlatformConfig {
        dbus_name: "mussy",
        display_name: "Mussy",
        hwnd: Some(hwnd.0 as *mut std::ffi::c_void),
    };
    let mut controls = MediaControls::new(config).ok()?;
    let emit_app = app.clone();
    controls
        .attach(move |event: MediaControlEvent| match event {
            MediaControlEvent::Play => {
                dispatch_media_action(&emit_app, "play", None);
            }
            MediaControlEvent::Pause => {
                dispatch_media_action(&emit_app, "pause", None);
            }
            MediaControlEvent::Toggle => {
                dispatch_media_action(&emit_app, "toggle_play", None);
            }
            MediaControlEvent::Next => {
                dispatch_media_action(&emit_app, "next", None);
            }
            MediaControlEvent::Previous => {
                dispatch_media_action(&emit_app, "prev", None);
            }
            MediaControlEvent::Stop => {
                dispatch_media_action(&emit_app, "stop", None);
            }
            MediaControlEvent::SetPosition(MediaPosition(pos)) => {
                dispatch_media_action(&emit_app, "seek", Some(pos.as_secs_f64()));
            }
            _ => {}
        })
        .ok()?;
    Some(controls)
}

fn update_discord(
    client: &mut Option<DiscordIpcClient>,
    connected: &mut bool,
    payload: &NativeMediaPayload,
) {
    if !payload.discord_enabled || !payload.is_playing {
        if *connected {
            if let Some(c) = client.as_mut() {
                if c.clear_activity().is_err() {
                    *connected = false;
                }
            }
        }
        return;
    }

    if client.is_none() {
        if let Ok(c) = DiscordIpcClient::new(DISCORD_CLIENT_ID) {
            *client = Some(c);
        }
    }

    let Some(c) = client.as_mut() else {
        return;
    };

    if !*connected {
        if c.connect().is_err() {
            return;
        }
        *connected = true;
    }

    let details = payload.title.chars().take(120).collect::<String>();
    let state_text = if payload.artist.trim().is_empty() {
        "Mussy".to_string()
    } else {
        payload.artist.chars().take(120).collect::<String>()
    };

    let mut act = activity::Activity::new()
        .activity_type(activity::ActivityType::Listening)
        .details(&details)
        .state(&state_text);

    let cover_owned = payload
        .cover_url
        .as_deref()
        .filter(|u| u.starts_with("https://"))
        .map(|u| u.to_string());

    let assets = if let Some(ref cover) = cover_owned {
        activity::Assets::new()
            .large_image(cover)
            .large_text(payload.album.as_deref().unwrap_or("Mussy"))
    } else {
        activity::Assets::new()
            .large_image("mussy")
            .large_text("Mussy")
    };
    act = act.assets(assets);

    if payload.duration_sec > 1.0 {
        if let Ok(now) = SystemTime::now().duration_since(UNIX_EPOCH) {
            let pos = payload.position_sec.max(0.0).min(payload.duration_sec);
            let start = now.as_secs() as i64 - pos as i64;
            let end = start + payload.duration_sec as i64;
            act = act.timestamps(activity::Timestamps::new().start(start).end(end));
        }
    }

    if c.set_activity(act).is_err() {
        *connected = false;
        let _ = c.close();
    }
}

fn run_media_worker(app: AppHandle, rx: mpsc::Receiver<MediaWorkerMsg>) {
    #[cfg(target_os = "windows")]
    let mut controls = init_smtc(&app);

    let mut discord_client: Option<DiscordIpcClient> = None;
    let mut discord_connected = false;

    while let Ok(msg) = rx.recv() {
        // Coalesce bursty updates so only the latest state is applied
        let mut latest = msg;
        while let Ok(newer) = rx.try_recv() {
            latest = newer;
        }

        match latest {
            MediaWorkerMsg::Update(payload) => {
                #[cfg(target_os = "windows")]
                if let Some(ref mut smtc) = controls {
                    let duration = if payload.duration_sec > 0.0 && payload.duration_sec.is_finite() {
                        Some(Duration::from_secs_f64(payload.duration_sec))
                    } else {
                        None
                    };
                    let cover_http = payload
                        .cover_url
                        .as_deref()
                        .filter(|u| u.starts_with("https://"));

                    let _ = smtc.set_metadata(MediaMetadata {
                        title: Some(&payload.title),
                        artist: Some(&payload.artist),
                        album: payload.album.as_deref(),
                        cover_url: cover_http,
                        duration,
                    });

                    let pos = if payload.position_sec >= 0.0 && payload.position_sec.is_finite() {
                        Some(MediaPosition(Duration::from_secs_f64(payload.position_sec)))
                    } else {
                        None
                    };
                    let playback = if payload.is_playing {
                        MediaPlayback::Playing { progress: pos }
                    } else {
                        MediaPlayback::Paused { progress: pos }
                    };
                    let _ = smtc.set_playback(playback);
                }

                update_discord(&mut discord_client, &mut discord_connected, &payload);
            }
            MediaWorkerMsg::Clear => {
                #[cfg(target_os = "windows")]
                if let Some(ref mut smtc) = controls {
                    let _ = smtc.set_playback(MediaPlayback::Stopped);
                }

                if discord_connected {
                    if let Some(c) = discord_client.as_mut() {
                        if c.clear_activity().is_err() {
                            discord_connected = false;
                        }
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub async fn update_native_media_state(
    state: State<'_, MediaIntegrationState>,
    payload: NativeMediaPayload,
) -> Result<(), String> {
    if let Ok(guard) = state.tx.lock() {
        if let Some(tx) = guard.as_ref() {
            let _ = tx.send(MediaWorkerMsg::Update(payload));
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn clear_native_media_state(
    state: State<'_, MediaIntegrationState>,
) -> Result<(), String> {
    if let Ok(guard) = state.tx.lock() {
        if let Some(tx) = guard.as_ref() {
            let _ = tx.send(MediaWorkerMsg::Clear);
        }
    }
    Ok(())
}
