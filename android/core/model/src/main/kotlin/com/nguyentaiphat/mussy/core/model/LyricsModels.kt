package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class WordTimingSource { EXACT, ESTIMATED }

@Serializable
enum class LyricsFormat { LRC, PLAIN }

@Serializable
enum class LyricsSyncBadge {
    VIDEO_EXACT,
    DURATION_EXACT,
    MV_AUTO_SYNCED,
    SPEED_SCALED,
    CAPTIONS,
    LINE_SYNCED,
    PLAIN,
    CUSTOM,
}

@Serializable
data class SyncedLyricWord(
    val startMs: Long,
    val endMs: Long,
    val text: String,
    val suffix: String = "",
)

@Serializable
data class SyncedLyricLine(
    val timeMs: Long,
    val text: String,
    val endTimeMs: Long? = null,
    val words: List<SyncedLyricWord> = emptyList(),
    val wordTimingSource: WordTimingSource = WordTimingSource.ESTIMATED,
)

@Serializable
data class LyricsPayload(
    val trackId: String,
    val found: Boolean,
    val format: LyricsFormat = LyricsFormat.PLAIN,
    val plainText: String? = null,
    val syncedLines: List<SyncedLyricLine> = emptyList(),
    val language: String = "vi",
    val isInstrumental: Boolean = false,
    val sourceProvider: String = "",
    val rightsAttribution: String? = null,
    val offsetSec: Float = 0f,
    val autoOffsetSec: Float = 0f,
    val timeScale: Float = 1f,
    val syncBadge: LyricsSyncBadge = LyricsSyncBadge.LINE_SYNCED,
    val isCustom: Boolean = false,
) {
    val totalOffsetSec: Float
        get() = offsetSec + autoOffsetSec

    val hasExactWordTiming: Boolean
        get() = syncedLines.any { it.wordTimingSource == WordTimingSource.EXACT && it.words.isNotEmpty() }
}

@Serializable
data class LyricsCandidate(
    val id: String,
    val title: String,
    val artist: String,
    val album: String? = null,
    val durationSec: Int = 0,
    val format: LyricsFormat = LyricsFormat.LRC,
    val content: String,
    val preview: String,
    val source: String,
    val hasWordTiming: Boolean = false,
)
