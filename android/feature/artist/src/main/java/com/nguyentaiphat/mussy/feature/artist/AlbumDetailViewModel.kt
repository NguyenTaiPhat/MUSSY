package com.nguyentaiphat.mussy.feature.artist

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.SavedAlbum
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmAlbumDetail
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

data class AlbumDetailUiState(
    val detail: YtmAlbumDetail? = null,
    val isLoading: Boolean = true,
    val error: String? = null,
)

@HiltViewModel
class AlbumDetailViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
) : ViewModel() {

    private val browseId: String = savedStateHandle.get<String>("browseId").orEmpty()
    private val fallbackTitle: String? = savedStateHandle.get<String>("title")?.takeIf { it.isNotBlank() }
    private val fallbackArtist: String? = savedStateHandle.get<String>("artist")?.takeIf { it.isNotBlank() }
    private val fallbackCover: String? = savedStateHandle.get<String>("cover")?.takeIf { it.isNotBlank() }

    private val _uiState = MutableStateFlow(AlbumDetailUiState())
    val uiState: StateFlow<AlbumDetailUiState> = _uiState.asStateFlow()

    val playbackState = playbackController.state
    val isSaved: StateFlow<Boolean> = libraryRepository.observeIsAlbumSaved(browseId)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)
    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())
    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    init {
        load()
    }

    fun load() {
        if (browseId.isBlank()) {
            _uiState.update { it.copy(isLoading = false, error = "Thiếu mã album") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val result = ytmRepository.getAlbumDetail(
                browseId = browseId,
                fallbackTitle = fallbackTitle,
                fallbackArtist = fallbackArtist,
                fallbackCover = fallbackCover,
            )
            _uiState.update {
                it.copy(
                    detail = result,
                    isLoading = false,
                    error = if (result == null) "Không tải được nội dung album" else null,
                )
            }
        }
    }

    fun toggleSaveAlbum() {
        val detail = _uiState.value.detail ?: return
        viewModelScope.launch {
            val saved = libraryRepository.toggleSaveAlbum(
                SavedAlbum(
                    albumId = detail.browseId,
                    title = detail.title,
                    artistName = detail.artistName,
                    artistId = detail.artistId,
                    year = detail.year,
                    coverUrl = detail.coverUrl,
                    releaseType = detail.releaseType,
                ),
            )
            playbackController.emitStatusToast(
                if (saved) "Đã lưu album vào thư viện" else "Đã gỡ album khỏi thư viện",
            )
        }
    }

    fun playAll(startIndex: Int = 0) {
        val tracks = _uiState.value.detail?.tracks.orEmpty()
        if (tracks.isNotEmpty()) playbackController.playQueue(tracks, startIndex)
    }

    fun shuffleAll() {
        val tracks = _uiState.value.detail?.tracks.orEmpty()
        if (tracks.isNotEmpty()) playbackController.playShuffled(tracks)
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
