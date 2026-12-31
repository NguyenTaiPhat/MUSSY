package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class AudioSourceType { YOUTUBE, LOCAL, IMPORTED }

@Serializable
enum class StreamQuality(val wireKey: String) {
    HIGH_OPUS("high_opus"),
    HIGH_AAC("high_aac"),
    MEDIUM("medium"),
    LOW("low"),
    ;

    companion object {
        fun fromWireKey(raw: String?): StreamQuality =
            entries.firstOrNull { it.wireKey == raw } ?: HIGH_OPUS
    }
}

@Serializable
data class Track(
    val id: String,
    val videoId: String? = null,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val albumTitle: String? = null,
    val albumId: String? = null,
    val durationSec: Int = 0,
    val coverUrl: String? = null,
    val sourceType: AudioSourceType = AudioSourceType.YOUTUBE,
    val localUri: String? = null,
    val releaseYear: String? = null,
    val playCount: Long? = null,
    val playCountText: String? = null,
    val releaseDate: String? = null,
)
