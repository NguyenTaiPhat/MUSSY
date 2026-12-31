package com.nguyentaiphat.mussy.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import com.nguyentaiphat.mussy.core.database.entity.FollowedArtistEntity
import com.nguyentaiphat.mussy.core.database.entity.ImportedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LikedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.RecentlyPlayedEntity
import com.nguyentaiphat.mussy.core.database.entity.SavedAlbumEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface LibraryDao {
    // --- Liked Tracks ---
    @Query("SELECT * FROM liked_tracks ORDER BY likedAtMs DESC")
    fun observeLikedTracks(): Flow<List<LikedTrackEntity>>

    @Query("SELECT trackId FROM liked_tracks")
    fun observeLikedTrackIds(): Flow<List<String>>

    @Query("SELECT EXISTS(SELECT 1 FROM liked_tracks WHERE trackId = :trackId)")
    suspend fun isTrackLiked(trackId: String): Boolean

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLikedTrack(entity: LikedTrackEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLikedTracks(entities: List<LikedTrackEntity>)

    @Query("DELETE FROM liked_tracks WHERE trackId = :trackId")
    suspend fun deleteLikedTrack(trackId: String)

    // --- Playlists ---
    @Query("SELECT * FROM playlists ORDER BY updatedAtMs DESC")
    fun observePlaylists(): Flow<List<PlaylistEntity>>

    @Query("SELECT * FROM playlists WHERE id = :playlistId LIMIT 1")
    fun observePlaylistById(playlistId: String): Flow<PlaylistEntity?>

    @Query("SELECT * FROM playlists WHERE id = :playlistId LIMIT 1")
    suspend fun getPlaylistById(playlistId: String): PlaylistEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPlaylist(entity: PlaylistEntity)

    @Query("UPDATE playlists SET name = :name, updatedAtMs = :updatedAtMs WHERE id = :playlistId")
    suspend fun renamePlaylist(playlistId: String, name: String, updatedAtMs: Long)

    @Query("UPDATE playlists SET updatedAtMs = :updatedAtMs WHERE id = :playlistId")
    suspend fun touchPlaylist(playlistId: String, updatedAtMs: Long)

    @Query("DELETE FROM playlists WHERE id = :playlistId")
    suspend fun deletePlaylist(playlistId: String)

    @Query("SELECT * FROM playlist_tracks ORDER BY playlistId ASC, position ASC")
    fun observeAllPlaylistTracks(): Flow<List<PlaylistTrackEntity>>

    @Query("SELECT * FROM playlist_tracks WHERE playlistId = :playlistId ORDER BY position ASC")
    fun observePlaylistTracks(playlistId: String): Flow<List<PlaylistTrackEntity>>

    @Query("SELECT * FROM playlist_tracks WHERE playlistId = :playlistId ORDER BY position ASC")
    suspend fun getPlaylistTracks(playlistId: String): List<PlaylistTrackEntity>

    @Query("SELECT COALESCE(MAX(position), -1) FROM playlist_tracks WHERE playlistId = :playlistId")
    suspend fun getMaxPlaylistPosition(playlistId: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPlaylistTrack(entity: PlaylistTrackEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPlaylistTracks(entities: List<PlaylistTrackEntity>)

    @Query("DELETE FROM playlist_tracks WHERE playlistId = :playlistId AND trackId = :trackId")
    suspend fun deleteTrackFromPlaylist(playlistId: String, trackId: String)

    @Query("DELETE FROM playlist_tracks WHERE playlistId = :playlistId")
    suspend fun clearPlaylistTracks(playlistId: String)

    @Transaction
    suspend fun replacePlaylistTracks(playlistId: String, tracks: List<PlaylistTrackEntity>, updatedAtMs: Long) {
        clearPlaylistTracks(playlistId)
        if (tracks.isNotEmpty()) {
            upsertPlaylistTracks(tracks)
        }
        touchPlaylist(playlistId, updatedAtMs)
    }

    // --- Saved Albums ---
    @Query("SELECT * FROM saved_albums ORDER BY savedAtMs DESC")
    fun observeSavedAlbums(): Flow<List<SavedAlbumEntity>>

    @Query("SELECT EXISTS(SELECT 1 FROM saved_albums WHERE albumId = :albumId)")
    fun observeIsAlbumSaved(albumId: String): Flow<Boolean>

    @Query("SELECT EXISTS(SELECT 1 FROM saved_albums WHERE albumId = :albumId)")
    suspend fun isAlbumSaved(albumId: String): Boolean

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSavedAlbum(entity: SavedAlbumEntity)

    @Query("DELETE FROM saved_albums WHERE albumId = :albumId")
    suspend fun deleteSavedAlbum(albumId: String)

    // --- Followed Artists ---
    @Query("SELECT * FROM followed_artists ORDER BY followedAtMs DESC")
    fun observeFollowedArtists(): Flow<List<FollowedArtistEntity>>

    @Query("SELECT EXISTS(SELECT 1 FROM followed_artists WHERE artistId = :artistId)")
    fun observeIsArtistFollowed(artistId: String): Flow<Boolean>

    @Query("SELECT EXISTS(SELECT 1 FROM followed_artists WHERE artistId = :artistId)")
    suspend fun isArtistFollowed(artistId: String): Boolean

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFollowedArtist(entity: FollowedArtistEntity)

    @Query("DELETE FROM followed_artists WHERE artistId = :artistId")
    suspend fun deleteFollowedArtist(artistId: String)

    // --- Recently Played ---
    @Query("SELECT * FROM recently_played ORDER BY playedAtMs DESC LIMIT :limit")
    fun observeRecentlyPlayed(limit: Int = 80): Flow<List<RecentlyPlayedEntity>>

    @Query("SELECT * FROM recently_played WHERE trackId = :trackId LIMIT 1")
    suspend fun getRecentlyPlayed(trackId: String): RecentlyPlayedEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertRecentlyPlayed(entity: RecentlyPlayedEntity)

    @Query(
        """
        DELETE FROM recently_played WHERE trackId NOT IN (
            SELECT trackId FROM recently_played ORDER BY playedAtMs DESC LIMIT :maxCount
        )
        """,
    )
    suspend fun trimRecentlyPlayed(maxCount: Int = 120)

    @Query("DELETE FROM recently_played")
    suspend fun clearRecentlyPlayed()

    // --- Imported Tracks ---
    @Query("SELECT * FROM imported_tracks ORDER BY importedAtMs DESC")
    fun observeImportedTracks(): Flow<List<ImportedTrackEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertImportedTrack(entity: ImportedTrackEntity)

    @Query("DELETE FROM imported_tracks WHERE trackId = :trackId")
    suspend fun deleteImportedTrack(trackId: String)
}
