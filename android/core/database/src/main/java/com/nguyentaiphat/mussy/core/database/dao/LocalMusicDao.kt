package com.nguyentaiphat.mussy.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import com.nguyentaiphat.mussy.core.database.entity.LocalFolderAllowlistEntity
import com.nguyentaiphat.mussy.core.database.entity.LocalTrackEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface LocalMusicDao {
    @Query("SELECT * FROM local_tracks ORDER BY dateAddedSec DESC, title ASC")
    fun observeAllLocalTracks(): Flow<List<LocalTrackEntity>>

    @Query("SELECT * FROM local_folder_allowlist ORDER BY displayName ASC")
    fun observeFolders(): Flow<List<LocalFolderAllowlistEntity>>

    @Query("SELECT * FROM local_folder_allowlist")
    suspend fun getFolders(): List<LocalFolderAllowlistEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFolder(folder: LocalFolderAllowlistEntity)

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertFoldersIgnore(folders: List<LocalFolderAllowlistEntity>)

    @Query("UPDATE local_folder_allowlist SET enabled = :enabled WHERE bucketPath = :bucketPath")
    suspend fun setFolderEnabled(bucketPath: String, enabled: Boolean)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLocalTracks(tracks: List<LocalTrackEntity>)

    @Query("DELETE FROM local_tracks")
    suspend fun clearLocalTracks()

    @Transaction
    suspend fun replaceScanResults(
        tracks: List<LocalTrackEntity>,
        discoveredFolders: List<LocalFolderAllowlistEntity>,
    ) {
        clearLocalTracks()
        if (tracks.isNotEmpty()) {
            upsertLocalTracks(tracks)
        }
        if (discoveredFolders.isNotEmpty()) {
            insertFoldersIgnore(discoveredFolders)
        }
    }
}
