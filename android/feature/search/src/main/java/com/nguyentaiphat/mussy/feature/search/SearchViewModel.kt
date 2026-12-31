package com.nguyentaiphat.mussy.feature.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmRelatedArtist
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class SearchFilterTab {
    ALL,
    ARTISTS,
    SONGS,
}

data class SearchUiState(
    val query: String = "",
    val selectedTab: SearchFilterTab = SearchFilterTab.ALL,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val artists: List<YtmRelatedArtist> = emptyList(),
    val tabArtists: List<YtmRelatedArtist> = emptyList(),
    val tracks: List<Track> = emptyList(),
    val continuation: String? = null,
    val errorMessage: String? = null,
)

@HiltViewModel
class SearchViewModel @Inject constructor(
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
) : ViewModel() {

    private val _uiState = MutableStateFlow(SearchUiState())
    val uiState: StateFlow<SearchUiState> = _uiState.asStateFlow()

    val playbackState = playbackController.state
    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())
    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val history: StateFlow<List<String>> = ytmRepository.observeSearchHistory()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private var searchJob: Job? = null

    fun selectTab(tab: SearchFilterTab) {
        _uiState.update { it.copy(selectedTab = tab) }
    }

    fun onQueryChanged(newQuery: String) {
        _uiState.update { it.copy(query = newQuery) }
        searchJob?.cancel()
        if (newQuery.trim().isEmpty()) {
            _uiState.update {
                it.copy(
                    selectedTab = SearchFilterTab.ALL,
                    isLoading = false,
                    isLoadingMore = false,
                    artists = emptyList(),
                    tabArtists = emptyList(),
                    tracks = emptyList(),
                    continuation = null,
                    errorMessage = null,
                )
            }
            return
        }
        searchJob = viewModelScope.launch {
            delay(320L)
            executeSearch(newQuery.trim(), saveHistory = false)
        }
    }

    fun submitSearch(rawQuery: String = _uiState.value.query) {
        val trimmed = rawQuery.trim()
        if (trimmed.isEmpty()) return
        searchJob?.cancel()
        _uiState.update { it.copy(query = trimmed) }
        searchJob = viewModelScope.launch {
            executeSearch(trimmed, saveHistory = true)
        }
    }

    private suspend fun executeSearch(query: String, saveHistory: Boolean) {
        _uiState.update { it.copy(isLoading = true, errorMessage = null) }
        val result = runCatching {
            ytmRepository.searchTracks(query = query, continuation = null, saveHistory = saveHistory)
        }
        result.fold(
            onSuccess = { page ->
                val mergedTabArtists = buildArtistsTabList(page.artists, page.tracks)
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        artists = page.artists,
                        tabArtists = mergedTabArtists,
                        tracks = page.tracks,
                        continuation = page.continuation,
                        errorMessage = null,
                    )
                }
            },
            onFailure = { err ->
                if (err is CancellationException) throw err
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = err.localizedMessage ?: "Lỗi tìm kiếm YouTube Music",
                    )
                }
            },
        )
    }

    fun loadMore() {
        val current = _uiState.value
        val token = current.continuation ?: return
        if (current.isLoading || current.isLoadingMore) return

        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingMore = true) }
            val result = runCatching {
                ytmRepository.searchTracks(query = current.query, continuation = token)
            }
            result.fold(
                onSuccess = { page ->
                    _uiState.update { prev ->
                        val existingIds = prev.tracks.mapTo(HashSet()) { it.id }
                        val mergedTracks = prev.tracks + page.tracks.filter { existingIds.add(it.id) }
                        prev.copy(
                            isLoadingMore = false,
                            tracks = mergedTracks,
                            tabArtists = buildArtistsTabList(prev.artists, mergedTracks),
                            continuation = page.continuation,
                        )
                    }
                },
                onFailure = { err ->
                    if (err is CancellationException) throw err
                    _uiState.update { it.copy(isLoadingMore = false) }
                },
            )
        }
    }

    fun playResultAt(index: Int) {
        val list = _uiState.value.tracks
        if (index in list.indices) {
            playbackController.playQueue(list, index)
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

    fun deleteHistoryItem(query: String) {
        viewModelScope.launch { ytmRepository.removeSearchHistory(query) }
    }

    fun clearHistory() {
        viewModelScope.launch { ytmRepository.clearSearchHistory() }
    }

    private fun buildArtistsTabList(
        directArtists: List<YtmRelatedArtist>,
        tracks: List<Track>,
    ): List<YtmRelatedArtist> {
        val out = mutableListOf<YtmRelatedArtist>()
        val seenIds = HashSet<String>()
        val seenNormNames = HashSet<String>()

        for (artist in directArtists) {
            val norm = ArtistTrackFilters.normalizeVietnamese(artist.name)
            if (seenIds.add(artist.id)) {
                if (norm.isNotEmpty()) seenNormNames.add(norm)
                out += artist
            }
        }

        for (track in tracks) {
            if (out.size >= 20) break
            val name = track.artistName.trim()
            if (name.isEmpty() || name.equals("Unknown Artist", ignoreCase = true) || name.equals("YouTube Music", ignoreCase = true)) {
                continue
            }
            val norm = ArtistTrackFilters.normalizeVietnamese(name)
            val id = track.artistId?.takeIf { it.startsWith("UC") } ?: "name:$norm"
            if (norm in seenNormNames || !seenIds.add(id)) continue
            seenNormNames.add(norm)
            out += YtmRelatedArtist(
                id = id,
                name = name,
                subtitle = null,
                avatarUrl = track.coverUrl,
                browseId = track.artistId?.takeIf { it.startsWith("UC") },
            )
        }
        return out
    }
}
