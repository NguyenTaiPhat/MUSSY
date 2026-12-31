# Mussy Android — 6-Milestone Master Roadmap

**Spec:** [2026-12-31-mussy-android-design.md](../specs/2026-12-31-mussy-android-design.md)
**Workspace:** `d:\PROJECT\MUSSY\android`
**Strategy:** Every milestone ends with an installable `.apk`, green JVM unit tests, and an isolated feature gate — zero big-bang integration risk.

---

## Milestone Overview & Dependency Graph

```text
M1 (v0.1.0-alpha) Foundation + YTM Auth/Stream + Media3 Service + Core UI
 ├──► M2 (v0.2.0-alpha) Full Catalog + Artist 8-Sort/Filter + Library + Local MediaStore
 ├──► M3 (v0.3.0-beta)  Sound Studio PCM DSP + Crossfade 5s + SponsorBlock + BT Auto-Profile
 └──► M4 (v0.4.0-beta)  AGSL Liquid Aurora + 60fps Karaoke Lyrics + Offline Downloads & Cache
       ├──► M5 (v0.5.0-rc)   4 Glance Widgets + Android Auto + Car Mode + Hardware Controls
       └──► M6 (v1.0.0)      Recap Studio + Mussy Sync (Win↔Adr) + GitHub APK Updater + Release APK
```

---

## M1 — Foundation, Auth & Core Playback (`v0.1.0-alpha` APK)
**Detailed Plan:** [2026-12-31-android-m1-foundation-playback.md](./2026-12-31-android-m1-foundation-playback.md)
- **Modules:** `:core:model`, `:core:database`, `:core:ytmusic`, `:core:audio`, `:core:designsystem`, `:feature:home`, `:feature:search`, `:feature:player`, `:app`.
- **Deliverables:**
  - Local JDK 17 + `android` CLI + Android SDK 35 & Build-Tools 35 verified on Windows.
  - Multi-module Gradle project with `libs.versions.toml` and Hilt DI.
  - Google WebView login → encrypted cookie persistence → `SAPISIDHASH` InnerTube auth.
  - Home feed + paginated Search + Direct Audio Stream Resolver (`ANDROID_MUSIC`/`IOS`/`ANDROID`/`ANDROID_VR` + Range preflight).
  - Media3 `MussyPlaybackService` foreground service (notification, lockscreen, Bluetooth AVRCP, audio focus, becoming-noisy pause, abrupt-exit session persistence).
  - Mussy Dark/OLED/Light tokens + Home + Search + Mini Player Dock + Expanded Player Sheet + Queue Sheet.
- **APK Acceptance Gate:** `.\gradlew.bat testDebugUnitTest assembleDebug` exits 0; `app-debug.apk` installs cleanly, plays YouTube Music tracks with screen off, and resumes at saved position after process kill.

---

## M2 — Full Catalog, Library & Local Music (`v0.2.0-alpha` APK)
**Dedicated Plan (to author after M1 passes):** `2026-12-31-android-m2-catalog-library.md`
- **Modules:** `:feature:explore`, `:feature:library`, `:feature:artist`, plus extensions to `:core:ytmusic`, `:core:database`, `:core:audio`.
- **Deliverables:**
  - Explore & Genre Cards Grid + Curated Vietnamese/Global catalog.
  - Artist Detail Page: avatar, banner, subscriber count, bio, optional silent looping hero video banner (Media3 muted player), Albums/Singles/Related Artists, **8 sort modes** (popular, views desc/asc, release date desc/asc, duration desc/asc, A–Z), **Year / Duration / Liked filters**, multilingual EN/VI play-count parser, filtered Play/Shuffle.
  - Album Detail Page (full tracklist, release year, Save Album) & Playlist Detail Page (YTM synced + local playlists, 4-tile artwork mosaic, rename/add/remove/reorder).
  - Library Hub (Liked Songs with 2-way YTM sync, Playlists, Saved Albums, Followed Artists, History + auth-gated watchtime reporting, Imported Links).
  - Smart Radio (`next` endpoint auto-queue) & Import Link screen (YouTube/YTM URL parser).
  - Local Music Scanner via Android `MediaStore` (`READ_MEDIA_AUDIO` / `READ_EXTERNAL_STORAGE`) with folder allowlist + album art URI support.
- **APK Acceptance Gate:** Every catalog screen from Mussy Desktop v1.0.34 works end-to-end; Liked state syncs 2-way with YouTube Music; local MP3/FLAC/M4A files play offline.

---

## M3 — Sound Studio Custom PCM DSP, Crossfade 5s & Smart Audio (`v0.3.0-beta` APK)
**Dedicated Plan (to author after M2 passes):** `2026-12-31-android-m3-dsp-smart-audio.md`
- **Modules:** `:feature:soundstudio`, plus DSP & audio extensions in `:core:audio` and `:core:ytmusic`.
- **Deliverables:**
  - Pure-Kotlin `DspChain` + `MussyDspAudioProcessor` (Media3 `BaseAudioProcessor`) porting exact math from `src-tauri/src/native_dsp.rs`:
    - Lock-free `AtomicReference<DspSettings>` snapshot updates + zero-overhead bypass when flat/off.
    - Preamp (bypassed when EQ off), 10-Band RBJ Biquad EQ (31Hz lowshelf, 62–8kHz peaking, 16kHz highshelf), 7 presets, **AutoEQ online search & profile parser** (`jaakkopasanen/AutoEq`).
    - Spatial Width (Mid/Side), Stereo Balance, **8D Binaural** (Brown & Duda head-shadow + ITD), **Stereo Delay**, **Schroeder 4-preset Reverb** (`room`, `hall`, `plate`, `cathedral`), `C¹` Soft-Clipper Loudness Limiter, Soft Fade.
  - **Dual-Deck Equal-Power Crossfade** (0–12s, default 5s) with Repeat-One, end-of-queue, Seek, and Sleep-After-Track safety guards.
  - **SponsorBlock** auto-skip engine (8 categories + telemetry counter) & background **Sleep Timer** (minutes with 5s fade-out + end-of-track).
  - **Android Smart Audio Upgrades:** Skip Silence (`SilenceSkippingAudioProcessor`), Pitch & Speed controls, and **Bluetooth Auto-Profile** (`AudioDeviceCallback` auto-switching bound AutoEQ/EQ profile per connected headphone/speaker).
- **APK Acceptance Gate:** Deterministic JVM DSP tests pass (frequency response, zero NaN/Inf, clipping bounds, bit-exact bypass); switching Bluetooth headset automatically swaps AutoEQ profile; 5s crossfade transitions cleanly without glitches.

---

## M4 — Liquid Aurora, 60fps Karaoke Lyrics & Offline Downloads (`v0.4.0-beta` APK)
**Dedicated Plan (to author after M3 passes):** `2026-12-31-android-m4-aurora-lyrics-offline.md`
- **Modules:** `:core:lyrics`, plus visual & offline extensions in `:core:designsystem`, `:core:audio`, `:feature:player`, `:feature:settings`.
- **Deliverables:**
  - **Liquid Aurora Ambient Backdrop:** AGSL `RuntimeShader` (API 33+) + pre-baked 96×96 dual-layer GPU fallback (API 26–32), palette extraction from album cover, auto-pause on background/screen-off/`reduceMotion`.
  - Full Appearance Studio: Dark / OLED True Black / Light / Auto, Dynamic/Static/Solid backdrop, Intensity (`subtle`/`balanced`/`vivid`), Surface Style (`glass`/`frosted`/`outline`/`matte`) + Opacity/Blur sliders, Performance Profile (`balanced`/`battery_saver`/`custom`), full **Vietnamese & English** (`VI`/`EN`) live language switcher.
  - **Multi-Source Lyrics & 60fps Karaoke:** Custom lyrics → NetEase YRC → LRCLIB → Lyrics.ovh → YTM cascade; Vietnamese/CJK weighted tokenization; candidate picker; per-track ms offset; 60fps `withFrameNanos` word-sweep highlight inside Expanded Player with tap-line-to-seek.
  - **Offline Downloads & Smart Cache:** Media3 `DownloadManager` + `MussyDownloadService` for track/album/playlist downloads (audio + artwork + synced lyrics stored locally) + bounded LRU `SimpleCache` (512 MB / 1 GB / 2 GB / 5 GB / Unlimited) + Storage Manager UI.
- **APK Acceptance Gate:** 60fps Karaoke sweep runs with zero main-thread jank; Airplane Mode plays downloaded tracks & playlists with artwork and synced lyrics intact.

---

## M5 — 4 Full-Bleed Glance Widgets, Android Auto & Car Mode (`v0.5.0-rc` APK)
**Dedicated Plan (to author after M4 passes):** `2026-12-31-android-m5-widgets-auto-hardware.md`
- **Modules:** `:widget`, plus service/UI extensions in `:core:audio` and `:feature:player`.
- **Deliverables:**
  - **4 Jetpack Glance Home Screen Widgets** matching Mussy v1.0.33 presets:
    - `MussyPosterWidget` (full-bleed square/portrait cover)
    - `MussyCinemaWidget` (widescreen artwork + full transport)
    - `MussyLyricsWidget` (full-bleed artwork + live active/next lyric line)
    - `MussyPillWidget` (compact capsule bar)
  - **Android Auto:** Complete `MediaLibraryService` browse tree (Home, Liked, Playlists, Downloads, Local, Recent) + Android Auto manifest declarations + voice search handling (`onSearch`).
  - **Car Mode UI:** Full-screen high-contrast large-tap-target driving screen with quick queue/like/play-pause/skip and optional auto-launch on selected car Bluetooth device.
  - **Hardware Controls:** Opt-in Volume-Key Long-Press Track Skip while screen is locked + Bluetooth Auto-Play on reconnect.
- **APK Acceptance Gate:** All 4 widgets render cleanly on launcher, respond to Play/Pause/Next/Like, and stay synchronized; Android Auto Desktop Head Unit (DHU) browses and plays library items.

---

## M6 — Recap Studio, Mussy Sync, APK Auto-Updater & Production Release (`v1.0.0` APK)
**Dedicated Plan (to author after M5 passes):** `2026-12-31-android-m6-recap-sync-release.md`
- **Modules:** `:core:sync`, `:feature:recap`, `:feature:settings`, `:app`.
- **Deliverables:**
  - **Mussy Recap Studio:** `7d`/`30d`/`all` time ranges, Top Tracks, Top Artists, Obsession Day, Sound DNA (8D%, DSP%, Top EQ/AutoEQ, Top Codec, Hi-Fi%, SponsorBlock saved time, avg EQ curve), Listener Persona, **Canvas-rendered PNG card with sticker pack** shared via Android Share Sheet.
  - **Mussy Sync (Windows ↔ Android):** Full `mussy-sync-v1.json` export/import via Storage Access Framework + LAN Wi-Fi **QR Sync** (ephemeral authenticated HTTP endpoint + CameraX/ZXing scanner) + non-destructive deduplicating merge (plus optional matching import/export button in Mussy Desktop Settings).
  - **In-App GitHub APK Auto-Updater:** Checks `NguyenTaiPhat/MUSSY` GitHub Releases, displays bilingual release notes banner, downloads ABI-matched APK, validates SHA-256 checksum, invokes `PackageInstaller`.
  - **In-App Bilingual Changelog Modal** (auto What's New once after upgrade) & **VietQR Support Card** (`TPBank 10005025333 - NGUYEN TAI PHAT`).
  - **Release Hardening:** R8 full minification & resource shrinking, ProGuard keep rules for Room/Ktor/Media3/Glance/Kotlinx Serialization, ABI split + universal signed release APK, GitHub Actions `.github/workflows/android-release.yml`, full QA pass on physical device/emulator.
- **APK Acceptance Gate:** Signed `mussy-android-v1.0.0-universal.apk` (~15–25 MB) builds cleanly with `assembleRelease`, passes all JVM + instrumented tests, imports a real Mussy Desktop backup cleanly, and verifies self-update detection against release manifest.
