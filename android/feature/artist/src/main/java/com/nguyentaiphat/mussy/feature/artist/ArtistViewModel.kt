package com.nguyentaiphat.mussy.feature.artist

import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.ArtistDurationBucket
import com.nguyentaiphat.mussy.core.model.ArtistTrackCategory
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilterState
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.ArtistTrackSortBy
import com.nguyentaiphat.mussy.core.model.FollowedArtist
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmArtistDetail
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.NetworkStatusMonitor
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ArtistUiState(
    val detail: YtmArtistDetail? = null,
    val heroVideoUrl: String? = null,
    val heroVideoEnabled: Boolean = true,
    val isLoading: Boolean = true,
    val error: String? = null,
    val filter: ArtistTrackFilterState = ArtistTrackFilterState(),
    val filteredTracks: List<Track> = emptyList(),
    val availableYears: List<String> = emptyList(),
    val activeFilterCount: Int = 0,
    val isFollowed: Boolean = false,
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class ArtistViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
    private val networkStatusMonitor: NetworkStatusMonitor,
) : ViewModel() {

    private val artistKey: String = safeDecodeNavArg(savedStateHandle.get<String>("artistId").orEmpty())
    private val artistFallbackName: String? = safeDecodeNavArg(savedStateHandle.get<String>("name").orEmpty())
        .takeIf { it.isNotBlank() }

    private val rawDetail = MutableStateFlow<YtmArtistDetail?>(null)
    private val heroVideoUrl = MutableStateFlow<String?>(null)
    private val heroVideoEnabled = MutableStateFlow(true)
    private val isLoading = MutableStateFlow(true)
    private val errorMsg = MutableStateFlow<String?>(null)
    private val filterState = MutableStateFlow(ArtistTrackFilterState())

    val playbackState = playbackController.state
    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())
    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val isFollowedFlow: StateFlow<Boolean> = rawDetail
        .flatMapLatest { detail ->
            val id = detail?.browseId
            if (id.isNullOrBlank()) flowOf(false) else libraryRepository.observeIsArtistFollowed(id)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    val uiState: StateFlow<ArtistUiState> = combine(
        rawDetail,
        heroVideoUrl,
        heroVideoEnabled,
        isLoading,
        errorMsg,
        filterState,
        likedTrackIds,
        isFollowedFlow,
    ) { values ->
        val detail = values[0] as YtmArtistDetail?
        val videoUrl = values[1] as String?
        val videoOn = values[2] as Boolean
        val loading = values[3] as Boolean
        val err = values[4] as String?
        val filter = values[5] as ArtistTrackFilterState
        @Suppress("UNCHECKED_CAST")
        val liked = values[6] as Set<String>
        val followed = values[7] as Boolean

        val allTracks = detail?.tracks.orEmpty()
        val filtered = if (detail != null) {
            ArtistTrackFilters.filterAndSort(allTracks, detail.name, filter, liked)
        } else {
            emptyList()
        }
        ArtistUiState(
            detail = detail,
            heroVideoUrl = videoUrl,
            heroVideoEnabled = videoOn,
            isLoading = loading,
            error = err,
            filter = filter,
            filteredTracks = filtered,
            availableYears = ArtistTrackFilters.extractAvailableYears(allTracks),
            activeFilterCount = ArtistTrackFilters.countActiveFilters(filter),
            isFollowed = followed,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ArtistUiState())

    init {
        load()
        viewModelScope.launch {
            var wasOffline = !networkStatusMonitor.isOnline
            networkStatusMonitor.status.collect { net ->
                if (!net.isOnline) {
                    wasOffline = true
                } else if (wasOffline) {
                    wasOffline = false
                    if (rawDetail.value == null && !isLoading.value) {
                        load()
                    }
                }
            }
        }
    }

    fun load() {
        if (artistKey.isBlank() && artistFallbackName.isNullOrBlank()) {
            isLoading.value = false
            errorMsg.value = "Thiếu thông tin nghệ sĩ"
            return
        }
        viewModelScope.launch {
            isLoading.value = true
            errorMsg.value = null
            val detail = ytmRepository.getArtistDetail(
                idOrName = artistKey.ifBlank { artistFallbackName.orEmpty() },
                fallbackName = artistFallbackName,
            )
            if (detail == null) {
                isLoading.value = false
                errorMsg.value = if (!networkStatusMonitor.isOnline) {
                    "Đang ngoại tuyến — bật mạng để xem hồ sơ nghệ sĩ"
                } else {
                    "Không tìm thấy hồ sơ nghệ sĩ trên YouTube Music"
                }
                return@launch
            }
            rawDetail.value = detail
            isLoading.value = false

            // Load optional silent looping hero MV stream in background
            val mvId = detail.heroVideoId
            if (!mvId.isNullOrBlank()) {
                val stream = ytmRepository.getHeroVideoStream(mvId)
                heroVideoUrl.value = stream
            }
        }
    }

    private fun safeDecodeNavArg(raw: String): String {
        val trimmed = raw.trim()
        if (!trimmed.contains('%')) return trimmed
        return runCatching { Uri.decode(trimmed) }.getOrDefault(trimmed).trim()
    }

    fun toggleHeroVideo() {
        heroVideoEnabled.value = !heroVideoEnabled.value
    }

    fun setCategory(category: ArtistTrackCategory) {
        filterState.update { it.copy(category = category) }
    }

    fun setSortBy(sortBy: ArtistTrackSortBy) {
        filterState.update { it.copy(sortBy = sortBy) }
    }

    fun setYear(year: String) {
        filterState.update { it.copy(year = year) }
    }

    fun setDurationBucket(bucket: ArtistDurationBucket) {
        filterState.update { it.copy(durationBucket = bucket) }
    }

    fun toggleLikedOnly() {
        filterState.update { it.copy(likedOnly = !it.likedOnly) }
    }

    fun setQuery(query: String) {
        filterState.update { it.copy(query = query) }
    }

    fun resetFilters() {
        filterState.value = ArtistTrackFilterState()
    }

    fun toggleFollow() {
        val detail = rawDetail.value ?: return
        viewModelScope.launch {
            val followed = libraryRepository.toggleFollowArtist(
                FollowedArtist(
                    artistId = detail.browseId,
                    name = detail.name,
                    avatarUrl = detail.avatarUrl,
                    subtitle = detail.subscriberCount,
                ),
            )
            playbackController.emitStatusToast(
                if (followed) "Đã theo dõi ${detail.name}" else "Đã bỏ theo dõi ${detail.name}",
            )
        }
    }

    fun playFiltered(startIndex: Int = 0) {
        val list = uiState.value.filteredTracks.ifEmpty { rawDetail.value?.tracks.orEmpty() }
        if (list.isNotEmpty()) playbackController.playQueue(list, startIndex)
    }

    fun shuffleFiltered() {
        val list = uiState.value.filteredTracks.ifEmpty { rawDetail.value?.tracks.orEmpty() }
        if (list.isNotEmpty()) playbackController.playShuffled(list)
    }

    fun startArtistRadio() {
        val seed = uiState.value.filteredTracks.firstOrNull { !it.videoId.isNullOrBlank() }
            ?: rawDetail.value?.tracks?.firstOrNull { !it.videoId.isNullOrBlank() }
            ?: return
        playbackController.startRadioFor(seed)
    }

    fun playNext(track: Track) = playbackController.addToQueueNext(track)
    fun addToQueue(track: Track) = playbackController.appendToQueue(listOf(track), "Đã thêm vào danh sách chờ")
    fun startRadio(track: Track) = playbackController.startRadioFor(track)

    fun toggleLike(track: Track) {
        viewModelScope.launch {
            val liked = libraryRepository.toggleLike(track)
            playbackController.emitStatusToast(if (liked) "Đã thích ${track.title}" else "Đã bỏ thích ${track.title}")
        }
    }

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
