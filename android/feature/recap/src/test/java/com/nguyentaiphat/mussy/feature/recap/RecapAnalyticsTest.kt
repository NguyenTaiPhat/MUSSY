package com.nguyentaiphat.mussy.feature.recap

import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

class RecapAnalyticsTest {

    @Test
    fun `filters 7-day window and ranks top tracks and artists`() {
        val tz = TimeZone.getTimeZone("UTC")
        val cal = Calendar.getInstance(tz).apply {
            set(2026, Calendar.DECEMBER, 30, 23, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val nowMs = cal.timeInMillis
        val dayMs = 86_400_000L

        val events = listOf(
            ListeningRecord("yt_a", "Lạ Lùng", "Vũ.", null, "vidA", 261, 261, nowMs - 1 * dayMs),
            ListeningRecord("yt_a", "Lạ Lùng", "Vũ.", null, "vidA", 261, 261, nowMs - 2 * dayMs),
            ListeningRecord("yt_b", "Không Thể Say", "HIEUTHUHAI", null, "vidB", 188, 188, nowMs - 3 * dayMs),
            // Outside 7-day window (20 days ago)
            ListeningRecord("yt_old", "Old Track", "Old Artist", null, "vidO", 200, 200, nowMs - 20 * dayMs),
        )

        val summary7d = RecapAnalytics.computeRecapSummary(
            events = events,
            fallbackRecent = emptyList(),
            fallbackLiked = emptyList(),
            range = RecapRange.LAST_7_DAYS,
            dspSettings = DspSettings(),
            smartAudioSettings = SmartAudioSettings(sponsorBlockSkipCount = 4, sponsorBlockSkippedSec = 95),
            nowMs = nowMs,
            timeZone = tz,
        )

        assertFalse(summary7d.usingFallbackLibrary)
        assertEquals(3, summary7d.totalPlays)
        assertEquals(2, summary7d.uniqueTracks)
        assertEquals(2, summary7d.uniqueArtists)
        assertEquals("Lạ Lùng", summary7d.topTracks.first().title)
        assertEquals(2, summary7d.topTracks.first().playCount)
        assertEquals("Vũ.", summary7d.topArtists.first().artistName)
        assertEquals(23, summary7d.peakHour)
        assertEquals(95, summary7d.sponsorBlockSavedSec)
        assertEquals("Cú Đêm Audiophile", summary7d.soundDna.archetypeVi)
    }

    @Test
    fun `detects Bass Architect Sound DNA when low bands are boosted`() {
        val tz = TimeZone.getTimeZone("UTC")
        val cal = Calendar.getInstance(tz).apply {
            set(2026, Calendar.DECEMBER, 30, 14, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val nowMs = cal.timeInMillis
        val bassEq = DspSettings(
            eqEnabled = true,
            presetId = "bass_boost",
            bands = listOf(6f, 5f, 4f, 1f, 0f, 0f, 0f, 0f, 0f, 0f),
        )
        val summary = RecapAnalytics.computeRecapSummary(
            events = listOf(
                ListeningRecord("yt_1", "Track 1", "Artist 1", null, "v1", 200, 200, nowMs),
            ),
            fallbackRecent = emptyList(),
            fallbackLiked = emptyList(),
            range = RecapRange.ALL_TIME,
            dspSettings = bassEq,
            smartAudioSettings = SmartAudioSettings(),
            nowMs = nowMs,
            timeZone = tz,
        )

        assertEquals("Kiến Trúc Sư Dải Trầm", summary.soundDna.archetypeVi)
        assertTrue(summary.soundDna.bassScore > 0.7f)
        assertEquals("2g 5p", RecapAnalytics.formatDurationCompact(7500, isEnglish = false))
        assertEquals("2h 5m", RecapAnalytics.formatDurationCompact(7500, isEnglish = true))
    }
}
