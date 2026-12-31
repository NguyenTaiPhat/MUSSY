package com.nguyentaiphat.mussy.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import com.nguyentaiphat.mussy.core.database.entity.ListeningEventEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface ListeningEventDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEvent(event: ListeningEventEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEvents(events: List<ListeningEventEntity>)

    @Query("SELECT * FROM listening_events WHERE playedAtMs >= :sinceMs ORDER BY playedAtMs DESC")
    fun observeEventsSince(sinceMs: Long): Flow<List<ListeningEventEntity>>

    @Query("SELECT * FROM listening_events ORDER BY playedAtMs DESC LIMIT :limit")
    fun observeAllEvents(limit: Int = 5_000): Flow<List<ListeningEventEntity>>

    @Query("SELECT * FROM listening_events ORDER BY playedAtMs DESC LIMIT :limit")
    suspend fun getAllEventsSnapshot(limit: Int = 5_000): List<ListeningEventEntity>

    @Query("DELETE FROM listening_events")
    suspend fun clearAllEvents()
}
