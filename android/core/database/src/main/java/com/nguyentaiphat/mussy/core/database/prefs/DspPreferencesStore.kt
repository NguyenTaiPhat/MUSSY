package com.nguyentaiphat.mussy.core.database.prefs

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.nguyentaiphat.mussy.core.model.BluetoothDeviceProfile
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

private val Context.mussyDspDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "mussy_dsp_preferences",
)

@Singleton
class DspPreferencesStore @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val dataStore: DataStore<Preferences> = context.mussyDspDataStore

    val dspSettings: Flow<DspSettings> = dataStore.data.map { prefs ->
        prefs[KEY_DSP_SETTINGS]?.let { raw ->
            runCatching { json.decodeFromString<DspSettings>(raw) }.getOrNull()
        } ?: DspSettings()
    }

    val smartAudioSettings: Flow<SmartAudioSettings> = dataStore.data.map { prefs ->
        prefs[KEY_SMART_AUDIO]?.let { raw ->
            runCatching { json.decodeFromString<SmartAudioSettings>(raw) }.getOrNull()
        } ?: SmartAudioSettings()
    }

    val bluetoothProfiles: Flow<Map<String, BluetoothDeviceProfile>> = dataStore.data.map { prefs ->
        prefs[KEY_BT_PROFILES]?.let { raw ->
            runCatching { json.decodeFromString<Map<String, BluetoothDeviceProfile>>(raw) }.getOrNull()
        } ?: emptyMap()
    }

    suspend fun updateDspSettings(transform: (DspSettings) -> DspSettings) {
        dataStore.edit { prefs ->
            val current = prefs[KEY_DSP_SETTINGS]?.let {
                runCatching { json.decodeFromString<DspSettings>(it) }.getOrNull()
            } ?: DspSettings()
            val updated = transform(current)
            prefs[KEY_DSP_SETTINGS] = json.encodeToString(updated)
        }
    }

    suspend fun setDspSettings(settings: DspSettings) {
        dataStore.edit { prefs ->
            prefs[KEY_DSP_SETTINGS] = json.encodeToString(settings)
        }
    }

    suspend fun updateSmartAudioSettings(transform: (SmartAudioSettings) -> SmartAudioSettings) {
        dataStore.edit { prefs ->
            val current = prefs[KEY_SMART_AUDIO]?.let {
                runCatching { json.decodeFromString<SmartAudioSettings>(it) }.getOrNull()
            } ?: SmartAudioSettings()
            val updated = transform(current)
            prefs[KEY_SMART_AUDIO] = json.encodeToString(updated)
        }
    }

    suspend fun recordSponsorBlockSkip(skippedSec: Long) {
        if (skippedSec <= 0L) return
        updateSmartAudioSettings { cur ->
            cur.copy(
                sponsorBlockSkippedSec = cur.sponsorBlockSkippedSec + skippedSec,
                sponsorBlockSkipCount = cur.sponsorBlockSkipCount + 1,
            )
        }
    }

    suspend fun saveBluetoothProfile(profile: BluetoothDeviceProfile) {
        dataStore.edit { prefs ->
            val map = prefs[KEY_BT_PROFILES]?.let {
                runCatching { json.decodeFromString<Map<String, BluetoothDeviceProfile>>(it) }.getOrNull()
            }?.toMutableMap() ?: mutableMapOf()
            map[profile.deviceKey] = profile
            prefs[KEY_BT_PROFILES] = json.encodeToString(map)
        }
    }

    suspend fun removeBluetoothProfile(deviceKey: String) {
        dataStore.edit { prefs ->
            val map = prefs[KEY_BT_PROFILES]?.let {
                runCatching { json.decodeFromString<Map<String, BluetoothDeviceProfile>>(it) }.getOrNull()
            }?.toMutableMap() ?: return@edit
            map.remove(deviceKey)
            prefs[KEY_BT_PROFILES] = json.encodeToString(map)
        }
    }

    companion object {
        private val KEY_DSP_SETTINGS = stringPreferencesKey("dsp_settings_json")
        private val KEY_SMART_AUDIO = stringPreferencesKey("smart_audio_json")
        private val KEY_BT_PROFILES = stringPreferencesKey("bt_profiles_json")
    }
}
