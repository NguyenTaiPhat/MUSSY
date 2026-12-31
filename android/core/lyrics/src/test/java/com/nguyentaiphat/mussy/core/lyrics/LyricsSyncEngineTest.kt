package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.model.LyricsFormat
import com.nguyentaiphat.mussy.core.model.LyricsSyncBadge
import com.nguyentaiphat.mussy.core.model.SponsorBlockSegment
import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import com.nguyentaiphat.mussy.core.model.SyncedLyricWord
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LyricsSyncEngineTest {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun parsesAndroidMusicTimedLyricsAndFiltersNoise() {
        val raw = """
            {
              "contents": {
                "elementRenderer": {
                  "newElement": {
                    "type": {
                      "componentType": {
                        "model": {
                          "timedLyricsModel": {
                            "lyricsData": {
                              "timedLyricsData": [
                                {"lyricLine": "♪", "cueRange": {"startTimeMilliseconds": "1000", "endTimeMilliseconds": "4000"}},
                                {"lyricLine": "Nếu lúc đó em không buông tay", "cueRange": {"startTimeMilliseconds": "14200", "endTimeMilliseconds": "18500"}},
                                {"lyricLine": "Thì có lẽ đã khác", "cueRange": {"startTimeMilliseconds": "18800", "endTimeMilliseconds": "22000"}}
                              ]
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
        """.trimIndent()
        val parsed = LyricsSyncEngine.parseYtmTimedLyrics(json.parseToJsonElement(raw))
        assertEquals(2, parsed.size)
        assertEquals(14_200L, parsed[0].timeMs)
        assertEquals(18_500L, parsed[0].endTimeMs)
        assertEquals("Nếu lúc đó em không buông tay", parsed[0].text)
        assertEquals(18_800L, parsed[1].timeMs)
    }

    @Test
    fun parsesYouTubeJson3CaptionsAndDeduplicatesRollingLines() {
        val raw = """
            {
              "events": [
                {"tStartMs": 500, "dDurationMs": 2000, "segs": [{"utf8": "[Music]"}]},
                {"tStartMs": 12000, "dDurationMs": 3200, "segs": [{"utf8": "Đừng làm "}, {"utf8": "trái tim anh đau"}]},
                {"tStartMs": 12500, "dDurationMs": 2700, "segs": [{"utf8": "Đừng làm trái tim anh đau"}]},
                {"tStartMs": 16000, "dDurationMs": 3000, "segs": [{"utf8": "Cứ thế đi về đâu"}]}
              ]
            }
        """.trimIndent()
        val parsed = LyricsSyncEngine.parseYouTubeJson3Captions(json.parseToJsonElement(raw) as JsonObject)
        assertEquals(2, parsed.size)
        assertEquals(12_000L, parsed[0].timeMs)
        assertEquals("Đừng làm trái tim anh đau", parsed[0].text)
        assertEquals(16_000L, parsed[1].timeMs)
        assertEquals("Cứ thế đi về đâu", parsed[1].text)
    }

    @Test
    fun computesMvAutoOffsetWhenSponsorBlockIntroMatchesDurationDelta() {
        val segments = listOf(
            SponsorBlockSegment(uuid = "s1", category = "music_offtopic", startSec = 0.0, endSec = 22.5),
            SponsorBlockSegment(uuid = "s2", category = "outro", startSec = 270.0, endSec = 286.0),
        )
        // MV is 286s while studio LRC is 263s (delta = 23s) -> matches 22.5s intro cleanly!
        val autoOffset = LyricsSyncEngine.computeMvAutoOffsetSec(
            trackDurationSec = 286,
            lyricDurationSec = 263,
            sponsorSegments = segments,
        )
        assertEquals(22.5f, autoOffset, 0.05f)

        // When track is already the 263s studio audio, do NOT apply MV offset
        val noOffset = LyricsSyncEngine.computeMvAutoOffsetSec(
            trackDurationSec = 263,
            lyricDurationSec = 263,
            sponsorSegments = segments,
        )
        assertEquals(0f, noOffset, 0.01f)
    }

    @Test
    fun detectsSlowedAndSpedUpAndScalesTimestampsProportionally() {
        assertEquals(TrackSpeedTag.SLOWED, LyricsQueryNormalizer.detectSpeedTag("Lạ Lùng (Slowed + Reverb)"))
        assertEquals(TrackSpeedTag.SPED_UP, LyricsQueryNormalizer.detectSpeedTag("nếu lúc đó (Nightcore / Sped Up)"))
        assertEquals(TrackSpeedTag.NORMAL, LyricsQueryNormalizer.detectSpeedTag("nếu lúc đó (Official MV)"))

        val scale = LyricsSyncEngine.computeSpeedTimeScale(
            speedTag = TrackSpeedTag.SLOWED,
            trackDurationSec = 312, // ~1.20x slower
            lyricDurationSec = 260,
        )
        assertEquals(1.20f, scale, 0.01f)

        val original = listOf(
            SyncedLyricLine(
                timeMs = 10_000L,
                endTimeMs = 14_000L,
                text = "Test",
                words = listOf(SyncedLyricWord(10_000L, 12_000L, "Test")),
            ),
        )
        val scaled = LyricsSyncEngine.scaleLines(original, scale)
        assertEquals(12_000L, scaled[0].timeMs)
        assertEquals(16_800L, scaled[0].endTimeMs)
        assertEquals(12_000L, scaled[0].words[0].startMs)
        assertEquals(14_400L, scaled[0].words[0].endMs)
    }

    @Test
    fun anchorSyncComputesExactOffsetWithAutoAndBluetoothLatency() {
        // Singer sings line [00:15.00] at actual position 00:37.20s on a Bluetooth headset (200ms) with 0s autoOffset
        val offset = LyricsSyncEngine.computeAnchorOffsetSec(
            currentPositionMs = 37_200L,
            lineTimeMs = 15_000L,
            autoOffsetSec = 0f,
            btLatencyMs = 200L,
        )
        assertEquals(22.0f, offset, 0.01f)
    }

    @Test
    fun durationExactLrclibBeatsOffBeatNetEaseKaraoke() {
        val exactLrclib = LyricsSyncEngine.SyncedCandidateEval(
            sourceId = "lrclib",
            format = LyricsFormat.LRC,
            isVideoIdExact = false,
            isCaptionTrack = false,
            isAutoCaption = false,
            hasWordTiming = false,
            strictMetadataMatch = true,
            trackDurationSec = 263,
            lyricDurationSec = 263,
            autoOffsetSec = 0f,
            timeScale = 1f,
            qualityScore = 200,
            lineCount = 45,
        )
        val offBeatYrc = LyricsSyncEngine.SyncedCandidateEval(
            sourceId = "netease_yrc",
            format = LyricsFormat.LRC,
            isVideoIdExact = false,
            isCaptionTrack = false,
            isAutoCaption = false,
            hasWordTiming = true,
            strictMetadataMatch = true,
            trackDurationSec = 263,
            lyricDurationSec = 248, // 15s off!
            autoOffsetSec = 0f,
            timeScale = 1f,
            qualityScore = 300,
            lineCount = 45,
        )
        val exactScore = LyricsSyncEngine.scoreCandidate(exactLrclib)
        val offBeatScore = LyricsSyncEngine.scoreCandidate(offBeatYrc)
        assertTrue("Exact-duration LRCLIB ($exactScore) must beat 15s-off NetEase YRC ($offBeatScore)", exactScore > offBeatScore)
        assertEquals(LyricsSyncBadge.DURATION_EXACT, LyricsSyncEngine.resolveBadge(exactLrclib))
    }

    @Test
    fun normalizerExtractsPrimaryArtistAndVietnamesePipeTitles() {
        val cands = LyricsQueryNormalizer.buildLyricsCandidates(
            rawTitle = "nếu lúc đó | Official MV",
            rawArtist = "tlinh, 2pillz",
        )
        assertTrue(cands.any { it.trackName == "nếu lúc đó" && it.artistName == "tlinh" })
        assertTrue(cands.any { it.trackName == "neu luc do" && it.artistName == "tlinh" })
    }
}
