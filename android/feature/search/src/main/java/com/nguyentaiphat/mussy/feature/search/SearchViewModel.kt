package com.nguyentaiphat.mussy.feature.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.FollowedArtist
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.UserTasteProfile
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
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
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
    val hasPersonalTaste: Boolean = false,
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
    private val userPreferencesStore: UserPreferencesStore,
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

    val recentlyPlayed: StateFlow<List<Track>> = libraryRepository.observeRecentlyPlayed(limit = 12)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val discoveryArtists: StateFlow<List<SearchDiscoveryArtist>> = combine(
        libraryRepository.observeFollowedArtists(),
        userPreferencesStore.tasteProfile,
    ) { followed, profile ->
        mergeDiscoveryArtists(followed, profile)
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        mergeDiscoveryArtists(emptyList(), UserTasteProfile()),
    )

    private var searchJob: Job? = null
    private var suggestionJob: Job? = null
    private var tasteFetchJob: Job? = null

    private var currentProfile: UserTasteProfile = UserTasteProfile()
    private var tailoredTracks: List<Track> = emptyList()
    private var liveTrendingTracks: List<Track> = emptyList()
    private var likedTracksSnapshot: List<Track> = emptyList()
    private var recentTracksSnapshot: List<Track> = emptyList()
    private var lastTailoredStamp: Long = -1L

    init {
        viewModelScope.launch {
            combine(
                userPreferencesStore.tasteProfile.distinctUntilChanged(),
                libraryRepository.observeLikedTracks(),
                libraryRepository.observeRecentlyPlayed(limit = 20),
            ) { profile, liked, recent ->
                Triple(profile, liked, recent)
            }.collect { (profile, liked, recent) ->
                val profileChanged = profile.updatedAtMs != lastTailoredStamp
                currentProfile = profile
                likedTracksSnapshot = liked
                recentTracksSnapshot = recent
                recomputePersonalizedDiscovery()

                if (profile.hasPreferences() && profileChanged) {
                    fetchTailoredCandidates(profile)
                } else if (!profile.hasPreferences()) {
                    tailoredTracks = emptyList()
                    lastTailoredStamp = profile.updatedAtMs
                    recomputePersonalizedDiscovery()
                }
            }
        }
        loadExploreSeedFeed()
    }

    private fun fetchTailoredCandidates(profile: UserTasteProfile) {
        tasteFetchJob?.cancel()
        tasteFetchJob = viewModelScope.launch {
            val fetched = runCatching {
                ytmRepository.fetchTailoredQuickPickCandidates(profile)
            }.getOrDefault(emptyList())
            if (currentProfile.updatedAtMs == profile.updatedAtMs) {
                tailoredTracks = fetched
                lastTailoredStamp = profile.updatedAtMs
                recomputePersonalizedDiscovery()
            }
        }
    }

    private fun loadExploreSeedFeed() {
        viewModelScope.launch {
            val catalog = runCatching { ytmRepository.getExploreCatalog() }.getOrNull() ?: return@launch
            liveTrendingTracks = catalog.trendingTracks.take(16)
            recomputePersonalizedDiscovery()
        }
    }

    private fun recomputePersonalizedDiscovery() {
        val profile = currentProfile
        val hasTaste = profile.hasPreferences()

        // Build personalized Quick Play strictly from chosen taste + likes + listening history
        // (falls back cleanly to live trending only when user has zero taste & zero listening history).
        val effectiveProfile = if (hasTaste) {
            profile
        } else {
            val seedHistory = (likedTracksSnapshot.take(4) + recentTracksSnapshot.take(4))
                .distinctBy { it.videoId ?: it.id }
            if (seedHistory.isNotEmpty()) {
                UserTasteProfile(
                    completed = false,
                    favoriteArtistNames = seedHistory.map { it.artistName }.distinct().take(6),
                    favoriteTracks = seedHistory.take(5),
                )
            } else {
                profile
            }
        }

        val candidates = buildList {
            addAll(tailoredTracks)
            addAll(likedTracksSnapshot.take(12))
            addAll(recentTracksSnapshot.take(12))
            addAll(liveTrendingTracks)
            addAll(CuratedFallbackCatalog.allCuratedTracks)
        }

        val quickPlay = TasteQuickPicksRanker.buildQuickPicks(
            profile = effectiveProfile,
            candidateTracks = candidates,
            limit = 8,
        )

        val preferredGenreSet = profile.favoriteGenreSlugs.map { it.lowercase(Locale.ROOT) }.toSet()
        val orderedGenres = if (preferredGenreSet.isNotEmpty()) {
            val all = CuratedFallbackCatalog.onboardingGenres
            all.filter { it.slug.lowercase(Locale.ROOT) in preferredGenreSet } +
                all.filterNot { it.slug.lowercase(Locale.ROOT) in preferredGenreSet }
        } else {
            CuratedFallbackCatalog.onboardingGenres
        }

        val keywords = buildPersonalizedKeywords(profile, quickPlay, liveTrendingTracks)

        _uiState.update { state ->
            state.copy(
                hasPersonalTaste = hasTaste,
                browseGenres = orderedGenres,
                trendingKeywords = keywords,
                quickPlayTracks = quickPlay.ifEmpty { state.quickPlayTracks },
            )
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

    private fun mergeDiscoveryArtists(
        followed: List<FollowedArtist>,
        profile: UserTasteProfile,
    ): List<SearchDiscoveryArtist> {
        val out = mutableListOf<SearchDiscoveryArtist>()
        val seenNames = HashSet<String>()
        val curatedById = CuratedFallbackCatalog.featuredArtists.associateBy { it.browseId }
        val curatedByNorm = CuratedFallbackCatalog.featuredArtists.associateBy {
            ArtistTrackFilters.normalizeVietnamese(it.name)
        }

        // 1. User's chosen favorite artists from Taste Onboarding come first
        profile.favoriteArtistNames.forEachIndexed { idx, rawName ->
            val clean = rawName.trim()
            if (clean.isEmpty()) return@forEachIndexed
            val norm = ArtistTrackFilters.normalizeVietnamese(clean)
            if (!seenNames.add(norm)) return@forEachIndexed
            val artistId = profile.favoriteArtistIds.getOrNull(idx)?.takeIf { it.isNotBlank() }
            val known = artistId?.let { curatedById[it] } ?: curatedByNorm[norm]
            val trackAvatar = profile.favoriteTracks.firstOrNull {
                ArtistTrackFilters.normalizeVietnamese(it.artistName).contains(norm)
            }?.coverUrl
            out += SearchDiscoveryArtist(
                id = "taste_${artistId ?: norm}",
                name = known?.name ?: clean,
                subtitle = known?.subtitle ?: "Gu của bạn",
                avatarUrl = known?.avatarUrl ?: trackAvatar,
                target = artistId ?: known?.browseId ?: clean,
                isFollowed = true,
            )
        }

        // 2. Followed artists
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

        // 3. Curated featured artists ranked by user taste
        val rankedCurated = TasteQuickPicksRanker.rankArtistsForProfile(
            profile = profile,
            artists = CuratedFallbackCatalog.featuredArtists,
            getId = { it.browseId },
            getName = { it.name },
        )
        for (artist in rankedCurated) {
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

    private fun buildPersonalizedKeywords(
        profile: UserTasteProfile,
        quickPlay: List<Track>,
        liveTracks: List<Track>,
    ): List<String> {
        val out = mutableListOf<String>()
        val seen = HashSet<String>()

        fun addKeyword(raw: String) {
            val clean = raw.trim()
            if (clean.length !in 2..36) return
            if (seen.add(clean.lowercase(Locale.ROOT))) {
                out += clean
            }
        }

        // Prioritize user's chosen favorite artists & genres first
        profile.favoriteArtistNames.take(4).forEach(::addKeyword)
        profile.favoriteGenreSlugs.take(2).forEach { slug ->
            CuratedFallbackCatalog.onboardingGenres
                .firstOrNull { it.slug.equals(slug, ignoreCase = true) }
                ?.name
                ?.let(::addKeyword)
        }
        quickPlay.take(3).forEach { track ->
            val shortTitle = track.title
                .substringBefore(" (")
                .substringBefore(" - ")
                .trim()
            if (shortTitle.length in 3..32) addKeyword(shortTitle)
        }

        liveTracks.take(3).forEach { track ->
            val shortTitle = track.title
                .substringBefore(" (")
                .substringBefore(" - ")
                .trim()
            if (shortTitle.length in 3..32) addKeyword(shortTitle)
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
