package com.nguyentaiphat.mussy.core.database.prefs

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.SurfaceStyle
import com.nguyentaiphat.mussy.core.model.UserTasteProfile
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

private val Context.mussyPrefsDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "mussy_user_preferences",
)

@Singleton
class UserPreferencesStore @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val dataStore: DataStore<Preferences> = context.mussyPrefsDataStore
    private val tasteJson = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    val streamQuality: Flow<StreamQuality> = dataStore.data.map { prefs ->
        StreamQuality.fromWireKey(prefs[KEY_STREAM_QUALITY])
    }

    val themeMode: Flow<MussyThemeMode> = dataStore.data.map { prefs ->
        parseThemeMode(prefs[KEY_THEME_MODE])
    }

    val appearanceSettings: Flow<AppearanceSettings> = dataStore.data.map { prefs ->
        AppearanceSettings(
            themeMode = parseThemeMode(prefs[KEY_THEME_MODE]),
            backgroundMode = prefs[KEY_BG_MODE]?.let { runCatching { BackgroundMode.valueOf(it) }.getOrNull() }
                ?: BackgroundMode.DYNAMIC,
            backgroundIntensity = prefs[KEY_BG_INTENSITY]?.let { runCatching { BackgroundIntensity.valueOf(it) }.getOrNull() }
                ?: BackgroundIntensity.BALANCED,
            surfaceStyle = prefs[KEY_SURFACE_STYLE]?.let { runCatching { SurfaceStyle.valueOf(it) }.getOrNull() }
                ?: SurfaceStyle.GLASS,
            surfaceOpacity = (prefs[KEY_SURFACE_OPACITY] ?: 56).coerceIn(15, 100),
            surfaceBlur = (prefs[KEY_SURFACE_BLUR] ?: 16).coerceIn(0, 32),
            auroraShaderEnabled = prefs[KEY_AURORA_SHADER] ?: true,
            dynamicAccentEnabled = prefs[KEY_DYNAMIC_ACCENT] ?: false,
        )
    }

    val languageCode: Flow<String> = dataStore.data.map { prefs ->
        prefs[KEY_LANGUAGE] ?: "vi"
    }

    val streamCacheLimitMb: Flow<Int> = dataStore.data.map { prefs ->
        (prefs[KEY_STREAM_CACHE_MB] ?: 512).coerceIn(128, 4096)
    }

    val karaokeEnabled: Flow<Boolean> = dataStore.data.map { prefs ->
        prefs[KEY_KARAOKE_ENABLED] ?: true
    }

    val volumeKeySkipEnabled: Flow<Boolean> = dataStore.data.map { prefs ->
        prefs[KEY_VOLUME_KEY_SKIP] ?: false
    }

    val btAutoPlayEnabled: Flow<Boolean> = dataStore.data.map { prefs ->
        prefs[KEY_BT_AUTO_PLAY] ?: false
    }

    val lyricsBtAutoSyncEnabled: Flow<Boolean> = dataStore.data.map { prefs ->
        prefs[KEY_LYRICS_BT_AUTO_SYNC] ?: true
    }

    val lyricsBtOffsetMs: Flow<Int> = dataStore.data.map { prefs ->
        (prefs[KEY_LYRICS_BT_OFFSET_MS] ?: 180).coerceIn(0, 450)
    }

    val autoUpdateCheckEnabled: Flow<Boolean> = dataStore.data.map { prefs ->
        prefs[KEY_AUTO_UPDATE_CHECK] ?: true
    }

    val dismissedUpdateTag: Flow<String> = dataStore.data.map { prefs ->
        prefs[KEY_DISMISSED_UPDATE_TAG].orEmpty()
    }

    val lastUpdateCheckMs: Flow<Long> = dataStore.data.map { prefs ->
        prefs[KEY_LAST_UPDATE_CHECK_MS] ?: 0L
    }

    val lastNotifiedUpdateTag: Flow<String> = dataStore.data.map { prefs ->
        prefs[KEY_LAST_NOTIFIED_UPDATE_TAG].orEmpty()
    }

    val tasteProfile: Flow<UserTasteProfile> = dataStore.data.map { prefs ->
        val raw = prefs[KEY_TASTE_PROFILE]
        if (raw.isNullOrBlank()) {
            UserTasteProfile(completed = false)
        } else {
            runCatching { tasteJson.decodeFromString<UserTasteProfile>(raw) }
                .getOrDefault(UserTasteProfile(completed = false))
        }
    }

    suspend fun setStreamQuality(quality: StreamQuality) {
        dataStore.edit { it[KEY_STREAM_QUALITY] = quality.wireKey }
    }

    suspend fun setThemeMode(mode: MussyThemeMode) {
        dataStore.edit { it[KEY_THEME_MODE] = mode.name }
    }

    suspend fun setBackgroundMode(mode: BackgroundMode) {
        dataStore.edit { it[KEY_BG_MODE] = mode.name }
    }

    suspend fun setBackgroundIntensity(intensity: BackgroundIntensity) {
        dataStore.edit { it[KEY_BG_INTENSITY] = intensity.name }
    }

    suspend fun setSurfaceStyle(style: SurfaceStyle) {
        dataStore.edit { it[KEY_SURFACE_STYLE] = style.name }
    }

    suspend fun setSurfaceOpacity(opacity: Int) {
        dataStore.edit { it[KEY_SURFACE_OPACITY] = opacity.coerceIn(15, 100) }
    }

    suspend fun setSurfaceBlur(blur: Int) {
        dataStore.edit { it[KEY_SURFACE_BLUR] = blur.coerceIn(0, 32) }
    }

    suspend fun resetAppearanceStudio() {
        dataStore.edit { prefs ->
            prefs[KEY_THEME_MODE] = MussyThemeMode.SYSTEM.name
            prefs[KEY_BG_MODE] = BackgroundMode.DYNAMIC.name
            prefs[KEY_BG_INTENSITY] = BackgroundIntensity.BALANCED.name
            prefs[KEY_SURFACE_STYLE] = SurfaceStyle.GLASS.name
            prefs[KEY_SURFACE_OPACITY] = 56
            prefs[KEY_SURFACE_BLUR] = 16
            prefs[KEY_AURORA_SHADER] = true
            prefs[KEY_DYNAMIC_ACCENT] = false
        }
    }

    suspend fun setAuroraShaderEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_AURORA_SHADER] = enabled }
    }

    suspend fun setDynamicAccentEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_DYNAMIC_ACCENT] = enabled }
    }

    suspend fun setStreamCacheLimitMb(mb: Int) {
        dataStore.edit { it[KEY_STREAM_CACHE_MB] = mb.coerceIn(128, 4096) }
    }

    suspend fun setKaraokeEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_KARAOKE_ENABLED] = enabled }
    }

    suspend fun setVolumeKeySkipEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_VOLUME_KEY_SKIP] = enabled }
    }

    suspend fun setBtAutoPlayEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_BT_AUTO_PLAY] = enabled }
    }

    suspend fun setLyricsBtAutoSyncEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_LYRICS_BT_AUTO_SYNC] = enabled }
    }

    suspend fun setLyricsBtOffsetMs(ms: Int) {
        dataStore.edit { it[KEY_LYRICS_BT_OFFSET_MS] = ms.coerceIn(0, 450) }
    }

    suspend fun setAutoUpdateCheckEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_AUTO_UPDATE_CHECK] = enabled }
    }

    suspend fun setDismissedUpdateTag(tag: String) {
        dataStore.edit { it[KEY_DISMISSED_UPDATE_TAG] = tag }
    }

    suspend fun setLastUpdateCheckMs(tsMs: Long) {
        dataStore.edit { it[KEY_LAST_UPDATE_CHECK_MS] = tsMs }
    }

    suspend fun setLastNotifiedUpdateTag(tag: String) {
        dataStore.edit { it[KEY_LAST_NOTIFIED_UPDATE_TAG] = tag }
    }

    suspend fun setLanguageCode(lang: String) {
        dataStore.edit { it[KEY_LANGUAGE] = if (lang == "en") "en" else "vi" }
    }

    suspend fun saveTasteProfile(profile: UserTasteProfile) {
        val encoded = tasteJson.encodeToString(profile.copy(updatedAtMs = System.currentTimeMillis()))
        dataStore.edit { it[KEY_TASTE_PROFILE] = encoded }
    }

    suspend fun resetTasteProfile() {
        dataStore.edit { it.remove(KEY_TASTE_PROFILE) }
    }

    private fun parseThemeMode(raw: String?): MussyThemeMode = when (raw) {
        "DARK" -> MussyThemeMode.DARK
        "OLED" -> MussyThemeMode.OLED
        "LIGHT" -> MussyThemeMode.LIGHT
        else -> MussyThemeMode.SYSTEM
    }

    companion object {
        private val KEY_STREAM_QUALITY = stringPreferencesKey("stream_quality")
        private val KEY_THEME_MODE = stringPreferencesKey("theme_mode_v2")
        private val KEY_BG_MODE = stringPreferencesKey("bg_mode")
        private val KEY_BG_INTENSITY = stringPreferencesKey("bg_intensity")
        private val KEY_SURFACE_STYLE = stringPreferencesKey("surface_style")
        private val KEY_SURFACE_OPACITY = intPreferencesKey("surface_opacity")
        private val KEY_SURFACE_BLUR = intPreferencesKey("surface_blur")
        private val KEY_AURORA_SHADER = booleanPreferencesKey("aurora_shader_enabled")
        private val KEY_DYNAMIC_ACCENT = booleanPreferencesKey("dynamic_accent_enabled")
        private val KEY_STREAM_CACHE_MB = intPreferencesKey("stream_cache_limit_mb")
        private val KEY_KARAOKE_ENABLED = booleanPreferencesKey("karaoke_enabled")
        private val KEY_VOLUME_KEY_SKIP = booleanPreferencesKey("volume_key_skip_enabled")
        private val KEY_BT_AUTO_PLAY = booleanPreferencesKey("bt_auto_play_enabled")
        private val KEY_LYRICS_BT_AUTO_SYNC = booleanPreferencesKey("lyrics_bt_auto_sync_enabled")
        private val KEY_LYRICS_BT_OFFSET_MS = intPreferencesKey("lyrics_bt_offset_ms")
        private val KEY_AUTO_UPDATE_CHECK = booleanPreferencesKey("auto_update_check_enabled")
        private val KEY_DISMISSED_UPDATE_TAG = stringPreferencesKey("dismissed_update_tag")
        private val KEY_LAST_UPDATE_CHECK_MS = longPreferencesKey("last_update_check_ms")
        private val KEY_LAST_NOTIFIED_UPDATE_TAG = stringPreferencesKey("last_notified_update_tag")
        private val KEY_LANGUAGE = stringPreferencesKey("language_code")
        private val KEY_TASTE_PROFILE = stringPreferencesKey("user_taste_profile_v1")
    }
}
