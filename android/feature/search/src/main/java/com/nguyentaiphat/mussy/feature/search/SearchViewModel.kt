package com.nguyentaiphat.mussy.feature.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.FollowedArtist
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmRelatedArtist
import com.nguyentaiphat.mussy.core.ytmusic.CuratedFallbackCatalog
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
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Locale
import javax.inject.Inject

enum class SearchFilterTab {
    ALL,
    ARTISTS,
    SONGS,
}

data class SearchDiscoveryArtist(
    val id: String,
    val name: String,
    val subtitle: String,
    val avatarUrl: String?,
    val target: String,
    val isFollowed: Boolean = false,
)

data class SearchUiState(
    val query: String = "",
    val selectedTab: SearchFilterTab = SearchFilterTab.ALL,
    val isLoading: Boolean = false,
    val isLoadingMore: Boolean = false,
    val suggestions: List<String> = emptyList(),
    val artists: List<YtmRelatedArtist> = emptyList(),
    val tabArtists: List<YtmRelatedArtist> = emptyList(),
    val tracks: List<Track> = emptyList(),
    val continuation: String? = null,
    val errorMessage: String? = null,
    val browseGenres: List<GenreItem> = CuratedFallbackCatalog.onboardingGenres,
    val trendingKeywords: List<String> = DEFAULT_TRENDING_KEYWORDS,
    val quickPlayTracks: List<Track> = CuratedFallbackCatalog.vietnameseSection.tracks.take(6),
) {
    companion object {
        val DEFAULT_TRENDING_KEYWORDS: List<String> = listOf(
            "nếu lúc đó",
            "Sơn Tùng M-TP",
            "Đừng Làm Trái Tim Anh Đau",
            "HIEUTHUHAI",
            "Vũ.",
            "SOOBIN",
            "tlinh",
            "Lofi chill học bài",
            "MCK",
            "Wren Evans",
            "Ballad buồn",
            "Acoustic Việt",
        )
    }
}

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

    val recentlyPlayed: StateFlow<List<Track>> = libraryRepository.observeRecentlyPlayed(limit = 10)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val discoveryArtists: StateFlow<List<SearchDiscoveryArtist>> = libraryRepository
        .observeFollowedArtists()
        .map { followed -> mergeDiscoveryArtists(followed) }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            mergeDiscoveryArtists(emptyList()),
        )

    private var searchJob: Job? = null
    private var suggestionJob: Job? = null

    init {
        loadDiscoveryFeed()
    }

    private fun loadDiscoveryFeed() {
        viewModelScope.launch {
            val catalog = runCatching { ytmRepository.getExploreCatalog() }.getOrNull() ?: return@launch
            val liveTrending = catalog.trendingTracks.take(8)
            val dynamicKeywords = buildTrendingKeywords(liveTrending)
            _uiState.update { state ->
                state.copy(
                    trendingKeywords = dynamicKeywords,
                    quickPlayTracks = if (liveTrending.isNotEmpty()) liveTrending.take(6) else state.quickPlayTracks,
                )
            }
        }
    }

    fun selectTab(tab: SearchFilterTab) {
        _uiState.update { it.copy(selectedTab = tab) }
    }

    fun onQueryChanged(newQuery: String) {
        _uiState.update { it.copy(query = newQuery) }
        searchJob?.cancel()
        suggestionJob?.cancel()
        val trimmed = newQuery.trim()
        if (trimmed.isEmpty()) {
            _uiState.update {
                it.copy(
                    selectedTab = SearchFilterTab.ALL,
                    isLoading = false,
                    isLoadingMore = false,
                    suggestions = emptyList(),
                    artists = emptyList(),
                    tabArtists = emptyList(),
                    tracks = emptyList(),
                    continuation = null,
                    errorMessage = null,
                )
            }
            return
        }
        suggestionJob = viewModelScope.launch {
            delay(140L)
            val liveSuggestions = ytmRepository.getSearchSuggestions(trimmed)
            _uiState.update { state ->
                if (state.query.trim() == trimmed) {
                    state.copy(
                        suggestions = liveSuggestions.filterNot {
                            it.equals(trimmed, ignoreCase = true)
                        }.take(6),
                    )
                } else {
                    state
                }
            }
        }
        searchJob = viewModelScope.launch {
            delay(320L)
            executeSearch(trimmed, saveHistory = false)
        }
    }

    fun submitSearch(rawQuery: String = _uiState.value.query) {
        val trimmed = rawQuery.trim()
        if (trimmed.isEmpty()) return
        searchJob?.cancel()
        suggestionJob?.cancel()
        _uiState.update { it.copy(query = trimmed, suggestions = emptyList()) }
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

    fun playTracks(tracks: List<Track>, index: Int) {
        if (index in tracks.indices) {
            playbackController.playQueue(tracks, index)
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

    private fun mergeDiscoveryArtists(followed: List<FollowedArtist>): List<SearchDiscoveryArtist> {
        val out = mutableListOf<SearchDiscoveryArtist>()
        val seenNames = HashSet<String>()

        for (artist in followed) {
            val clean = artist.name.trim()
            if (clean.isEmpty()) continue
            val norm = ArtistTrackFilters.normalizeVietnamese(clean)
            if (!seenNames.add(norm)) continue
            out += SearchDiscoveryArtist(
                id = "followed_${artist.artistId}",
                name = clean,
                subtitle = artist.subtitle?.takeIf { it.isNotBlank() } ?: "Đang theo dõi",
                avatarUrl = artist.avatarUrl,
                target = artist.artistId.takeIf { it.isNotBlank() } ?: clean,
                isFollowed = true,
            )
        }

        for (artist in CuratedFallbackCatalog.featuredArtists) {
            val norm = ArtistTrackFilters.normalizeVietnamese(artist.name)
            if (!seenNames.add(norm)) continue
            out += SearchDiscoveryArtist(
                id = "curated_${artist.browseId}",
                name = artist.name,
                subtitle = artist.subtitle,
                avatarUrl = artist.avatarUrl,
                target = artist.browseId,
                isFollowed = false,
            )
        }
        return out.take(14)
    }

    private fun buildTrendingKeywords(liveTracks: List<Track>): List<String> {
        val out = mutableListOf<String>()
        val seen = HashSet<String>()

        fun addKeyword(raw: String) {
            val clean = raw.trim()
            if (clean.length !in 2..36) return
            if (seen.add(clean.lowercase(Locale.ROOT))) {
                out += clean
            }
        }

        // Seed 3 live chart track titles first so hot queries stay fresh.
        liveTracks.take(4).forEach { track ->
            val shortTitle = track.title
                .substringBefore(" (")
                .substringBefore(" - ")
                .trim()
            if (shortTitle.length in 3..32) {
                addKeyword(shortTitle)
            }
        }

        SearchUiState.DEFAULT_TRENDING_KEYWORDS.forEach(::addKeyword)
        return out.take(12)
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
