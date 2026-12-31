package com.nguyentaiphat.mussy.core.ytmusic

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AutoEqAndSponsorBlockTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun parsesAutoEqIndexAndFixedBandEq() {
        val indexMd = """
            # Index
            - [Sony WH-1000XM5](./oratory1990/over-ear/Sony%20WH-1000XM5) by oratory1990
            - [AirPods Pro 2](./crinacle/in-ear/AirPods%20Pro%202) by crinacle
            - [Bad Path](../escape/hack) by evil
        """.trimIndent()

        val items = AutoEqClient.parseAutoEqIndex(indexMd)
        assertEquals(2, items.size)
        assertEquals("Sony WH-1000XM5", items[0].name)
        assertEquals("oratory1990", items[0].source)
        assertEquals("oratory1990/over-ear/Sony%20WH-1000XM5", items[0].path)

        val fixedTxt = """
            Preamp: -4.2 dB
            Filter 1: ON PK Fc 31 Hz Gain 3.5 dB Q 1.41
            Filter 2: ON PK Fc 62 Hz Gain 2.1 dB Q 1.41
            Filter 3: ON PK Fc 125 Hz Gain -1.4 dB Q 1.41
            Filter 4: ON PK Fc 250 Hz Gain -2.0 dB Q 1.41
            Filter 5: ON PK Fc 500 Hz Gain 0.0 dB Q 1.41
            Filter 6: ON PK Fc 1000 Hz Gain 1.5 dB Q 1.41
            Filter 7: ON PK Fc 2000 Hz Gain 2.8 dB Q 1.41
            Filter 8: ON PK Fc 4000 Hz Gain 4.0 dB Q 1.41
            Filter 9: ON PK Fc 8000 Hz Gain -0.5 dB Q 1.41
            Filter 10: ON PK Fc 16000 Hz Gain 1.0 dB Q 1.41
        """.trimIndent()

        val profile = AutoEqClient.parseFixedBandEqTxt("Sony WH-1000XM5", fixedTxt)
        assertNotNull(profile)
        assertEquals(-4.2f, profile!!.preampDb, 0.01f)
        assertEquals(3.5f, profile.bands[0], 0.01f)
        assertEquals(4.0f, profile.bands[7], 0.01f)
        assertEquals(1.0f, profile.bands[9], 0.01f)
    }

    @Test
    fun parsesGraphicEqWithLogInterpolation() {
        val graphicTxt = "GraphicEQ: 20 4.0; 100 2.0; 1000 0.0; 10000 -2.0; 20000 -2.0"
        val profile = AutoEqClient.parseGraphicEqTxt("Test IEM", graphicTxt)
        assertNotNull(profile)
        assertEquals(10, profile!!.bands.size)
        assertTrue(profile.bands[0] > profile.bands[5])
        assertEquals(0.0f, profile.bands[5], 0.01f)
        assertTrue(profile.preampDb < 0f)
    }

    @Test
    fun parsesSponsorBlockJsonAndFiltersShortSegments() {
        val raw = json.parseToJsonElement(
            """
            [
              { "UUID": "seg-1", "category": "intro", "segment": [0.0, 12.5] },
              { "UUID": "seg-short", "category": "sponsor", "segment": [30.0, 30.2] },
              { "UUID": "seg-2", "category": "outro", "segment": [210.0, 235.4] }
            ]
            """.trimIndent(),
        )
        val segs = SponsorBlockClient.parseSponsorBlockJson(raw)
        assertEquals(2, segs.size)
        assertEquals("intro", segs[0].category)
        assertEquals(12.5, segs[0].endSec, 0.01)
        assertEquals("outro", segs[1].category)
    }
}
