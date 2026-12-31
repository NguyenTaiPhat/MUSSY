package com.nguyentaiphat.mussy.feature.library

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ImportLinkUiState(
    val url: String = "",
    val customTitle: String = "",
    val customArtist: String = "",
    val isSubmitting: Boolean = false,
    val errorMessage: String? = null,
)

@HiltViewModel
class ImportLinkViewModel @Inject constructor(
    private val libraryRepository: LibraryRepository,
    private val playbackController: PlaybackController,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ImportLinkUiState())
    val uiState: StateFlow<ImportLinkUiState> = _uiState.asStateFlow()

    val playbackState = playbackController.state
    val importedTracks: StateFlow<List<Track>> = libraryRepository.observeImportedTracks()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    fun onUrlChange(v: String) = _uiState.update { it.copy(url = v, errorMessage = null) }
    fun onTitleChange(v: String) = _uiState.update { it.copy(customTitle = v) }
    fun onArtistChange(v: String) = _uiState.update { it.copy(customArtist = v) }

    fun importLink(playImmediately: Boolean) {
        val current = _uiState.value
        val trimmedUrl = current.url.trim()
        if (trimmedUrl.isEmpty()) {
            _uiState.update { it.copy(errorMessage = "Hãy dán liên kết nhạc trước") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null) }
            val imported = libraryRepository.importAndSaveLink(
                url = trimmedUrl,
                customTitle = current.customTitle,
                customArtist = current.customArtist,
            )
            if (imported.isEmpty()) {
                _uiState.update {
                    it.copy(
                        isSubmitting = false,
                        errorMessage = "Không nhận diện được liên kết YouTube, YouTube Music hoặc file audio (.mp3/.m4a/.wav/.flac)",
                    )
                }
                return@launch
            }
            if (playImmediately) {
                playbackController.playQueue(imported, 0)
            }
            playbackController.emitStatusToast(
                if (imported.size == 1) {
                    if (playImmediately) "Đã nhập & đang phát \"${imported.first().title}\""
                    else "Đã lưu \"${imported.first().title}\" vào thư viện"
                } else {
                    "Đã nhập ${imported.size} bài từ playlist"
                },
            )
            _uiState.value = ImportLinkUiState()
        }
    }

    fun playImported(index: Int) {
        val list = importedTracks.value
        if (list.isNotEmpty()) playbackController.playQueue(list, index)
    }

    fun deleteImported(trackId: String) {
        viewModelScope.launch {
            libraryRepository.deleteImportedTrack(trackId)
        }
    }
}
