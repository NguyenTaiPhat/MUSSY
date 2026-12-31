# Mussy Android — Milestone 1 (Foundation, Auth & Core Playback) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify the first installable Mussy Android APK (`v0.1.0-alpha`) with Google YouTube Music cookie login, Home feed, paginated Search, direct YouTube audio streaming, Media3 background playback service, and Mussy-styled Mini/Expanded Player + Queue UI.

**Architecture:** Multi-module Clean Architecture Gradle project inside `d:\PROJECT\MUSSY\android` using Kotlin 2.1, Jetpack Compose + Material 3, Hilt DI, Room + DataStore, OkHttp + `kotlinx.serialization`, and AndroidX Media3 (`MediaLibraryService` + `ExoPlayer`). Pure domain & parser logic lives in Android-free unit-tested classes; audio playback runs inside a persistent `mediaPlayback` foreground service decoupled from UI lifecycle.

**Tech Stack:** Kotlin 2.1.20, AGP 8.9.1, Gradle 8.11.1, Compose BOM `2025.04.01`, Media3 `1.6.1`, Room `2.7.1`, Hilt `2.56.1`, OkHttp `4.12.0`, Coil 3 `3.1.0`, `kotlinx-serialization-json` `1.8.1`, JUnit 4 + MockWebServer + Coroutines Test.

## Global Constraints

- Project root is `d:\PROJECT\MUSSY\android`; do not modify Mussy Windows desktop files (`src/`, `src-tauri/`) during M1.
- `applicationId = "com.nguyentaiphat.mussy"`, `minSdk = 26`, `compileSdk = 35`, `targetSdk = 35`, `versionCode = 1`, `versionName = "0.1.0-alpha"`.
- No `SYSTEM_ALERT_WINDOW` permission anywhere in manifest or code.
- Brand palette tokens MUST match Mussy Desktop (`accent = #FF6B3D`, `accentInk = #12110F`, Dark canvas `#141415`, OLED True Black `#000000`, Light canvas `#FAFAFA`).
- YouTube Music cookies MUST be stored encrypted via Android Keystore/Tink AEAD, never plaintext SharedPreferences.
- Every network URL from YouTube Music stream resolution MUST be allowlist-checked (`*.googlevideo.com`, `https` only) before passing to Media3.
- Every task must leave `./gradlew.bat testDebugUnitTest` passing before commit.

---

## File Structure (M1 Scope)

```text
android/
├── gradle.properties
├── settings.gradle.kts
├── build.gradle.kts
├── gradle/
│   ├── libs.versions.toml
│   └── wrapper/gradle-wrapper.properties
├── app/
│   ├── build.gradle.kts
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── res/xml/network_security_config.xml
│       └── java/com/nguyentaiphat/mussy/
│           ├── MussyApplication.kt
│           ├── MainActivity.kt
│           └── navigation/MussyNavHost.kt
├── core/
│   ├── model/
│   │   ├── build.gradle.kts
│   │   ├── src/main/kotlin/com/nguyentaiphat/mussy/core/model/
│   │   │   ├── Track.kt
│   │   │   ├── YtmModels.kt
│   │   │   ├── PlaybackModels.kt
│   │   │   └── DspSettings.kt
│   │   └── src/test/kotlin/com/nguyentaiphat/mussy/core/model/ModelSerializationTest.kt
│   ├── database/
│   │   ├── build.gradle.kts
│   │   └── src/main/java/com/nguyentaiphat/mussy/core/database/
│   │       ├── MussyDatabase.kt
│   │       ├── entity/PlaybackSessionEntity.kt
│   │       ├── entity/SearchHistoryEntity.kt
│   │       ├── dao/PlaybackSessionDao.kt
│   │       ├── dao/SearchHistoryDao.kt
│   │       ├── prefs/EncryptedCookieStore.kt
│   │       ├── prefs/UserPreferencesStore.kt
│   │       └── di/DatabaseModule.kt
│   ├── ytmusic/
│   │   ├── build.gradle.kts
│   │   ├── src/main/java/com/nguyentaiphat/mussy/core/ytmusic/
│   │   │   ├── SapisidHashSigner.kt
│   │   │   ├── InnerTubeClient.kt
│   │   │   ├── YtmParsers.kt
│   │   │   ├── AudioStreamResolver.kt
│   │   │   ├── YtmRepository.kt
│   │   │   └── di/YtMusicModule.kt
│   │   └── src/test/java/com/nguyentaiphat/mussy/core/ytmusic/
│   │       ├── SapisidHashSignerTest.kt
│   │       ├── YtmParsersTest.kt
│   │       └── AudioStreamResolverTest.kt
│   ├── audio/
│   │   ├── build.gradle.kts
│   │   └── src/main/java/com/nguyentaiphat/mussy/core/audio/
│   │       ├── StreamResolvingDataSource.kt
│   │       ├── MussyPlaybackService.kt
│   │       ├── PlaybackController.kt
│   │       └── di/AudioModule.kt
│   └── designsystem/
│       ├── build.gradle.kts
│       └── src/main/java/com/nguyentaiphat/mussy/core/designsystem/
│           ├── theme/MussyTokens.kt
│           ├── theme/MussyTheme.kt
│           └── component/TrackRowItem.kt
└── feature/
    ├── home/
    │   ├── build.gradle.kts
    │   └── src/main/java/com/nguyentaiphat/mussy/feature/home/
    │       ├── HomeViewModel.kt
    │       ├── HomeScreen.kt
    │       └── YtmLoginScreen.kt
    ├── search/
    │   ├── build.gradle.kts
    │   └── src/main/java/com/nguyentaiphat/mussy/feature/search/
    │       ├── SearchViewModel.kt
    │       └── SearchScreen.kt
    └── player/
        ├── build.gradle.kts
        └── src/main/java/com/nguyentaiphat/mussy/feature/player/
            ├── PlayerViewModel.kt
            ├── MiniPlayerDock.kt
            ├── ExpandedPlayerSheet.kt
            └── QueueBottomSheet.kt
```

---

### Task 1: Provision Windows Android Build Toolchain (JDK 17 + Android CLI + SDK 35)

**Files:**
- Create: `android/local.properties` (gitignored, machine-local SDK path)
- Modify: `android/.gitignore`

**Interfaces:**
- Produces: Working `JAVA_HOME` (JDK 17), `ANDROID_HOME`, `android` CLI, SDK `platforms;android-35`, `build-tools;35.0.0`, `platform-tools`.

- [ ] **Step 1: Verify current missing tools**

Run:
```powershell
java -version; android --version
```
Expected: `java` and/or `android` not found (baseline check).

- [ ] **Step 2: Install Eclipse Temurin JDK 17 via winget and Android CLI**

Run:
```powershell
winget install --id EclipseAdoptium.Temurin.17.JDK --exact --accept-source-agreements --accept-package-agreements
curl.exe -fsSL https://dl.google.com/android/cli/latest/windows_x86_64/install.cmd -o "$env:TEMP\android_cli_install.cmd"
cmd /c "%TEMP%\android_cli_install.cmd"
```

- [ ] **Step 3: Install Android SDK 35 components via `android sdk`**

Run:
```powershell
android init
android sdk install platforms/android-35 build-tools/35.0.0 platform-tools
android info
```
Expected: Output shows resolved Android SDK path containing `platforms/android-35` and `build-tools/35.0.0`.

- [ ] **Step 4: Write `android/.gitignore` and `android/local.properties`**

Create `android/.gitignore`:
```gitignore
.gradle/
.idea/
local.properties
**/build/
*.iml
*.jks
*.keystore
captures/
.cxx/
```

Create `android/local.properties` using the exact SDK path returned by `android info` (with escaped backslashes, e.g. `sdk.dir=C\:\\Users\\TP\\AppData\\Local\\Android\\Sdk`).

- [ ] **Step 5: Verify JDK 17 + SDK tools**

Run:
```powershell
java -version
android sdk list
```
Expected: `openjdk version "17.x.x"` and `platforms/android-35` listed as installed.

- [ ] **Step 6: Commit `.gitignore`**

```powershell
git add android/.gitignore android/README.md
git commit -m "chore(android): initialize directory and gitignore for Mussy Android"
```

---

### Task 2: Scaffold Multi-Module Gradle Build & Version Catalog

**Files:**
- Create: `android/gradle.properties`
- Create: `android/gradle/libs.versions.toml`
- Create: `android/settings.gradle.kts`
- Create: `android/build.gradle.kts`
- Create: Gradle wrapper (`gradlew`, `gradlew.bat`, `gradle/wrapper/*`)

**Interfaces:**
- Produces: Multi-module Gradle workspace (`:app`, `:core:model`, `:core:database`, `:core:ytmusic`, `:core:audio`, `:core:designsystem`, `:feature:home`, `:feature:search`, `:feature:player`) with unified `libs.versions.toml`.

- [ ] **Step 1: Write `android/gradle.properties`**

```properties
org.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8
org.gradle.parallel=true
org.gradle.caching=true
org.gradle.configuration-cache=true
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
```

- [ ] **Step 2: Write `android/gradle/libs.versions.toml`**

```toml
[versions]
agp = "8.9.1"
kotlin = "2.1.20"
ksp = "2.1.20-1.0.32"
composeBom = "2025.04.01"
coreKtx = "1.16.0"
lifecycle = "2.8.7"
activityCompose = "1.10.1"
navigationCompose = "2.8.9"
hilt = "2.56.1"
hiltNavigationCompose = "1.2.0"
room = "2.7.1"
datastore = "1.1.4"
tink = "1.16.0"
media3 = "1.6.1"
okhttp = "4.12.0"
coil = "3.1.0"
coroutines = "1.10.2"
serializationJson = "1.8.1"
junit = "4.13.2"
mockwebserver = "4.12.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }

androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-compose-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-compose-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-compose-ui-tooling = { group = "androidx.compose.ui", name = "ui-tooling" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-material-icons = { group = "androidx.compose.material", name = "material-icons-extended" }

hilt-android = { group = "com.google.dagger", name = "hilt-android", version.ref = "hilt" }
hilt-compiler = { group = "com.google.dagger", name = "hilt-android-compiler", version.ref = "hilt" }
hilt-navigation-compose = { group = "androidx.hilt", name = "hilt-navigation-compose", version.ref = "hiltNavigationCompose" }

room-runtime = { group = "androidx.room", name = "room-runtime", version.ref = "room" }
room-ktx = { group = "androidx.room", name = "room-ktx", version.ref = "room" }
room-compiler = { group = "androidx.room", name = "room-compiler", version.ref = "room" }
datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
google-tink-android = { group = "com.google.crypto.tink", name = "tink-android", version.ref = "tink" }

media3-exoplayer = { group = "androidx.media3", name = "media3-exoplayer", version.ref = "media3" }
media3-session = { group = "androidx.media3", name = "media3-session", version.ref = "media3" }
media3-datasource-okhttp = { group = "androidx.media3", name = "media3-datasource-okhttp", version.ref = "media3" }
media3-common-ktx = { group = "androidx.media3", name = "media3-common-ktx", version.ref = "media3" }

okhttp = { group = "com.squareup.okhttp3", name = "okhttp", version.ref = "okhttp" }
coil-compose = { group = "io.coil-kt.coil3", name = "coil-compose", version.ref = "coil" }
coil-network-okhttp = { group = "io.coil-kt.coil3", name = "coil-network-okhttp", version.ref = "coil" }

kotlinx-coroutines-core = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-core", version.ref = "coroutines" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-coroutines-guava = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-guava", version.ref = "coroutines" }
kotlinx-serialization-json = { group = "org.jetbrains.kotlinx", name = "kotlinx-serialization-json", version.ref = "serializationJson" }

junit = { group = "junit", name = "junit", version.ref = "junit" }
kotlinx-coroutines-test = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-test", version.ref = "coroutines" }
okhttp-mockwebserver = { group = "com.squareup.okhttp3", name = "mockwebserver", version.ref = "mockwebserver" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-jvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }
hilt = { id = "com.google.dagger.hilt.android", version.ref = "hilt" }
```

- [ ] **Step 3: Write `android/settings.gradle.kts` and `android/build.gradle.kts`**

`android/settings.gradle.kts`:
```kotlin
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "MussyAndroid"
include(
    ":app",
    ":core:model",
    ":core:database",
    ":core:ytmusic",
    ":core:audio",
    ":core:designsystem",
    ":feature:home",
    ":feature:search",
    ":feature:player",
)
```

`android/build.gradle.kts`:
```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.hilt) apply false
}
```

- [ ] **Step 4: Bootstrap Gradle 8.11.1 wrapper**

Generate `gradlew`, `gradlew.bat`, and `gradle/wrapper/gradle-wrapper.jar` via `android create` temp template copy or Gradle 8.11.1 wrapper bootstrap, ensuring `gradle/wrapper/gradle-wrapper.properties` pins `gradle-8.11.1-bin.zip`.

- [ ] **Step 5: Verify Gradle parses project cleanly**

Run from `d:\PROJECT\MUSSY\android`:
```powershell
.\gradlew.bat --version
```
Expected: `Gradle 8.11.1` on JVM 17 with exit code 0.

- [ ] **Step 6: Commit Gradle scaffold**

```powershell
git add android/gradle.properties android/settings.gradle.kts android/build.gradle.kts android/gradle android/gradlew android/gradlew.bat
git commit -m "build(android): initialize multi-module Gradle workspace and version catalog"
```

---

### Task 3: `:core:model` Pure Kotlin Domain Models (TDD)

**Files:**
- Create: `android/core/model/build.gradle.kts`
- Create: `android/core/model/src/main/kotlin/com/nguyentaiphat/mussy/core/model/Track.kt`
- Create: `android/core/model/src/main/kotlin/com/nguyentaiphat/mussy/core/model/YtmModels.kt`
- Create: `android/core/model/src/main/kotlin/com/nguyentaiphat/mussy/core/model/PlaybackModels.kt`
- Create: `android/core/model/src/main/kotlin/com/nguyentaiphat/mussy/core/model/DspSettings.kt`
- Test: `android/core/model/src/test/kotlin/com/nguyentaiphat/mussy/core/model/ModelSerializationTest.kt`

**Interfaces:**
- Produces: `Track`, `AudioSourceType`, `StreamQuality`, `ResolvedAudioStream`, `YtmAccountStatus`, `YtmHomeSection`, `YtmSearchPage`, `RepeatMode`, `PlaybackUiState`, `DspSettings` (JSON-compatible with Mussy Desktop camelCase schema).

- [ ] **Step 1: Write `:core:model/build.gradle.kts`**

```kotlin
plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    jvmToolchain(17)
}

dependencies {
    implementation(libs.kotlinx.serialization.json)
    testImplementation(libs.junit)
}
```

- [ ] **Step 2: Write failing serialization & default-value unit test**

Create `android/core/model/src/test/kotlin/com/nguyentaiphat/mussy/core/model/ModelSerializationTest.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelSerializationTest {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Test
    fun trackRoundTripsWithDesktopCompatibleFields() {
        val track = Track(
            id = "ytm:dQw4w9WgXcQ",
            videoId = "dQw4w9WgXcQ",
            title = "Never Gonna Give You Up",
            artistName = "Rick Astley",
            albumTitle = "Whenever You Need Somebody",
            durationSec = 213,
            coverUrl = "https://lh3.googleusercontent.com/cover",
            sourceType = AudioSourceType.YOUTUBE,
            releaseYear = "1987",
            playCount = 1_500_000_000L,
        )
        val encoded = json.encodeToString(track)
        val decoded = json.decodeFromString<Track>(encoded)
        assertEquals(track, decoded)
        assertTrue(encoded.contains("\"videoId\":\"dQw4w9WgXcQ\""))
    }

    @Test
    fun dspSettingsHas10FlatBandsByDefault() {
        val defaults = DspSettings()
        assertEquals(10, defaults.bands.size)
        assertTrue(defaults.bands.all { it == 0f })
        assertEquals(10, EQ_BAND_FREQUENCIES_HZ.size)
        assertEquals(31.0, EQ_BAND_FREQUENCIES_HZ.first(), 0.001)
        assertEquals(16000.0, EQ_BAND_FREQUENCIES_HZ.last(), 0.001)
    }
}
```

- [ ] **Step 3: Run test to verify it fails**

Run: `.\gradlew.bat :core:model:test`
Expected: FAIL — unresolved references `Track`, `DspSettings`, `EQ_BAND_FREQUENCIES_HZ`.

- [ ] **Step 4: Implement model classes**

Create `Track.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class AudioSourceType { YOUTUBE, LOCAL, IMPORTED }

@Serializable
enum class StreamQuality(val wireKey: String) {
    HIGH_OPUS("high_opus"),
    HIGH_AAC("high_aac"),
    MEDIUM("medium"),
    LOW("low"),
}

@Serializable
data class Track(
    val id: String,
    val videoId: String? = null,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val albumTitle: String? = null,
    val albumId: String? = null,
    val durationSec: Int = 0,
    val coverUrl: String? = null,
    val sourceType: AudioSourceType = AudioSourceType.YOUTUBE,
    val localUri: String? = null,
    val releaseYear: String? = null,
    val playCount: Long? = null,
    val playCountText: String? = null,
    val releaseDate: String? = null,
)
```

Create `YtmModels.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
data class YtmAccountStatus(
    val authenticated: Boolean = false,
    val name: String? = null,
    val email: String? = null,
    val avatarUrl: String? = null,
    val channelHandle: String? = null,
)

@Serializable
data class YtmHomeSection(
    val title: String,
    val tracks: List<Track>,
)

@Serializable
data class YtmSearchPage(
    val tracks: List<Track>,
    val continuation: String? = null,
)

@Serializable
data class ResolvedAudioStream(
    val streamUrl: String,
    val userAgent: String,
    val mimeType: String,
    val bitrateKbps: Int,
    val itag: Int,
    val codec: String,
    val durationSec: Long,
    val contentLength: Long? = null,
    val expiresAtMs: Long? = null,
)
```

Create `PlaybackModels.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class RepeatMode { OFF, ALL, ONE }

data class PlaybackUiState(
    val currentTrack: Track? = null,
    val queue: List<Track> = emptyList(),
    val currentIndex: Int = -1,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: RepeatMode = RepeatMode.OFF,
    val activeCodecLabel: String? = null,
    val errorMessage: String? = null,
)
```

Create `DspSettings.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

val EQ_BAND_FREQUENCIES_HZ: List<Double> = listOf(
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
)

@Serializable
data class DspSettings(
    val eqEnabled: Boolean = true,
    val preampDb: Float = 0f,
    val presetId: String = "flat",
    val bands: List<Float> = List(10) { 0f },
    val autoeqProfileName: String? = null,
    val spatialEnabled: Boolean = false,
    val spatialWidth: Float = 1.25f,
    val balance: Float = 0f,
    val loudnessEnabled: Boolean = false,
    val softFadeEnabled: Boolean = true,
    val eightDEnabled: Boolean = false,
    val eightDDirection: String = "left_to_right",
    val eightDPeriodSec: Float = 10f,
    val reverbEnabled: Boolean = false,
    val reverbPreset: String = "hall",
    val reverbMix: Float = 0.28f,
    val delayEnabled: Boolean = false,
    val delayTimeMs: Float = 280f,
    val delayFeedback: Float = 0.30f,
    val delayMix: Float = 0.22f,
    val skipSilenceEnabled: Boolean = false,
    val playbackSpeed: Float = 1.0f,
    val playbackPitch: Float = 1.0f,
)
```

- [ ] **Step 5: Run tests to verify pass**

Run: `.\gradlew.bat :core:model:test`
Expected: PASS (2 tests green).

- [ ] **Step 6: Commit `:core:model`**

```powershell
git add android/core/model
git commit -m "feat(android): add core:model domain schemas matching Mussy Desktop"
```

---

### Task 4: `:core:database` Room DB, Preferences & Tink-Encrypted Cookie Store

**Files:**
- Create: `android/core/database/build.gradle.kts`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/entity/PlaybackSessionEntity.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/entity/SearchHistoryEntity.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/dao/PlaybackSessionDao.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/dao/SearchHistoryDao.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/MussyDatabase.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/prefs/EncryptedCookieStore.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/prefs/UserPreferencesStore.kt`
- Create: `android/core/database/src/main/java/com/nguyentaiphat/mussy/core/database/di/DatabaseModule.kt`
- Test: `android/core/database/src/test/java/com/nguyentaiphat/mussy/core/database/CookieHeaderFilterTest.kt`

**Interfaces:**
- Consumes: `:core:model` (`Track`, `StreamQuality`, `RepeatMode`)
- Produces: `PlaybackSessionDao`, `SearchHistoryDao`, `CookieStore` interface (`loadCookies(): String?`, `saveCookies(raw: String)`, `clearCookies()`), `UserPreferencesStore` (`streamQuality: Flow<StreamQuality>`, `themeMode: Flow<String>`, `languageCode: Flow<String>`).

- [ ] **Step 1: Write `:core:database/build.gradle.kts`**

Configure Android Library (`namespace = "com.nguyentaiphat.mussy.core.database"`, `compileSdk = 35`, `minSdk = 26`), enable KSP + Hilt + Room schema export (`ksp { arg("room.schemaLocation", "$projectDir/schemas") }`), depend on `:core:model`, `room-runtime`, `room-ktx`, `ksp(room-compiler)`, `datastore-preferences`, `google-tink-android`, `hilt-android`, `ksp(hilt-compiler)`, `kotlinx-serialization-json`, `junit`.

- [ ] **Step 2: Write failing test for essential YouTube cookie extraction/filtering**

Create `CookieHeaderFilterTest.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.database

import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CookieHeaderFilterTest {
    @Test
    fun retainsOnlyEssentialYoutubeCookiesAndDetectsAuth() {
        val raw = "SAPISID=abc123; TRACKING_JUNK=zzz; __Secure-3PAPISID=xyz789; SID=sid01"
        val filtered = CookieSanitizer.filterEssential(raw)
        assertTrue(filtered.contains("SAPISID=abc123"))
        assertTrue(filtered.contains("__Secure-3PAPISID=xyz789"))
        assertTrue(filtered.contains("SID=sid01"))
        assertFalse(filtered.contains("TRACKING_JUNK"))
        assertTrue(CookieSanitizer.hasAuthSession(filtered))
        assertEquals(false, CookieSanitizer.hasAuthSession("PREF=f1=50000000"))
    }
}
```

- [ ] **Step 3: Run test to verify failure**

Run: `.\gradlew.bat :core:database:testDebugUnitTest`
Expected: FAIL — `CookieSanitizer` unresolved.

- [ ] **Step 4: Implement Room entities, DAOs, `MussyDatabase`, `CookieSanitizer`, `EncryptedCookieStore`, `UserPreferencesStore`, and `DatabaseModule`**

- `CookieSanitizer`: allowlists the exact 17 `ESSENTIAL_COOKIES` from `src-tauri/src/ytmusic.rs` (`SAPISID`, `APISID`, `HSID`, `SSID`, `SID`, `SIDCC`, `LOGIN_INFO`, `PREF`, `VISITOR_INFO1_LIVE`, `__Secure-1PAPISID`, `__Secure-3PAPISID`, `__Secure-1PSID`, `__Secure-3PSID`, `__Secure-1PSIDTS`, `__Secure-3PSIDTS`, `__Secure-1PSIDCC`, `__Secure-3PSIDCC`).
- `EncryptedCookieStore : CookieStore`: uses Google Tink `AndroidKeysetManager` (`AES256_GCM`, master key URI `android-keystore://mussy_cookie_master_key`) encrypting bytes into `context.filesDir/ytm_session.enc` (atomic temp-file write + rename).
- `PlaybackSessionEntity` (single row `id = 0` storing `queueJson`, `currentIndex`, `positionMs`, `repeatMode`, `shuffleEnabled`, `updatedAtMs`) + `PlaybackSessionDao` (`observeSession()`, `getSession()`, `upsert()`).
- `SearchHistoryEntity` (`query` primary key, `updatedAtMs`) + `SearchHistoryDao` (capped at latest 12 entries).
- `UserPreferencesStore`: DataStore Preferences holding `streamQuality` (default `HIGH_OPUS`), `themeMode` (`DARK` | `OLED` | `LIGHT` | `SYSTEM`), `languageCode` (`vi` | `en`).

- [ ] **Step 5: Run unit tests to verify pass**

Run: `.\gradlew.bat :core:database:testDebugUnitTest`
Expected: PASS.

- [ ] **Step 6: Commit `:core:database`**

```powershell
git add android/core/database
git commit -m "feat(android): add core:database with Room session store and Tink-encrypted cookies"
```

---

### Task 5: `:core:ytmusic` SAPISIDHASH Signer, InnerTube Client & Home/Search Parsers (TDD)

**Files:**
- Create: `android/core/ytmusic/build.gradle.kts`
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/SapisidHashSigner.kt`
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/YtmParsers.kt`
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/InnerTubeClient.kt`
- Test: `android/core/ytmusic/src/test/java/com/nguyentaiphat/mussy/core/ytmusic/SapisidHashSignerTest.kt`
- Test: `android/core/ytmusic/src/test/java/com/nguyentaiphat/mussy/core/ytmusic/YtmParsersTest.kt`

**Interfaces:**
- Consumes: `:core:model`, `:core:database` (`CookieStore`)
- Produces:
  - `SapisidHashSigner.compute(cookies: String, nowEpochSec: Long, origin: String = "https://music.youtube.com"): String?`
  - `YtmParsers.parseHomeSections(root: JsonObject): List<YtmHomeSection>`
  - `YtmParsers.parseSearchPage(root: JsonObject): YtmSearchPage`
  - `YtmParsers.parseDurationSec(raw: String?): Int`
  - `InnerTubeClient.postBrowse(browseId: String, continuation: String?): JsonObject`
  - `InnerTubeClient.postSearch(query: String, params: String?, continuation: String?): JsonObject`
  - `InnerTubeClient.postAccountMenu(): YtmAccountStatus`

- [ ] **Step 1: Write `:core:ytmusic/build.gradle.kts`**

Depend on `:core:model`, `:core:database`, `okhttp`, `kotlinx-serialization-json`, `kotlinx-coroutines-core`, `hilt-android`, `ksp(hilt-compiler)`, and test deps `junit`, `okhttp-mockwebserver`, `kotlinx-coroutines-test`.

- [ ] **Step 2: Write failing tests `SapisidHashSignerTest.kt` and `YtmParsersTest.kt`**

`SapisidHashSignerTest.kt`:
```kotlin
package com.nguyentaiphat.mussy.core.ytmusic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SapisidHashSignerTest {
    @Test
    fun computesExactSha1SapisidHash() {
        // SHA-1("1700000000 test_sapisid https://music.youtube.com")
        val header = SapisidHashSigner.compute(
            cookies = "SID=1; SAPISID=test_sapisid; PREF=tz=Asia.Ho_Chi_Minh",
            nowEpochSec = 1700000000L,
        )
        assertEquals("SAPISIDHASH 1700000000_34f6546f99ec18cec46e50e842f2dab45b9d2d7d", header)
    }

    @Test
    fun fallsBackToSecure3PapisidAndReturnsNullWhenMissing() {
        val header = SapisidHashSigner.compute("__Secure-3PAPISID=test_sapisid", 1700000000L)
        assertEquals("SAPISIDHASH 1700000000_34f6546f99ec18cec46e50e842f2dab45b9d2d7d", header)
        assertNull(SapisidHashSigner.compute("SID=1; PREF=x", 1700000000L))
    }
}
```

`YtmParsersTest.kt`: tests `parseDurationSec("3:45") == 225`, `parseDurationSec("1:02:03") == 3723`, `parseHomeSections(...)` on a fixture `musicCarouselShelfRenderer` JSON, and `parseSearchPage(...)` on a fixture `musicShelfRenderer` JSON with `continuation` token.

- [ ] **Step 3: Run tests to verify failure**

Run: `.\gradlew.bat :core:ytmusic:testDebugUnitTest`
Expected: FAIL — unresolved classes.

- [ ] **Step 4: Implement `SapisidHashSigner`, `YtmParsers`, and `InnerTubeClient`**

- `SapisidHashSigner`: extracts `SAPISID` or `__Secure-3PAPISID`, hashes `"$nowEpochSec $sapisid $origin"` with SHA-1 lowercase hex, returns `"SAPISIDHASH ${nowEpochSec}_$hex"`.
- `YtmParsers`: extracts tracks from both `musicResponsiveListItemRenderer` and `musicTwoRowItemRenderer`, normalizes high-res `lh3.googleusercontent.com` cover URLs (`=w544-h544-l90-rj`), extracts `videoId`, `title`, `artistName`, `albumTitle`, `durationSec`, and `continuation` tokens.
- `InnerTubeClient`: sends `WEB_REMIX` JSON payload to `https://music.youtube.com/youtubei/v1/{browse,search,account/account_menu}?prettyPrint=false` with `Origin`, `Referer`, `X-Origin`, `X-Goog-AuthUser: 0`, `Cookie`, and `Authorization: SAPISIDHASH ...` when authenticated.

- [ ] **Step 5: Run tests to verify pass**

Run: `.\gradlew.bat :core:ytmusic:testDebugUnitTest`
Expected: PASS.

- [ ] **Step 6: Commit InnerTube client & parsers**

```powershell
git add android/core/ytmusic
git commit -m "feat(android): implement InnerTube SAPISIDHASH signer and Home/Search parsers"
```

---

### Task 6: `:core:ytmusic` Audio Stream Resolver & Range Preflight (TDD)

**Files:**
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/AudioStreamResolver.kt`
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/YtmRepository.kt`
- Create: `android/core/ytmusic/src/main/java/com/nguyentaiphat/mussy/core/ytmusic/di/YtMusicModule.kt`
- Test: `android/core/ytmusic/src/test/java/com/nguyentaiphat/mussy/core/ytmusic/AudioStreamResolverTest.kt`

**Interfaces:**
- Consumes: `InnerTubeClient`, `CookieStore`, `OkHttpClient`
- Produces:
  - `AudioStreamResolver.resolve(videoId: String, quality: StreamQuality, forceRefresh: Boolean = false): ResolvedAudioStream?`
  - `AudioStreamResolver.isAllowedStreamUrl(url: String): Boolean`
  - `YtmRepository`: `getAccountStatus()`, `getHomeSections()`, `searchTracks(query, continuation)`, `resolveStream(videoId, quality, forceRefresh)`, `saveAuthCookies(rawCookieHeader)`, `logout()`.

- [ ] **Step 1: Write failing tests in `AudioStreamResolverTest.kt`**

Test:
1. `isAllowedStreamUrl` accepts `https://rr1---sn-4g5e6nzz.googlevideo.com/videoplayback?expire=9999999999` and rejects `http://`, non-googlevideo hosts, and credential-bearing URLs.
2. `pickBestCandidate` selects itag `774`/`251` for `HIGH_OPUS`, `141`/`140` for `HIGH_AAC`, `251`/`140` for `MEDIUM`, and `250`/`249`/`139` for `LOW`.
3. `MockWebServer` test verifying cascade falls back from profile 1 (returns `LOGIN_REQUIRED`) to profile 2 (returns valid adaptive format) and passes HTTP Range preflight (`bytes=0-1`, `bytes=524288-524289`).

- [ ] **Step 2: Run test to verify failure**

Run: `.\gradlew.bat :core:ytmusic:testDebugUnitTest --tests "*AudioStreamResolverTest"`
Expected: FAIL — `AudioStreamResolver` unresolved.

- [ ] **Step 3: Implement `AudioStreamResolver`, `YtmRepository`, and `YtMusicModule`**

Port the exact verified client cascade & preflight checks from `src-tauri/src/audio_stream.rs`:
- Profiles in priority order: `ANDROID_MUSIC` (`8.05.51`, auth when authenticated + high quality) → `IOS` (`20.10.4`) → `ANDROID` (`20.10.38`) → `ANDROID_VR` (`1.61.48`).
- In-memory LRU stream cache (`128` entries) keyed by `"${videoId}_${quality.wireKey}"`, automatically expiring entries `120s` before the URL's `expire` timestamp.
- Strict `*.googlevideo.com` HTTPS host validation + Range preflight (`0-1`, `524288-524289`, `1048576-1048577`).
- Fallback curated Vietnamese/Global home shelf when unauthenticated and network home is sparse.

- [ ] **Step 4: Run all `:core:ytmusic` unit tests**

Run: `.\gradlew.bat :core:ytmusic:testDebugUnitTest`
Expected: PASS.

- [ ] **Step 5: Commit stream resolver & repository**

```powershell
git add android/core/ytmusic
git commit -m "feat(android): add YouTube audio stream resolver with client cascade and range preflight"
```

---

### Task 7: `:core:audio` Media3 `MussyPlaybackService` & `PlaybackController`

**Files:**
- Create: `android/core/audio/build.gradle.kts`
- Create: `android/core/audio/src/main/java/com/nguyentaiphat/mussy/core/audio/StreamResolvingDataSource.kt`
- Create: `android/core/audio/src/main/java/com/nguyentaiphat/mussy/core/audio/MussyPlaybackService.kt`
- Create: `android/core/audio/src/main/java/com/nguyentaiphat/mussy/core/audio/PlaybackController.kt`
- Create: `android/core/audio/src/main/java/com/nguyentaiphat/mussy/core/audio/di/AudioModule.kt`

**Interfaces:**
- Consumes: `:core:model`, `:core:database` (`PlaybackSessionDao`, `UserPreferencesStore`), `:core:ytmusic` (`AudioStreamResolver`)
- Produces:
  - `MussyPlaybackService : MediaLibraryService()` (foreground media service, MediaNotification, Bluetooth/Lockscreen controls)
  - `PlaybackController` singleton (`state: StateFlow<PlaybackUiState>`, `playQueue(tracks, startIndex)`, `togglePlayPause()`, `skipNext()`, `skipPrevious()`, `seekTo(ms)`, `toggleShuffle()`, `cycleRepeatMode()`, `playQueueIndex(index)`, `removeFromQueue(index)`, `restoreLastSession()`)

- [ ] **Step 1: Write `:core:audio/build.gradle.kts`**

Depend on `:core:model`, `:core:database`, `:core:ytmusic`, `media3-exoplayer`, `media3-session`, `media3-datasource-okhttp`, `media3-common-ktx`, `kotlinx-coroutines-guava`, `hilt-android`, `ksp(hilt-compiler)`.

- [ ] **Step 2: Implement `StreamResolvingDataSource`**

Use Media3 `ResolvingDataSource.Factory` backed by `OkHttpDataSource.Factory`:
- Media items carry synthetic URI `mussy://ytm/<videoId>` plus `MediaMetadata` (title, artist, album, artworkUri, extras).
- `resolveDataSpec(dataSpec)` parses `videoId`, invokes `runBlocking { audioStreamResolver.resolve(videoId, currentQuality) }`, validates URL allowlist, and rewrites `DataSpec` URI + `User-Agent` request header.
- On HTTP 403/410 playback error in `Player.Listener.onPlayerError`, evicts stream cache, force-refreshes stream URL, and re-prepares at saved `positionMs` (max 2 attempts per track).

- [ ] **Step 3: Implement `MussyPlaybackService : MediaLibraryService()`**

- Annotated `@AndroidEntryPoint`.
- Builds `ExoPlayer` with `AudioAttributes` (`USAGE_MEDIA`, `AUDIO_CONTENT_TYPE_MUSIC`), `handleAudioFocus = true`, `setHandleAudioBecomingNoisy(true)`, `setWakeMode(C.WAKE_MODE_NETWORK)`, and `DefaultMediaSourceFactory(resolvingDataSourceFactory)`.
- Creates `MediaLibrarySession` with pending intent opening `MainActivity`.
- Runs periodic coroutine saving `PlaybackSessionEntity` every 2s while playing and immediately on pause/seek/task-removed (`onTaskRemoved`).

- [ ] **Step 4: Implement `PlaybackController` & `AudioModule`**

- Connects asynchronously to `MussyPlaybackService` via `MediaController.Builder(context, SessionToken(context, ComponentName(context, MussyPlaybackService::class.java))).buildAsync()`.
- Maps Media3 `Player` callbacks + 250ms position ticker (active only while `isPlaying == true`) into immutable `StateFlow<PlaybackUiState>`.
- Maps `Track` ↔ `MediaItem` losslessly using `MediaMetadata.extras` (`Bundle`).

- [ ] **Step 5: Compile `:core:audio` and run tests**

Run: `.\gradlew.bat :core:audio:compileDebugKotlin :core:audio:testDebugUnitTest`
Expected: Exit code 0.

- [ ] **Step 6: Commit `:core:audio`**

```powershell
git add android/core/audio
git commit -m "feat(android): add Media3 MussyPlaybackService with dynamic stream resolution and session persistence"
```

---

### Task 8: `:core:designsystem` Mussy Theme Tokens, Typography & Shared Track Row

**Files:**
- Create: `android/core/designsystem/build.gradle.kts`
- Create: `android/core/designsystem/src/main/java/com/nguyentaiphat/mussy/core/designsystem/theme/MussyTokens.kt`
- Create: `android/core/designsystem/src/main/java/com/nguyentaiphat/mussy/core/designsystem/theme/MussyTheme.kt`
- Create: `android/core/designsystem/src/main/java/com/nguyentaiphat/mussy/core/designsystem/component/TrackRowItem.kt`
- Create: `android/core/designsystem/src/main/java/com/nguyentaiphat/mussy/core/designsystem/component/FormatDuration.kt`
- Test: `android/core/designsystem/src/test/java/com/nguyentaiphat/mussy/core/designsystem/FormatDurationTest.kt`

**Interfaces:**
- Consumes: `:core:model` (`Track`)
- Produces: `MussyTheme(mode: MussyThemeMode, content)`, `MussyColors` (`LocalMussyColors`), `MussyMonoStyle` (`tnum`), `TrackRowItem(track, isActive, onClick, trailingContent)`, `formatDurationMs(ms: Long): String`.

- [ ] **Step 1: Write `:core:designsystem/build.gradle.kts`**

Enable Compose (`buildFeatures { compose = true }`), depend on `:core:model`, Compose BOM + Material3 + Icons Extended, Coil 3 (`coil-compose`, `coil-network-okhttp`), `junit`.

- [ ] **Step 2: Write failing `FormatDurationTest.kt`**

Assert `formatDurationMs(0) == "0:00"`, `formatDurationMs(65_000) == "1:05"`, `formatDurationMs(3_661_000) == "1:01:01"`, `formatDurationMs(-500) == "0:00"`.

- [ ] **Step 3: Run test to verify failure**

Run: `.\gradlew.bat :core:designsystem:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 4: Implement tokens, theme, typography & `TrackRowItem`**

- Exact Mussy color tokens: Dark (`#141415` canvas, `#19191B` card, `#232325` raised, `#EDEDED` primary), OLED (`#000000` canvas, `#0D0D0F` card), Light (`#FAFAFA` canvas, `#FFFFFF` card), Accent `#FF6B3D` / ink `#12110F`.
- `TrackRowItem`: 52.dp rounded (`8.dp`) Coil cover artwork, active `#FF6B3D` highlight, 1-line ellipsized title + secondary artist/album, `tnum` monospace duration on right.

- [ ] **Step 5: Run tests to verify pass**

Run: `.\gradlew.bat :core:designsystem:testDebugUnitTest`
Expected: PASS.

- [ ] **Step 6: Commit `:core:designsystem`**

```powershell
git add android/core/designsystem
git commit -m "feat(android): add core:designsystem with Mussy dark/OLED/light tokens and components"
```

---

### Task 9: `:feature:home`, `:feature:search`, and `:feature:player`

**Files:**
- Create: `android/feature/home/build.gradle.kts` + `HomeViewModel.kt` + `HomeScreen.kt` + `YtmLoginScreen.kt`
- Create: `android/feature/search/build.gradle.kts` + `SearchViewModel.kt` + `SearchScreen.kt`
- Create: `android/feature/player/build.gradle.kts` + `PlayerViewModel.kt` + `MiniPlayerDock.kt` + `ExpandedPlayerSheet.kt` + `QueueBottomSheet.kt`

**Interfaces:**
- Consumes: `:core:model`, `:core:ytmusic`, `:core:audio`, `:core:database`, `:core:designsystem`
- Produces:
  - `HomeScreen(onOpenLogin: () -> Unit, onOpenSearch: () -> Unit)`
  - `YtmLoginScreen(onLoginSuccess: () -> Unit, onBack: () -> Unit)`
  - `SearchScreen(onBack: () -> Unit)`
  - `MiniPlayerDock(onExpand: () -> Unit)`
  - `ExpandedPlayerSheet(onDismiss: () -> Unit)`

- [ ] **Step 1: Implement `:feature:home` (`HomeViewModel`, `HomeScreen`, `YtmLoginScreen`)**

- `HomeViewModel`: loads `YtmAccountStatus` + `YtmHomeSection` shelves with pull-to-refresh and clear loading/error states; exposes `playSectionTrack(section, index)` delegating to `PlaybackController.playQueue(...)`.
- `HomeScreen`: top Mussy brand header with account avatar pill (opens login/logout dialog) and pull-to-refresh horizontal artwork carousels (`LazyRow` of `156.dp` Mussy Track Cards with `16.dp` outer / `8.dp` inner radius).
- `YtmLoginScreen`: Android `WebView` configured with `javaScriptEnabled = true`, `domStorageEnabled = true`, `CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)`, loading `https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmusic.youtube.com`. On `onPageFinished` for host `music.youtube.com`, reads cookies, checks `CookieSanitizer.hasAuthSession`, saves encrypted cookies via `YtmRepository.saveAuthCookies(...)`, and invokes `onLoginSuccess()`.

- [ ] **Step 2: Implement `:feature:search` (`SearchViewModel`, `SearchScreen`)**

- Debounced (`300ms`) search + instant submit + persisted search history chips (1-tap search, swipe/X delete) + infinite pagination (`loadMore()` using `continuation` token) + tap track to play queue from result list.

- [ ] **Step 3: Implement `:feature:player` (`PlayerViewModel`, `MiniPlayerDock`, `ExpandedPlayerSheet`, `QueueBottomSheet`)**

- `MiniPlayerDock`: floating `16.dp`-rounded dock sitting above Bottom Nav with thin top progress hairline (`#FF6B3D`), horizontal swipe-to-skip gesture + haptic feedback, Play/Pause & Next controls, tap to open `ExpandedPlayerSheet`.
- `ExpandedPlayerSheet`: full-screen drag-to-dismiss sheet with dynamic artwork-tinted gradient backdrop (foundation for M4 AGSL Liquid Aurora), large rounded cover with horizontal swipe-to-skip, Studio Timecode Scrub Bar (`JetBrains Mono tnum`), Shuffle / Prev / Play-Pause / Next / Repeat controls, codec/bitrate pill, and Queue button opening `QueueBottomSheet` (jump to track, remove from queue).

- [ ] **Step 4: Compile all three feature modules**

Run: `.\gradlew.bat :feature:home:compileDebugKotlin :feature:search:compileDebugKotlin :feature:player:compileDebugKotlin`
Expected: Exit code 0.

- [ ] **Step 5: Commit feature modules**

```powershell
git add android/feature/home android/feature/search android/feature/player
git commit -m "feat(android): implement Home, YTM WebView Login, Paginated Search, and Player UI"
```

---

### Task 10: `:app` Wiring, Manifest, Debug APK Build & Device/Smoke Verification

**Files:**
- Create: `android/app/build.gradle.kts`
- Create: `android/app/proguard-rules.pro`
- Create: `android/app/src/main/AndroidManifest.xml`
- Create: `android/app/src/main/res/xml/network_security_config.xml`
- Create: `android/app/src/main/java/com/nguyentaiphat/mussy/MussyApplication.kt`
- Create: `android/app/src/main/java/com/nguyentaiphat/mussy/MainActivity.kt`
- Create: `android/app/src/main/java/com/nguyentaiphat/mussy/navigation/MussyNavHost.kt`

**Interfaces:**
- Produces: Installable `android/app/build/outputs/apk/debug/app-debug.apk` (`com.nguyentaiphat.mussy`, `v0.1.0-alpha`).

- [ ] **Step 1: Write `android/app/build.gradle.kts`**

Configure `applicationId = "com.nguyentaiphat.mussy"`, `minSdk = 26`, `compileSdk = 35`, `targetSdk = 35`, `versionCode = 1`, `versionName = "0.1.0-alpha"`, Hilt + Compose + all M1 `:core:*` and `:feature:*` modules, `release` buildType with `isMinifyEnabled = true` and `isShrinkResources = true`.

- [ ] **Step 2: Write `AndroidManifest.xml` & `network_security_config.xml`**

Permissions ONLY:
- `INTERNET`
- `ACCESS_NETWORK_STATE`
- `FOREGROUND_SERVICE`
- `FOREGROUND_SERVICE_MEDIA_PLAYBACK`
- `POST_NOTIFICATIONS` (runtime requested on API 33+ for Media Notification visibility)
- `WAKE_LOCK`

Declare:
- `android:enableOnBackInvokedCallback="true"`
- `MainActivity` (`launchMode="singleTop"`, `exported="true"`)
- `MussyPlaybackService` (`foregroundServiceType="mediaPlayback"`, `exported="true"`, intent filter `androidx.media3.session.MediaLibraryService` and `android.media.browse.MediaBrowserService`).
- `network_security_config.xml` enforcing HTTPS cleartext-disabled (`cleartextTrafficPermitted="false"`).

- [ ] **Step 3: Implement `MussyApplication`, `MainActivity`, and `MussyNavHost`**

- `MainActivity`: `enableEdgeToEdge()`, requests `POST_NOTIFICATIONS` cleanly on API 33+ once, mounts `MussyTheme` + `Scaffold` with bottom Navigation Bar (`Home`, `Search` in M1; M2 adds `Explore` and `Library` tabs when implemented), persistent `MiniPlayerDock` above nav bar, and modal `ExpandedPlayerSheet`.
- Calls `playbackController.restoreLastSession()` on cold start so previously queued track + position restore seamlessly.

- [ ] **Step 4: Run full JVM unit test suite & assemble Debug APK**

Run from `d:\PROJECT\MUSSY\android`:
```powershell
.\gradlew.bat testDebugUnitTest assembleDebug
```
Expected: Exit code 0; all unit tests pass; `android\app\build\outputs\apk\debug\app-debug.apk` exists and is non-empty.

- [ ] **Step 5: Verify APK artifact & device smoke test (if device/emulator attached)**

Run:
```powershell
Get-Item "d:\PROJECT\MUSSY\android\app\build\outputs\apk\debug\app-debug.apk" | Select-Object Name, Length, LastWriteTime
adb devices
```
If an Android device or emulator is attached, install & launch:
```powershell
android install --apks="d:\PROJECT\MUSSY\android\app\build\outputs\apk\debug\app-debug.apk"
adb shell am start -n com.nguyentaiphat.mussy/.MainActivity
```
Capture screen via `android screen capture` and confirm zero fatal exceptions in `adb logcat -d *:E`.

- [ ] **Step 6: Commit `:app` and tag M1 completion**

```powershell
git add android/app
git commit -m "feat(android): wire Mussy app shell and verify M1 v0.1.0-alpha APK build"
```
