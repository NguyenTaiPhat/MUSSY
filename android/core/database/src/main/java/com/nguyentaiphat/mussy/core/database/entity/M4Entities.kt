package com.nguyentaiphat.mussy.core.database.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "lyrics_cache")
data class LyricsCacheEntity(
    @PrimaryKey val trackId: String,
    val payloadJson: String,
    val offsetSec: Float = 0f,
    val isCustom: Boolean = false,
    val updatedAtMs: Long,
)

@Entity(
    tableName = "downloaded_tracks",
    indices = [Index(value = ["videoId"])],
)
data class DownloadedTrackEntity(
    @PrimaryKey val trackId: String,
    val videoId: String?,
    val trackJson: String,
    val filePath: String,
    val mimeType: String,
    val fileSizeBytes: Long,
    val qualityLabel: String,
    val downloadedAtMs: Long,
)
