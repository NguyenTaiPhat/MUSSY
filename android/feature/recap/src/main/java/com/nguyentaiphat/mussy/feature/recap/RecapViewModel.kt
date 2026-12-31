package com.nguyentaiphat.mussy.feature.recap

import android.content.Context
import android.content.Intent
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.dao.LibraryDao
import com.nguyentaiphat.mussy.core.database.dao.ListeningEventDao
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.Track
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import javax.inject.Inject

@HiltViewModel
class RecapViewModel @Inject constructor(
    private val listeningEventDao: ListeningEventDao,
    private val libraryDao: LibraryDao,
    dspPreferencesStore: DspPreferencesStore,
    private val playbackController: PlaybackController,
    private val posterExporter: RecapPosterExporter,
    private val json: Json,
) : ViewModel() {

    private val _selectedRange = MutableStateFlow(RecapRange.LAST_30_DAYS)
    val selectedRange: StateFlow<RecapRange> = _selectedRange.asStateFlow()

    private val _isExporting = MutableStateFlow(false)
    val isExporting: StateFlow<Boolean> = _isExporting.asStateFlow()

    private val _exportBanner = MutableStateFlow<String?>(null)
    val exportBanner: StateFlow<String?> = _exportBanner.asStateFlow()

    private val dataFlow = combine(
        listeningEventDao.observeAllEvents(5_000),
        libraryDao.observeRecentlyPlayed(120),
        libraryDao.observeLikedTracks(),
    ) { events, recent, liked ->
        Triple(events, recent, liked)
    }

    val summary: StateFlow<RecapSummary> = combine(
        dataFlow,
        _selectedRange,
        dspPreferencesStore.dspSettings,
        dspPreferencesStore.smartAudioSettings,
    ) { (events, recent, liked), range, dsp, smart ->
        val records = events.map { ev ->
            ListeningRecord(
                trackId = ev.trackId,
                title = ev.title,
                artistName = ev.artistName,
                coverUrl = ev.coverUrl,
                videoId = ev.videoId,
                durationSec = ev.durationSec,
                listenedSec = ev.listenedSec,
                playedAtMs = ev.playedAtMs,
            )
        }
        val recentPairs = recent.mapNotNull { row ->
            runCatching { json.decodeFromString<Track>(row.trackJson) }.getOrNull()?.let { it to row.playCount }
        }
        val likedTracks = liked.mapNotNull { row ->
            runCatching { json.decodeFromString<Track>(row.trackJson) }.getOrNull()
        }
        RecapAnalytics.computeRecapSummary(
            events = records,
            fallbackRecent = recentPairs,
            fallbackLiked = likedTracks,
            range = range,
            dspSettings = dsp,
            smartAudioSettings = smart,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = RecapAnalytics.computeRecapSummary(
            events = emptyList(),
            fallbackRecent = emptyList(),
            fallbackLiked = emptyList(),
            range = RecapRange.LAST_30_DAYS,
            dspSettings = DspSettings(),
            smartAudioSettings = SmartAudioSettings(),
        ),
    )

    fun selectRange(range: RecapRange) {
        _selectedRange.value = range
    }

    fun playTopTrack(target: RecapTopTrack) {
        val current = summary.value.topTracks
        val playable = current.mapNotNull { item ->
            val vid = item.videoId ?: item.trackId.removePrefix("yt_").removePrefix("yt-").takeIf { it.length == 11 }
            if (vid.isNullOrBlank()) null
            else Track(
                id = item.trackId,
                title = item.title,
                artistName = item.artistName,
                durationSec = item.durationSec,
                coverUrl = item.coverUrl,
                videoId = vid,
                sourceType = AudioSourceType.YOUTUBE,
            )
        }
        if (playable.isEmpty()) return
        val startIdx = playable.indexOfFirst { it.id == target.trackId }.coerceAtLeast(0)
        playbackController.playQueue(playable, startIdx)
    }

    fun savePosterToGallery(isEnglish: Boolean) {
        if (_isExporting.value) return
        viewModelScope.launch {
            _isExporting.value = true
            val res = posterExporter.saveToGallery(summary.value, isEnglish)
            _isExporting.value = false
            _exportBanner.value = if (res.isSuccess) {
                if (isEnglish) "Saved Recap PNG to Pictures/Mussy" else "Đã lưu ảnh Recap PNG vào Pictures/Mussy"
            } else {
                res.exceptionOrNull()?.localizedMessage ?: "Export failed"
            }
        }
    }

    fun sharePoster(context: Context, isEnglish: Boolean) {
        if (_isExporting.value) return
        viewModelScope.launch {
            _isExporting.value = true
            val res = posterExporter.buildShareIntent(summary.value, isEnglish)
            _isExporting.value = false
            res.onSuccess { intent ->
                runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            }.onFailure { err ->
                _exportBanner.value = err.localizedMessage ?: "Share failed"
            }
        }
    }

    fun clearHistory() {
        viewModelScope.launch {
            listeningEventDao.clearAllEvents()
            _exportBanner.value = "Đã đặt lại thống kê nghe nhạc cục bộ"
        }
    }

    fun dismissBanner() {
        _exportBanner.value = null
    }
}
