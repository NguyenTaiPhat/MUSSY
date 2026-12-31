package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.model.LyricsFormat
import com.nguyentaiphat.mussy.core.model.LyricsSyncBadge
import com.nguyentaiphat.mussy.core.model.SponsorBlockSegment
import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull
import kotlin.math.abs
import kotlin.math.round
import kotlin.math.roundToLong

/**
 * Pure JVM-testable lyrics synchronization, multi-source scoring, and format-parsing engine:
 * - Parses YouTube Music `ANDROID_MUSIC` `timedLyricsData` millisecond cues
 * - Parses YouTube TimedText `json3` caption tracks (filtering `[Music]`/`[Applause]` noise)
 * - Auto-computes MV intro offset from SponsorBlock `music_offtopic` / `intro` segments + duration delta
 * - Auto-scales timestamps for Slowed / Sped-Up / Nightcore tracks
 * - Computes exact 1-Tap Anchor Sync offset (`0.05s` resolution)
 * - Ranks competing parallel lyric providers globally so exact-sync beats off-beat karaoke
 */
object LyricsSyncEngine {

    private val CAPTION_NOISE_RE = Regex(
        """^\s*(?:[\[\(]\s*(?:music|âm nhạc|nhạc|nhạc nền|tiếng nhạc|applause|vỗ tay|laughter|cheering|instrumental|hòa tấu)\s*[\]\)]|[♪♫♬\s]+)\s*$""",
        RegexOption.IGNORE_CASE,
    )
    private val MULTI_SPACE_RE = Regex("""\s+""")

    /**
     * Extracts millisecond-accurate synced lyric lines from YouTube Music `ANDROID_MUSIC`
     * browse responses (`timedLyricsModel.lyricsData.timedLyricsData`).
     */
    fun parseYtmTimedLyrics(root: JsonElement): List<SyncedLyricLine> {
        val timedArr = findJsonArrayByKey(root, "timedLyricsData") ?: return emptyList()
        val out = mutableListOf<SyncedLyricLine>()
        for (el in timedArr) {
            val obj = el as? JsonObject ?: continue
            val rawLine = (obj["lyricLine"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            val cleaned = LrcParser.stripInlineMetadataTags(rawLine)
            if (cleaned.isEmpty() || CAPTION_NOISE_RE.matches(cleaned)) continue
            val cue = obj["cueRange"] as? JsonObject ?: continue
            val startMs = parseLongFlexible(cue["startTimeMilliseconds"]) ?: continue
            val endMs = parseLongFlexible(cue["endTimeMilliseconds"])?.takeIf { it > startMs }
            if (startMs < 0L) continue
            out += SyncedLyricLine(
                timeMs = startMs,
                text = cleaned,
                endTimeMs = endMs,
            )
        }
        return out.sortedBy { it.timeMs }
    }

    /**
     * Extracts synced lyric lines from YouTube TimedText `fmt=json3` responses (`events[].tStartMs` + `segs[].utf8`).
     */
    fun parseYouTubeJson3Captions(root: JsonObject): List<SyncedLyricLine> {
        val events = root["events"] as? JsonArray ?: return emptyList()
        val out = mutableListOf<SyncedLyricLine>()
        var lastText = ""
        var lastStartMs = -1L

        for (el in events) {
            val ev = el as? JsonObject ?: continue
            val startMs = parseLongFlexible(ev["tStartMs"]) ?: continue
            if (startMs < 0L) continue
            val durMs = parseLongFlexible(ev["dDurationMs"]) ?: 0L
            val segs = ev["segs"] as? JsonArray ?: continue

            val merged = segs.mapNotNull { segEl ->
                ((segEl as? JsonObject)?.get("utf8") as? JsonPrimitive)?.contentOrNull
            }.joinToString("")
                .replace('\n', ' ')
                .let { MULTI_SPACE_RE.replace(it, " ").trim() }

            if (merged.isEmpty() || CAPTION_NOISE_RE.matches(merged)) continue
            // Skip near-duplicate rolling caption frames within 350ms
            if (merged.equals(lastText, ignoreCase = true) && abs(startMs - lastStartMs) < 1_200L) {
                continue
            }

            val endMs = if (durMs > 250L) startMs + durMs else null
            out += SyncedLyricLine(
                timeMs = startMs,
                text = merged,
                endTimeMs = endMs,
            )
            lastText = merged
            lastStartMs = startMs
        }
        return out.sortedBy { it.timeMs }
    }

    /**
     * Scales all line & word timestamps proportionally for Slowed / Sped-Up / Nightcore tracks.
     */
    fun scaleLines(lines: List<SyncedLyricLine>, scale: Float): List<SyncedLyricLine> {
        if (lines.isEmpty() || abs(scale - 1f) < 0.015f || scale !in 0.60f..1.55f) return lines
        val factor = scale.toDouble()
        return lines.map { line ->
            val newStart = (line.timeMs * factor).roundToLong().coerceAtLeast(0L)
            val newEnd = line.endTimeMs?.let { (it * factor).roundToLong().coerceAtLeast(newStart) }
            val newWords = line.words.map { w ->
                val ws = (w.startMs * factor).roundToLong().coerceAtLeast(0L)
                val we = (w.endMs * factor).roundToLong().coerceAtLeast(ws)
                w.copy(startMs = ws, endMs = we)
            }
            line.copy(
                timeMs = newStart,
                endTimeMs = newEnd,
                words = newWords,
            )
        }
    }

    /**
     * Detects when a YouTube MV has a leading non-music intro (`music_offtopic` or `intro` via SponsorBlock)
     * AND the fetched studio lyric duration is shorter by roughly that intro length.
     * Returns positive seconds to delay lyrics so they align directly with the MV's actual music start.
     */
    fun computeMvAutoOffsetSec(
        trackDurationSec: Int,
        lyricDurationSec: Int?,
        sponsorSegments: List<SponsorBlockSegment>,
    ): Float {
        if (trackDurationSec <= 0 || lyricDurationSec == null || lyricDurationSec <= 0) return 0f
        val durDiff = (trackDurationSec - lyricDurationSec).toFloat()
        if (durDiff < 3.5f || durDiff > 110f) return 0f

        val leadingIntro = sponsorSegments
            .filter { seg ->
                (seg.category == "music_offtopic" || seg.category == "intro") &&
                    seg.startSec <= 5.0 &&
                    seg.endSec >= 3.5
            }
            .maxByOrNull { it.endSec }
            ?: return 0f

        val introSec = leadingIntro.endSec.toFloat()
        // Only auto-shift when the SponsorBlock intro is plausible relative to the track-vs-lyric duration gap
        if (introSec <= durDiff + 5.0f && abs(introSec - durDiff) <= 18.0f) {
            return (round(introSec * 10f) / 10f).coerceIn(0f, 95f)
        }
        return 0f
    }

    /**
     * Computes proportional time-scaling factor when a track title explicitly indicates Slowed or Sped-Up
     * and the playback duration diverges in the matching direction from the canonical studio LRC duration.
     */
    fun computeSpeedTimeScale(
        speedTag: TrackSpeedTag,
        trackDurationSec: Int,
        lyricDurationSec: Int?,
    ): Float {
        if (speedTag == TrackSpeedTag.NORMAL) return 1f
        if (trackDurationSec <= 30 || lyricDurationSec == null || lyricDurationSec <= 30) return 1f
        val ratio = trackDurationSec.toFloat() / lyricDurationSec.toFloat()
        return when (speedTag) {
            TrackSpeedTag.SLOWED -> if (ratio in 1.04f..1.48f) ratio else 1f
            TrackSpeedTag.SPED_UP -> if (ratio in 0.64f..0.96f) ratio else 1f
            TrackSpeedTag.NORMAL -> 1f
        }
    }

    /**
     * Solves exact manual `offsetSec` for 1-Tap Anchor Sync when the user anchors [lineTimeMs]
     * to the singer's current playback timestamp [currentPositionMs].
     */
    fun computeAnchorOffsetSec(
        currentPositionMs: Long,
        lineTimeMs: Long,
        autoOffsetSec: Float = 0f,
        btLatencyMs: Long = 0L,
    ): Float {
        val rawSec = ((currentPositionMs - btLatencyMs - lineTimeMs) / 1000.0) - autoOffsetSec.toDouble()
        val snapped = (round(rawSec * 20.0) / 20.0).toFloat() // 0.05s precision
        return snapped.coerceIn(-45f, 45f)
    }

    data class SyncedCandidateEval(
        val sourceId: String,
        val format: LyricsFormat,
        val isVideoIdExact: Boolean,
        val isCaptionTrack: Boolean,
        val isAutoCaption: Boolean,
        val hasWordTiming: Boolean,
        val strictMetadataMatch: Boolean,
        val trackDurationSec: Int?,
        val lyricDurationSec: Int?,
        val autoOffsetSec: Float,
        val timeScale: Float,
        val qualityScore: Int,
        val lineCount: Int,
    )

    /**
     * Global multi-source ranking score so exact-sync candidates ALWAYS beat off-beat karaoke.
     */
    fun scoreCandidate(eval: SyncedCandidateEval): Int {
        if (eval.format == LyricsFormat.PLAIN) {
            return when {
                eval.isVideoIdExact -> 320
                eval.strictMetadataMatch -> 250
                else -> 160
            }
        }
        if (eval.lineCount < 3) return 50

        // 1. Video-ID exact providers (locked 1:1 to exact YouTube audio/MV stream)
        if (eval.isVideoIdExact) {
            return when {
                eval.sourceId == "ytm_timed" -> 1060 + (eval.lineCount.coerceAtMost(80))
                eval.sourceId == "simpmusic" -> 1020 + (if (eval.hasWordTiming) 30 else 0)
                eval.isCaptionTrack && !eval.isAutoCaption -> 840
                eval.isCaptionTrack && eval.isAutoCaption -> 520
                else -> 980
            }
        }

        // 2. Non-videoId providers (LRCLIB / NetEase): duration lock & compensation dominate!
        val effectiveDurDiff = if (eval.trackDurationSec != null && eval.trackDurationSec > 0 &&
            eval.lyricDurationSec != null && eval.lyricDurationSec > 0
        ) {
            val adjustedLyricDur = (eval.lyricDurationSec * eval.timeScale) + eval.autoOffsetSec
            abs(eval.trackDurationSec - adjustedLyricDur)
        } else {
            null
        }

        var score = when {
            effectiveDurDiff == null -> 760
            effectiveDurDiff <= 2.2f -> 975
            effectiveDurDiff <= 4.5f -> 920
            effectiveDurDiff <= 8.0f -> 810
            effectiveDurDiff <= 15.0f -> 650
            effectiveDurDiff <= 25.0f -> 500
            else -> 260
        }

        if (eval.strictMetadataMatch) score += 40 else score -= 90
        if (eval.hasWordTiming && (effectiveDurDiff == null || effectiveDurDiff <= 4.5f)) {
            score += 45 // YRC/ELRC wins tie-breaks ONLY when duration is genuinely in sync!
        }
        if (eval.autoOffsetSec >= 3.5f && effectiveDurDiff != null && effectiveDurDiff <= 5f) {
            score += 35
        }
        if (abs(eval.timeScale - 1f) >= 0.04f && effectiveDurDiff != null && effectiveDurDiff <= 5f) {
            score += 35
        }
        score += (eval.qualityScore / 20).coerceIn(0, 35)
        return score
    }

    fun resolveBadge(eval: SyncedCandidateEval): LyricsSyncBadge = when {
        eval.format == LyricsFormat.PLAIN -> LyricsSyncBadge.PLAIN
        eval.isCaptionTrack -> LyricsSyncBadge.CAPTIONS
        eval.isVideoIdExact -> LyricsSyncBadge.VIDEO_EXACT
        abs(eval.timeScale - 1f) >= 0.04f -> LyricsSyncBadge.SPEED_SCALED
        eval.autoOffsetSec >= 3.5f -> LyricsSyncBadge.MV_AUTO_SYNCED
        eval.trackDurationSec != null && eval.lyricDurationSec != null &&
            abs(eval.trackDurationSec - eval.lyricDurationSec) <= 2 -> LyricsSyncBadge.DURATION_EXACT
        else -> LyricsSyncBadge.LINE_SYNCED
    }

    private fun findJsonArrayByKey(node: JsonElement, key: String): JsonArray? = when (node) {
        is JsonObject -> {
            (node[key] as? JsonArray)?.let { return it }
            node.values.firstNotNullOfOrNull { findJsonArrayByKey(it, key) }
        }
        is JsonArray -> node.firstNotNullOfOrNull { findJsonArrayByKey(it, key) }
        else -> null
    }

    private fun parseLongFlexible(el: JsonElement?): Long? {
        val prim = el as? JsonPrimitive ?: return null
        return prim.longOrNull ?: prim.contentOrNull?.trim()?.toLongOrNull()
    }
}
