mod audio_stream;
mod lan_sync;
mod local_music;
mod media_integrations;
mod native_audio;
mod native_dsp;
mod ytmusic;

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

struct DesktopState {
    close_to_tray: AtomicBool,
    widget_always_on_top: AtomicBool,
    main_suspended: Arc<AtomicBool>,
    suspend_gen: Arc<AtomicU64>,
    webview_media_active: AtomicBool,
    last_media_action: Mutex<Option<(String, Instant)>>,
}

/// Deduplicates simultaneous Windows SMTC and global hardware media-key callbacks
/// firing for the same physical press within 180ms.
pub(crate) fn should_accept_media_action(app: &AppHandle, action: &str) -> bool {
    if action == "seek" {
        return true;
    }
    let normalized = match action {
        "play" | "pause" | "toggle_play" | "stop" => "transport",
        "prev" | "previous" => "prev",
        other => other,
    };
    let state = app.state::<DesktopState>();
    let Ok(mut guard) = state.last_media_action.lock() else {
        return true;
    };
    let now = Instant::now();
    if let Some((ref prev_key, prev_ts)) = *guard {
        if prev_key == normalized && now.duration_since(prev_ts) < Duration::from_millis(180) {
            return false;
        }
    }
    *guard = Some((normalized.to_string(), now));
    true
}

pub(crate) fn wake_webview_for_remote_if_suspended(app: &AppHandle) {
    let state = app.state::<DesktopState>();
    if state.main_suspended.load(Ordering::SeqCst) {
        resume_main_webview(app, false);
    }
}

const DEFAULT_WIDGET_WIDTH: f64 = 268.0;
const DEFAULT_WIDGET_HEIGHT: f64 = 300.0;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WindowStatesPayload {
    widget_open: bool,
    mini_lyrics_open: bool,
}

#[derive(Debug, Clone, Serialize)]
struct RemoteCmd {
    action: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HotkeyBindings {
    play_pause: String,
    next_track: String,
    prev_track: String,
    toggle_widget: String,
    toggle_mini_lyrics: String,
}

fn emit_window_states(app: &AppHandle) {
    let widget_open = app
        .get_webview_window("widget")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let mini_lyrics_open = app
        .get_webview_window("mini-lyrics")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let _ = app.emit(
        "mussy:window-states",
        WindowStatesPayload {
            widget_open,
            mini_lyrics_open,
        },
    );
}

fn toggle_floating_window(
    app: &AppHandle,
    label: &str,
    route: &str,
    width: f64,
    height: f64,
) -> Result<bool, String> {
    let is_widget = label == "widget";
    let always_on_top = if is_widget {
        app.state::<DesktopState>()
            .widget_always_on_top
            .load(Ordering::Relaxed)
    } else {
        true
    };

    if let Some(win) = app.get_webview_window(label) {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            // Destroy secondary overlay window instead of hiding so WebView2 releases its renderer RAM
            let _ = win.destroy();
            emit_window_states(app);
            return Ok(false);
        } else {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_always_on_top(always_on_top);
            let _ = win.set_focus();
            emit_window_states(app);
            return Ok(true);
        }
    }

    let url = WebviewUrl::App(format!("index.html#{route}").into());
    let mut builder = WebviewWindowBuilder::new(app, label, url)
        .title(if is_widget {
            "Mussy Widget"
        } else {
            "Mussy Mini Lyrics"
        })
        .inner_size(width, height)
        .center()
        .decorations(false)
        .transparent(true)
        .always_on_top(always_on_top)
        .skip_taskbar(true)
        .resizable(is_widget)
        .visible(true)
        .focused(true)
        .shadow(false);

    if is_widget {
        builder = builder
            .maximizable(false)
            .min_inner_size(240.0, 76.0)
            .max_inner_size(680.0, 680.0);
    }

    builder.build().map_err(|e| e.to_string())?;
    // If main is suspended in Tray, wake it silently so FloatingWindowSync streams live lyrics to the overlay
    if app.state::<DesktopState>().main_suspended.load(Ordering::Relaxed) {
        resume_main_webview(app, false);
    }
    emit_window_states(app);
    Ok(true)
}

#[tauri::command]
async fn toggle_widget_window(app: AppHandle) -> Result<bool, String> {
    toggle_floating_window(
        &app,
        "widget",
        "/widget",
        DEFAULT_WIDGET_WIDTH,
        DEFAULT_WIDGET_HEIGHT,
    )
}

pub(crate) fn suspend_main_webview(app: &AppHandle, require_already_hidden: bool) {
    let state = app.state::<DesktopState>();
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    if require_already_hidden {
        if win.is_visible().unwrap_or(true) {
            return;
        }
    } else {
        let _ = win.hide();
    }

    let has_floating_overlay = app.get_webview_window("widget").is_some()
        || app.get_webview_window("mini-lyrics").is_some();
    let can_suspend =
        !state.webview_media_active.load(Ordering::Relaxed) && !has_floating_overlay;

    let my_gen = state.suspend_gen.load(Ordering::SeqCst);

    #[cfg(target_os = "windows")]
    {
        let suspended_flag = Arc::clone(&state.main_suspended);
        let gen_ref = Arc::clone(&state.suspend_gen);
        let win_check = win.clone();
        let _ = win.with_webview(move |wv| {
            use webview2_com::Microsoft::Web::WebView2::Win32::{
                ICoreWebView2_19, ICoreWebView2_3,
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            };
            use webview2_com::TrySuspendCompletedHandler;
            use windows_core::Interface;

            // Abort suspension if main window was reopened/resumed while queued on UI thread
            if gen_ref.load(Ordering::SeqCst) != my_gen || win_check.is_visible().unwrap_or(true) {
                return;
            }

            unsafe {
                if let Ok(core) = wv.controller().CoreWebView2() {
                    if let Ok(wv19) = core.cast::<ICoreWebView2_19>() {
                        let _ = wv19.SetMemoryUsageTargetLevel(
                            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
                        );
                    }
                    if can_suspend {
                        if let Ok(wv3) = core.cast::<ICoreWebView2_3>() {
                            let flag_done = Arc::clone(&suspended_flag);
                            let gen_done = Arc::clone(&gen_ref);
                            let wv3_resume = wv3.clone();
                            let handler = TrySuspendCompletedHandler::create(Box::new(
                                move |res, is_ok| {
                                    if res.is_ok() && is_ok {
                                        if gen_done.load(Ordering::SeqCst) == my_gen {
                                            flag_done.store(true, Ordering::SeqCst);
                                        } else {
                                            // Window resumed while TrySuspend was completing -> undo suspend
                                            let _ = wv3_resume.Resume();
                                            flag_done.store(false, Ordering::SeqCst);
                                        }
                                    }
                                    Ok(())
                                },
                            ));
                            let _ = wv3.TrySuspend(&handler);
                        }
                    }
                }
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (can_suspend, my_gen);
    }
}

pub(crate) fn resume_main_webview(app: &AppHandle, show_window: bool) {
    let state = app.state::<DesktopState>();
    state.suspend_gen.fetch_add(1, Ordering::SeqCst);
    let was_suspended = state.main_suspended.swap(false, Ordering::SeqCst);
    let Some(win) = app.get_webview_window("main") else {
        return;
    };

    #[cfg(target_os = "windows")]
    {
        let _ = win.with_webview(move |wv| {
            use webview2_com::Microsoft::Web::WebView2::Win32::{
                ICoreWebView2_19, ICoreWebView2_3,
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
            };
            use windows_core::Interface;

            unsafe {
                if let Ok(core) = wv.controller().CoreWebView2() {
                    if let Ok(wv3) = core.cast::<ICoreWebView2_3>() {
                        let _ = wv3.Resume();
                    }
                    if let Ok(wv19) = core.cast::<ICoreWebView2_19>() {
                        let _ = wv19.SetMemoryUsageTargetLevel(
                            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
                        );
                    }
                }
            }
        });
    }

    if show_window {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }

    if was_suspended || show_window {
        let native = app.state::<native_audio::NativeAudioState>();
        if native.is_native_active() {
            native.emit_state_if_awake(app, true, false);
            if was_suspended {
                let app_clone = app.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(std::time::Duration::from_millis(140)).await;
                    let native_delayed = app_clone.state::<native_audio::NativeAudioState>();
                    if native_delayed.is_native_active() {
                        native_delayed.emit_state_if_awake(&app_clone, true, false);
                    }
                });
            }
        }
    }
}

#[tauri::command]
fn set_webview_media_active(state: tauri::State<'_, DesktopState>, active: bool) {
    state.webview_media_active.store(active, Ordering::Relaxed);
}

#[tauri::command]
async fn focus_main_window(app: AppHandle) -> Result<(), String> {
    resume_main_webview(&app, true);
    Ok(())
}

#[tauri::command]
async fn resize_widget_window(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("widget") {
        let _ = win.unmaximize();
        let _ = win.set_size(tauri::Size::Logical(tauri::LogicalSize { width, height }));
    }
    Ok(())
}

#[tauri::command]
async fn toggle_mini_lyrics_window(app: AppHandle) -> Result<bool, String> {
    toggle_floating_window(&app, "mini-lyrics", "/mini-lyrics", 620.0, 96.0)
}

#[tauri::command]
fn get_desktop_window_states(app: AppHandle) -> WindowStatesPayload {
    WindowStatesPayload {
        widget_open: app
            .get_webview_window("widget")
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false),
        mini_lyrics_open: app
            .get_webview_window("mini-lyrics")
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false),
    }
}

#[tauri::command]
fn set_window_always_on_top(app: AppHandle, label: String, value: bool) -> Result<(), String> {
    if label == "widget" {
        app.state::<DesktopState>()
            .widget_always_on_top
            .store(value, Ordering::Relaxed);
        let _ = app.emit("mussy:widget-pin-changed", value);
    }
    if let Some(win) = app.get_webview_window(&label) {
        win.set_always_on_top(value).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_window_ignore_cursor(app: AppHandle, label: String, ignore: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(&label) {
        win.set_ignore_cursor_events(ignore)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_close_to_tray(state: tauri::State<'_, DesktopState>, enabled: bool) {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn update_tray_tooltip(app: AppHandle, title: String) {
    if let Some(tray) = app.tray_by_id("mussy-tray") {
        let _ = tray.set_tooltip(Some(title));
    }
}

fn register_shortcut_action(app: &AppHandle, combo: &str, action: &'static str) {
    if combo.trim().is_empty() {
        return;
    }
    if let Ok(shortcut) = combo.parse::<Shortcut>() {
        let _ = app
            .global_shortcut()
            .on_shortcut(shortcut, move |app_handle, _sc, event| {
                if event.state == ShortcutState::Pressed {
                    match action {
                        "toggle_widget" => {
                            let h = app_handle.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = toggle_floating_window(
                                    &h,
                                    "widget",
                                    "/widget",
                                    DEFAULT_WIDGET_WIDTH,
                                    DEFAULT_WIDGET_HEIGHT,
                                );
                            });
                        }
                        "toggle_mini_lyrics" => {
                            let h = app_handle.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = toggle_floating_window(&h, "mini-lyrics", "/mini-lyrics", 620.0, 96.0);
                            });
                        }
                        _ => {
                            if !should_accept_media_action(&app_handle, action) {
                                return;
                            }
                            let native = app_handle.state::<native_audio::NativeAudioState>();
                            if !native.handle_remote_action(&app_handle, action, None) {
                                wake_webview_for_remote_if_suspended(&app_handle);
                                let _ = app_handle.emit(
                                    "mussy:remote-command",
                                    RemoteCmd {
                                        action: action.to_string(),
                                    },
                                );
                            }
                        }
                    }
                }
            });
    }
}

#[tauri::command]
fn register_desktop_hotkeys(app: AppHandle, bindings: HotkeyBindings) -> Result<(), String> {
    let _ = app.global_shortcut().unregister_all();

    // Hardware media keys
    register_shortcut_action(&app, "MediaPlayPause", "toggle_play");
    register_shortcut_action(&app, "MediaTrackNext", "next");
    register_shortcut_action(&app, "MediaTrackPrevious", "prev");

    // User-configurable shortcuts
    register_shortcut_action(&app, &bindings.play_pause, "toggle_play");
    register_shortcut_action(&app, &bindings.next_track, "next");
    register_shortcut_action(&app, &bindings.prev_track, "prev");
    register_shortcut_action(&app, &bindings.toggle_widget, "toggle_widget");
    register_shortcut_action(&app, &bindings.toggle_mini_lyrics, "toggle_mini_lyrics");

    Ok(())
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Mở Mussy", true, None::<&str>)?;
    let play_item = MenuItem::with_id(app, "play_pause", "Phát / Tạm dừng", true, None::<&str>)?;
    let next_item = MenuItem::with_id(app, "next", "Bài tiếp theo", true, None::<&str>)?;
    let prev_item = MenuItem::with_id(app, "prev", "Bài trước đó", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let widget_item =
        MenuItem::with_id(app, "widget", "Bật / Tắt Desktop Widget", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Thoát Mussy", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item,
            &play_item,
            &next_item,
            &prev_item,
            &sep1,
            &widget_item,
            &sep2,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::with_id("mussy-tray")
        .menu(&menu)
        .tooltip("Mussy — Windows Music Player")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                resume_main_webview(app, true);
            }
            "play_pause" => {
                let native = app.state::<native_audio::NativeAudioState>();
                if !native.handle_remote_action(app, "toggle_play", None) {
                    wake_webview_for_remote_if_suspended(app);
                    let _ = app.emit(
                        "mussy:remote-command",
                        RemoteCmd {
                            action: "toggle_play".to_string(),
                        },
                    );
                }
            }
            "next" => {
                let native = app.state::<native_audio::NativeAudioState>();
                if !native.handle_remote_action(app, "next", None) {
                    wake_webview_for_remote_if_suspended(app);
                    let _ = app.emit(
                        "mussy:remote-command",
                        RemoteCmd {
                            action: "next".to_string(),
                        },
                    );
                }
            }
            "prev" => {
                let native = app.state::<native_audio::NativeAudioState>();
                if !native.handle_remote_action(app, "prev", None) {
                    wake_webview_for_remote_if_suspended(app);
                    let _ = app.emit(
                        "mussy:remote-command",
                        RemoteCmd {
                            action: "prev".to_string(),
                        },
                    );
                }
            }
            "widget" => {
                let h = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = toggle_floating_window(
                        &h,
                        "widget",
                        "/widget",
                        DEFAULT_WIDGET_WIDTH,
                        DEFAULT_WIDGET_HEIGHT,
                    );
                });
            }
            "mini_lyrics" => {
                let h = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = toggle_floating_window(&h, "mini-lyrics", "/mini-lyrics", 620.0, 96.0);
                });
            }
            "quit" => {
                resume_main_webview(app, false);
                let _ = app.emit("mussy:save-playback-session", ());
                let handle = app.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(220));
                    handle.exit(0);
                });
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                resume_main_webview(app, true);
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    tray_builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Allow Edge WebView2 to naturally throttle occluded/hidden windows and reclaim RAM
    // while Rust Native Audio handles background playback seamlessly.
    #[cfg(target_os = "windows")]
    {
        if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
            std::env::set_var(
                "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                "--autoplay-policy=no-user-gesture-required --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
            );
        }
    }

    let main_suspended = Arc::new(AtomicBool::new(false));
    let suspend_gen = Arc::new(AtomicU64::new(0));

    tauri::Builder::default()
        .manage(DesktopState {
            close_to_tray: AtomicBool::new(true),
            widget_always_on_top: AtomicBool::new(true),
            main_suspended: Arc::clone(&main_suspended),
            suspend_gen: Arc::clone(&suspend_gen),
            webview_media_active: AtomicBool::new(false),
            last_media_action: Mutex::new(None),
        })
        .manage(native_audio::NativeAudioState::new(Arc::clone(&main_suspended)))
        .manage(media_integrations::MediaIntegrationState::new())
        .manage(local_music::LocalMusicState::new())
        .manage(audio_stream::AudioStreamState::new())
        .manage(lan_sync::LanSyncState::new())
        .register_uri_scheme_protocol("mussy-local", |ctx, request| {
            let state = ctx.app_handle().state::<local_music::LocalMusicState>();
            local_music::handle_local_audio_protocol(&state, &request)
        })
        .register_asynchronous_uri_scheme_protocol("mussy-stream", |ctx, request, responder| {
            let state = ctx
                .app_handle()
                .state::<audio_stream::AudioStreamState>()
                .inner()
                .clone();
            audio_stream::handle_audio_stream_protocol(state, request, responder);
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            resume_main_webview(app, true);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            setup_tray(app.handle())?;
            app.state::<media_integrations::MediaIntegrationState>()
                .start(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let app_handle = window.app_handle().clone();
                    let _ = app_handle.emit("mussy:save-playback-session", ());
                    let state = app_handle.state::<DesktopState>();
                    if state.close_to_tray.load(Ordering::Relaxed) {
                        api.prevent_close();
                        let _ = window.hide();
                        // Give WebView2 120ms to flush localStorage snapshot, then apply Low Memory + TrySuspend
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_millis(120));
                            suspend_main_webview(&app_handle, true);
                        });
                    } else {
                        api.prevent_close();
                        let _ = window.hide();
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_millis(120));
                            app_handle.exit(0);
                        });
                    }
                }
            } else if window.label() == "widget" || window.label() == "mini-lyrics" {
                if matches!(event, WindowEvent::Destroyed) {
                    let app_handle = window.app_handle().clone();
                    emit_window_states(&app_handle);
                    // If main is hidden in Tray and no overlays remain, allow WebView2 to suspend now
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(80));
                        suspend_main_webview(&app_handle, true);
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            toggle_widget_window,
            toggle_mini_lyrics_window,
            focus_main_window,
            resize_widget_window,
            get_desktop_window_states,
            set_window_always_on_top,
            set_window_ignore_cursor,
            set_close_to_tray,
            set_webview_media_active,
            update_tray_tooltip,
            register_desktop_hotkeys,
            native_audio::native_audio_play_track,
            native_audio::native_audio_pause,
            native_audio::native_audio_resume,
            native_audio::native_audio_stop,
            native_audio::native_audio_seek,
            native_audio::native_audio_set_volume,
            native_audio::native_audio_set_dsp,
            native_audio::native_audio_sync_queue,
            native_audio::native_audio_get_state,
            ytmusic::ytm_open_login,
            ytmusic::ytm_get_status,
            ytmusic::ytm_logout,
            ytmusic::ytm_search,
            ytmusic::ytm_search_paged,
            ytmusic::ytm_get_home,
            ytmusic::ytm_get_liked_songs,
            ytmusic::ytm_get_playlists,
            ytmusic::ytm_get_playlist_tracks,
            ytmusic::ytm_get_album_tracks,
            ytmusic::ytm_get_history,
            ytmusic::ytm_set_like,
            ytmusic::ytm_report_playback_start,
            ytmusic::ytm_report_watchtime,
            ytmusic::ytm_get_artist,
            ytmusic::ytm_get_hero_video_stream,
            ytmusic::ytm_search_artists,
            ytmusic::fetch_lyrics_remote,
            ytmusic::search_lyrics_candidates,
            ytmusic::import_link_remote,
            ytmusic::ytm_get_radio,
            media_integrations::update_native_media_state,
            media_integrations::clear_native_media_state,
            local_music::pick_local_music_folder,
            local_music::register_local_music_folders,
            local_music::scan_local_music_folder,
            audio_stream::ytm_resolve_audio_stream,
            audio_stream::ytm_proxy_http,
            audio_stream::ytm_register_resolved_stream,
            audio_stream::fetch_sponsorblock_segments,
            audio_stream::search_autoeq_profiles,
            audio_stream::fetch_autoeq_profile,
            lan_sync::lan_sync_start,
            lan_sync::lan_sync_stop,
            lan_sync::lan_sync_status,
            lan_sync::lan_sync_get_connect_state,
            lan_sync::lan_sync_update_snapshot,
            lan_sync::lan_sync_update_playback_snapshot,
            lan_sync::lan_sync_discover_peers,
            lan_sync::lan_sync_pair_by_pin,
            lan_sync::lan_sync_unpair,
            lan_sync::lan_sync_push_playback,
            lan_sync::lan_sync_send_control,
            lan_sync::lan_sync_pull_from_peer,
            lan_sync::lan_sync_push_to_peer,
            lan_sync::export_sync_bundle_file,
            lan_sync::import_sync_bundle_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Mussy desktop application");
}
