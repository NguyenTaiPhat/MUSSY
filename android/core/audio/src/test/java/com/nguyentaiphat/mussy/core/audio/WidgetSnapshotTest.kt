package com.nguyentaiphat.mussy.core.audio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetSnapshotTest {
    @Test
    fun defaultSnapshotIsIdleWithoutActiveTrack() {
        val snap = WidgetSnapshot()
        assertFalse(snap.hasActiveTrack)
        assertEquals("Mussy", snap.title)
        assertEquals("Chạm để nghe nhạc", snap.artist)
        assertFalse(snap.isPlaying)
    }

    @Test
    fun activeTrackSnapshotMarksHasActiveTrack() {
        val snap = WidgetSnapshot(
            trackId = "ytm:TD7hBpbF83s",
            title = "Lạ Lùng",
            artist = "Vũ.",
            isPlaying = true,
            coverUrl = "https://example.com/vu.jpg",
        )
        assertTrue(snap.hasActiveTrack)
        assertEquals("Vũ.", snap.artist)
        assertTrue(snap.isPlaying)
    }
}
