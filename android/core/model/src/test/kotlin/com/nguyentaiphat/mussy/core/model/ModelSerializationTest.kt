package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelSerializationTest {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    @Test
    fun trackRoundTripsWithDesktopCompatibleFields() {
        val track = Track(
            id = "ytm:dQw4w9WgXcQ",
            videoId = "dQw4w9WgXcQ",
            title = "Never Gonna Give You Up",
            artistName = "Rick Astley",
            albumTitle = "Whenever You Need Somebody",
            durationSec = 213,
            coverUrl = "https://lh3.googleusercontent.com/cover",
            sourceType = AudioSourceType.YOUTUBE,
            releaseYear = "1987",
            playCount = 1_500_000_000L,
        )
        val encoded = json.encodeToString(track)
        val decoded = json.decodeFromString<Track>(encoded)
        assertEquals(track, decoded)
        assertTrue(encoded.contains("\"videoId\":\"dQw4w9WgXcQ\""))
    }

    @Test
    fun dspSettingsHas10FlatBandsByDefault() {
        val defaults = DspSettings()
        assertEquals(10, defaults.bands.size)
        assertTrue(defaults.bands.all { it == 0f })
        assertEquals(10, EQ_BAND_FREQUENCIES_HZ.size)
        assertEquals(31.0, EQ_BAND_FREQUENCIES_HZ.first(), 0.001)
        assertEquals(16000.0, EQ_BAND_FREQUENCIES_HZ.last(), 0.001)
    }

    @Test
    fun streamQualityResolvesWireKeysWithHighOpusFallback() {
        assertEquals(StreamQuality.HIGH_AAC, StreamQuality.fromWireKey("high_aac"))
        assertEquals(StreamQuality.LOW, StreamQuality.fromWireKey("low"))
        assertEquals(StreamQuality.HIGH_OPUS, StreamQuality.fromWireKey("unknown"))
        assertEquals(StreamQuality.HIGH_OPUS, StreamQuality.fromWireKey(null))
    }
}
