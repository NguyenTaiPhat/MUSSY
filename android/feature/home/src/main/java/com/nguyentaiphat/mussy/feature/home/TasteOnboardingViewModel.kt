package com.nguyentaiphat.mussy.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserTasteProfile
import com.nguyentaiphat.mussy.core.ytmusic.CuratedFallbackCatalog
import com.nguyentaiphat.mussy.core.ytmusic.FeaturedArtistItem
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class OnboardingStep(val index: Int) {
    ARTISTS(0),
    GENRES(1),
    SONGS(2),
}

data class OnboardingArtistOption(
    val id: String,
    val name: String,
    val subtitle: String,
    val avatarUrl: String,
)

data class TasteOnboardingUiState(
    val step: OnboardingStep = OnboardingStep.ARTISTS,
    val artistQuery: String = "",
    val isSearchingArtists: Boolean = false,
    val trendingArtists: List<OnboardingArtistOption> = CuratedFallbackCatalog.featuredArtists.map { it.toOption() },
    val searchedArtists: List<OnboardingArtistOption> = emptyList(),
    val selectedArtists: List<OnboardingArtistOption> = emptyList(),
    val genres: List<GenreItem> = CuratedFallbackCatalog.onboardingGenres,
    val selectedGenreSlugs: Set<String> = emptySet(),
    val songQuery: String = "",
    val isLoadingSongs: Boolean = false,
    val isSearchingSongs: Boolean = false,
    val candidateSongs: List<Track> = CuratedFallbackCatalog.allCuratedTracks,
    val searchedSongs: List<Track> = emptyList(),
    val selectedTracks: List<Track> = emptyList(),
    val limitHintMessage: String? = null,
    val isFinalizing: Boolean = false,
)

private fun FeaturedArtistItem.toOption(): OnboardingArtistOption = OnboardingArtistOption(
    id = browseId,
    name = name,
    subtitle = subtitle,
    avatarUrl = avatarUrl,
)

@HiltViewModel
class TasteOnboardingViewModel @Inject constructor(
    private val ytmRepository: YtmRepository,
    private val userPreferencesStore: UserPreferencesStore,
) : ViewModel() {

    private val _uiState = MutableStateFlow(TasteOnboardingUiState())
    val uiState: StateFlow<TasteOnboardingUiState> = _uiState.asStateFlow()

    private var artistSearchJob: Job? = null
    private var songSearchJob: Job? = null
    private var candidatesJob: Job? = null

    init {
        viewModelScope.launch {
            val saved = runCatching { userPreferencesStore.tasteProfile.first() }.getOrNull() ?: return@launch
            if (saved.hasPreferences()) {
                val baseById = CuratedFallbackCatalog.featuredArtists.associateBy { it.browseId }
                val restoredArtists = saved.favoriteArtistIds.mapIndexed { idx, id ->
                    val known = baseById[id]
                    if (known != null) {
                        known.toOption()
                    } else {
                        OnboardingArtistOption(
                            id = id,
                            name = saved.favoriteArtistNames.getOrElse(idx) { id },
                            subtitle = "Nghệ sĩ",
                            avatarUrl = "",
                        )
                    }
                }
                _uiState.update { st ->
                    st.copy(
                        selectedArtists = restoredArtists,
                        selectedGenreSlugs = saved.favoriteGenreSlugs.toSet(),
                        selectedTracks = saved.favoriteTracks.take(TasteQuickPicksRanker.MAX_FAVORITE_TRACKS),
                    )
                }
            }
        }
    }

    fun onArtistQueryChange(query: String) {
        _uiState.update { it.copy(artistQuery = query) }
        artistSearchJob?.cancel()
        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            _uiState.update { it.copy(isSearchingArtists = false, searchedArtists = emptyList()) }
            return
        }
        artistSearchJob = viewModelScope.launch {
            delay(280L)
            _uiState.update { it.copy(isSearchingArtists = true) }
            val found = runCatching {
                ytmRepository.searchTracks(query = trimmed, saveHistory = false).artists
            }.getOrDefault(emptyList())
            _uiState.update { st ->
                st.copy(
                    isSearchingArtists = false,
                    searchedArtists = found.map { a ->
                        OnboardingArtistOption(
                            id = a.browseId?.takeIf { it.isNotBlank() } ?: a.id,
                            name = a.name,
                            subtitle = a.subtitle?.takeIf { it.isNotBlank() } ?: "Nghệ sĩ",
                            avatarUrl = a.avatarUrl.orEmpty(),
                        )
                    },
                )
            }
        }
    }

    fun toggleArtist(artist: OnboardingArtistOption) {
        _uiState.update { st ->
            val exists = st.selectedArtists.any { it.id == artist.id }
            val next = if (exists) {
                st.selectedArtists.filterNot { it.id == artist.id }
            } else {
                st.selectedArtists + artist
            }
            st.copy(selectedArtists = next)
        }
    }

    fun toggleGenre(slug: String) {
        _uiState.update { st ->
            val next = if (slug in st.selectedGenreSlugs) {
                st.selectedGenreSlugs - slug
            } else {
                st.selectedGenreSlugs + slug
            }
            st.copy(selectedGenreSlugs = next)
        }
    }

    fun onSongQueryChange(query: String) {
        _uiState.update { it.copy(songQuery = query, limitHintMessage = null) }
        songSearchJob?.cancel()
        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            _uiState.update { it.copy(isSearchingSongs = false, searchedSongs = emptyList()) }
            return
        }
        songSearchJob = viewModelScope.launch {
            delay(280L)
            _uiState.update { it.copy(isSearchingSongs = true) }
            val found = runCatching {
                ytmRepository.searchTracks(query = trimmed, saveHistory = false).tracks
            }.getOrDefault(emptyList())
            _uiState.update { it.copy(isSearchingSongs = false, searchedSongs = found) }
        }
    }

    fun toggleTrack(track: Track) {
        _uiState.update { st ->
            val exists = st.selectedTracks.any { it.id == track.id }
            if (exists) {
                st.copy(
                    selectedTracks = st.selectedTracks.filterNot { it.id == track.id },
                    limitHintMessage = null,
                )
            } else if (st.selectedTracks.size >= TasteQuickPicksRanker.MAX_FAVORITE_TRACKS) {
                st.copy(limitHintMessage = "Tối đa ${TasteQuickPicksRanker.MAX_FAVORITE_TRACKS} bài — bỏ chọn 1 bài nếu muốn đổi")
            } else {
                st.copy(
                    selectedTracks = st.selectedTracks + track,
                    limitHintMessage = null,
                )
            }
        }
    }

    fun nextStep() {
        val current = _uiState.value.step
        when (current) {
            OnboardingStep.ARTISTS -> _uiState.update { it.copy(step = OnboardingStep.GENRES) }
            OnboardingStep.GENRES -> {
                _uiState.update { it.copy(step = OnboardingStep.SONGS) }
                refreshSongCandidates()
            }
            OnboardingStep.SONGS -> Unit
        }
    }

    fun prevStep(): Boolean {
        val current = _uiState.value.step
        return when (current) {
            OnboardingStep.ARTISTS -> false
            OnboardingStep.GENRES -> {
                _uiState.update { it.copy(step = OnboardingStep.ARTISTS) }
                true
            }
            OnboardingStep.SONGS -> {
                _uiState.update { it.copy(step = OnboardingStep.GENRES, limitHintMessage = null) }
                true
            }
        }
    }

    private fun refreshSongCandidates() {
        val snapshot = _uiState.value
        val artistNames = snapshot.selectedArtists.map { it.name }
        val genreSlugs = snapshot.selectedGenreSlugs.toList()

        // Immediately surface curated matches first so Step 3 never feels blank
        val instantPreview = TasteQuickPicksRanker.buildQuickPicks(
            profile = UserTasteProfile(
                favoriteArtistIds = snapshot.selectedArtists.map { it.id },
                favoriteArtistNames = artistNames,
                favoriteGenreSlugs = genreSlugs,
                favoriteTracks = snapshot.selectedTracks,
            ),
            candidateTracks = CuratedFallbackCatalog.allCuratedTracks,
            limit = 30,
        )
        _uiState.update { it.copy(candidateSongs = instantPreview, isLoadingSongs = true) }

        candidatesJob?.cancel()
        candidatesJob = viewModelScope.launch {
            val fetched = runCatching {
                ytmRepository.fetchOnboardingSongCandidates(artistNames, genreSlugs)
            }.getOrDefault(instantPreview)
            _uiState.update { st ->
                st.copy(
                    isLoadingSongs = false,
                    candidateSongs = fetched.ifEmpty { instantPreview },
                )
            }
        }
    }

    fun completeOnboarding(onDone: () -> Unit) {
        val st = _uiState.value
        if (st.isFinalizing || st.selectedTracks.size < TasteQuickPicksRanker.MIN_FAVORITE_TRACKS) return

        viewModelScope.launch {
            _uiState.update { it.copy(isFinalizing = true) }
            val profile = UserTasteProfile(
                completed = true,
                favoriteArtistIds = st.selectedArtists.map { it.id },
                favoriteArtistNames = st.selectedArtists.map { it.name },
                favoriteGenreSlugs = st.selectedGenreSlugs.toList(),
                favoriteTrackIds = st.selectedTracks.map { it.id },
                favoriteTracks = st.selectedTracks.take(TasteQuickPicksRanker.MAX_FAVORITE_TRACKS),
                updatedAtMs = System.currentTimeMillis(),
            )
            userPreferencesStore.saveTasteProfile(profile)
            delay(620L)
            _uiState.update { it.copy(isFinalizing = false) }
            onDone()
        }
    }

    fun skipOnboarding(onDone: () -> Unit) {
        if (_uiState.value.isFinalizing) return
        viewModelScope.launch {
            val existing = runCatching { userPreferencesStore.tasteProfile.first() }.getOrNull()
            val toSave = if (existing != null && existing.hasPreferences()) {
                existing.copy(completed = true)
            } else {
                UserTasteProfile(completed = true, updatedAtMs = System.currentTimeMillis())
            }
            userPreferencesStore.saveTasteProfile(toSave)
            onDone()
        }
    }
}
