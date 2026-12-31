package com.nguyentaiphat.mussy.feature.explore

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmHomeSection
import com.nguyentaiphat.mussy.core.ytmusic.CuratedFallbackCatalog
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ExploreUiState(
    val genres: List<GenreItem> = CuratedFallbackCatalog.seedGenres,
    val trendingTracks: List<Track> = emptyList(),
    val featuredSections: List<YtmHomeSection> = emptyList(),
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
)

@HiltViewModel
class ExploreViewModel @Inject constructor(
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ExploreUiState())
    val uiState: StateFlow<ExploreUiState> = _uiState.asStateFlow()

    val playbackState = playbackController.state
    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())
    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    init {
        refresh()
    }

    fun refresh(isPullRefresh: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = !isPullRefresh && it.trendingTracks.isEmpty(),
                    isRefreshing = isPullRefresh,
                )
            }
            val data = ytmRepository.getExploreCatalog()
            _uiState.update {
                it.copy(
                    genres = data.genres,
                    trendingTracks = data.trendingTracks,
                    featuredSections = data.featuredSections,
                    isLoading = false,
                    isRefreshing = false,
                )
            }
        }
    }

    fun playTrack(tracks: List<Track>, index: Int) = playbackController.playQueue(tracks, index)
    fun playNext(track: Track) = playbackController.addToQueueNext(track)
    fun addToQueue(track: Track) = playbackController.appendToQueue(listOf(track), "Đã thêm vào danh sách chờ")
    fun startRadio(track: Track) = playbackController.startRadioFor(track)

    fun toggleLike(track: Track) {
        viewModelScope.launch {
            val liked = libraryRepository.toggleLike(track)
            playbackController.emitStatusToast(
                if (liked) "Đã thích ${track.title}" else "Đã bỏ thích ${track.title}",
            )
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
