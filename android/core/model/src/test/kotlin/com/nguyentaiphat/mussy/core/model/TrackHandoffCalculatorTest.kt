package com.nguyentaiphat.mussy.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TrackHandoffCalculatorTest {
    private val trackA = Track(
        id = "ytm:aaaaaaaaaaa",
        videoId = "aaaaaaaaaaa",
        title = "Song A",
        artistName = "Artist A",
        durationSec = 200,
    )
    private val trackB = Track(
        id = "ytm:bbbbbbbbbbb",
        videoId = "bbbbbbbbbbb",
        title = "Song B",
        artistName = "Artist B",
        durationSec = 210,
    )

    @Test
    fun returnsNullOutsideFinalWindowOrWhenGuarded() {
        val midSong = PlaybackUiState(
            currentTrack = trackA,
            queue = listOf(trackA, trackB),
            currentIndex = 0,
            nextIndex = 1,
            isPlaying = true,
            positionMs = 120_000L,
            durationMs = 200_000L,
        )
        assertNull(TrackHandoffCalculator.compute(midSong, crossfadeDurationSec = 0, sleepEndOfTrack = false))

        val repeatOne = midSong.copy(positionMs = 197_000L, repeatMode = RepeatMode.ONE)
        assertNull(TrackHandoffCalculator.compute(repeatOne, crossfadeDurationSec = 5, sleepEndOfTrack = false))

        val sleeping = midSong.copy(positionMs = 197_000L)
        assertNull(TrackHandoffCalculator.compute(sleeping, crossfadeDurationSec = 5, sleepEndOfTrack = true))

        val paused = midSong.copy(positionMs = 197_000L, isPlaying = false)
        assertNull(TrackHandoffCalculator.compute(paused, crossfadeDurationSec = 0, sleepEndOfTrack = false))
    }

    @Test
    fun computesSmoothProgressInFinalFiveSecondsWithoutCrossfade() {
        val nearEnd = PlaybackUiState(
            currentTrack = trackA,
            queue = listOf(trackA, trackB),
            currentIndex = 0,
            nextIndex = 1,
            isPlaying = true,
            positionMs = 197_500L,
            durationMs = 200_000L,
        )
        val preview = TrackHandoffCalculator.compute(nearEnd, crossfadeDurationSec = 0, sleepEndOfTrack = false)
        assertNotNull(preview)
        assertEquals(trackB.id, preview!!.nextTrack.id)
        assertEquals(0.5f, preview.progress, 0.01f)
        assertEquals(3, preview.secondsUntilSwitch)
        assertFalse(preview.isCrossfading)
    }

    @Test
    fun tracksLiveDualDeckCrossfadeAndShuffledNextIndex() {
        val trackC = trackB.copy(id = "ytm:ccccccccccc", videoId = "ccccccccccc", title = "Song C")
        val crossfading = PlaybackUiState(
            currentTrack = trackA,
            queue = listOf(trackA, trackB, trackC),
            currentIndex = 0,
            nextIndex = 2,
            shuffleEnabled = true,
            isPlaying = true,
            positionMs = 197_000L,
            durationMs = 200_000L,
            crossfadeProgress = 0.72f,
            crossfadeTargetIndex = 2,
        )
        val preview = TrackHandoffCalculator.compute(crossfading, crossfadeDurationSec = 5, sleepEndOfTrack = false)
        assertNotNull(preview)
        assertEquals(trackC.id, preview!!.nextTrack.id)
        assertTrue(preview.isCrossfading)
        assertTrue(preview.progress >= 0.72f)
    }

    @Test
    fun resolvesPreviousTrackWithRepeatWrapAndRepeatOneGuard() {
        val midQueue = PlaybackUiState(
            currentTrack = trackB,
            queue = listOf(trackA, trackB),
            currentIndex = 1,
            isPlaying = true,
        )
        assertEquals(trackA.id, TrackHandoffCalculator.resolvePreviousTrack(midQueue)?.id)

        val firstTrackNoRepeat = midQueue.copy(currentTrack = trackA, currentIndex = 0, repeatMode = RepeatMode.OFF)
        assertNull(TrackHandoffCalculator.resolvePreviousTrack(firstTrackNoRepeat))

        val firstTrackRepeatAll = firstTrackNoRepeat.copy(repeatMode = RepeatMode.ALL)
        assertEquals(trackB.id, TrackHandoffCalculator.resolvePreviousTrack(firstTrackRepeatAll)?.id)

        val repeatOne = midQueue.copy(repeatMode = RepeatMode.ONE)
        assertNull(TrackHandoffCalculator.resolvePreviousTrack(repeatOne))
    }
}
