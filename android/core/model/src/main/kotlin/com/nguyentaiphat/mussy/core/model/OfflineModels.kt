package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class DownloadStatus { QUEUED, DOWNLOADING, COMPLETED, FAILED }

@Serializable
data class DownloadedTrackInfo(
    val trackId: String,
    val videoId: String?,
    val track: Track,
    val filePath: String,
    val mimeType: String,
    val fileSizeBytes: Long,
    val qualityLabel: String,
    val downloadedAtMs: Long,
)

data class ActiveDownloadProgress(
    val trackId: String,
    val title: String,
    val artistName: String,
    val coverUrl: String?,
    val progressFraction: Float = 0f,
    val bytesDownloaded: Long = 0L,
    val totalBytes: Long = -1L,
    val status: DownloadStatus = DownloadStatus.QUEUED,
    val errorMessage: String? = null,
)

data class OfflineCacheStats(
    val downloadedCount: Int = 0,
    val downloadedBytes: Long = 0L,
    val streamCacheBytes: Long = 0L,
    val streamCacheLimitMb: Int = 512,
)
