package com.nguyentaiphat.mussy.core.database.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "listening_events",
    indices = [
        Index(value = ["playedAtMs"]),
        Index(value = ["trackId"]),
    ],
)
data class ListeningEventEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val trackId: String,
    val title: String,
    val artistName: String,
    val coverUrl: String? = null,
    val videoId: String? = null,
    val durationSec: Int = 0,
    val listenedSec: Int = 0,
    val playedAtMs: Long,
)
