package com.nguyentaiphat.mussy.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.nguyentaiphat.mussy.core.database.entity.PlaybackSessionEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface PlaybackSessionDao {
    @Query("SELECT * FROM playback_session WHERE id = 0 LIMIT 1")
    fun observeSession(): Flow<PlaybackSessionEntity?>

    @Query("SELECT * FROM playback_session WHERE id = 0 LIMIT 1")
    suspend fun getSession(): PlaybackSessionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(session: PlaybackSessionEntity)

    @Query("DELETE FROM playback_session")
    suspend fun clear()
}
