package com.nguyentaiphat.mussy.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.nguyentaiphat.mussy.core.database.entity.DownloadedTrackEntity
import com.nguyentaiphat.mussy.core.database.entity.LyricsCacheEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface LyricsDao {
    @Query("SELECT * FROM lyrics_cache WHERE trackId = :trackId LIMIT 1")
    suspend fun getByTrackId(trackId: String): LyricsCacheEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: LyricsCacheEntity)

    @Query("UPDATE lyrics_cache SET offsetSec = :offsetSec, updatedAtMs = :updatedAtMs WHERE trackId = :trackId")
    suspend fun updateOffset(trackId: String, offsetSec: Float, updatedAtMs: Long)

    @Query("DELETE FROM lyrics_cache WHERE trackId = :trackId")
    suspend fun deleteByTrackId(trackId: String)

    @Query("SELECT * FROM lyrics_cache WHERE isCustom = 1 ORDER BY updatedAtMs DESC")
    suspend fun getCustomLyrics(): List<LyricsCacheEntity>

    @Query("DELETE FROM lyrics_cache WHERE isCustom = 0")
    suspend fun clearNonCustomCache()
}

@Dao
interface DownloadDao {
    @Query("SELECT * FROM downloaded_tracks ORDER BY downloadedAtMs DESC")
    fun observeAll(): Flow<List<DownloadedTrackEntity>>

    @Query("SELECT trackId FROM downloaded_tracks")
    fun observeDownloadedIds(): Flow<List<String>>

    @Query("SELECT * FROM downloaded_tracks ORDER BY downloadedAtMs DESC")
    suspend fun getAll(): List<DownloadedTrackEntity>

    @Query("SELECT * FROM downloaded_tracks WHERE trackId = :trackId LIMIT 1")
    suspend fun getByTrackId(trackId: String): DownloadedTrackEntity?

    @Query("SELECT * FROM downloaded_tracks WHERE videoId = :videoId LIMIT 1")
    suspend fun getByVideoId(videoId: String): DownloadedTrackEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: DownloadedTrackEntity)

    @Query("DELETE FROM downloaded_tracks WHERE trackId = :trackId")
    suspend fun deleteByTrackId(trackId: String)

    @Query("DELETE FROM downloaded_tracks")
    suspend fun deleteAll()
}
