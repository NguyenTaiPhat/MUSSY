package com.nguyentaiphat.mussy.feature.artist

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class PlaylistDetailUiState(
    val id: String = "",
    val title: String = "Playlist",
    val subtitle: String? = null,
    val coverUrls: List<String> = emptyList(),
    val tracks: List<Track> = emptyList(),
    val isLocal: Boolean = false,
    val isLoading: Boolean = true,
    val error: String? = null,
)

@HiltViewModel
class PlaylistDetailViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
) : ViewModel() {

    private val playlistId: String = savedStateHandle.get<String>("playlistId").orEmpty()
    private val isLocal: Boolean = savedStateHandle.get<Boolean>("isLocal") ?: false
    private val fallbackTitle: String? = savedStateHandle.get<String>("title")?.takeIf { it.isNotBlank() }
    private val fallbackCover: String? = savedStateHandle.get<String>("cover")?.takeIf { it.isNotBlank() }

    private val remoteState = MutableStateFlow(
        PlaylistDetailUiState(
            id = playlistId,
            title = fallbackTitle ?: "Playlist",
            coverUrls = listOfNotNull(fallbackCover),
            isLocal = isLocal,
            isLoading = !isLocal,
        ),
    )

    val playbackState = playbackController.state
    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())
    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val uiState: StateFlow<PlaylistDetailUiState> = if (isLocal) {
        combine(
            libraryRepository.observeLocalPlaylist(playlistId),
            libraryRepository.observePlaylistTracks(playlistId),
        ) { pl, tracks ->
            PlaylistDetailUiState(
                id = playlistId,
                title = pl?.name ?: fallbackTitle ?: "Playlist",
                subtitle = "${tracks.size} bài hát • Playlist cá nhân",
                coverUrls = pl?.coverUrls.orEmpty().ifEmpty { tracks.mapNotNull { it.coverUrl }.distinct().take(4) },
                tracks = tracks,
                isLocal = true,
                isLoading = false,
                error = if (pl == null) "Playlist đã bị xóa" else null,
            )
        }.stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            PlaylistDetailUiState(id = playlistId, title = fallbackTitle ?: "Playlist", isLocal = true, isLoading = true),
        )
    } else {
        remoteState
    }

    init {
        if (!isLocal) {
            loadRemote()
        }
    }

    fun loadRemote() {
        if (isLocal || playlistId.isBlank()) return
        viewModelScope.launch {
            remoteState.value = remoteState.value.copy(isLoading = true, error = null)
            val detail = ytmRepository.getPlaylistDetail(playlistId, fallbackTitle, fallbackCover)
            if (detail == null) {
                remoteState.value = remoteState.value.copy(
                    isLoading = false,
                    error = "Không tải được playlist từ YouTube Music",
                )
            } else {
                remoteState.value = PlaylistDetailUiState(
                    id = detail.id,
                    title = detail.title,
                    subtitle = detail.subtitle ?: "${detail.tracks.size} bài hát • YouTube Music",
                    coverUrls = listOfNotNull(detail.coverUrl).ifEmpty {
                        detail.tracks.mapNotNull { it.coverUrl }.distinct().take(4)
                    },
                    tracks = detail.tracks,
                    isLocal = false,
                    isLoading = false,
                )
            }
        }
    }

    fun playAll(startIndex: Int = 0) {
        val tracks = uiState.value.tracks
        if (tracks.isNotEmpty()) playbackController.playQueue(tracks, startIndex)
    }

    fun shuffleAll() {
        val tracks = uiState.value.tracks
        if (tracks.isNotEmpty()) playbackController.playShuffled(tracks)
    }

    fun renameLocalPlaylist(newName: String) {
        if (!isLocal) return
        viewModelScope.launch {
            libraryRepository.renamePlaylist(playlistId, newName)
            playbackController.emitStatusToast("Đã đổi tên playlist")
        }
    }

    fun deleteLocalPlaylist(onDeleted: () -> Unit) {
        if (!isLocal) return
        viewModelScope.launch {
            libraryRepository.deletePlaylist(playlistId)
            playbackController.emitStatusToast("Đã xóa playlist")
            onDeleted()
        }
    }

    fun removeTrack(trackId: String) {
        if (!isLocal) return
        viewModelScope.launch {
            libraryRepository.removeTrackFromPlaylist(playlistId, trackId)
        }
    }

    fun moveTrack(fromIdx: Int, toIdx: Int) {
        if (!isLocal) return
        viewModelScope.launch {
            libraryRepository.moveTrackInPlaylist(playlistId, fromIdx, toIdx)
        }
    }

    fun saveRemoteAsLocalPlaylist() {
        val st = uiState.value
        if (st.tracks.isEmpty()) return
        viewModelScope.launch {
            libraryRepository.createPlaylist(st.title, st.tracks)
            playbackController.emitStatusToast("Đã lưu \"${st.title}\" vào Playlist cá nhân")
        }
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

    fun addTrackToPlaylist(targetPlaylistId: String, track: Track) {
        viewModelScope.launch {
            libraryRepository.addTrackToPlaylist(targetPlaylistId, track)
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
