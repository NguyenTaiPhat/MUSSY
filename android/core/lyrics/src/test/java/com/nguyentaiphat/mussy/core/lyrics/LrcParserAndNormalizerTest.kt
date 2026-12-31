package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.model.WordTimingSource
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LrcParserAndNormalizerTest {

    @Test
    fun parsesNetEaseYrcExactWordTimings() {
        val yrc = """
            {"t":0,"c":[{"tx":"Credit"}]}
            [12000,3200](12000,600,0)Em (12600,800,0)ơi (13400,1800,0)đừng khóc
        """.trimIndent()

        assertTrue(LrcParser.hasExactWordTimingTags(yrc))
        val lines = LrcParser.parseLrc(yrc)
        assertEquals(1, lines.size)
        val line = lines[0]
        assertEquals(12_000L, line.timeMs)
        assertEquals(15_200L, line.endTimeMs)
        assertEquals("Em ơi đừng khóc", line.text)
        assertEquals(WordTimingSource.EXACT, line.wordTimingSource)
        assertEquals(4, line.words.size)
        assertEquals("Em", line.words[0].text)
        assertEquals(12_000L, line.words[0].startMs)
        assertEquals(12_600L, line.words[0].endMs)
        assertEquals("khóc", line.words[3].text)
        assertEquals(15_200L, line.words[3].endMs)
    }

    @Test
    fun parsesEnhancedLrcInlineTags() {
        val elrc = "[00:10.00]<00:10.00>Hello <00:10.80>world<00:11.60>"
        assertTrue(LrcParser.hasExactWordTimingTags(elrc))
        val lines = LrcParser.parseLrc(elrc)
        assertEquals(1, lines.size)
        val line = lines[0]
        assertEquals("Hello world", line.text)
        assertEquals(2, line.words.size)
        assertEquals(10_000L, line.words[0].startMs)
        assertEquals(10_800L, line.words[0].endMs)
        assertEquals(10_800L, line.words[1].startMs)
        assertEquals(11_600L, line.words[1].endMs)
    }

    @Test
    fun parsesMultiTimestampStandardLrcAndEnrichesEstimatedKaraoke() {
        val lrc = """
            [00:05.50][00:25.50]Điệp khúc ngân vang
            [00:12.00]Câu thứ hai dài hơn
        """.trimIndent()

        assertFalse(LrcParser.hasExactWordTimingTags(lrc))
        val parsed = LrcParser.parseLrc(lrc)
        assertEquals(3, parsed.size)
        assertEquals(5_500L, parsed[0].timeMs)
        assertEquals(12_000L, parsed[1].timeMs)
        assertEquals(25_500L, parsed[2].timeMs)

        val enriched = LrcParser.ensureKaraokeLines(parsed, trackDurationSec = 180)
        assertTrue(enriched.all { it.words.isNotEmpty() && it.wordTimingSource == WordTimingSource.ESTIMATED })
        assertEquals(0, LrcParser.findActiveLyricIndex(enriched, 6_000L))
        assertEquals(1, LrcParser.findActiveLyricIndex(enriched, 15_000L))
        assertEquals(-1, LrcParser.findActiveLyricIndex(enriched, 2_000L))
    }

    @Test
    fun tokenizesCjkCharactersIndividuallyWhilePreservingVietnameseWords() {
        val tokens = LrcParser.tokenizeTextForKaraoke("夜に駆ける cùng em")
        assertEquals(listOf("夜", "に", "駆", "け", "る", "cùng", "em"), tokens.map { it.text })
    }

    @Test
    fun computesKaraokeWordSweepProgressLinearly() {
        val lines = LrcParser.parseLrc("[1000,1000](1000,1000,0)Test")
        val word = lines[0].words[0]
        assertEquals(0f, LrcParser.computeKaraokeWordProgress(word, 500L), 0.001f)
        assertEquals(0.5f, LrcParser.computeKaraokeWordProgress(word, 1_500L), 0.001f)
        assertEquals(1f, LrcParser.computeKaraokeWordProgress(word, 2_500L), 0.001f)
    }

    @Test
    fun normalizesVietnameseDiacriticsAndNoisyYoutubeTitles() {
        val cands = LyricsQueryNormalizer.buildLyricsCandidates(
            rawTitle = "Sơn Tùng M-TP - Đừng Làm Trái Tim Anh Đau (Official Music Video)",
            rawArtist = "Sơn Tùng M-TP - Topic",
        )
        assertTrue(cands.any { it.trackName.contains("Đừng Làm Trái Tim Anh Đau") && it.artistName == "Sơn Tùng M-TP" })
        assertTrue(LyricsQueryNormalizer.isTitleMatch(listOf("Đừng Làm Trái Tim Anh Đau"), "Dung Lam Trai Tim Anh Dau"))
        assertTrue(LyricsQueryNormalizer.isArtistMatch(listOf("Sơn Tùng M-TP"), "Son Tung M-TP feat. Onionn"))
        assertFalse(LyricsQueryNormalizer.isArtistMatch(listOf("Đen Vâu"), "Sơn Tùng M-TP"))
    }

    @Test
    fun stripsAppleTtmlAgentMetadataTagsFromLrcLines() {
        val raw = """
            [00:12.00]{agent:v1}Áo em tôi nửa mặc, nửa che
            [00:15.50]{agent:v2}{bg}Trái tim thơ ngây khe khẽ
        """.trimIndent()
        val parsed = LrcParser.parseLrc(raw)
        assertEquals(2, parsed.size)
        assertEquals("Áo em tôi nửa mặc, nửa che", parsed[0].text)
        assertEquals("Trái tim thơ ngây khe khẽ", parsed[1].text)
    }
}
