# Mussy Android — Design & Architecture Specification

**Date:** 2026-12-31
**Status:** Approved Design Spec (Ready for Milestone Planning)
**Project Root:** `d:\PROJECT\MUSSY\android`
**Parity Baseline:** Mussy Desktop `v1.0.34` (`src/` + `src-tauri/`)
**Application ID:** `com.nguyentaiphat.mussy`
**SDK Targets:** `minSdk = 26` (Android 8.0+), `compileSdk = 35`, `targetSdk = 35`
**Distribution:** Signed Release APK (`arm64-v8a` + `armeabi-v7a` + universal) via GitHub Releases (`NguyenTaiPhat/MUSSY`) with In-App Auto-Updater

---

## 1. Product Vision & Scope

Mussy Android is a **pure native Kotlin + Jetpack Compose** flagship music client delivering **100% feature parity** with Mussy Windows Desktop `v1.0.34`, while elevating the mobile listening experience beyond desktop via Android-native capabilities.

### 1.1. Complete Feature Parity Matrix (from Mussy Desktop v1.0.34)
1. **YouTube Music Integration (`ytmusic.rs` parity):**
   - Google WebView login with `CookieManager` capture (`SAPISID`, `__Secure-3PAPISID`, `SID`, `SIDCC`, `LOGIN_INFO`, `VISITOR_INFO1_LIVE`) and `SAPISIDHASH` request signing.
   - Account status (name, email, avatar, channel handle) and clean logout.
   - Personalized Home shelves + curated Vietnamese/Global fallback catalog.
   - Explore & Genre Cards Grid.
   - Paginated Search (`songs`, `albums`, `artists`, `playlists`) with continuation tokens + Search History.
   - Artist Page: avatar, banner, subscriber count, bio, optional silent animated hero video backdrop, full Songs/Albums/Singles/Related Artists, **8 sort modes** (popular, views desc/asc, release date desc/asc, duration desc/asc, A–Z), **Year / Duration / Liked filters**, multilingual EN/VI play-count parser, filtered Play & Shuffle queuing.
   - Dedicated Album Page with release year, full tracklist, and Save Album.
   - Playlist Detail Page (YouTube Music synced playlists + Local playlists, 4-tile artwork mosaic, rename/add/remove/reorder).
   - Library Hub: Liked Songs (2-way sync with YouTube Music), Playlists, Saved Albums, Followed Artists, Listening History, Imported Links, Local Music.
   - Auth-gated YouTube Music `playback` & `watchtime` reporting (`cpn` SplitMix64 generator, host allowlist).
   - Smart Radio / Auto-queue (`ytm_get_radio`) and Import Link (`import_link_remote`).
   - Local Music Scanner (device audio folders via `MediaStore` + embedded tag/artwork extraction for MP3, FLAC, WAV, OGG, M4A/AAC, OPUS, ALAC).
2. **Audio & Sound Studio Engine (`native_audio.rs`, `native_dsp.rs`, `audio_stream.rs` parity):**
   - Direct YouTube Music audio stream resolution (`ANDROID_MUSIC` → `IOS` → `ANDROID` → `ANDROID_VR` InnerTube cascade + 0/512KB/1MB HTTP Range preflight + automatic URL refresh on `expire` or mid-stream stall + optional Video playback mode).
   - 4 quality tiers: `high_opus` (itag 774/251), `high_aac` (itag 141/140), `medium` (251/140), `low` (250/249/139).
   - Complete real-time **Sound Studio DSP**: Preamp (`-12..+12 dB`), **10-Band EQ** (`31, 62, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz`; lowshelf/peaking/highshelf RBJ biquads), 7 built-in presets (`flat`, `bass_boost`, `vocal`, `acoustic`, `electronic`, `rock`, `late_night`), **AutoEQ headphone search & apply** (`jaakkopasanen/AutoEq`), Spatial Width, Stereo Balance, **8D Binaural** (Brown & Duda, direction + period), **4 Reverb presets** (`room`, `hall`, `plate`, `cathedral` Schroeder allpass/comb + mix), Stereo Delay (time, feedback, mix), `C¹` Soft-Clipper Loudness Limiter, Soft Fade.
   - **Equal-Power Crossfade** (0–12s, default 5s), Repeat (`OFF` / `ALL` / `ONE`), Shuffle, Sleep Timer (timed minutes + end-of-track), **SponsorBlock** auto-skip (8 configurable categories), abrupt-exit exact-second playback resume.
3. **Lyrics, Visual Identity & Utilities:**
   - Multi-source lyrics cascade: Custom user lyrics → NetEase YRC (word-timed) → LRCLIB (`/api/get` + `/api/search` + relaxed verified fallback) → Lyrics.ovh → YouTube Music lyrics, plus candidate picker and per-track millisecond offset tuning.
   - **60fps Word-by-Word Karaoke Lyrics** (exact YRC/ELRC timing + tonal-Vietnamese/CJK weighted LRC token sweep) inside Expanded Player and Lyrics view.
   - **Liquid Aurora Ambient Backdrop** (`dynamic` / `static` / `solid`, `subtle` / `balanced` / `vivid`), Surface Studio (`glass` / `frosted` / `outline` / `matte`, opacity & blur sliders), Dark / Light / Auto theme, Performance Profile (`balanced` / `battery_saver` / `custom`), full Vietnamese & English localization (`VI` / `EN`).
   - **Mussy Recap Studio:** `7d` / `30d` / `all` ranges, Top Tracks, Top Artists, Obsession Day, Sound DNA (8D%, DSP%, Top EQ/AutoEQ, Top Codec, Hi-Fi share, SponsorBlock seconds saved, average EQ curve), Listener Persona, **shareable PNG export with sticker pack** via Android Share Sheet.
   - **In-App Release Changelog** (bilingual VI/EN, category filter tabs, one-time automatic What's New dialog after upgrade) and **VietQR Support Card** (`TPBank 10005025333 - NGUYEN TAI PHAT`).

### 1.2. Flagship Android-Exclusive Upgrades (Approved Scope)
1. **Offline Downloads & Smart Audio Cache:** One-tap download for tracks, albums, and playlists via Media3 `DownloadService` + `WorkManager`, plus bounded LRU `SimpleCache` (512 MB / 1 GB / 2 GB / 5 GB / Unlimited) with seamless offline playback fallback.
2. **4 Full-Bleed Home Screen Widgets (Jetpack Glance):** Direct Android equivalents of Mussy v1.0.33's 4 full-bleed skins — **Poster** (square/vertical artwork), **Cinema** (widescreen artwork + transport), **Lyrics** (artwork + active synced lyric line), and **Pill** (compact bar) — with live artwork, play/pause/skip/like controls, and tap-to-open player.
3. **Bluetooth Auto-Profile & Smart Audio:** Detect connected audio output devices (`AudioDeviceCallback` / Bluetooth A2DP/LE Audio name & MAC hash) to automatically apply a bound **AutoEQ headphone profile** or custom EQ preset per headset, plus **Skip Silence** and **Pitch / Playback Speed** controls.
4. **Android Auto, Car Mode & Hardware Controls:** Media3 `MediaLibraryService` browse tree for Android Auto (Home, Liked, Playlists, Downloads, Recent), dedicated high-contrast large-target **Car Mode** UI, **Volume-Key Long-Press Track Skip** while screen is off (via MediaSession volume provider), and optional **Bluetooth Auto-Play on Connect**.
5. **Mussy Sync (Windows ↔ Android):** Schema-compatible `.mussy-sync.json` export/import + local Wi-Fi **QR Sync** (ephemeral local HTTP server + QR code) to transfer Local Playlists, Liked Tracks, Saved Albums, Followed Artists, Custom Lyrics & Offsets, Listening Stats/Recap Rollups, and Sound Studio/AutoEQ presets cleanly between Mussy Desktop and Mussy Android.
6. **In-App GitHub APK Auto-Updater:** Polls GitHub Releases API (`NguyenTaiPhat/MUSSY`) for Android release tags (`android-v*` or unified manifest `android-latest.json`), displays bilingual release notes, downloads the matching ABI APK with SHA-256 verification, and invokes Android `PackageInstaller` (`REQUEST_INSTALL_PACKAGES`).

### 1.3. Explicitly Out of Scope
- **Floating Over-Other-Apps Lyrics (`SYSTEM_ALERT_WINDOW`)** — excluded by design to keep permission footprint minimal and avoid intrusive overlay prompts. All karaoke lyrics render inside the app and the Lyrics Home Screen Widget.
- **Desktop-only integrations** — Windows System Tray, Discord Rich Presence IPC (`discord-rich-presence`), Windows autostart registry, and desktop global keyboard shortcuts.

---

## 2. Visual Design System & Motion

Mussy Android inherits the exact visual DNA of `src/lib/theme/tokens.ts` and `docs/superpowers/specs/2026-11-30-mussy-design.md`, extended for OLED mobile screens and 120Hz touch physics.

### 2.1. Color Tokens
| Token | Dark (Default) | OLED True Black (Android) | Light |
| :--- | :--- | :--- | :--- |
| `bgRail` / Nav Bar | `#0F0F10` | `#000000` | `#F4F4F5` |
| `bgCanvas` | `#141415` | `#000000` | `#FAFAFA` |
| `bgCard` | `#19191B` | `#0D0D0F` | `#FFFFFF` |
| `bgRaised` | `#232325` | `#161618` | `#F4F4F5` |
| `borderHairline` | `rgba(237,237,237,0.08)` | `rgba(237,237,237,0.10)` | `rgba(23,23,23,0.08)` |
| `textPrimary` | `#EDEDED` | `#F5F5F5` | `#171717` |
| `textSecondary` | `#A1A1A6` | `#A1A1A6` | `#525252` |
| `textMuted` | `#85858B` | `#7E7E85` | `#737373` |
| `accent` | `#FF6B3D` | `#FF6B3D` | `#FF6B3D` |
| `accentInk` | `#12110F` | `#12110F` | `#12110F` |
| `statusPositive` | `#4CC38A` | `#4CC38A` | `#16A34A` |
| `statusNegative` | `#E5484D` | `#E5484D` | `#DC2626` |

- Optional **Material You / Dynamic Album Seed** toggle blends extracted album palette tones into subtle surface highlights while keeping `#FF6B3D` or album accent legible (WCAG AA contrast enforced via HCT tone clamping).

### 2.2. Typography, Radii & Touch Ergonomics
- **Fonts:** `DM Sans` (bundled in `res/font/`, weights 400/500/600) for UI + `JetBrains Mono` (`fontFeatureSettings = "tnum"`) for the signature **Studio Timecode Strip** (track indices, durations, scrubber timestamps, EQ frequency labels, bitrate/codec badges).
- **Radii:** Controls `8.dp`, Cards `16.dp` (`8.dp` padding + `8.dp` inner artwork), Bottom Sheets `24.dp` top corners, Mini Player `16.dp` floating dock above Navigation Bar.
- **Gestures & 120Hz Motion:**
  - Single cubic easing `CubicBezierEasing(0.22f, 1f, 0.36f, 1f)` + spring physics (`Spring.DampingRatioNoBouncy`, `Spring.StiffnessMediumLow`) for drag-to-expand / drag-to-dismiss Player Sheet.
  - Horizontal swipe on Mini Player or Expanded Player cover switches tracks with subtle `HapticFeedbackType.TextHandleMove` / `Confirm` cues.
  - Android 14+ **Predictive Back** enabled (`android:enableOnBackInvokedCallback="true"`).
  - Edge-to-edge layout (`enableEdgeToEdge()`) with full `WindowInsets` safe-area compliance (status bar, cutout, gesture nav bar).

### 2.3. Liquid Aurora Ambient Backdrop
- **Android 13+ (API 33+):** Custom **AGSL `RuntimeShader`** rendering dual counter-drifting organic aurora fields seeded from 3 dominant colors extracted from current album artwork (Palette/K-means on a 64×64 downsampled bitmap). Runs directly on GPU at display refresh rate with negligible battery impact.
- **Android 8–12 (API 26–32):** Pre-baked 96×96 dual-layer blurred radial texture (identical technique to Mussy Desktop v1.0.34) drawn with GPU `graphicsLayer` rotation/translation — zero live per-frame blur.
- Automatically pauses animation when app enters background, screen turns off, `backgroundMode != DYNAMIC`, or `reduceMotion == true`.

---

## 3. Modular Gradle Architecture

```text
android/
├── build.gradle.kts
├── settings.gradle.kts
├── gradle.properties
├── gradle/
│   └── libs.versions.toml          # Single pinned version catalog
├── app/                            # Application shell, MainActivity, NavHost, Hilt graph, Updater
├── core/
│   ├── model/                      # Pure Kotlin domain models & Windows-compatible DTOs
│   ├── database/                   # Room DB (DAOs, Entities, Migrations) + Proto/Prefs DataStore
│   ├── ytmusic/                    # InnerTube client, WebView Auth, Stream Resolver, SponsorBlock, AutoEQ
│   ├── audio/                      # Media3 MediaLibraryService, Dual-Deck Crossfade, MussyDspAudioProcessor, Downloads, Local Scanner, BT Auto-Profile
│   ├── lyrics/                     # Multi-source lyrics fetcher + YRC/ELRC/LRC parser + 60fps Karaoke clock
│   ├── sync/                       # Mussy Sync JSON codec + QR/LAN transfer server & scanner
│   └── designsystem/               # Theme tokens, AGSL Aurora, Surfaces, Typography, Shared Components, VI/EN Strings
├── feature/
│   ├── home/                       # Home feed, quick picks, resume card
│   ├── explore/                    # Explore shelves & genre cards grid
│   ├── search/                     # Paginated search, filters, history, import link entry
│   ├── library/                    # Library Hub (Liked, Playlists, Albums, Artists, History, Downloads, Local)
│   ├── artist/                     # Artist detail (8 sort modes, filters, hero video) & Album/Playlist detail
│   ├── player/                     # Mini Player Dock, Expanded Player Sheet, Queue, Karaoke Lyrics, Sleep Timer, Car Mode
│   ├── soundstudio/                # 10-Band EQ, AutoEQ search, 8D, Reverb, Delay, Spatial, Limiter, BT Auto-Profile
│   ├── recap/                      # Listening Stats Charts, Sound DNA, Persona, PNG + Sticker Export
│   └── settings/                   # Appearance, Audio, Offline Storage, Sync, Changelog Modal, Updater, VietQR Support
└── widget/                         # Jetpack Glance 4 full-bleed widgets (Poster, Cinema, Lyrics, Pill)
```

### 3.1. Dependency Rules
- `:core:model` and `:core:lyrics` are **pure Kotlin/JVM modules** (zero Android framework dependency) so their unit tests execute in milliseconds via `./gradlew :core:lyrics:test`.
- `:core:audio` exposes pure Kotlin DSP processing classes (`DspChain`, `BiquadFilter`, `EightDProcessor`, `SchroederReverb`, `StereoDelay`, `SoftClipLimiter`) cleanly separated from Media3's `AudioProcessor` adapter so DSP math is unit-tested on JVM with deterministic sine/impulse waveforms.
- Feature modules depend ONLY on `:core:*` modules, never on other `:feature:*` modules (navigation routes live in `:app`).

---

## 4. Detailed Subsystem Designs

### 4.1. YouTube Music Engine (`:core:ytmusic`)
- **Authentication & Secret Storage:**
  - Dedicated Compose/WebView login screen pointing to `https://accounts.google.com/ServiceLogin?continue=https://music.youtube.com`.
  - On landing at `music.youtube.com`, read cookies via `android.webkit.CookieManager.getInstance().getCookie("https://music.youtube.com")`, validate presence of `SAPISID` or `__Secure-3PAPISID`, and persist encrypted using **Android Keystore + Jetpack Security/Tink AEAD** (`EncryptedDataStore`).
  - Request signing computes `Authorization: SAPISIDHASH <unix_sec>_<sha1(unix_sec + " " + sapisid + " https://music.youtube.com")>` — byte-for-byte identical to `src-tauri/src/ytmusic.rs`.
- **InnerTube Browse/Search/Actions:**
  - `WEB_REMIX` (`clientVersion: "1.20250301.03.00"`, `hl` synced to `vi`/`en`, `gl: "VN"` or user locale) for Home, Search (paginated `continuation`), Artist (`browseId` + `play_count` multilingual VI/EN parser), Album, Playlist, Liked Songs (`LM`), History (`FEmusic_history`), Radio (`next` endpoint), Like/Unlike (`like/like`, `like/removelike`), and `playback`/`watchtime` stats tracking.
- **Direct Stream Resolution & Preflight:**
  - Port the verified client cascade from `src-tauri/src/audio_stream.rs`:
    1. `ANDROID_MUSIC` (`8.05.51`, `useAuth = true`, when authenticated + high quality selected)
    2. `IOS` (`20.10.4`, `useAuth = false`)
    3. `ANDROID` (`20.10.38`, `useAuth = false`)
    4. `ANDROID_VR` (`1.61.48`, `useAuth = false`)
  - Format selection:
    - `high_opus`: `[774, 251, 141, 140, 250]`
    - `high_aac`: `[141, 140, 774, 251, 250]`
    - `medium`: `[251, 140, 250, 774, 141]`
    - `low`: `[250, 249, 139, 251, 140]`
  - **Preflight Gate:** Validate HTTP Range `bytes=0-1`, `bytes=524288-524289`, `bytes=1048576-1048577` against `*.googlevideo.com` allowlist; evict and re-resolve transparently if URL expires (`expire` query param minus 120s safety margin) or returns 403 mid-stream.
  - **Silent WebPO Fallback:** Optional headless `WebView` minting bridge isolated behind `PoTokenProvider` interface if InnerTube enforces PO tokens for a given video/region.

### 4.2. Audio Engine, Custom PCM DSP & Crossfade (`:core:audio`)
- **Service Architecture:**
  - `MussyPlaybackService : MediaLibraryService()` running as a `mediaPlayback` Foreground Service with persistent `MediaLibrarySession`.
  - Exposes Android Auto & System Media browse tree:
    - `ROOT` → `HOME`, `LIKED`, `PLAYLISTS`, `DOWNLOADS`, `LOCAL`, `RECENT`.
  - Handles Audio Focus (`setAudioAttributes(..., handleAudioFocus = true)`) and noisy-audio becoming-noisy receiver (auto-pause when wired/Bluetooth headphones disconnect).
- **Custom `MussyDspAudioProcessor : BaseAudioProcessor()`:**
  - Accepts stereo PCM (16-bit or 32-bit float); processes in 32-bit float stereo frames (`Double` filter state to match `native_dsp.rs` precision and avoid quantization noise at 31Hz).
  - Exact signal chain (matching `src-tauri/src/native_dsp.rs`):
    1. **Bypass check:** If EQ, Spatial, Balance, 8D, Delay, Reverb, and Limiter are all neutral/disabled → pass input buffer through untouched (0 allocations).
    2. **Preamp** (applied only when `eqEnabled == true`, matching v1.0.32 fix).
    3. **10-Band Biquad EQ:** Band 0 (`31 Hz`) = RBJ `lowshelf` (`S = 1.0`); Bands 1–8 (`62, 125, 250, 500, 1000, 2000, 4000, 8000 Hz`) = RBJ `peaking` (`Q = 1.414`); Band 9 (`16000 Hz`) = RBJ `highshelf` (`S = 1.0`).
    4. **Spatial Width (Mid/Side matrix) & Stereo Balance.**
    5. **8D Binaural (Brown & Duda head-shadow + ITD delay line + normalized azimuth LFO, configurable direction & period).**
    6. **Stereo Delay** (ring buffer up to 1000ms, feedback clamped `< 0.88`, wet/dry mix).
    7. **Schroeder Reverb** (4 parallel comb filters + 2 unity-magnitude series allpass filters; 4 presets: `room`, `hall`, `plate`, `cathedral`).
    8. **Loudness Limiter (`C¹` continuous soft-clipper)** + **Soft Fade** envelope on play/pause/seek transitions to prevent clicks/pops.
  - Lock-free parameter updates via immutable snapshot `AtomicReference<DspSettings>` swapped between audio frames (zero mutex contention on ExoPlayer's audio render thread).
  - Companion Media3 processors: `SilenceSkippingAudioProcessor` (Skip Silence toggle) and `ExoPlayer.setPlaybackParameters(PlaybackParameters(speed, pitch))`.
- **Dual-Deck Equal-Power Crossfade Engine:**
  - `crossfadeSec == 0`: Single `ExoPlayer` (Deck A) using native Media3 gapless playlist playback.
  - `crossfadeSec in 1..12` (default `5`): `CrossfadeCoordinator` monitors Deck A remaining time (`duration - position <= crossfadeSec * 1000`).
    - Guardrails (ported from Desktop v1.0.32): disabled when `repeatMode == ONE`, disabled on the final track of queue (unless `repeatMode == ALL` or Radio auto-queue has pre-fetched next track), immediately cancelled & cleaned up on user manual Skip/Seek/Pause/Sleep-After-Track.
    - Deck B prepares the next track 3s before ramp start; ramp updates volumes at 60Hz using equal-power law: `volOut = cos(t * PI / 2)`, `volIn = sin(t * PI / 2)`.
    - Upon completion, Deck B becomes active primary deck, Deck A resets, and `MediaLibrarySession` swaps seamlessly via `ForwardingPlayer`.
- **SponsorBlock & Sleep Timer:**
  - Fetches `https://sponsor.ajay.app/api/skipSegments` per videoId (LRU cached 256 entries); checks position at 200ms ticks and seeks past matching enabled segments while recording `SponsorSkipRecord` for Recap.
  - Sleep Timer runs inside `MussyPlaybackService` (survives UI death): supports countdown minutes (with gentle 5s fade-out at expiry) and `End of current track`.
- **Bluetooth Auto-Profile & Hardware Controls:**
  - `AudioDeviceObserver` listens via `AudioManager.registerAudioDeviceCallback`. When a Bluetooth A2DP/LE Audio/USB DAC device connects, looks up `deviceKey` (normalized product name + device type) in Room `audio_device_profiles`:
    - If a bound EQ/AutoEQ profile exists → automatically loads it and emits a brief subtle status toast (`"Áp dụng AutoEQ: Sony WH-1000XM5"`).
    - When disconnecting back to Phone Speaker → restores default/speaker profile.
    - Optional **Bluetooth Auto-Play** triggers resume on trusted Bluetooth headset reconnect.
  - **Volume-Key Long-Press Skip (Screen Off):** Configured via custom `VolumeProviderCompat` / MediaSession key interception when playback is active and screen is locked (opt-in toggle in Settings).
- **Offline Downloads & Smart Cache:**
  - **Smart Cache:** Media3 `SimpleCache` (`LeastRecentlyUsedCacheEvictor(maxBytes)`) backed by `StandaloneDatabaseProvider` inside `cacheDir/mussy_audio_cache`. User picks cap: `512 MB`, `1 GB`, `2 GB`, `5 GB`, or `Unlimited`, with live storage usage breakdown & 1-tap clear.
  - **Explicit Downloads:** Separate `filesDir/mussy_downloads` `SimpleCache` (`NoOpCacheEvictor`) managed by Media3 `DownloadManager` + `MussyDownloadService` (`dataSync` foreground service). `ResolvingDataSource` resolves fresh YouTube stream URLs at download time and stores complete audio + cover thumbnail + synced lyrics in Room so downloaded tracks play **100% offline with artwork and Karaoke lyrics**.
- **Local Music Scanner:**
  - Queries Android `MediaStore.Audio.Media` (`READ_MEDIA_AUDIO` on API 33+, `READ_EXTERNAL_STORAGE` on API 26–32) with folder allowlist filtering, reads album art URIs (`content://media/external/audio/albumart/...`), and indexes into Room `local_tracks`.

### 4.3. Lyrics & 60fps Karaoke Engine (`:core:lyrics`)
- Exact port of `src/lib/lyrics/lrc-parser.ts` and `src/lib/lyrics/multi-source-lyrics.ts`:
  - **Cascade order:** User custom lyrics (Room) → NetEase YRC (`[start,dur](wStart,wDur,0)`) → LRCLIB (`/api/get` → `/api/search` → relaxed strict-verified search) → Lyrics.ovh → YouTube Music timed/plain lyrics.
  - **Vietnamese/CJK-aware tokenization:** Keeps Vietnamese diacritic syllables intact, splits CJK characters individually, distributes weighted word spans across plain LRC lines when native word timestamps aren't provided.
  - **60fps Render Isolation:** Active lyric progress reads `Choreographer`/Compose `withFrameNanos` interpolated from Media3 `(anchorPositionMs, anchorElapsedRealtimeMs, playbackSpeed)` so only the active lyric line's `drawWithContent` shader/clip invalidates — zero recomposition of the track list or app chrome.

### 4.4. Database & Persistence Schema (`:core:database`)
Room Database (`mussy.db`, versioned with auto-migrations + schema export):
- `tracks` (canonical metadata, `sourceType`: `YOUTUBE` | `LOCAL` | `IMPORTED`, `downloadState`, `localUri`, `playCount`, `releaseYear`, `releaseDate`)
- `playlists` & `playlist_track_cross_ref` (ordered positions, supports both local and cached YTM playlists)
- `liked_tracks` (with `syncedToYtm`, `updatedAt`)
- `saved_albums` & `saved_album_tracks`
- `followed_artists`
- `search_history` & `recently_played`
- `custom_lyrics` (`trackId`, `rawContent`, `format`, `offsetMs`, `selectedCandidateSource`)
- `listening_events` (capped 2,500) & `daily_track_rollups` (capped 2,000, keyed by `dayIso + trackId`) & `sponsor_skip_records` — matching `src/stores/listening-stats-store.ts` 1:1
- `audio_device_profiles` (`deviceKey`, `displayName`, `dspSettingsJson`, `autoPlayOnConnect`)
- `playback_session` (persisted every 2s + on seek/pause/stop for instant abrupt-exit recovery)

### 4.5. 4 Full-Bleed Home Screen Widgets (`:widget`)
Built with **Jetpack Glance (`androidx.glance:glance-appwidget`)**, mirroring Mussy Desktop v1.0.33's 4 cohesive presets:
1. **Poster (`MussyPosterWidget`, 2×2 / 3×3):** Full-bleed rounded album cover with bottom dark scrim, title/artist, play/pause + next + like controls.
2. **Cinema (`MussyCinemaWidget`, 4×2):** Widescreen blurred-edge artwork backdrop, sharp square cover thumbnail, progress indicator, full prev/play/next/like controls.
3. **Lyrics (`MussyLyricsWidget`, 4×2 / 4×3):** Full-bleed tinted artwork background displaying the current & next lyric line (updated on line transitions via `MussyPlaybackService` while screen is interactive) + compact transport controls.
4. **Pill (`MussyPillWidget`, 4×1):** Sleek full-bleed capsule bar with mini artwork, track title/artist, and play/pause + next buttons.

Widget updates push directly from `MussyPlaybackService` via `GlanceAppWidgetManager` with cached downsampled bitmaps (avoiding `RemoteViews` binder size limits).

### 4.6. Mussy Sync — Windows ↔ Android (`:core:sync`)
- **Unified Portable Format (`mussy-sync-v1.json`):**
  ```json
  {
    "schemaVersion": 1,
    "exportedAt": "2026-12-31T00:00:00Z",
    "sourcePlatform": "android | windows",
    "library": {
      "likedTracks": [],
      "playlists": [],
      "savedAlbums": [],
      "followedArtists": [],
      "customLyricsByTrackId": {},
      "lyricsOffsetByTrackId": {}
    },
    "audioDsp": {
      "eqEnabled": true,
      "preampDb": 0.0,
      "presetId": "autoeq",
      "bands": [0,0,0,0,0,0,0,0,0,0],
      "autoeqProfileName": null
    },
    "listeningStats": {
      "events": [],
      "dailyRollups": [],
      "sponsorSkips": []
    }
  }
  ```
- **Two Transfer Modes:**
  1. **File Export / Import:** Android Storage Access Framework (`CreateDocument` / `OpenDocument`) — works offline anywhere, zero cloud account required.
  2. **Instant LAN QR Sync:** Sender spins up a short-lived local HTTP server (`127.0.0.1` / LAN IPv4 + 256-bit one-time session token in QR payload) over the same Wi-Fi; receiver scans QR via CameraX/ZXing and merges data non-destructively (deduplicating tracks/events by ID + timestamp).

### 4.7. In-App GitHub APK Auto-Updater, Changelog & Support
- **Manifest Check:** Queries `https://api.github.com/repos/NguyenTaiPhat/MUSSY/releases/latest` (or dedicated `android-latest.json` release asset) on app launch (respecting `autoUpdateEnabled` toggle).
- **Safe Install Pipeline:**
  1. Compares semver against `BuildConfig.VERSION_NAME`.
  2. Displays non-intrusive high-contrast Update Banner above Bottom Nav with parsed Vietnamese/English changelog highlights.
  3. Downloads matching ABI APK (`mussy-android-arm64-v8a.apk` or universal) to `cacheDir/updates/`, verifies SHA-256 checksum from release manifest before proceeding.
  4. Launches Android `PackageInstaller` via `FileProvider` (guiding user to grant `ACTION_MANAGE_UNKNOWN_APP_SOURCES` if not yet permitted).
- **Changelog & VietQR:** Bundled bilingual `APP_CHANGELOG` ledger with category filter chips + automatic one-time What's New sheet on version bump + offline-capable VietQR generator (`TPBank 10005025333`, `NGUYEN TAI PHAT`).

---

## 5. Error Handling, Resilience & Verification Strategy

### 5.1. Runtime Resilience Guardrails
- **Stream expiry / 403 mid-track:** Catch `PlaybackException` (`ERROR_CODE_IO_BAD_HTTP_STATUS`), evict cached stream URL, force-refresh via next InnerTube client profile, and resume at exact saved `positionMs` (max 2 retries before user toast).
- **Offline detection:** Observe `ConnectivityManager.NetworkCallback`; when offline, surface Downloaded + Local tracks immediately without error loops.
- **Process death / Abrupt kill:** `playback_session` persisted every 2s and on pause/seek; cold start restores exact queue, index, and `positionMs`.
- **Release APK Optimization:** R8 full mode (`isMinifyEnabled = true`, `isShrinkResources = true`), split APKs by ABI (`arm64-v8a`, `armeabi-v7a`) + universal APK, reproducible release signing via `local.properties` / CI secrets.

### 5.2. Automated & Device Verification Gates
1. **Pure JVM Unit Tests (`./gradlew testDebugUnitTest`):**
   - DSP biquad frequency response, Soft-Clipper bounds (`[-1.0, 1.0]`, zero NaN/Inf), 8D azimuth panning, Reverb stability, Bypass bit-exactness.
   - InnerTube JSON parsers (Home, Search pagination, Artist 8-sort/filter + VI/EN play-count parser, Album, Playlist, Stream format selector).
   - Lyrics parser (YRC, ELRC, LRC Vietnamese/CJK tokenization, offset math).
   - Sync JSON merge/dedup & Recap stats aggregation.
2. **Instrumented & Compose UI Tests:** Room DAO CRUD/migrations, Navigation graph smoke tests, Sound Studio & Expanded Player interaction tests.
3. **Real APK Device Verification (per Milestone):** Build `./gradlew assembleDebug` (and `assembleRelease` in M6), install on connected device or AVD via `android install` / `adb install -r`, verify screen captures (`android screen capture`), layout tree (`android layout`), logcat zero-crash checks, and background screen-off playback verification.
