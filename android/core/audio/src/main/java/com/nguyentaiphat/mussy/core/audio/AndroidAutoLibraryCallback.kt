package com.nguyentaiphat.mussy.core.audio

import android.net.Uri
import android.os.Bundle
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.CommandButton
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaSession
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.collect.ImmutableList
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.guava.future
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Full Android Auto / MediaBrowserService browse tree & voice search callback for Media3.
 * Exposes 5 driver-friendly root tabs: Home, Liked, Offline, Playlists, and Recently Played.
 */
@OptIn(UnstableApi::class)
@Singleton
class AndroidAutoLibraryCallback @Inject constructor(
    private val ytmRepository: YtmRepository,
    private val libraryRepository: LibraryRepository,
    private val offlineDownloadManager: OfflineDownloadManager,
) : MediaLibraryService.MediaLibrarySession.Callback {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val trackCache = ConcurrentHashMap<String, Track>()
    private val searchCache = ConcurrentHashMap<String, List<MediaItem>>()

    @Volatile
    private var currentTrackLiked: Boolean = false

    @Volatile
    var onNotificationLikeToggled: ((Track, Boolean) -> Unit)? = null

    fun updateCurrentTrackLiked(liked: Boolean) {
        currentTrackLiked = liked
    }

    fun buildLikeCustomLayout(liked: Boolean = currentTrackLiked): ImmutableList<CommandButton> {
        val button = CommandButton.Builder(
            if (liked) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED,
        )
            .setCustomIconResId(
                if (liked) R.drawable.ic_mussy_notif_heart_filled else R.drawable.ic_mussy_notif_heart_outline,
            )
            .setDisplayName(if (liked) "Bỏ thích" else "Thích")
            .setSessionCommand(toggleLikeCommand())
            .setEnabled(true)
            .build()
        return ImmutableList.of(button)
    }

    override fun onConnect(
        session: MediaSession,
        controller: MediaSession.ControllerInfo,
    ): MediaSession.ConnectionResult {
        val base = super.onConnect(session, controller)
        val sessionCommands = base.availableSessionCommands
            .buildUpon()
            .add(toggleLikeCommand())
            .build()
        return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
            .setAvailableSessionCommands(sessionCommands)
            .setAvailablePlayerCommands(base.availablePlayerCommands)
            .setCustomLayout(buildLikeCustomLayout())
            .build()
    }

    override fun onCustomCommand(
        session: MediaSession,
        controller: MediaSession.ControllerInfo,
        customCommand: SessionCommand,
        args: Bundle,
    ): ListenableFuture<SessionResult> {
        if (customCommand.customAction == ACTION_TOGGLE_LIKE) {
            val item = session.player.currentMediaItem
            if (item != null) {
                val track = MediaItemMapper.fromMediaItem(item)
                scope.launch {
                    val liked = runCatching { libraryRepository.toggleLike(track) }.getOrNull() ?: return@launch
                    currentTrackLiked = liked
                    onNotificationLikeToggled?.invoke(track, liked)
                }
            }
            return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
        }
        return super.onCustomCommand(session, controller, customCommand, args)
    }

    override fun onGetLibraryRoot(
        session: MediaLibraryService.MediaLibrarySession,
        browser: MediaSession.ControllerInfo,
        params: MediaLibraryService.LibraryParams?,
    ): ListenableFuture<LibraryResult<MediaItem>> {
        val root = buildFolderItem(ROOT_ID, "Mussy", MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
        return Futures.immediateFuture(LibraryResult.ofItem(root, params))
    }

    override fun onGetChildren(
        session: MediaLibraryService.MediaLibrarySession,
        browser: MediaSession.ControllerInfo,
        parentId: String,
        page: Int,
        pageSize: Int,
        params: MediaLibraryService.LibraryParams?,
    ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> = scope.future {
        val items: List<MediaItem> = when {
            parentId == ROOT_ID -> listOf(
                buildFolderItem(NODE_HOME, "Đề xuất", MediaMetadata.MEDIA_TYPE_FOLDER_MIXED),
                buildFolderItem(NODE_OFFLINE, "Nhạc ngoại tuyến", MediaMetadata.MEDIA_TYPE_FOLDER_ALBUMS),
                buildFolderItem(NODE_LIKED, "Bài hát đã thích", MediaMetadata.MEDIA_TYPE_FOLDER_PLAYLISTS),
                buildFolderItem(NODE_PLAYLISTS, "Playlist", MediaMetadata.MEDIA_TYPE_FOLDER_PLAYLISTS),
                buildFolderItem(NODE_RECENT, "Nghe gần đây", MediaMetadata.MEDIA_TYPE_FOLDER_MIXED),
            )

            parentId == NODE_HOME -> {
                val sections = runCatching { ytmRepository.getHomeSections() }.getOrDefault(emptyList())
                val tracks = sections.flatMap { it.tracks }.distinctBy { it.id }.take(30)
                tracks.map(::rememberAndMapTrack)
            }

            parentId == NODE_OFFLINE -> {
                val downloaded = runCatching { offlineDownloadManager.downloadedTracks.first() }.getOrDefault(emptyList())
                downloaded.map { rememberAndMapTrack(it.track) }
            }

            parentId == NODE_LIKED -> {
                val liked = runCatching { libraryRepository.observeLikedTracks().first() }.getOrDefault(emptyList())
                liked.map(::rememberAndMapTrack)
            }

            parentId == NODE_RECENT -> {
                val recent = runCatching { libraryRepository.observeRecentlyPlayed().first() }.getOrDefault(emptyList())
                recent.map(::rememberAndMapTrack)
            }

            parentId == NODE_PLAYLISTS -> {
                val playlists = runCatching { libraryRepository.observeLocalPlaylists().first() }.getOrDefault(emptyList())
                playlists.map { pl ->
                    buildFolderItem(
                        id = playlistNodeId(pl.id),
                        title = pl.name,
                        mediaType = MediaMetadata.MEDIA_TYPE_PLAYLIST,
                        artworkUri = pl.coverUrls.firstOrNull(),
                    )
                }
            }

            parsePlaylistIdFromNode(parentId) != null -> {
                val pid = parsePlaylistIdFromNode(parentId)!!
                val tracks = runCatching { libraryRepository.observePlaylistTracks(pid).first() }.getOrDefault(emptyList())
                tracks.map(::rememberAndMapTrack)
            }

            else -> emptyList()
        }

        val paged = paginate(items, page, pageSize)
        LibraryResult.ofItemList(ImmutableList.copyOf(paged), params)
    }

    override fun onGetItem(
        session: MediaLibraryService.MediaLibrarySession,
        browser: MediaSession.ControllerInfo,
        mediaId: String,
    ): ListenableFuture<LibraryResult<MediaItem>> = scope.future {
        val cached = trackCache[mediaId]
        if (cached != null) {
            LibraryResult.ofItem(MediaItemMapper.toMediaItem(cached), null)
        } else {
            LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE)
        }
    }

    override fun onSearch(
        session: MediaLibraryService.MediaLibrarySession,
        browser: MediaSession.ControllerInfo,
        query: String,
        params: MediaLibraryService.LibraryParams?,
    ): ListenableFuture<LibraryResult<Void>> = scope.future {
        val cleaned = query.trim()
        val found = if (cleaned.isNotEmpty()) {
            runCatching { ytmRepository.searchTracks(cleaned).tracks }.getOrDefault(emptyList())
                .take(20)
                .map(::rememberAndMapTrack)
        } else {
            emptyList()
        }
        searchCache[cleaned.lowercase()] = found
        session.notifySearchResultChanged(browser, query, found.size, params)
        LibraryResult.ofVoid(params)
    }

    override fun onGetSearchResult(
        session: MediaLibraryService.MediaLibrarySession,
        browser: MediaSession.ControllerInfo,
        query: String,
        page: Int,
        pageSize: Int,
        params: MediaLibraryService.LibraryParams?,
    ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> = scope.future {
        val key = query.trim().lowercase()
        val cached = searchCache[key] ?: runCatching {
            ytmRepository.searchTracks(query.trim()).tracks.take(20).map(::rememberAndMapTrack)
        }.getOrDefault(emptyList())
        val paged = paginate(cached, page, pageSize)
        LibraryResult.ofItemList(ImmutableList.copyOf(paged), params)
    }

    override fun onAddMediaItems(
        mediaSession: MediaSession,
        controller: MediaSession.ControllerInfo,
        mediaItems: MutableList<MediaItem>,
    ): ListenableFuture<MutableList<MediaItem>> {
        val resolved = mediaItems.map { item ->
            val cached = trackCache[item.mediaId]
            when {
                item.localConfiguration != null -> item
                cached != null -> MediaItemMapper.toMediaItem(cached)
                else -> item
            }
        }.toMutableList()
        return Futures.immediateFuture(resolved)
    }

    private fun rememberAndMapTrack(track: Track): MediaItem {
        trackCache[track.id] = track
        return MediaItemMapper.toMediaItem(track)
    }

    private fun buildFolderItem(
        id: String,
        title: String,
        mediaType: Int,
        artworkUri: String? = null,
    ): MediaItem {
        val meta = MediaMetadata.Builder()
            .setTitle(title)
            .setIsBrowsable(true)
            .setIsPlayable(false)
            .setMediaType(mediaType)
            .apply {
                artworkUri?.takeIf { it.isNotBlank() }?.let { setArtworkUri(Uri.parse(it)) }
            }
            .build()
        return MediaItem.Builder()
            .setMediaId(id)
            .setMediaMetadata(meta)
            .build()
    }

    companion object {
        const val ACTION_TOGGLE_LIKE = "com.nguyentaiphat.mussy.action.TOGGLE_LIKE"
        const val ROOT_ID = "mussy_root"

        private fun toggleLikeCommand(): SessionCommand =
            SessionCommand(ACTION_TOGGLE_LIKE, Bundle.EMPTY)
        const val NODE_HOME = "mussy_node_home"
        const val NODE_OFFLINE = "mussy_node_offline"
        const val NODE_LIKED = "mussy_node_liked"
        const val NODE_PLAYLISTS = "mussy_node_playlists"
        const val NODE_RECENT = "mussy_node_recent"
        private const val PLAYLIST_PREFIX = "mussy_playlist:"

        fun playlistNodeId(playlistId: String): String = "$PLAYLIST_PREFIX$playlistId"

        fun parsePlaylistIdFromNode(nodeId: String): String? =
            if (nodeId.startsWith(PLAYLIST_PREFIX) && nodeId.length > PLAYLIST_PREFIX.length) {
                nodeId.removePrefix(PLAYLIST_PREFIX)
            } else {
                null
            }

        fun <T> paginate(items: List<T>, page: Int, pageSize: Int): List<T> {
            if (items.isEmpty() || page < 0 || pageSize <= 0) return emptyList()
            val start = page * pageSize
            if (start >= items.size) return emptyList()
            val end = minOf(start + pageSize, items.size)
            return items.subList(start, end)
        }
    }
}
