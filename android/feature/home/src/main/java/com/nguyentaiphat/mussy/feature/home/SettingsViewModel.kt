package com.nguyentaiphat.mussy.feature.home

import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.OfflineDownloadManager
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.model.OfflineCacheStats
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.SurfaceStyle
import com.nguyentaiphat.mussy.core.model.YtmAccountStatus
import com.nguyentaiphat.mussy.core.sync.ApkUpdateState
import com.nguyentaiphat.mussy.core.sync.DiscoveredLanPeer
import com.nguyentaiphat.mussy.core.sync.LanSyncServerState
import com.nguyentaiphat.mussy.core.sync.MussyApkUpdater
import com.nguyentaiphat.mussy.core.sync.MussyLanSyncBridge
import com.nguyentaiphat.mussy.core.sync.MussySyncManager
import com.nguyentaiphat.mussy.core.sync.PairedLanPeer
import com.nguyentaiphat.mussy.core.sync.UpdateReleaseInfo
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val userPreferencesStore: UserPreferencesStore,
    private val dspPreferencesStore: DspPreferencesStore,
    private val offlineDownloadManager: OfflineDownloadManager,
    private val playbackController: PlaybackController,
    private val ytmRepository: YtmRepository,
    private val syncManager: MussySyncManager,
    private val lanSyncBridge: MussyLanSyncBridge,
    private val apkUpdater: MussyApkUpdater,
) : ViewModel() {

    val appearance: StateFlow<AppearanceSettings> = userPreferencesStore.appearanceSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AppearanceSettings())

    val streamQuality: StateFlow<StreamQuality> = userPreferencesStore.streamQuality
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StreamQuality.HIGH_OPUS)

    val languageCode: StateFlow<String> = userPreferencesStore.languageCode
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), "vi")

    val streamCacheLimitMb: StateFlow<Int> = userPreferencesStore.streamCacheLimitMb
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), 512)

    val volumeKeySkipEnabled: StateFlow<Boolean> = userPreferencesStore.volumeKeySkipEnabled
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    val btAutoPlayEnabled: StateFlow<Boolean> = userPreferencesStore.btAutoPlayEnabled
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    val lyricsBtAutoSyncEnabled: StateFlow<Boolean> = userPreferencesStore.lyricsBtAutoSyncEnabled
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), true)

    val lyricsBtOffsetMs: StateFlow<Int> = userPreferencesStore.lyricsBtOffsetMs
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), 180)

    val autoUpdateCheckEnabled: StateFlow<Boolean> = userPreferencesStore.autoUpdateCheckEnabled
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), true)

    val dspSettings: StateFlow<DspSettings> = dspPreferencesStore.dspSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), DspSettings())

    val smartAudio: StateFlow<SmartAudioSettings> = dspPreferencesStore.smartAudioSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SmartAudioSettings())

    private val _cacheStats = MutableStateFlow(OfflineCacheStats())
    val cacheStats: StateFlow<OfflineCacheStats> = _cacheStats.asStateFlow()

    private val _account = MutableStateFlow(YtmAccountStatus(authenticated = ytmRepository.hasSavedSession()))
    val account: StateFlow<YtmAccountStatus> = _account.asStateFlow()

    val lanSyncState: StateFlow<LanSyncServerState> = lanSyncBridge.state
    val pairedPeer: StateFlow<PairedLanPeer?> = lanSyncBridge.pairedPeer
    val discoveredPeers: StateFlow<List<DiscoveredLanPeer>> = lanSyncBridge.discoveredPeers
    val liveFollowEnabled: StateFlow<Boolean> = lanSyncBridge.liveFollowEnabled
    val apkUpdateState: StateFlow<ApkUpdateState> = apkUpdater.state

    private val _syncBusy = MutableStateFlow(false)
    val syncBusy: StateFlow<Boolean> = _syncBusy.asStateFlow()

    init {
        refreshCacheStats()
        viewModelScope.launch {
            ytmRepository.authRevision.collect {
                _account.value = runCatching { ytmRepository.getAccountStatus() }
                    .getOrDefault(YtmAccountStatus(authenticated = ytmRepository.hasSavedSession()))
            }
        }
    }

    fun refreshCacheStats() {
        viewModelScope.launch {
            _cacheStats.value = runCatching { offlineDownloadManager.getCacheStats() }
                .getOrDefault(OfflineCacheStats())
        }
    }

    fun setLanguageCode(lang: String) {
        viewModelScope.launch {
            userPreferencesStore.setLanguageCode(lang)
            playbackController.emitStatusToast(
                if (lang == "en") "Switched to English" else "Đã chuyển sang Tiếng Việt",
            )
        }
    }

    fun setThemeMode(mode: MussyThemeMode) {
        viewModelScope.launch { userPreferencesStore.setThemeMode(mode) }
    }

    fun setStreamQuality(quality: StreamQuality) {
        viewModelScope.launch { userPreferencesStore.setStreamQuality(quality) }
    }

    fun setBackgroundMode(mode: BackgroundMode) {
        viewModelScope.launch { userPreferencesStore.setBackgroundMode(mode) }
    }

    fun setBackgroundIntensity(intensity: BackgroundIntensity) {
        viewModelScope.launch { userPreferencesStore.setBackgroundIntensity(intensity) }
    }

    fun setAuroraShaderEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setAuroraShaderEnabled(enabled) }
    }

    fun setDynamicAccentEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setDynamicAccentEnabled(enabled) }
    }

    fun setSurfaceStyle(style: SurfaceStyle) {
        viewModelScope.launch { userPreferencesStore.setSurfaceStyle(style) }
    }

    fun setSurfaceOpacity(opacity: Int) {
        viewModelScope.launch { userPreferencesStore.setSurfaceOpacity(opacity) }
    }

    fun setSurfaceBlur(blur: Int) {
        viewModelScope.launch { userPreferencesStore.setSurfaceBlur(blur) }
    }

    fun setStreamCacheLimitMb(mb: Int) {
        viewModelScope.launch {
            userPreferencesStore.setStreamCacheLimitMb(mb)
            refreshCacheStats()
            playbackController.emitStatusToast("Giới hạn bộ nhớ đệm: $mb MB")
        }
    }

    fun setVolumeKeySkipEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setVolumeKeySkipEnabled(enabled) }
    }

    fun setBtAutoPlayEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setBtAutoPlayEnabled(enabled) }
    }

    fun setLyricsBtAutoSyncEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setLyricsBtAutoSyncEnabled(enabled) }
    }

    fun setLyricsBtOffsetMs(ms: Int) {
        viewModelScope.launch { userPreferencesStore.setLyricsBtOffsetMs(ms) }
    }

    fun setAutoUpdateCheckEnabled(enabled: Boolean) {
        viewModelScope.launch { userPreferencesStore.setAutoUpdateCheckEnabled(enabled) }
    }

    fun clearStreamCache() {
        viewModelScope.launch {
            offlineDownloadManager.clearStreamCache()
            refreshCacheStats()
            playbackController.emitStatusToast("Đã xóa bộ nhớ đệm phát nhạc")
        }
    }

    fun clearAllDownloads() {
        viewModelScope.launch {
            offlineDownloadManager.clearAllDownloads()
            refreshCacheStats()
            playbackController.emitStatusToast("Đã xóa toàn bộ nhạc ngoại tuyến")
        }
    }

    fun resetAppearance() {
        viewModelScope.launch { userPreferencesStore.resetAppearanceStudio() }
    }

    fun exportSyncToUri(uri: Uri) {
        if (_syncBusy.value) return
        viewModelScope.launch {
            _syncBusy.value = true
            syncManager.writeBundleToUri(uri)
                .onSuccess { b ->
                    playbackController.emitStatusToast(
                        "Đã xuất sao lưu: ${b.likedTracks.size} bài thích · ${b.playlists.size} playlist",
                    )
                }
                .onFailure { err ->
                    playbackController.emitStatusToast("Xuất sao lưu thất bại: ${err.localizedMessage ?: "Lỗi"}")
                }
            _syncBusy.value = false
        }
    }

    fun importSyncFromUri(uri: Uri) {
        if (_syncBusy.value) return
        viewModelScope.launch {
            _syncBusy.value = true
            syncManager.importBundleFromUri(uri)
                .onSuccess { r ->
                    playbackController.emitStatusToast(
                        "Đã khôi phục ${r.totalItems} mục (${r.likedImported} thích · ${r.playlistsImported} playlist)",
                    )
                }
                .onFailure { err ->
                    playbackController.emitStatusToast("Nhập sao lưu thất bại: ${err.localizedMessage ?: "Tệp không hợp lệ"}")
                }
            _syncBusy.value = false
        }
    }

    fun startLanSyncServer() {
        lanSyncBridge.startServer().onFailure { err ->
            playbackController.emitStatusToast("Không mở được máy chủ LAN: ${err.localizedMessage ?: "Lỗi"}")
        }
    }

    fun ensureLanSyncStartedAndDiscover() {
        viewModelScope.launch {
            lanSyncBridge.ensureServerStarted()
            lanSyncBridge.discoverPeers()
        }
    }

    fun discoverLanPeers() {
        viewModelScope.launch {
            lanSyncBridge.discoverPeers()
        }
    }

    fun stopLanSyncServer() {
        lanSyncBridge.stopServer()
    }

    fun pairLanByPin(pin: String, explicitHostOrUrl: String? = null) {
        if (_syncBusy.value) return
        viewModelScope.launch {
            _syncBusy.value = true
            lanSyncBridge.pairByPin(pin, explicitHostOrUrl)
                .onSuccess { res ->
                    playbackController.emitStatusToast(
                        "Đã kết nối tức thời với ${res.pairedPeer.deviceName}",
                    )
                }
                .onFailure { err ->
                    playbackController.emitStatusToast(
                        err.localizedMessage ?: "Không ghép đôi được thiết bị LAN",
                    )
                }
            _syncBusy.value = false
        }
    }

    fun unpairLanPeer() {
        viewModelScope.launch {
            lanSyncBridge.unpair()
            playbackController.emitStatusToast("Đã ngắt kết nối LAN")
        }
    }

    fun handoffPlaybackToPeer() {
        viewModelScope.launch {
            val peerName = lanSyncBridge.pairedPeer.value?.deviceName ?: "máy tính"
            val ok = lanSyncBridge.handoffCurrentPlaybackToPeer(pauseLocal = true)
            playbackController.emitStatusToast(
                if (ok) "Đã chuyển phát sang $peerName" else "Chưa có bài YouTube Music nào để chuyển phát",
            )
        }
    }

    fun twoWaySyncWithPairedPeer() {
        if (_syncBusy.value) return
        viewModelScope.launch {
            _syncBusy.value = true
            lanSyncBridge.twoWaySyncWithPairedPeer()
                .onSuccess { r ->
                    playbackController.emitStatusToast("Đồng bộ 2 chiều hoàn tất: +${r.totalItems} mục")
                }
                .onFailure { err ->
                    playbackController.emitStatusToast(err.localizedMessage ?: "Đồng bộ 2 chiều thất bại")
                }
            _syncBusy.value = false
        }
    }

    fun setLiveFollowEnabled(enabled: Boolean) {
        lanSyncBridge.setLiveFollowEnabled(enabled)
    }

    fun pullFromLanPeer(hostOrUrl: String, pin: String) {
        if (_syncBusy.value) return
        viewModelScope.launch {
            _syncBusy.value = true
            lanSyncBridge.pullFromPeer(hostOrUrl, pin)
                .onSuccess { r ->
                    playbackController.emitStatusToast("Đồng bộ LAN thành công: +${r.totalItems} mục")
                }
                .onFailure { err ->
                    playbackController.emitStatusToast(err.localizedMessage ?: "Không kết nối được thiết bị LAN")
                }
            _syncBusy.value = false
        }
    }

    fun checkForAppUpdate() {
        viewModelScope.launch {
            apkUpdater.checkForUpdates()
        }
    }

    fun downloadAppUpdate(release: UpdateReleaseInfo) {
        viewModelScope.launch {
            apkUpdater.downloadApk(release, autoLaunchInstaller = true)
        }
    }

    fun installDownloadedApk(file: File) {
        apkUpdater.launchApkInstaller(file).onFailure { err ->
            playbackController.emitStatusToast(err.localizedMessage ?: "Không mở được trình cài đặt APK")
        }
    }

    fun emitToast(message: String) {
        playbackController.emitStatusToast(message)
    }

    fun logout() {
        ytmRepository.logout()
    }
}
