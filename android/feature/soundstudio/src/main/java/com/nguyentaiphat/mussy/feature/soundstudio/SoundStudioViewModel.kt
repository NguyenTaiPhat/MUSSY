package com.nguyentaiphat.mussy.feature.soundstudio

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.BluetoothAutoProfileManager
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.audio.SleepTimerController
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.model.AutoEqSearchResult
import com.nguyentaiphat.mussy.core.model.BluetoothDeviceProfile
import com.nguyentaiphat.mussy.core.model.ConnectedAudioDevice
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.EQ_STATIC_PRESETS
import com.nguyentaiphat.mussy.core.model.SleepTimerState
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.ytmusic.AutoEqClient
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject
import kotlin.math.round

enum class SoundStudioTab(val label: String) {
    FX("Hiệu ứng"),
    EQ("EQ & AutoEQ"),
    SMART("Phát & Thông minh"),
}

@HiltViewModel
class SoundStudioViewModel @Inject constructor(
    private val dspPreferencesStore: DspPreferencesStore,
    private val autoEqClient: AutoEqClient,
    private val sleepTimerController: SleepTimerController,
    private val bluetoothAutoProfileManager: BluetoothAutoProfileManager,
    private val playbackController: PlaybackController,
) : ViewModel() {

    val dspSettings: StateFlow<DspSettings> = dspPreferencesStore.dspSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), DspSettings())

    val smartAudio: StateFlow<SmartAudioSettings> = dspPreferencesStore.smartAudioSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SmartAudioSettings())

    val bluetoothProfiles: StateFlow<Map<String, BluetoothDeviceProfile>> =
        dspPreferencesStore.bluetoothProfiles
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyMap())

    val activeDevice: StateFlow<ConnectedAudioDevice?> = bluetoothAutoProfileManager.activeDevice
    val sleepTimer: StateFlow<SleepTimerState> = sleepTimerController.state

    private val _autoEqQuery = MutableStateFlow("")
    val autoEqQuery: StateFlow<String> = _autoEqQuery.asStateFlow()

    private val _autoEqResults = MutableStateFlow<List<AutoEqSearchResult>>(emptyList())
    val autoEqResults: StateFlow<List<AutoEqSearchResult>> = _autoEqResults.asStateFlow()

    private val _autoEqLoading = MutableStateFlow(false)
    val autoEqLoading: StateFlow<Boolean> = _autoEqLoading.asStateFlow()

    private val _autoEqApplyingPath = MutableStateFlow<String?>(null)
    val autoEqApplyingPath: StateFlow<String?> = _autoEqApplyingPath.asStateFlow()

    private var searchJob: Job? = null

    init {
        bluetoothAutoProfileManager.refreshActiveDevice(autoApplyProfile = false)
    }

    fun updateDsp(transform: (DspSettings) -> DspSettings) {
        viewModelScope.launch {
            dspPreferencesStore.updateDspSettings(transform)
        }
    }

    fun updateSmartAudio(transform: (SmartAudioSettings) -> SmartAudioSettings) {
        viewModelScope.launch {
            dspPreferencesStore.updateSmartAudioSettings(transform)
        }
    }

    fun applyEqPreset(presetId: String) {
        val curve = EQ_STATIC_PRESETS[presetId] ?: return
        updateDsp {
            it.copy(
                eqEnabled = true,
                presetId = presetId,
                bands = curve,
                preampDb = 0f,
                autoeqProfileName = null,
            )
        }
    }

    fun setEqBand(index: Int, gainDb: Float) {
        if (index !in 0..9) return
        val snapped = (round(gainDb * 2f) / 2f).coerceIn(-12f, 12f)
        updateDsp { cur ->
            val next = cur.normalizedBands().toMutableList()
            next[index] = snapped
            cur.copy(
                eqEnabled = true,
                presetId = "custom",
                autoeqProfileName = null,
                bands = next,
            )
        }
    }

    fun resetAllDsp() {
        viewModelScope.launch {
            dspPreferencesStore.setDspSettings(DspSettings())
            playbackController.emitStatusToast("Đã đặt lại toàn bộ hiệu ứng về phẳng")
        }
    }

    // --- AutoEQ Search & Apply ---

    fun onAutoEqQueryChange(raw: String) {
        _autoEqQuery.value = raw
        searchJob?.cancel()
        if (raw.trim().length < 2) {
            _autoEqResults.value = emptyList()
            _autoEqLoading.value = false
            return
        }
        searchJob = viewModelScope.launch {
            _autoEqLoading.value = true
            delay(320L)
            val hits = autoEqClient.searchProfiles(raw.trim(), limit = 20)
            _autoEqResults.value = hits
            _autoEqLoading.value = false
        }
    }

    fun applyAutoEqResult(item: AutoEqSearchResult) {
        viewModelScope.launch {
            _autoEqApplyingPath.value = item.path
            val profile = autoEqClient.fetchProfile(item.path, item.name)
            _autoEqApplyingPath.value = null
            if (profile == null) {
                playbackController.emitStatusToast("Không tải được dữ liệu AutoEQ cho ${item.name}")
                return@launch
            }
            updateDsp { cur ->
                cur.copy(
                    eqEnabled = true,
                    presetId = "autoeq",
                    preampDb = profile.preampDb,
                    bands = profile.bands,
                    autoeqProfileName = profile.name,
                )
            }
            playbackController.emitStatusToast("Đã áp dụng AutoEQ: ${profile.name}")
        }
    }

    // --- Bluetooth Auto-Profile ---

    fun bindCurrentProfileToActiveDevice() {
        val device = activeDevice.value ?: run {
            playbackController.emitStatusToast("Chưa phát hiện tai nghe Bluetooth hoặc có dây")
            return
        }
        val current = dspSettings.value
        val label = current.autoeqProfileName ?: when (current.presetId) {
            "flat" -> "Phẳng"
            "bass_boost" -> "Tăng Bass"
            "vocal" -> "Giọng hát"
            "acoustic" -> "Acoustic"
            "electronic" -> "Electronic"
            "rock" -> "Rock"
            "late_night" -> "Đêm muộn"
            else -> "Tùy chỉnh"
        }
        viewModelScope.launch {
            dspPreferencesStore.saveBluetoothProfile(
                BluetoothDeviceProfile(
                    deviceKey = device.deviceKey,
                    deviceName = device.displayName,
                    profileLabel = label,
                    dspSettings = current,
                    updatedAtMs = System.currentTimeMillis(),
                ),
            )
            playbackController.emitStatusToast("Đã gắn \"$label\" cho ${device.displayName}")
        }
    }

    fun removeBluetoothProfile(deviceKey: String) {
        viewModelScope.launch {
            dspPreferencesStore.removeBluetoothProfile(deviceKey)
            playbackController.emitStatusToast("Đã gỡ cấu hình tai nghe")
        }
    }

    // --- SponsorBlock Categories ---

    fun toggleSponsorBlockCategory(category: String) {
        updateSmartAudio { cur ->
            val set = cur.sponsorBlockCategories.toMutableSet()
            if (!set.add(category)) {
                set.remove(category)
            }
            cur.copy(sponsorBlockCategories = set.toList())
        }
    }

    // --- Sleep Timer ---

    fun setSleepTimerMinutes(minutes: Int) {
        sleepTimerController.startMinutes(minutes)
        playbackController.emitStatusToast("Hẹn giờ tắt nhạc sau $minutes phút")
    }

    fun setSleepTimerEndOfTrack() {
        sleepTimerController.startEndOfTrack()
        playbackController.emitStatusToast("Sẽ tạm dừng khi hết bài hiện tại")
    }

    fun cancelSleepTimer() {
        sleepTimerController.cancel()
        playbackController.emitStatusToast("Đã tắt hẹn giờ ngủ")
    }
}
