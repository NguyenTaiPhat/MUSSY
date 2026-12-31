package com.nguyentaiphat.mussy.core.designsystem

import com.nguyentaiphat.mussy.core.designsystem.theme.ArtworkAccentExtractor
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtworkAccentExtractorTest {

    @Test
    fun grayscaleCoverReturnsNullToFallbackToMussyCoral() {
        val grayPixels = IntArray(48 * 48) { idx ->
            val v = (idx * 7) % 256
            (0xFF shl 24) or (v shl 16) or (v shl 8) or v
        }
        assertNull(ArtworkAccentExtractor.extractContrastSafeAccentArgb(grayPixels, isDark = true))
        assertNull(ArtworkAccentExtractor.extractContrastSafeAccentArgb(grayPixels, isDark = false))
    }

    @Test
    fun darkAndLightThemesPreserveWcagContrastForVividArt() {
        val darkCanvas = 0xFF141415.toInt()
        val lightCanvas = 0xFFFAFAFA.toInt()
        val testSwatches = listOf(
            0xFF1E3A8A.toInt(), // Deep royal blue
            0xFF10B981.toInt(), // Emerald green
            0xFFE11D48.toInt(), // Crimson rose
            0xFFEAB308.toInt(), // Bright amber yellow
            0xFF7C3AED.toInt(), // Vivid violet
        )

        for (swatch in testSwatches) {
            val pixels = IntArray(32 * 32) { swatch }
            val darkAccent = ArtworkAccentExtractor.extractContrastSafeAccentArgb(pixels, isDark = true)
            val lightAccent = ArtworkAccentExtractor.extractContrastSafeAccentArgb(pixels, isDark = false)

            assertNotNull("Expected dark accent for swatch ${swatch.toUInt().toString(16)}", darkAccent)
            assertNotNull("Expected light accent for swatch ${swatch.toUInt().toString(16)}", lightAccent)

            val darkContrast = ArtworkAccentExtractor.contrastRatio(darkAccent!!, darkCanvas)
            val lightContrast = ArtworkAccentExtractor.contrastRatio(lightAccent!!, lightCanvas)

            assertTrue("Dark contrast too low ($darkContrast) for swatch", darkContrast >= 4.5)
            assertTrue("Light contrast too low ($lightContrast) for swatch", lightContrast >= 3.8)
        }
    }
}
