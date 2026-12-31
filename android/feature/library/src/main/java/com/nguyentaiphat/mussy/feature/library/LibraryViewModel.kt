package com.nguyentaiphat.mussy.feature.library

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nguyentaiphat.mussy.core.audio.LocalMusicScanner
import com.nguyentaiphat.mussy.core.audio.OfflineDownloadManager
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.ActiveDownloadProgress
import com.nguyentaiphat.mussy.core.model.DownloadedTrackInfo
import com.nguyentaiphat.mussy.core.model.FollowedArtist
import com.nguyentaiphat.mussy.core.model.LocalFolderSummary
import com.nguyentaiphat.mussy.core.model.SavedAlbum
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmPlaylistSummary
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class LibraryTab(val label: String) {
    LIKED("Đã thích"),
    DOWNLOADS("Ngoại tuyến"),
    PLAYLISTS("Playlist"),
    ALBUMS("Album"),
    ARTISTS("Nghệ sĩ"),
    HISTORY("Lịch sử"),
    IMPORTED("Đã nhập"),
    LOCAL("Nhạc máy"),
}

@HiltViewModel
class LibraryViewModel @Inject constructor(
    private val libraryRepository: LibraryRepository,
    private val ytmRepository: YtmRepository,
    private val localMusicScanner: LocalMusicScanner,
    private val offlineDownloadManager: OfflineDownloadManager,
    private val playbackController: PlaybackController,
) : ViewModel() {

    val playbackState = playbackController.state

    val downloadedTracks: StateFlow<List<DownloadedTrackInfo>> = offlineDownloadManager.downloadedTracks
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val activeDownloads: StateFlow<Map<String, ActiveDownloadProgress>> =
        offlineDownloadManager.activeDownloads

    val likedTracks: StateFlow<List<Track>> = libraryRepository.observeLikedTracks()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val likedTrackIds: StateFlow<Set<String>> = libraryRepository.observeLikedTrackIds()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptySet())

    val localPlaylists: StateFlow<List<UserPlaylist>> = libraryRepository.observeLocalPlaylists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val savedAlbums: StateFlow<List<SavedAlbum>> = libraryRepository.observeSavedAlbums()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val followedArtists: StateFlow<List<FollowedArtist>> = libraryRepository.observeFollowedArtists()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val recentHistory: StateFlow<List<Track>> = libraryRepository.observeRecentlyPlayed()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val importedTracks: StateFlow<List<Track>> = libraryRepository.observeImportedTracks()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val localTracks: StateFlow<List<Track>> = libraryRepository.observeEnabledLocalTracks()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val localFolders: StateFlow<List<LocalFolderSummary>> = libraryRepository.observeLocalFolders()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _ytmPlaylists = MutableStateFlow<List<YtmPlaylistSummary>>(emptyList())
    val ytmPlaylists: StateFlow<List<YtmPlaylistSummary>> = _ytmPlaylists.asStateFlow()

    private val _ytmHistory = MutableStateFlow<List<Track>>(emptyList())
    val ytmHistory: StateFlow<List<Track>> = _ytmHistory.asStateFlow()

    private val _isAuthenticated = MutableStateFlow(ytmRepository.hasSavedSession())
    val isAuthenticated: StateFlow<Boolean> = _isAuthenticated.asStateFlow()

    private val _isSyncingYtm = MutableStateFlow(false)
    val isSyncingYtm: StateFlow<Boolean> = _isSyncingYtm.asStateFlow()

    private val _isScanningLocal = MutableStateFlow(false)
    val isScanningLocal: StateFlow<Boolean> = _isScanningLocal.asStateFlow()

    private val _hasLocalPermission = MutableStateFlow(localMusicScanner.hasReadPermission())
    val hasLocalPermission: StateFlow<Boolean> = _hasLocalPermission.asStateFlow()

    val requiredLocalPermission: String = localMusicScanner.requiredPermission()

    init {
        viewModelScope.launch {
            ytmRepository.authRevision.collect {
                val authed = ytmRepository.hasSavedSession()
                _isAuthenticated.value = authed
                if (authed) {
                    refreshYtmSections()
                } else {
                    _ytmPlaylists.value = emptyList()
                    _ytmHistory.value = emptyList()
                }
            }
        }
        if (localMusicScanner.hasReadPermission()) {
            scanLocalMusic(silent = true)
        }
    }

    fun onPermissionResult(granted: Boolean) {
        _hasLocalPermission.value = granted || localMusicScanner.hasReadPermission()
        if (_hasLocalPermission.value) {
            scanLocalMusic(silent = false)
        }
    }

    fun refreshLocalPermissionState() {
        _hasLocalPermission.value = localMusicScanner.hasReadPermission()
    }

    fun scanLocalMusic(silent: Boolean = false) {
        viewModelScope.launch {
            _isScanningLocal.value = true
            val result = localMusicScanner.scanDeviceMusic()
            _hasLocalPermission.value = !result.permissionMissing
            _isScanningLocal.value = false
            if (!silent && !result.permissionMissing) {
                playbackController.emitStatusToast(
                    "Tìm thấy ${result.trackCount} bài nhạc máy trong ${result.folderCount} thư mục",
                )
            }
        }
    }

    fun setLocalFolderEnabled(bucketPath: String, enabled: Boolean) {
        viewModelScope.launch {
            libraryRepository.setLocalFolderEnabled(bucketPath, enabled)
        }
    }

    fun syncLikedSongsFromYtm() {
        if (!ytmRepository.hasSavedSession()) {
            playbackController.emitStatusToast("Đăng nhập YouTube Music để đồng bộ 2 chiều")
            return
        }
        viewModelScope.launch {
            _isSyncingYtm.value = true
            val count = libraryRepository.syncLikedSongsFromYtm()
            _isSyncingYtm.value = false
            playbackController.emitStatusToast(
                if (count > 0) "Đã đồng bộ $count bài thích từ YouTube Music" else "Không có bài mới từ YouTube Music",
            )
        }
    }

    fun refreshYtmSections() {
        if (!ytmRepository.hasSavedSession()) return
        viewModelScope.launch {
            _isSyncingYtm.value = true
            _ytmPlaylists.value = libraryRepository.getYtmPlaylists()
            _ytmHistory.value = libraryRepository.getYtmHistory()
            _isSyncingYtm.value = false
        }
    }

    fun createPlaylist(name: String) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        viewModelScope.launch {
            libraryRepository.createPlaylist(clean)
            playbackController.emitStatusToast("Đã tạo playlist \"$clean\"")
        }
    }

    fun clearLocalHistory() {
        viewModelScope.launch {
            libraryRepository.clearLocalHistory()
            playbackController.emitStatusToast("Đã xóa lịch sử nghe trên máy")
        }
    }

    fun deleteImportedTrack(trackId: String) {
        viewModelScope.launch {
            libraryRepository.deleteImportedTrack(trackId)
            playbackController.emitStatusToast("Đã xóa bài đã nhập")
        }
    }

    fun deleteDownload(trackId: String) {
        viewModelScope.launch {
            offlineDownloadManager.deleteDownload(trackId)
            playbackController.emitStatusToast("Đã xóa bản ngoại tuyến")
        }
    }

    fun cancelDownload(trackId: String) {
        offlineDownloadManager.cancelDownload(trackId)
    }

    fun clearAllDownloads() {
        viewModelScope.launch {
            offlineDownloadManager.clearAllDownloads()
            playbackController.emitStatusToast("Đã xóa toàn bộ nhạc tải ngoại tuyến")
        }
    }

    fun playTracks(tracks: List<Track>, index: Int = 0) = playbackController.playQueue(tracks, index)
    fun shuffleTracks(tracks: List<Track>) = playbackController.playShuffled(tracks)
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
