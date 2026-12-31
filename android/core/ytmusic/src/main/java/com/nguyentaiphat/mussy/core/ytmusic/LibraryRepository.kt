package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.dao.LibraryDao
import com.nguyentaiphat.mussy.core.database.dao.ListeningEventDao
import com.nguyentaiphat.mussy.core.database.dao.LocalMusicDao
import com.nguyentaiphat.mussy.core.database.entity.FollowedArtistEntity
import com.nguyentaiphat.mussy.core.database.entity.ImportedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LikedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.ListeningEventEntity
import com.nguyentaiphat.mussy.core.database.entity.LocalTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.RecentlyPlayedEntity
import com.nguyentaiphat.mussy.core.database.entity.SavedAlbumEntity
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.FollowedArtist
import com.nguyentaiphat.mussy.core.model.LocalFolderSummary
import com.nguyentaiphat.mussy.core.model.SavedAlbum
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserPlaylist
import com.nguyentaiphat.mussy.core.model.YtmPlaylistSummary
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class LibraryRepository @Inject constructor(
    private val libraryDao: LibraryDao,
    private val listeningEventDao: ListeningEventDao,
    private val localMusicDao: LocalMusicDao,
    private val ytmRepository: YtmRepository,
    private val json: Json,
) {
    // --- Liked Songs (2-way YTM sync) ---

    fun observeLikedTracks(): Flow<List<Track>> =
        libraryDao.observeLikedTracks().map { list ->
            list.mapNotNull { decodeTrack(it.trackJson) }
        }

    fun observeLikedTrackIds(): Flow<Set<String>> =
        libraryDao.observeLikedTrackIds().map { it.toSet() }

    suspend fun toggleLike(track: Track): Boolean {
        val currentlyLiked = libraryDao.isTrackLiked(track.id)
        val newLiked = !currentlyLiked
        if (newLiked) {
            val synced = track.videoId?.let { ytmRepository.setYtmLike(it, true) } ?: false
            libraryDao.upsertLikedTrack(
                LikedTrackEntity(
                    trackId = track.id,
                    trackJson = json.encodeToString(track),
                    likedAtMs = System.currentTimeMillis(),
                    syncedToYtm = synced,
                ),
            )
        } else {
            track.videoId?.let { ytmRepository.setYtmLike(it, false) }
            libraryDao.deleteLikedTrack(track.id)
        }
        return newLiked
    }

    suspend fun syncLikedSongsFromYtm(): Int {
        if (!ytmRepository.hasSavedSession()) return 0
        val remote = ytmRepository.getYtmLikedSongs()
        if (remote.isEmpty()) return 0
        val baseTime = System.currentTimeMillis()
        val entities = remote.mapIndexed { idx, track ->
            LikedTrackEntity(
                trackId = track.id,
                trackJson = json.encodeToString(track),
                likedAtMs = baseTime - idx * 100L,
                syncedToYtm = true,
            )
        }
        libraryDao.upsertLikedTracks(entities)
        return entities.size
    }

    // --- Playlists (Local CRUD + Reorder + 4-tile Mosaic + YTM Playlists) ---

    fun observeLocalPlaylists(): Flow<List<UserPlaylist>> = combine(
        libraryDao.observePlaylists(),
        libraryDao.observeAllPlaylistTracks(),
    ) { playlists, allTracks ->
        val grouped = allTracks.groupBy { it.playlistId }
        playlists.map { pl ->
            val items = grouped[pl.id].orEmpty()
            val mosaicCovers = items
                .mapNotNull { decodeTrack(it.trackJson)?.coverUrl }
                .distinct()
                .take(4)
                .ifEmpty { listOfNotNull(pl.coverUrl) }
            UserPlaylist(
                id = pl.id,
                name = pl.name,
                description = pl.description,
                coverUrls = mosaicCovers,
                trackCount = items.size,
                isYtmSynced = pl.isYtmSynced,
                ytmPlaylistId = pl.ytmPlaylistId,
                updatedAtMs = pl.updatedAtMs,
            )
        }
    }

    fun observeLocalPlaylist(playlistId: String): Flow<UserPlaylist?> = combine(
        libraryDao.observePlaylistById(playlistId),
        libraryDao.observePlaylistTracks(playlistId),
    ) { entity, items ->
        entity ?: return@combine null
        val covers = items
            .mapNotNull { decodeTrack(it.trackJson)?.coverUrl }
            .distinct()
            .take(4)
            .ifEmpty { listOfNotNull(entity.coverUrl) }
        UserPlaylist(
            id = entity.id,
            name = entity.name,
            description = entity.description,
            coverUrls = covers,
            trackCount = items.size,
            isYtmSynced = entity.isYtmSynced,
            ytmPlaylistId = entity.ytmPlaylistId,
            updatedAtMs = entity.updatedAtMs,
        )
    }

    fun observePlaylistTracks(playlistId: String): Flow<List<Track>> =
        libraryDao.observePlaylistTracks(playlistId).map { list ->
            list.mapNotNull { decodeTrack(it.trackJson) }
        }

    suspend fun createPlaylist(name: String, initialTracks: List<Track> = emptyList()): String {
        val cleanName = name.trim().ifBlank { "Playlist mới" }
        val now = System.currentTimeMillis()
        val id = "pl_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        libraryDao.upsertPlaylist(
            PlaylistEntity(
                id = id,
                name = cleanName,
                coverUrl = initialTracks.firstOrNull()?.coverUrl,
                createdAtMs = now,
                updatedAtMs = now,
            ),
        )
        if (initialTracks.isNotEmpty()) {
            val entities = initialTracks.distinctBy { it.id }.mapIndexed { idx, track ->
                PlaylistTrackEntity(
                    playlistId = id,
                    trackId = track.id,
                    position = idx,
                    trackJson = json.encodeToString(track),
                    addedAtMs = now + idx,
                )
            }
            libraryDao.upsertPlaylistTracks(entities)
        }
        return id
    }

    suspend fun renamePlaylist(playlistId: String, newName: String) {
        val clean = newName.trim()
        if (clean.isEmpty()) return
        libraryDao.renamePlaylist(playlistId, clean, System.currentTimeMillis())
    }

    suspend fun deletePlaylist(playlistId: String) {
        libraryDao.deletePlaylist(playlistId)
    }

    suspend fun addTrackToPlaylist(playlistId: String, track: Track) {
        val now = System.currentTimeMillis()
        val nextPos = libraryDao.getMaxPlaylistPosition(playlistId) + 1
        libraryDao.upsertPlaylistTrack(
            PlaylistTrackEntity(
                playlistId = playlistId,
                trackId = track.id,
                position = nextPos,
                trackJson = json.encodeToString(track),
                addedAtMs = now,
            ),
        )
        libraryDao.touchPlaylist(playlistId, now)
    }

    suspend fun removeTrackFromPlaylist(playlistId: String, trackId: String) {
        libraryDao.deleteTrackFromPlaylist(playlistId, trackId)
        libraryDao.touchPlaylist(playlistId, System.currentTimeMillis())
    }

    suspend fun moveTrackInPlaylist(playlistId: String, fromIndex: Int, toIndex: Int) {
        val items = libraryDao.getPlaylistTracks(playlistId).toMutableList()
        if (fromIndex !in items.indices || toIndex !in items.indices || fromIndex == toIndex) return
        val moved = items.removeAt(fromIndex)
        items.add(toIndex, moved)
        val reindexed = items.mapIndexed { idx, item -> item.copy(position = idx) }
        libraryDao.replacePlaylistTracks(playlistId, reindexed, System.currentTimeMillis())
    }

    suspend fun getYtmPlaylists(): List<YtmPlaylistSummary> = ytmRepository.getYtmPlaylists()

    // --- Saved Albums ---

    fun observeSavedAlbums(): Flow<List<SavedAlbum>> =
        libraryDao.observeSavedAlbums().map { list ->
            list.map {
                SavedAlbum(
                    albumId = it.albumId,
                    title = it.title,
                    artistName = it.artistName,
                    artistId = it.artistId,
                    year = it.year,
                    coverUrl = it.coverUrl,
                    releaseType = it.releaseType,
                    savedAtMs = it.savedAtMs,
                )
            }
        }

    fun observeIsAlbumSaved(albumId: String): Flow<Boolean> =
        libraryDao.observeIsAlbumSaved(albumId)

    suspend fun toggleSaveAlbum(album: SavedAlbum): Boolean {
        val saved = libraryDao.isAlbumSaved(album.albumId)
        if (saved) {
            libraryDao.deleteSavedAlbum(album.albumId)
            return false
        }
        libraryDao.upsertSavedAlbum(
            SavedAlbumEntity(
                albumId = album.albumId,
                title = album.title,
                artistName = album.artistName,
                artistId = album.artistId,
                year = album.year,
                coverUrl = album.coverUrl,
                releaseType = album.releaseType,
                savedAtMs = System.currentTimeMillis(),
            ),
        )
        return true
    }

    // --- Followed Artists ---

    fun observeFollowedArtists(): Flow<List<FollowedArtist>> =
        libraryDao.observeFollowedArtists().map { list ->
            list.map {
                FollowedArtist(
                    artistId = it.artistId,
                    name = it.name,
                    avatarUrl = it.avatarUrl,
                    subtitle = it.subtitle,
                    followedAtMs = it.followedAtMs,
                )
            }
        }

    fun observeIsArtistFollowed(artistId: String): Flow<Boolean> =
        libraryDao.observeIsArtistFollowed(artistId)

    suspend fun toggleFollowArtist(artist: FollowedArtist): Boolean {
        val followed = libraryDao.isArtistFollowed(artist.artistId)
        if (followed) {
            libraryDao.deleteFollowedArtist(artist.artistId)
            return false
        }
        libraryDao.upsertFollowedArtist(
            FollowedArtistEntity(
                artistId = artist.artistId,
                name = artist.name,
                avatarUrl = artist.avatarUrl,
                subtitle = artist.subtitle,
                followedAtMs = System.currentTimeMillis(),
            ),
        )
        return true
    }

    // --- History ---

    fun observeRecentlyPlayed(limit: Int = 80): Flow<List<Track>> =
        libraryDao.observeRecentlyPlayed(limit).map { list ->
            list.mapNotNull { decodeTrack(it.trackJson) }
        }

    suspend fun recordPlayedTrack(track: Track) {
        val nowMs = System.currentTimeMillis()
        val existing = libraryDao.getRecentlyPlayed(track.id)
        libraryDao.upsertRecentlyPlayed(
            RecentlyPlayedEntity(
                trackId = track.id,
                trackJson = json.encodeToString(track),
                playedAtMs = nowMs,
                playCount = (existing?.playCount ?: 0) + 1,
            ),
        )
        libraryDao.trimRecentlyPlayed(120)
        listeningEventDao.insertEvent(
            ListeningEventEntity(
                trackId = track.id,
                title = track.title,
                artistName = track.artistName,
                coverUrl = track.coverUrl,
                videoId = track.videoId,
                durationSec = track.durationSec.coerceAtLeast(0),
                listenedSec = track.durationSec.takeIf { it > 0 } ?: 180,
                playedAtMs = nowMs,
            ),
        )
    }

    suspend fun clearLocalHistory() {
        libraryDao.clearRecentlyPlayed()
    }

    suspend fun getYtmHistory(): List<Track> = ytmRepository.getYtmHistory()

    // --- Imported Tracks ---

    fun observeImportedTracks(): Flow<List<Track>> =
        libraryDao.observeImportedTracks().map { list ->
            list.mapNotNull { decodeTrack(it.trackJson) }
        }

    suspend fun importAndSaveLink(
        url: String,
        customTitle: String? = null,
        customArtist: String? = null,
    ): List<Track> {
        val imported = ytmRepository.importLink(url, customTitle, customArtist)
        val now = System.currentTimeMillis()
        imported.forEachIndexed { idx, track ->
            libraryDao.upsertImportedTrack(
                ImportedTrackEntity(
                    trackId = track.id,
                    sourceUrl = url.trim(),
                    trackJson = json.encodeToString(track),
                    importedAtMs = now + idx,
                ),
            )
        }
        return imported
    }

    suspend fun deleteImportedTrack(trackId: String) {
        libraryDao.deleteImportedTrack(trackId)
    }

    // --- Local Music (MediaStore + Folder Allowlist) ---

    fun observeEnabledLocalTracks(): Flow<List<Track>> = combine(
        localMusicDao.observeAllLocalTracks(),
        localMusicDao.observeFolders(),
    ) { tracks, folders ->
        val enabledMap = folders.associate { it.bucketPath to it.enabled }
        tracks
            .filter { enabledMap[it.bucketPath] ?: true }
            .map(::localEntityToTrack)
    }

    fun observeLocalFolders(): Flow<List<LocalFolderSummary>> = combine(
        localMusicDao.observeAllLocalTracks(),
        localMusicDao.observeFolders(),
    ) { tracks, folders ->
        val countByBucket = tracks.groupingBy { it.bucketPath }.eachCount()
        folders.map { f ->
            LocalFolderSummary(
                bucketPath = f.bucketPath,
                displayName = f.displayName,
                trackCount = countByBucket[f.bucketPath] ?: 0,
                enabled = f.enabled,
            )
        }.filter { it.trackCount > 0 }
    }

    suspend fun setLocalFolderEnabled(bucketPath: String, enabled: Boolean) {
        localMusicDao.setFolderEnabled(bucketPath, enabled)
    }

    private fun localEntityToTrack(e: LocalTrackEntity): Track = Track(
        id = e.trackId,
        videoId = null,
        title = e.title,
        artistName = e.artistName,
        albumTitle = e.albumTitle,
        durationSec = e.durationSec,
        coverUrl = e.albumArtUri,
        sourceType = AudioSourceType.LOCAL,
        localUri = e.contentUri,
    )

    private fun decodeTrack(raw: String): Track? =
        runCatching { json.decodeFromString<Track>(raw) }.getOrNull()
}
