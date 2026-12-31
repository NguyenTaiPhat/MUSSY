package com.nguyentaiphat.mussy.core.database

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.nguyentaiphat.mussy.core.database.dao.DownloadDao
import com.nguyentaiphat.mussy.core.database.dao.LibraryDao
import com.nguyentaiphat.mussy.core.database.dao.ListeningEventDao
import com.nguyentaiphat.mussy.core.database.dao.LocalMusicDao
import com.nguyentaiphat.mussy.core.database.dao.LyricsDao
import com.nguyentaiphat.mussy.core.database.dao.PlaybackSessionDao
import com.nguyentaiphat.mussy.core.database.dao.SearchHistoryDao
import com.nguyentaiphat.mussy.core.database.entity.DownloadedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.FollowedArtistEntity
import com.nguyentaiphat.mussy.core.database.entity.ImportedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LikedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.ListeningEventEntity
import com.nguyentaiphat.mussy.core.database.entity.LocalFolderAllowlistEntity
import com.nguyentaiphat.mussy.core.database.entity.LocalTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LyricsCacheEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaybackSessionEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistEntity
import com.nguyentaiphat.mussy.core.database.entity.PlaylistTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.RecentlyPlayedEntity
import com.nguyentaiphat.mussy.core.database.entity.SavedAlbumEntity
import com.nguyentaiphat.mussy.core.database.entity.SearchHistoryEntity

@Database(
    entities = [
        PlaybackSessionEntity::class,
        SearchHistoryEntity::class,
        LikedTrackEntity::class,
        PlaylistEntity::class,
        PlaylistTrackEntity::class,
        SavedAlbumEntity::class,
        FollowedArtistEntity::class,
        RecentlyPlayedEntity::class,
        ImportedTrackEntity::class,
        LocalFolderAllowlistEntity::class,
        LocalTrackEntity::class,
        LyricsCacheEntity::class,
        DownloadedTrackEntity::class,
        ListeningEventEntity::class,
    ],
    version = 4,
    exportSchema = true,
)
abstract class MussyDatabase : RoomDatabase() {
    abstract fun playbackSessionDao(): PlaybackSessionDao
    abstract fun searchHistoryDao(): SearchHistoryDao
    abstract fun libraryDao(): LibraryDao
    abstract fun localMusicDao(): LocalMusicDao
    abstract fun lyricsDao(): LyricsDao
    abstract fun downloadDao(): DownloadDao
    abstract fun listeningEventDao(): ListeningEventDao

    companion object {
        val MIGRATION_1_2: Migration = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `liked_tracks` (
                        `trackId` TEXT NOT NULL,
                        `trackJson` TEXT NOT NULL,
                        `likedAtMs` INTEGER NOT NULL,
                        `syncedToYtm` INTEGER NOT NULL,
                        PRIMARY KEY(`trackId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `playlists` (
                        `id` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `description` TEXT,
                        `coverUrl` TEXT,
                        `isYtmSynced` INTEGER NOT NULL,
                        `ytmPlaylistId` TEXT,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `playlist_tracks` (
                        `playlistId` TEXT NOT NULL,
                        `trackId` TEXT NOT NULL,
                        `position` INTEGER NOT NULL,
                        `trackJson` TEXT NOT NULL,
                        `addedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`playlistId`, `trackId`),
                        FOREIGN KEY(`playlistId`) REFERENCES `playlists`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_playlist_tracks_playlistId_position` ON `playlist_tracks` (`playlistId`, `position`)",
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `saved_albums` (
                        `albumId` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `artistName` TEXT NOT NULL,
                        `artistId` TEXT,
                        `year` TEXT,
                        `coverUrl` TEXT,
                        `releaseType` TEXT NOT NULL,
                        `savedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`albumId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `followed_artists` (
                        `artistId` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `avatarUrl` TEXT,
                        `subtitle` TEXT,
                        `followedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`artistId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `recently_played` (
                        `trackId` TEXT NOT NULL,
                        `trackJson` TEXT NOT NULL,
                        `playedAtMs` INTEGER NOT NULL,
                        `playCount` INTEGER NOT NULL,
                        PRIMARY KEY(`trackId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `imported_tracks` (
                        `trackId` TEXT NOT NULL,
                        `sourceUrl` TEXT NOT NULL,
                        `trackJson` TEXT NOT NULL,
                        `importedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`trackId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `local_folder_allowlist` (
                        `bucketPath` TEXT NOT NULL,
                        `displayName` TEXT NOT NULL,
                        `enabled` INTEGER NOT NULL,
                        PRIMARY KEY(`bucketPath`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `local_tracks` (
                        `mediaStoreId` INTEGER NOT NULL,
                        `trackId` TEXT NOT NULL,
                        `bucketPath` TEXT NOT NULL,
                        `bucketName` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `artistName` TEXT NOT NULL,
                        `albumTitle` TEXT,
                        `durationSec` INTEGER NOT NULL,
                        `contentUri` TEXT NOT NULL,
                        `albumArtUri` TEXT,
                        `mimeType` TEXT,
                        `dateAddedSec` INTEGER NOT NULL,
                        `sizeBytes` INTEGER NOT NULL,
                        PRIMARY KEY(`mediaStoreId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_local_tracks_bucketPath` ON `local_tracks` (`bucketPath`)",
                )
            }
        }

        val MIGRATION_2_3: Migration = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `lyrics_cache` (
                        `trackId` TEXT NOT NULL,
                        `payloadJson` TEXT NOT NULL,
                        `offsetSec` REAL NOT NULL,
                        `isCustom` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`trackId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `downloaded_tracks` (
                        `trackId` TEXT NOT NULL,
                        `videoId` TEXT,
                        `trackJson` TEXT NOT NULL,
                        `filePath` TEXT NOT NULL,
                        `mimeType` TEXT NOT NULL,
                        `fileSizeBytes` INTEGER NOT NULL,
                        `qualityLabel` TEXT NOT NULL,
                        `downloadedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`trackId`)
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_downloaded_tracks_videoId` ON `downloaded_tracks` (`videoId`)",
                )
            }
        }

        val MIGRATION_3_4: Migration = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `listening_events` (
                        `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        `trackId` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `artistName` TEXT NOT NULL,
                        `coverUrl` TEXT,
                        `videoId` TEXT,
                        `durationSec` INTEGER NOT NULL,
                        `listenedSec` INTEGER NOT NULL,
                        `playedAtMs` INTEGER NOT NULL
                    )
                    """.trimIndent(),
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_listening_events_playedAtMs` ON `listening_events` (`playedAtMs`)",
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_listening_events_trackId` ON `listening_events` (`trackId`)",
                )
            }
        }
    }
}
