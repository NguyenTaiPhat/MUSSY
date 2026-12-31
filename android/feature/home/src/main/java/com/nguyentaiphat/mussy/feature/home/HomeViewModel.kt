package com.nguyentaiphat.mussy.feature.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserTasteProfile
import com.nguyentaiphat.mussy.core.model.YtmAccountStatus
import com.nguyentaiphat.mussy.core.model.YtmHomeSection
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class HomeUiState(
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
    val account: YtmAccountStatus = YtmAccountStatus(),
    val sections: List<YtmHomeSection> = emptyList(),
    val quickPicks: List<Track> = emptyList(),
    val tasteProfile: UserTasteProfile = UserTasteProfile(),
    val errorMessage: String? = null,
)

@HiltViewModel
class HomeViewModel @Inject constructor(
    private val ytmRepository: YtmRepository,
    private val playbackController: PlaybackController,
    private val userPreferencesStore: UserPreferencesStore,
) : ViewModel() {

    private val _uiState = MutableStateFlow(HomeUiState())
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    val playbackState = playbackController.state

    val themeMode: StateFlow<MussyThemeMode> = userPreferencesStore.themeMode
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), MussyThemeMode.DARK)

    val streamQuality: StateFlow<StreamQuality> = userPreferencesStore.streamQuality
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StreamQuality.HIGH_OPUS)

    private var rawSections: List<YtmHomeSection> = emptyList()
    private var tailoredTracks: List<Track> = emptyList()
    private var currentProfile: UserTasteProfile = UserTasteProfile()
    private var lastTailoredStamp: Long = -1L
    private var tasteFetchJob: Job? = null

    init {
        viewModelScope.launch {
            userPreferencesStore.tasteProfile
                .distinctUntilChanged()
                .collect { profile ->
                    currentProfile = profile
                    recomputePersonalizedFeed()
                    if (profile.completed && profile.hasPreferences() && profile.updatedAtMs != lastTailoredStamp) {
                        fetchTailoredQuickPicks(profile)
                    } else if (!profile.hasPreferences()) {
                        tailoredTracks = emptyList()
                        lastTailoredStamp = profile.updatedAtMs
                        recomputePersonalizedFeed()
                    }
                }
        }
        viewModelScope.launch {
            ytmRepository.authRevision.collect { rev ->
                refresh(initial = rev == 0)
            }
        }
    }

    fun refresh(initial: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = initial && it.sections.isEmpty(),
                    isRefreshing = !initial,
                    errorMessage = null,
                )
            }
            val (account, sectionsResult, fetchedTailored) = coroutineScope {
                val accJob = async {
                    runCatching { ytmRepository.getAccountStatus() }
                        .getOrDefault(YtmAccountStatus(authenticated = ytmRepository.hasSavedSession()))
                }
                val secJob = async { runCatching { ytmRepository.getHomeSections() } }
                val tasteJob = async {
                    val prof = currentProfile
                    if (prof.completed && prof.hasPreferences()) {
                        runCatching { ytmRepository.fetchTailoredQuickPickCandidates(prof) }.getOrNull()
                    } else {
                        null
                    }
                }
                Triple(accJob.await(), secJob.await(), tasteJob.await())
            }
            sectionsResult.getOrNull()?.let { rawSections = it }
            if (fetchedTailored != null) {
                tailoredTracks = fetchedTailored
                lastTailoredStamp = currentProfile.updatedAtMs
            }

            val rankedSections = TasteQuickPicksRanker.rankHomeSections(currentProfile, rawSections)
            val quickPicks = buildPersonalizedQuickPicks(currentProfile, rankedSections, tailoredTracks)
            _uiState.update {
                it.copy(
                    isLoading = false,
                    isRefreshing = false,
                    account = account,
                    sections = rankedSections,
                    quickPicks = quickPicks,
                    tasteProfile = currentProfile,
                    errorMessage = sectionsResult.exceptionOrNull()?.localizedMessage,
                )
            }
        }
    }

    private fun fetchTailoredQuickPicks(profile: UserTasteProfile) {
        tasteFetchJob?.cancel()
        tasteFetchJob = viewModelScope.launch {
            val fetched = runCatching {
                ytmRepository.fetchTailoredQuickPickCandidates(profile)
            }.getOrDefault(emptyList())
            if (currentProfile.updatedAtMs == profile.updatedAtMs) {
                tailoredTracks = fetched
                lastTailoredStamp = profile.updatedAtMs
                recomputePersonalizedFeed()
            }
        }
    }

    private fun recomputePersonalizedFeed() {
        val rankedSections = TasteQuickPicksRanker.rankHomeSections(currentProfile, rawSections)
        val quickPicks = buildPersonalizedQuickPicks(currentProfile, rankedSections, tailoredTracks)
        _uiState.update {
            it.copy(
                sections = rankedSections,
                quickPicks = quickPicks,
                tasteProfile = currentProfile,
            )
        }
    }

    private fun buildPersonalizedQuickPicks(
        profile: UserTasteProfile,
        sections: List<YtmHomeSection>,
        tailored: List<Track>,
    ): List<Track> {
        val candidates = tailored + sections.flatMap { it.tracks }
        val limit = if (profile.hasPreferences()) 8 else 6
        return TasteQuickPicksRanker.buildQuickPicks(
            profile = profile,
            candidateTracks = candidates,
            limit = limit,
        )
    }

    fun playSectionTrack(section: YtmHomeSection, index: Int) {
        playbackController.playQueue(section.tracks, index)
    }

    fun saveLoginCookies(rawCookies: String): Boolean {
        val ok = ytmRepository.saveAuthCookies(rawCookies)
        if (ok) {
            refresh(initial = false)
        }
        return ok
    }

    fun logout() {
        ytmRepository.logout()
        refresh(initial = false)
    }

    fun cycleThemeMode() {
        viewModelScope.launch {
            val next = when (themeMode.value) {
                MussyThemeMode.DARK -> MussyThemeMode.OLED
                MussyThemeMode.OLED -> MussyThemeMode.LIGHT
                else -> MussyThemeMode.DARK
            }
            userPreferencesStore.setThemeMode(next)
        }
    }

    fun cycleStreamQuality() {
        viewModelScope.launch {
            val next = when (streamQuality.value) {
                StreamQuality.HIGH_OPUS -> StreamQuality.HIGH_AAC
                StreamQuality.HIGH_AAC -> StreamQuality.MEDIUM
                StreamQuality.MEDIUM -> StreamQuality.LOW
                StreamQuality.LOW -> StreamQuality.HIGH_OPUS
            }
            userPreferencesStore.setStreamQuality(next)
        }
    }
}
