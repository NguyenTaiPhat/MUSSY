package com.nguyentaiphat.mussy.feature.player

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.BluetoothLatencyMonitor
import com.nguyentaiphat.mussy.core.audio.OfflineDownloadManager
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.audio.SleepTimerController
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.lyrics.LyricsRepository
import com.nguyentaiphat.mussy.core.lyrics.LyricsSyncEngine
import com.nguyentaiphat.mussy.core.model.ActiveDownloadProgress
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.LyricsCandidate
import com.nguyentaiphat.mussy.core.model.LyricsPayload
import com.nguyentaiphat.mussy.core.model.PlaybackProgress
import com.nguyentaiphat.mussy.core.model.PlaybackUiState
import com.nguyentaiphat.mussy.core.model.SleepTimerState
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.util.Locale
import javax.inject.Inject
import kotlin.math.round

@HiltViewModel
class PlayerViewModel @Inject constructor(
    private val playbackController: PlaybackController,
    private val libraryRepository: LibraryRepository,
    private val lyricsRepository: LyricsRepository,
    private val offlineDownloadManager: OfflineDownloadManager,
    private val userPreferencesStore: UserPreferencesStore,
    bluetoothLatencyMonitor: BluetoothLatencyMonitor,
    dspPreferencesStore: DspPreferencesStore,
    sleepTimerController: SleepTimerController,
) : ViewModel() {
    val playbackState: StateFlow<PlaybackUiState> = playbackController.state
    val playbackProgress: StateFlow<PlaybackProgress> = playbackController.progress

    val activeBtLyricsLatencyMs: StateFlow<Int> = combine(
        bluetoothLatencyMonitor.isBluetoothAudioActive,
        userPreferencesStore.lyricsBtAutoSyncEnabled,
        userPreferencesStore.lyricsBtOffsetMs,
    ) { btConnected, autoSyncEnabled, configuredMs ->
        if (btConnected && autoSyncEnabled) configuredMs else 0
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), 0)

    val dspSettings: StateFlow<DspSettings> = dspPreferencesStore.dspSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), DspSettings())

    val smartAudioSettings: StateFlow<SmartAudioSettings> = dspPreferencesStore.smartAudioSettings
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SmartAudioSettings())

    val sleepTimer: StateFlow<SleepTimerState> = sleepTimerController.state

    val karaokeEnabled: StateFlow<Boolean> = userPreferencesStore.karaokeEnabled
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), true)

    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())

    val downloadedTrackIds: StateFlow<Set<String>> = offlineDownloadManager.downloadedTrackIds
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())

    val activeDownloads: StateFlow<Map<String, ActiveDownloadProgress>> =
        offlineDownloadManager.activeDownloads

    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _lyricsPayload = MutableStateFlow<LyricsPayload?>(null)
    val lyricsPayload: StateFlow<LyricsPayload?> = _lyricsPayload.asStateFlow()

    private val _lyricsLoading = MutableStateFlow(false)
    val lyricsLoading: StateFlow<Boolean> = _lyricsLoading.asStateFlow()

    private val _lyricsCandidates = MutableStateFlow<List<LyricsCandidate>>(emptyList())
    val lyricsCandidates: StateFlow<List<LyricsCandidate>> = _lyricsCandidates.asStateFlow()

    private val _lyricsSearching = MutableStateFlow(false)
    val lyricsSearching: StateFlow<Boolean> = _lyricsSearching.asStateFlow()

    private var lyricsLoadJob: Job? = null
    private var lyricsSearchJob: Job? = null

    init {
        viewModelScope.launch {
            playbackController.state
                .distinctUntilChangedBy { it.currentTrack?.id }
                .collect { st ->
                    val track = st.currentTrack
                    if (track == null) {
                        _lyricsPayload.value = null
                        _lyricsLoading.value = false
                    } else {
                        loadLyricsFor(track)
                    }
                }
        }
    }

    private fun loadLyricsFor(track: Track, forceRefresh: Boolean = false) {
        lyricsLoadJob?.cancel()
        lyricsLoadJob = viewModelScope.launch {
            _lyricsLoading.value = true
            if (!forceRefresh) _lyricsPayload.value = null
            val loaded = runCatching { lyricsRepository.getLyricsForTrack(track, forceRefresh = forceRefresh) }
                .getOrElse { LyricsPayload(trackId = track.id, found = false) }
            if (playbackState.value.currentTrack?.id == track.id) {
                _lyricsPayload.value = loaded
                _lyricsLoading.value = false
            }
        }
    }

    fun refreshLyrics() {
        val track = playbackState.value.currentTrack ?: return
        loadLyricsFor(track, forceRefresh = true)
    }

    fun toggleKaraoke() {
        val next = !karaokeEnabled.value
        viewModelScope.launch { userPreferencesStore.setKaraokeEnabled(next) }
    }

    fun adjustLyricsOffset(deltaSec: Float) {
        val current = _lyricsPayload.value ?: return
        val nextOffset = (round((current.offsetSec + deltaSec) * 20f) / 20f).coerceIn(-45f, 45f)
        _lyricsPayload.value = current.copy(offsetSec = nextOffset)
        viewModelScope.launch {
            lyricsRepository.setOffsetSec(current.trackId, nextOffset)
        }
    }

    fun anchorLyricLineToPosition(lineTimeMs: Long, currentPositionMs: Long) {
        val current = _lyricsPayload.value ?: return
        val btMs = activeBtLyricsLatencyMs.value.toLong()
        val nextOffset = LyricsSyncEngine.computeAnchorOffsetSec(
            currentPositionMs = currentPositionMs,
            lineTimeMs = lineTimeMs,
            autoOffsetSec = current.autoOffsetSec,
            btLatencyMs = btMs,
        )
        _lyricsPayload.value = current.copy(offsetSec = nextOffset)
        viewModelScope.launch {
            lyricsRepository.setOffsetSec(current.trackId, nextOffset)
            val total = nextOffset + current.autoOffsetSec
            playbackController.emitStatusToast(
                String.format(Locale.US, "Đã khớp nhịp lời (%+.2fs)", total),
            )
        }
    }

    fun resetLyricsOffset() {
        val current = _lyricsPayload.value ?: return
        _lyricsPayload.value = current.copy(offsetSec = 0f)
        viewModelScope.launch {
            lyricsRepository.setOffsetSec(current.trackId, 0f)
        }
    }

    fun searchLyricsCandidates(title: String, artist: String) {
        val track = playbackState.value.currentTrack ?: return
        lyricsSearchJob?.cancel()
        lyricsSearchJob = viewModelScope.launch {
            _lyricsSearching.value = true
            _lyricsCandidates.value = runCatching {
                lyricsRepository.searchCandidates(
                    title = title,
                    artist = artist,
                    durationSec = track.durationSec.takeIf { it > 0 },
                    videoId = track.videoId,
                )
            }.getOrDefault(emptyList())
            _lyricsSearching.value = false
        }
    }

    fun applyLyricsCandidate(candidate: LyricsCandidate) {
        val track = playbackState.value.currentTrack ?: return
        viewModelScope.launch {
            val applied = lyricsRepository.applyCandidate(track.id, candidate, track.durationSec)
            _lyricsPayload.value = applied
            playbackController.emitStatusToast("Đã áp dụng lời bài hát (${candidate.source.uppercase()})")
        }
    }

    fun saveCustomLyrics(rawText: String) {
        val track = playbackState.value.currentTrack ?: return
        viewModelScope.launch {
            val saved = lyricsRepository.saveCustomLyrics(track.id, rawText, track.durationSec)
            _lyricsPayload.value = saved
            playbackController.emitStatusToast("Đã lưu lời bài hát tùy chỉnh")
        }
    }

    fun clearCustomLyrics() {
        val track = playbackState.value.currentTrack ?: return
        viewModelScope.launch {
            _lyricsLoading.value = true
            val reloaded = lyricsRepository.clearCustomLyrics(track)
            _lyricsPayload.value = reloaded
            _lyricsLoading.value = false
            playbackController.emitStatusToast("Đã khôi phục lời tự động")
        }
    }

    fun toggleDownloadCurrentTrack() {
        val track = playbackState.value.currentTrack ?: return
        if (track.videoId.isNullOrBlank()) return
        val inProgress = activeDownloads.value[track.id]
        if (inProgress != null) {
            offlineDownloadManager.cancelDownload(track.id)
            playbackController.emitStatusToast("Đã hủy tải ${track.title}")
            return
        }
        if (track.id in downloadedTrackIds.value) {
            viewModelScope.launch {
                offlineDownloadManager.deleteDownload(track.id)
                playbackController.emitStatusToast("Đã xóa bản ngoại tuyến ${track.title}")
            }
        } else {
            offlineDownloadManager.downloadTrack(track)
            playbackController.emitStatusToast("Đang tải ngoại tuyến ${track.title}")
        }
    }

    fun togglePlayPause() = playbackController.togglePlayPause()
    fun retryCurrentTrack() = playbackController.retryCurrentTrack()
    fun skipNext() = playbackController.skipNext()
    fun skipPrevious() = playbackController.skipPrevious()
    fun seekTo(ms: Long) = playbackController.seekTo(ms)
    fun toggleShuffle() = playbackController.toggleShuffle()
    fun cycleRepeatMode() = playbackController.cycleRepeatMode()
    fun playQueueIndex(index: Int) = playbackController.playQueueIndex(index)
    fun removeFromQueue(index: Int) = playbackController.removeFromQueue(index)

    fun toggleLikeCurrent() {
        val track = playbackState.value.currentTrack ?: return
        viewModelScope.launch {
            val liked = libraryRepository.toggleLike(track)
            playbackController.emitStatusToast(
                if (liked) "Đã thích ${track.title}" else "Đã bỏ thích ${track.title}",
            )
        }
    }

    fun startRadioForCurrent() {
        val track = playbackState.value.currentTrack ?: return
        playbackController.startRadioFor(track, replaceQueue = false)
    }

    fun playNext(track: Track) = playbackController.addToQueueNext(track)
    fun addToQueue(track: Track) = playbackController.appendToQueue(listOf(track), "Đã thêm vào danh sách chờ")

    fun addTrackToPlaylist(playlistId: String, track: Track) {
        viewModelScope.launch {
            libraryRepository.addTrackToPlaylist(playlistId, track)
            playbackController.emitStatusToast("Đã thêm vào playlist")
        }
    }

    fun createPlaylistWithTrack(name: String, track: Track) {
        viewModelScope.launch {
            libraryRepository.createPlaylist(name, listOf(track))
            playbackController.emitStatusToast("Đã tạo playlist \"$name\"")
        }
    }
}
