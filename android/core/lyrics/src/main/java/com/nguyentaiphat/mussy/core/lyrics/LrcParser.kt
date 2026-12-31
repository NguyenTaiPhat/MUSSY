package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import com.nguyentaiphat.mussy.core.model.SyncedLyricWord
import com.nguyentaiphat.mussy.core.model.WordTimingSource
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/**
 * 1:1 Kotlin port of Mussy Desktop `lrc-parser.ts` + Rust `ytmusic.rs` YRC helpers.
 * Supports:
 * - NetEase YRC word-level format: `[lineStartMs,lineDurMs](wordStartMs,wordDurMs,0)text`
 * - Enhanced LRC inline word tags: `[mm:ss.xx]<mm:ss.xx>word <mm:ss.xx>word`
 * - Standard LRC (including multi-timestamp repeated lines): `[mm:ss.xx][mm:ss.xx]line`
 */
object LrcParser {

    private val LEADING_TIMESTAMP_RE = Regex("""^\s*\[(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?]""")
    private val INLINE_WORD_TAG_RE = Regex("""<(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?>""")
    private val YRC_LINE_RE = Regex("""^\s*\[(\d+),(\d+)](.+)$""")
    private val YRC_WORD_TAG_RE = Regex("""\((\d+),(\d+),(-?\d+)\)""")
    private val CJK_CHAR_RE = Regex("""[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]""")
    private val TRAILING_PUNCT_RE = Regex("""^[.,!?;:'"’”)）\]】…」』~、。！？]+$""")
    private val PUNCT_STRIP_RE = Regex("""[.,!?;:'"’”)）\]】…」』~、。！？]""")
    private val END_PUNCT_RE = Regex("""[.,!?…、。！？]$""")
    private val LIGHT_PUNCT_RE = Regex("""[,.、]$""")
    private val CHUNK_RE = Regex("""(\S+)(\s*)""")
    private val INLINE_METADATA_TAG_RE = Regex("""\{[a-zA-Z0-9_.:/\s-]{1,40}\}\s*""")

    fun stripInlineMetadataTags(raw: String): String =
        INLINE_METADATA_TAG_RE.replace(raw, "").trim()

    data class KaraokeToken(
        val text: String,
        val suffix: String,
        val weight: Double,
    )

    private data class ChunkParts(
        val leadingSpaces: String,
        val body: String,
        val suffix: String,
    )

    private data class EnhancedSegment(
        val startMs: Long,
        var endMs: Long?,
        val body: String,
        var suffix: String,
    )

    private data class PendingEnhanced(
        val origIdx: Int,
        val timeMs: Long,
        val text: String,
        val primaryTimeMs: Long,
        val segments: List<EnhancedSegment>,
    )

    private fun toMs(minutes: Int, seconds: Int, frac: String?): Long {
        val millis = if (!frac.isNullOrEmpty()) {
            frac.padEnd(3, '0').take(3).toLongOrNull() ?: 0L
        } else {
            0L
        }
        return minutes * 60_000L + seconds * 1_000L + millis
    }

    private fun splitChunkTextAndSuffix(rawChunk: String): ChunkParts {
        var leadEnd = 0
        while (leadEnd < rawChunk.length && rawChunk[leadEnd].isWhitespace()) leadEnd++
        val leadingSpaces = rawChunk.substring(0, leadEnd)
        val afterLead = rawChunk.substring(leadEnd)

        var trailStart = afterLead.length
        while (trailStart > 0 && afterLead[trailStart - 1].isWhitespace()) trailStart--
        val body = afterLead.substring(0, trailStart)
        val suffix = afterLead.substring(trailStart)
        return ChunkParts(leadingSpaces, body, suffix)
    }

    fun tokenizeTextForKaraoke(text: String): List<KaraokeToken> {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return emptyList()
        val tokens = mutableListOf<KaraokeToken>()

        for (match in CHUNK_RE.findAll(trimmed)) {
            val wordChunk = match.groupValues[1]
            val trailingSpace = match.groupValues[2]
            if (wordChunk.isEmpty()) continue

            if (!CJK_CHAR_RE.containsMatchIn(wordChunk)) {
                tokens += KaraokeToken(
                    text = wordChunk,
                    suffix = trailingSpace,
                    weight = computeTokenWeight(wordChunk),
                )
                continue
            }

            val subTokens = mutableListOf<String>()
            val latinBuffer = StringBuilder()
            var i = 0
            while (i < wordChunk.length) {
                val cp = wordChunk.codePointAt(i)
                val chStr = String(Character.toChars(cp))
                i += Character.charCount(cp)
                when {
                    CJK_CHAR_RE.matches(chStr) -> {
                        if (latinBuffer.isNotEmpty()) {
                            subTokens += latinBuffer.toString()
                            latinBuffer.clear()
                        }
                        subTokens += chStr
                    }
                    TRAILING_PUNCT_RE.matches(chStr) && subTokens.isNotEmpty() && latinBuffer.isEmpty() -> {
                        val lastIdx = subTokens.lastIndex
                        subTokens[lastIdx] = subTokens[lastIdx] + chStr
                    }
                    else -> latinBuffer.append(chStr)
                }
            }
            if (latinBuffer.isNotEmpty()) {
                subTokens += latinBuffer.toString()
            }

            subTokens.forEachIndexed { idx, part ->
                tokens += KaraokeToken(
                    text = part,
                    suffix = if (idx == subTokens.lastIndex) trailingSpace else "",
                    weight = computeTokenWeight(part),
                )
            }
        }
        return tokens
    }

    private fun computeTokenWeight(token: String): Double {
        val core = PUNCT_STRIP_RE.replace(token, "")
        val charCount = core.codePointCount(0, core.length)
        var weight = if (CJK_CHAR_RE.containsMatchIn(core)) {
            max(1.2, charCount * 1.45)
        } else {
            max(1.0, min(3.5, 0.72 + charCount * 0.14))
        }
        if (END_PUNCT_RE.containsMatchIn(token)) {
            weight += if (LIGHT_PUNCT_RE.containsMatchIn(token)) 0.35 else 0.6
        }
        return weight
    }

    private fun distributeSpanAcrossTokens(
        tokens: List<KaraokeToken>,
        startMs: Long,
        endMs: Long,
    ): List<SyncedLyricWord> {
        if (tokens.isEmpty()) return emptyList()
        val safeStart = max(0L, startMs)
        val safeEnd = max(safeStart, endMs)
        val span = (safeEnd - safeStart).toDouble()
        val totalWeight = tokens.sumOf { it.weight }.takeIf { it > 0.0 } ?: tokens.size.toDouble()

        var cursor = safeStart
        var weightAcc = 0.0
        return tokens.mapIndexed { idx, tok ->
            weightAcc += tok.weight
            val wStart = cursor
            val wEnd = if (idx == tokens.lastIndex) {
                safeEnd
            } else {
                max(wStart, (safeStart + (span * weightAcc) / totalWeight).roundToLong())
            }
            cursor = wEnd
            SyncedLyricWord(
                startMs = wStart,
                endMs = wEnd,
                text = tok.text,
                suffix = tok.suffix,
            )
        }
    }

    private fun parseYrcLine(rawLine: String): SyncedLyricLine? {
        val match = YRC_LINE_RE.matchEntire(rawLine) ?: return null
        val lineStartMs = match.groupValues[1].toLongOrNull() ?: return null
        val lineDurMs = match.groupValues[2].toLongOrNull() ?: return null
        val body = match.groupValues[3]

        val tags = YRC_WORD_TAG_RE.findAll(body).toList()
        if (tags.isEmpty()) return null

        val words = mutableListOf<SyncedLyricWord>()
        for (i in tags.indices) {
            val tag = tags[i]
            val wStartTag = tag.groupValues[1].toLongOrNull() ?: continue
            val wDurTag = tag.groupValues[2].toLongOrNull() ?: 0L
            val nextStartIdx = if (i + 1 < tags.size) tags[i + 1].range.first else body.length
            val rawChunk = body.substring(tag.range.last + 1, nextStartIdx)
            val (leadingSpaces, chunkBody, suffix) = splitChunkTextAndSuffix(rawChunk)

            if (leadingSpaces.isNotEmpty() && words.isNotEmpty()) {
                val prev = words[words.lastIndex]
                words[words.lastIndex] = prev.copy(suffix = prev.suffix + leadingSpaces)
            }
            if (chunkBody.isEmpty()) {
                if (suffix.isNotEmpty() && words.isNotEmpty()) {
                    val prev = words[words.lastIndex]
                    words[words.lastIndex] = prev.copy(suffix = prev.suffix + suffix)
                }
                continue
            }

            val wStart = max(0L, wStartTag)
            val wEnd = wStart + max(0L, wDurTag)
            val subTokens = if (chunkBody.any { it.isWhitespace() }) {
                tokenizeTextForKaraoke(chunkBody)
            } else {
                listOf(KaraokeToken(chunkBody, "", 1.0))
            }

            if (subTokens.size == 1) {
                words += SyncedLyricWord(
                    startMs = wStart,
                    endMs = wEnd,
                    text = subTokens[0].text,
                    suffix = suffix,
                )
            } else {
                val distributed = distributeSpanAcrossTokens(subTokens, wStart, wEnd).toMutableList()
                if (suffix.isNotEmpty() && distributed.isNotEmpty()) {
                    val last = distributed[distributed.lastIndex]
                    distributed[distributed.lastIndex] = last.copy(suffix = last.suffix + suffix)
                }
                words += distributed
            }
        }

        val text = words.joinToString("") { it.text + it.suffix }.trim()
        if (text.isEmpty()) return null

        val lastWordEnd = words.lastOrNull()?.endMs ?: lineStartMs
        val endTimeMs = if (lineDurMs > 0L) {
            max(lineStartMs + lineDurMs, lastWordEnd)
        } else {
            max(lineStartMs, lastWordEnd)
        }

        return SyncedLyricLine(
            timeMs = lineStartMs,
            text = text,
            endTimeMs = endTimeMs,
            words = words,
            wordTimingSource = WordTimingSource.EXACT,
        )
    }

    private fun parseEnhancedLrcSegments(
        remaining: String,
        lineStartMs: Long,
    ): Pair<String, List<EnhancedSegment>>? {
        val matches = INLINE_WORD_TAG_RE.findAll(remaining).toList()
        if (matches.isEmpty()) return null

        val rawSegments = mutableListOf<EnhancedSegment>()

        val first = matches[0]
        val firstTimeMs = toMs(
            first.groupValues[1].toInt(),
            first.groupValues[2].toInt(),
            first.groupValues[3].ifEmpty { null },
        )
        if (first.range.first > 0) {
            val prefixChunk = remaining.substring(0, first.range.first)
            val (_, body, suffix) = splitChunkTextAndSuffix(prefixChunk)
            if (body.isNotEmpty()) {
                rawSegments += EnhancedSegment(lineStartMs, firstTimeMs, body, suffix)
            }
        }

        for (i in matches.indices) {
            val tag = matches[i]
            val tagTimeMs = toMs(
                tag.groupValues[1].toInt(),
                tag.groupValues[2].toInt(),
                tag.groupValues[3].ifEmpty { null },
            )
            val nextTag = matches.getOrNull(i + 1)
            val nextTimeMs = nextTag?.let {
                toMs(
                    it.groupValues[1].toInt(),
                    it.groupValues[2].toInt(),
                    it.groupValues[3].ifEmpty { null },
                )
            }
            val rawChunk = remaining.substring(tag.range.last + 1, nextTag?.range?.first ?: remaining.length)
            val (leadingSpaces, body, suffix) = splitChunkTextAndSuffix(rawChunk)

            if (leadingSpaces.isNotEmpty() && rawSegments.isNotEmpty()) {
                rawSegments.last().suffix += leadingSpaces
            }
            if (body.isEmpty()) {
                if (suffix.isNotEmpty() && rawSegments.isNotEmpty()) {
                    rawSegments.last().suffix += suffix
                }
                continue
            }

            rawSegments += EnhancedSegment(tagTimeMs, nextTimeMs, body, suffix)
        }

        val text = rawSegments.joinToString("") { it.body + it.suffix }.trim()
        if (text.isEmpty()) return null

        val lastTag = matches.last()
        val lastTagTimeMs = toMs(
            lastTag.groupValues[1].toInt(),
            lastTag.groupValues[2].toInt(),
            lastTag.groupValues[3].ifEmpty { null },
        )
        val trailingAfterLast = remaining.substring(lastTag.range.last + 1).trim()
        if (trailingAfterLast.isEmpty() && rawSegments.isNotEmpty()) {
            val lastSeg = rawSegments.last()
            if (lastSeg.endMs == null || lastTagTimeMs >= lastSeg.startMs) {
                lastSeg.endMs = max(lastSeg.startMs, lastTagTimeMs)
            }
        }

        return text to rawSegments
    }

    private fun buildExactWordsFromEnhancedSegments(
        segments: List<EnhancedSegment>,
        shiftMs: Long,
        fallbackLineEndMs: Long,
    ): Pair<List<SyncedLyricWord>, Long> {
        val words = mutableListOf<SyncedLyricWord>()
        for (seg in segments) {
            val shiftedStart = max(0L, seg.startMs + shiftMs)
            val rawEnd = if (seg.endMs != null) {
                max(shiftedStart, seg.endMs!! + shiftMs)
            } else {
                max(shiftedStart + 350L, fallbackLineEndMs)
            }

            val subTokens = if (seg.body.any { it.isWhitespace() }) {
                tokenizeTextForKaraoke(seg.body)
            } else {
                listOf(KaraokeToken(seg.body, "", 1.0))
            }

            if (subTokens.size == 1) {
                words += SyncedLyricWord(
                    startMs = shiftedStart,
                    endMs = rawEnd,
                    text = subTokens[0].text,
                    suffix = seg.suffix,
                )
            } else {
                val distributed = distributeSpanAcrossTokens(subTokens, shiftedStart, rawEnd).toMutableList()
                if (seg.suffix.isNotEmpty() && distributed.isNotEmpty()) {
                    val last = distributed[distributed.lastIndex]
                    distributed[distributed.lastIndex] = last.copy(suffix = last.suffix + seg.suffix)
                }
                words += distributed
            }
        }
        val endTimeMs = words.lastOrNull()?.endMs ?: fallbackLineEndMs
        return words to endTimeMs
    }

    fun hasExactWordTimingTags(raw: String): Boolean {
        if (raw.isBlank()) return false
        for (line in raw.lineSequence()) {
            val trimmed = line.trim()
            if (trimmed.isEmpty() || (trimmed.startsWith("{") && trimmed.endsWith("}"))) continue
            if (YRC_LINE_RE.matches(trimmed) && YRC_WORD_TAG_RE.containsMatchIn(trimmed)) return true
            if (LEADING_TIMESTAMP_RE.containsMatchIn(trimmed) && INLINE_WORD_TAG_RE.containsMatchIn(trimmed)) {
                return true
            }
        }
        return false
    }

    fun hasLrcTimestamps(raw: String): Boolean {
        if (raw.isBlank()) return false
        for (line in raw.lineSequence()) {
            val trimmed = line.trim()
            if (trimmed.isEmpty() || (trimmed.startsWith("{") && trimmed.endsWith("}"))) continue
            if (YRC_LINE_RE.matches(trimmed) || LEADING_TIMESTAMP_RE.containsMatchIn(trimmed)) {
                return true
            }
        }
        return false
    }

    fun buildEstimatedLineWords(
        text: String,
        lineStartMs: Long,
        nextLineTimeMs: Long?,
        fallbackTrackDurationMs: Long? = null,
    ): Pair<Long, List<SyncedLyricWord>> {
        val tokens = tokenizeTextForKaraoke(text)
        val safeStart = max(0L, lineStartMs)
        if (tokens.isEmpty()) return safeStart to emptyList()

        val totalWeight = tokens.sumOf { it.weight }.takeIf { it > 0.0 } ?: tokens.size.toDouble()
        val naturalMaxMs = max(2_200.0, min(10_500.0, totalWeight * 540.0 + 1_200.0))

        val hardLimitMs = when {
            nextLineTimeMs != null && nextLineTimeMs > safeStart -> (nextLineTimeMs - safeStart).toDouble()
            fallbackTrackDurationMs != null && fallbackTrackDurationMs > safeStart ->
                min((fallbackTrackDurationMs - safeStart).toDouble(), naturalMaxMs)
            else -> max(2_000.0, min(8_500.0, totalWeight * 480.0 + 800.0))
        }

        val breathGapMs = if (nextLineTimeMs != null && hardLimitMs > 1_600.0) {
            min(260.0, hardLimitMs * 0.08)
        } else {
            0.0
        }
        val targetSpanMs = min(hardLimitMs - breathGapMs, naturalMaxMs)
        val safeSpanMs = min(hardLimitMs, max(min(hardLimitMs, 350.0), targetSpanMs))
        val endTimeMs = (safeStart + safeSpanMs).roundToLong()

        return endTimeMs to distributeSpanAcrossTokens(tokens, safeStart, endTimeMs)
    }

    fun ensureKaraokeLines(
        lines: List<SyncedLyricLine>,
        trackDurationSec: Int? = null,
    ): List<SyncedLyricLine> {
        if (lines.isEmpty()) return emptyList()
        val fallbackDurationMs = trackDurationSec?.takeIf { it > 0 }?.let { it * 1_000L }

        return lines.mapIndexed { idx, line ->
            val nextLineTimeMs = lines.getOrNull(idx + 1)?.timeMs
            if (line.words.isNotEmpty() && line.wordTimingSource == WordTimingSource.EXACT) {
                val (estimatedTailEnd, _) = buildEstimatedLineWords(
                    line.text,
                    line.timeMs,
                    nextLineTimeMs,
                    fallbackDurationMs,
                )
                val words = line.words.mapIndexed { wIdx, w ->
                    if (wIdx == line.words.lastIndex && w.endMs <= w.startMs && estimatedTailEnd > w.startMs) {
                        w.copy(endMs = estimatedTailEnd)
                    } else {
                        w
                    }
                }
                val lastWordEnd = words.lastOrNull()?.endMs ?: line.timeMs
                val resolvedEndMs = if (line.endTimeMs != null && line.endTimeMs!! > line.timeMs) {
                    line.endTimeMs!!
                } else {
                    max(lastWordEnd, estimatedTailEnd)
                }
                line.copy(
                    endTimeMs = resolvedEndMs,
                    words = words,
                    wordTimingSource = WordTimingSource.EXACT,
                )
            } else {
                val (endTimeMs, words) = buildEstimatedLineWords(
                    line.text,
                    line.timeMs,
                    nextLineTimeMs,
                    fallbackDurationMs,
                )
                line.copy(
                    endTimeMs = endTimeMs,
                    words = words,
                    wordTimingSource = WordTimingSource.ESTIMATED,
                )
            }
        }
    }

    fun parseLrc(lrc: String): List<SyncedLyricLine> {
        if (lrc.isBlank()) return emptyList()

        val rawLines = mutableListOf<SyncedLyricLine>()
        val pendingEnhanced = mutableListOf<PendingEnhanced>()

        for (rawLine in lrc.lineSequence()) {
            val trimmed = rawLine.trim()
            if (trimmed.isEmpty()) continue
            if (trimmed.startsWith("{") && trimmed.endsWith("}")) continue

            val yrcParsed = parseYrcLine(trimmed)
            if (yrcParsed != null) {
                rawLines += yrcParsed
                continue
            }

            var remaining = rawLine
            val timestamps = mutableListOf<Long>()
            while (true) {
                val m = LEADING_TIMESTAMP_RE.find(remaining) ?: break
                timestamps += toMs(
                    m.groupValues[1].toInt(),
                    m.groupValues[2].toInt(),
                    m.groupValues[3].ifEmpty { null },
                )
                remaining = remaining.substring(m.range.last + 1)
            }
            if (timestamps.isEmpty()) continue

            val primaryTimeMs = timestamps[0]
            val cleanedRemaining = stripInlineMetadataTags(remaining)
            val enhanced = parseEnhancedLrcSegments(cleanedRemaining, primaryTimeMs)
            if (enhanced != null) {
                val (text, segments) = enhanced
                for (ts in timestamps) {
                    val origIdx = rawLines.size
                    rawLines += SyncedLyricLine(
                        timeMs = ts,
                        text = text,
                        wordTimingSource = WordTimingSource.EXACT,
                    )
                    pendingEnhanced += PendingEnhanced(
                        origIdx = origIdx,
                        timeMs = ts,
                        text = text,
                        primaryTimeMs = primaryTimeMs,
                        segments = segments,
                    )
                }
                continue
            }

            val text = cleanedRemaining.trim()
            if (text.isEmpty()) continue
            for (ts in timestamps) {
                rawLines += SyncedLyricLine(timeMs = ts, text = text)
            }
        }

        val indexed = rawLines.mapIndexed { idx, line -> idx to line }
            .sortedBy { it.second.timeMs }
            .toMutableList()

        if (pendingEnhanced.isNotEmpty()) {
            val sortedPosByOrig = HashMap<Int, Int>(indexed.size)
            indexed.forEachIndexed { sortedIdx, (origIdx, _) ->
                sortedPosByOrig[origIdx] = sortedIdx
            }
            for (pending in pendingEnhanced) {
                val sortedIdx = sortedPosByOrig[pending.origIdx] ?: continue
                val nextLine = indexed.getOrNull(sortedIdx + 1)?.second
                val (fallbackEndMs, _) = buildEstimatedLineWords(
                    pending.text,
                    pending.timeMs,
                    nextLine?.timeMs,
                )
                val shiftMs = pending.timeMs - pending.primaryTimeMs
                val (words, endTimeMs) = buildExactWordsFromEnhancedSegments(
                    pending.segments,
                    shiftMs,
                    fallbackEndMs,
                )
                val current = indexed[sortedIdx]
                indexed[sortedIdx] = current.first to current.second.copy(
                    endTimeMs = endTimeMs,
                    words = words,
                    wordTimingSource = WordTimingSource.EXACT,
                )
            }
        }

        return indexed.map { it.second }
    }

    fun computeKaraokeWordProgress(word: SyncedLyricWord, positionMs: Long): Float {
        if (positionMs < word.startMs) return 0f
        val span = word.endMs - word.startMs
        if (span <= 0L) return 1f
        if (positionMs >= word.endMs) return 1f
        return ((positionMs - word.startMs).toFloat() / span.toFloat()).coerceIn(0f, 1f)
    }

    fun findActiveLyricIndex(lines: List<SyncedLyricLine>, positionMs: Long): Int {
        val first = lines.firstOrNull() ?: return -1
        if (positionMs < first.timeMs) return -1

        var low = 0
        var high = lines.lastIndex
        var active = -1
        while (low <= high) {
            val mid = (low + high) ushr 1
            if (lines[mid].timeMs <= positionMs) {
                active = mid
                low = mid + 1
            } else {
                high = mid - 1
            }
        }
        return active
    }

    fun lrcQualityScore(raw: String): Int {
        var total = 0
        var fine = 0
        var startsAtZero = false
        for (line in raw.lineSequence()) {
            val t = line.trim()
            if (LEADING_TIMESTAMP_RE.containsMatchIn(t)) {
                if (total == 0 && t.startsWith("[00:00.00]")) {
                    startsAtZero = true
                }
                total++
                val closeIdx = t.indexOf(']')
                if (closeIdx > 0) {
                    val ts = t.substring(0, closeIdx + 1)
                    if (!ts.endsWith(".00]") && !ts.endsWith(".50]")) {
                        fine++
                    }
                }
            }
        }
        if (total == 0) return 0
        val precisionPct = (fine * 100) / total
        val countBonus = if (total >= 12) 30 else total * 2
        val zeroPenalty = if (startsAtZero) 25 else 0
        return (precisionPct + countBonus - zeroPenalty).coerceAtLeast(0)
    }

    fun buildLyricsPreview(raw: String): String {
        val parsed = parseLrc(raw)
        if (parsed.isNotEmpty()) {
            return parsed.take(3).joinToString(" · ") { it.text }.take(140)
        }
        return raw.lineSequence()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .take(3)
            .joinToString(" · ")
            .take(140)
    }
}
