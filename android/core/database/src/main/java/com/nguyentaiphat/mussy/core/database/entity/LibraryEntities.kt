package com.nguyentaiphat.mussy.core.database.entity

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "liked_tracks")
data class LikedTrackEntity(
    @PrimaryKey val trackId: String,
    val trackJson: String,
    val likedAtMs: Long,
    val syncedToYtm: Boolean = false,
)

@Entity(tableName = "playlists")
data class PlaylistEntity(
    @PrimaryKey val id: String,
    val name: String,
    val description: String? = null,
    val coverUrl: String? = null,
    val isYtmSynced: Boolean = false,
    val ytmPlaylistId: String? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long,
)

@Entity(
    tableName = "playlist_tracks",
    primaryKeys = ["playlistId", "trackId"],
    foreignKeys = [
        ForeignKey(
            entity = PlaylistEntity::class,
            parentColumns = ["id"],
            childColumns = ["playlistId"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [Index(value = ["playlistId", "position"])],
)
data class PlaylistTrackEntity(
    val playlistId: String,
    val trackId: String,
    val position: Int,
    val trackJson: String,
    val addedAtMs: Long,
)

@Entity(tableName = "saved_albums")
data class SavedAlbumEntity(
    @PrimaryKey val albumId: String,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val year: String? = null,
    val coverUrl: String? = null,
    val releaseType: String = "album",
    val savedAtMs: Long,
)

@Entity(tableName = "followed_artists")
data class FollowedArtistEntity(
    @PrimaryKey val artistId: String,
    val name: String,
    val avatarUrl: String? = null,
    val subtitle: String? = null,
    val followedAtMs: Long,
)

@Entity(tableName = "recently_played")
data class RecentlyPlayedEntity(
    @PrimaryKey val trackId: String,
    val trackJson: String,
    val playedAtMs: Long,
    val playCount: Int = 1,
)

@Entity(tableName = "imported_tracks")
data class ImportedTrackEntity(
    @PrimaryKey val trackId: String,
    val sourceUrl: String,
    val trackJson: String,
    val importedAtMs: Long,
)

@Entity(tableName = "local_folder_allowlist")
data class LocalFolderAllowlistEntity(
    @PrimaryKey val bucketPath: String,
    val displayName: String,
    val enabled: Boolean = true,
)

@Entity(
    tableName = "local_tracks",
    indices = [Index(value = ["bucketPath"])],
)
data class LocalTrackEntity(
    @PrimaryKey val mediaStoreId: Long,
    val trackId: String,
    val bucketPath: String,
    val bucketName: String,
    val title: String,
    val artistName: String,
    val albumTitle: String? = null,
    val durationSec: Int = 0,
    val contentUri: String,
    val albumArtUri: String? = null,
    val mimeType: String? = null,
    val dateAddedSec: Long = 0L,
    val sizeBytes: Long = 0L,
)
