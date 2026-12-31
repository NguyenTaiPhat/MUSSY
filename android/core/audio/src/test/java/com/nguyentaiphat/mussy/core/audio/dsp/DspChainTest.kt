package com.nguyentaiphat.mussy.core.audio.dsp

import com.nguyentaiphat.mussy.core.model.DspSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sin

class DspChainTest {

    @Test
    fun flatDspPerformsBitExactBypass() {
        val dsp = DspChain(48_000)
        assertTrue(dsp.canBypass())
        dsp.processFrame(0.4f, -0.25f)
        assertEquals(0.4f, dsp.outL, 0f)
        assertEquals(-0.25f, dsp.outR, 0f)
    }

    @Test
    fun eqDisabledBypassesPreampAndBands() {
        val dsp = DspChain(48_000)
        dsp.updateSettings(
            DspSettings(
                eqEnabled = false,
                preampDb = -9f,
                bands = List(10) { 6f },
            ),
        )
        assertTrue(dsp.canBypass())
        dsp.processFrame(0.5f, -0.3f)
        assertEquals(0.5f, dsp.outL, 1e-5f)
        assertEquals(-0.3f, dsp.outR, 1e-5f)
    }

    @Test
    fun eqBoostAndLimiterStayBoundedAndFinite() {
        val dsp = DspChain(48_000)
        dsp.updateSettings(
            DspSettings(
                eqEnabled = true,
                preampDb = 9f,
                bands = listOf(6f, 6f, 4f, 0f, 0f, 0f, 0f, 0f, 0f, 0f),
                loudnessEnabled = true,
            ),
        )
        var maxAbs = 0f
        for (i in 0 until 4800) {
            val x = (sin(2.0 * PI * 62.0 * i / 48_000.0) * 0.6).toFloat()
            dsp.processFrame(x, x)
            assertTrue(dsp.outL.isFinite() && dsp.outR.isFinite())
            maxAbs = max(maxAbs, max(abs(dsp.outL), abs(dsp.outR)))
        }
        assertTrue("Expected strong bounded peak, got $maxAbs", maxAbs > 0.5f && maxAbs <= 1.0f)
    }

    @Test
    fun softClipIsContinuousAndMonotonic() {
        var prev = -1f
        for (step in -200..200) {
            val x = step * 0.01f
            val y = DspChain.softClip(x)
            assertTrue(y.isFinite() && abs(y) < 1f)
            assertTrue("Non-monotonic at $x: $y < $prev", y >= prev - 1e-6f)
            prev = y
        }
        val below = DspChain.softClip(0.8999f)
        val above = DspChain.softClip(0.9001f)
        assertTrue("Step discontinuity: $below -> $above", abs(above - below) < 0.001f)
    }

    @Test
    fun allpassIsUnityMagnitudeAndCathedralReverbClearsTailOnReset() {
        val ap = DspChain.AllpassFilter(113)
        var inEnergy = 0.0
        var outEnergy = 0.0
        for (i in 0 until 8192) {
            val x = if (i < 2048) (sin(2.0 * PI * 1000.0 * i / 48_000.0) * 0.5).toFloat() else 0f
            val y = ap.process(x)
            assertTrue(y.isFinite())
            inEnergy += x * x
            outEnergy += y * y
        }
        val ratio = outEnergy / inEnergy
        assertTrue("Allpass energy ratio=$ratio", abs(ratio - 1.0) < 0.05)

        val dsp = DspChain(44_100)
        val cathedral = DspSettings(reverbEnabled = true, reverbPreset = "cathedral", reverbMix = 0.85f)
        dsp.updateSettings(cathedral)
        var peak = 0f
        for (i in 0 until 20_000) {
            val x = (sin(2.0 * PI * 220.0 * i / 44_100.0) * 0.4).toFloat()
            dsp.processFrame(x, x)
            peak = max(peak, max(abs(dsp.outL), abs(dsp.outR)))
        }
        assertTrue("Cathedral peak=$peak", peak < 1.0f && peak > 0.2f)

        // Toggle off -> on clears stale reverb tail
        dsp.updateSettings(cathedral.copy(reverbEnabled = false))
        dsp.updateSettings(cathedral)
        dsp.processFrame(0f, 0f)
        assertTrue(abs(dsp.outL) < 1e-6f && abs(dsp.outR) < 1e-6f)
    }

    @Test
    fun spatialBalanceDelayAnd8dDirectionsWorkAcrossSampleRates() {
        for (sr in listOf(44_100, 48_000, 96_000)) {
            val dsp = DspChain(sr)
            // Spatial width = 0 collapses stereo to mono
            dsp.updateSettings(DspSettings(spatialEnabled = true, spatialWidth = 0f))
            dsp.processFrame(0.6f, -0.2f)
            assertEquals(0.2f, dsp.outL, 1e-4f)
            assertEquals(0.2f, dsp.outR, 1e-4f)

            // Balance = +1 mutes left
            dsp.updateSettings(DspSettings(balance = 1f))
            dsp.processFrame(0.5f, 0.5f)
            assertTrue(abs(dsp.outL) < 1e-5f)
            assertEquals(0.5f, dsp.outR, 1e-5f)

            // 8D opposite directions invert pan
            val dLr = DspChain(sr).apply {
                updateSettings(DspSettings(eightDEnabled = true, eightDDirection = "left_to_right", eightDPeriodSec = 4f))
            }
            val dRl = DspChain(sr).apply {
                updateSettings(DspSettings(eightDEnabled = true, eightDDirection = "right_to_left", eightDPeriodSec = 4f))
            }
            val quarter = sr / 2
            var diffLr = 0.0
            var diffRl = 0.0
            for (i in 0 until quarter) {
                val x = (sin(2.0 * PI * 440.0 * i / sr.toDouble()) * 0.4).toFloat()
                dLr.processFrame(x, x)
                dRl.processFrame(x, x)
                assertTrue(abs(dLr.outL) < 1f && abs(dLr.outR) < 1f)
                assertTrue(abs(dRl.outL) < 1f && abs(dRl.outR) < 1f)
                diffLr += (abs(dLr.outR) - abs(dLr.outL)).toDouble()
                diffRl += (abs(dRl.outR) - abs(dRl.outL)).toDouble()
            }
            assertTrue("8D opposite directions must invert pan ($diffLr vs $diffRl)", diffLr * diffRl < 0.0)
        }
    }
}
