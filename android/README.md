# Mussy Android (`com.nguyentaiphat.mussy`)

Native Android flagship edition of **Mussy** — built with **Kotlin + Jetpack Compose + Media3 (ExoPlayer) + Custom PCM DSP**, targeting 100% parity with Mussy Desktop `v1.0.34` plus Android-native upgrades (Offline Downloads & Smart Cache, 4 Full-Bleed Glance Widgets, Bluetooth Auto-Profile + Skip Silence + Pitch/Speed, Android Auto & Car Mode, Mussy Sync Windows ↔ Android, and In-App GitHub APK Auto-Updater).

## Architecture & Planning Docs

- **Design Spec:** [2026-12-31-mussy-android-design.md](../docs/superpowers/specs/2026-12-31-mussy-android-design.md)
- **6-Milestone Roadmap:** [2026-12-31-android-roadmap.md](../docs/superpowers/plans/2026-12-31-android-roadmap.md)
- **Milestone 1 Plan (Foundation & Core Playback APK):** [2026-12-31-android-m1-foundation-playback.md](../docs/superpowers/plans/2026-12-31-android-m1-foundation-playback.md)

## Milestones & APK Deliverables

| Milestone | Target Version | Deliverable |
| :--- | :--- | :--- |
| **M1** | `v0.1.0-alpha` | Toolchain + Multi-module Gradle + YouTube Music Auth/Stream + Media3 Service + Home/Search/Player APK |
| **M2** | `v0.2.0-alpha` | Full Catalog (Explore, Artist 8-sort/filter + Hero Video, Album, Playlist, Library, Local `MediaStore`, Radio, Import) |
| **M3** | `v0.3.0-beta` | Sound Studio Custom PCM DSP (10-Band EQ, AutoEQ, 8D, 4 Reverb, Delay, Spatial, Limiter) + Crossfade 5s + SponsorBlock + Bluetooth Auto-Profile |
| **M4** | `v0.4.0-beta` | AGSL Liquid Aurora + Appearance Studio (OLED Black, VI/EN) + 60fps Word Karaoke Lyrics + Offline Downloads & Smart Cache |
| **M5** | `v0.5.0-rc` | 4 Full-Bleed Glance Home Widgets + Android Auto + Car Mode + Hardware Volume-Key Skip & Bluetooth Auto-Play |
| **M6** | `v1.0.0` | Recap Studio + PNG Export + Mussy Sync (Windows ↔ Android) + GitHub APK Auto-Updater + Changelog + VietQR + R8 Signed Release APK |

## Local Build & APK Commands (once M1 is scaffolded)

```powershell
# Run JVM unit tests (model, lyrics, DSP, ytmusic parsers)
.\gradlew.bat testDebugUnitTest

# Build Debug APK
.\gradlew.bat assembleDebug
# Output: app\build\outputs\apk\debug\app-debug.apk

# Build Release APK (R8 minified + resource shrunk)
.\gradlew.bat assembleRelease
# Output: app\build\outputs\apk\release\app-release.apk

# Install to connected Android phone / emulator via ADB or Android CLI
adb install -r app\build\outputs\apk\debug\app-debug.apk
```
