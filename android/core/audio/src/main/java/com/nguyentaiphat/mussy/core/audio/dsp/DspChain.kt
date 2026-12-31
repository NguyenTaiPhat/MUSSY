package com.nguyentaiphat.mussy.core.audio.dsp

import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.EQ_BAND_FREQUENCIES_HZ
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sign
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * Pure-Kotlin real-time stereo PCM DSP chain matching Mussy Desktop `src-tauri/src/native_dsp.rs` 1:1:
 * Preamp -> 10-band RBJ Biquad EQ -> Spatial Width (Mid/Side) -> Balance -> 8D Binaural (Brown & Duda)
 * -> Stereo Delay -> Schroeder/Freeverb 4-preset Reverb -> Loudness Compressor -> C1 Soft-Clipper Limiter.
 *
 * Zero per-sample heap allocations for smooth real-time execution on Media3's audio thread.
 */
class DspChain(sampleRateHz: Int) {

    private val sampleRate: Double = max(8000, sampleRateHz).toDouble()
    private var settings: DspSettings = DspSettings()
    private var preampGain: Float = 1f

    // 10-band RBJ Biquad coefficients & Direct Form II Transposed states
    private val b0 = DoubleArray(10) { 1.0 }
    private val b1 = DoubleArray(10)
    private val b2 = DoubleArray(10)
    private val a1 = DoubleArray(10)
    private val a2 = DoubleArray(10)
    private val eqActiveBand = BooleanArray(10)
    private val z1L = DoubleArray(10)
    private val z2L = DoubleArray(10)
    private val z1R = DoubleArray(10)
    private val z2R = DoubleArray(10)

    // 8D Brown & Duda spherical head-shadowing + fractional ITD state
    private var eightDPhase: Double = 0.0
    private var eightDFade: Double = 0.0
    private var eightDPrevInL: Double = 0.0
    private var eightDPrevInR: Double = 0.0
    private var eightDPrevOutL: Double = 0.0
    private var eightDPrevOutR: Double = 0.0
    private val eightDRingL = FloatArray(128)
    private val eightDRingR = FloatArray(128)
    private var eightDWrite: Int = 0

    // Stereo feedback delay (up to 1.3s)
    private val delayCap: Int = max(4096, ceil(sampleRate * 1.3).toInt())
    private val delayBufL = FloatArray(delayCap)
    private val delayBufR = FloatArray(delayCap)
    private var delayWrite: Int = 0
    private var delayLpL: Float = 0f
    private var delayLpR: Float = 0f
    private val delayLpAlpha: Float = (1.0 - exp(-2.0 * PI * 3200.0 / sampleRate))
        .coerceIn(0.05, 0.95).toFloat()

    // Schroeder/Freeverb stereo reverb (4 stereo combs + 2 stereo unity allpasses)
    private val combL: Array<CombFilter>
    private val combR: Array<CombFilter>
    private val allpassL: Array<AllpassFilter>
    private val allpassR: Array<AllpassFilter>
    private var reverbFeedback: Float = 0.83f
    private var reverbDamp: Float = 0.36f
    private var reverbInGain: Float = 0.11f

    // Loudness soft compressor envelope (sample-rate normalized)
    private var compEnv: Float = 0f
    private val compAttackCoeff: Float = (1.0 - exp(-1.0 / (0.005 * sampleRate)))
        .coerceIn(1e-4, 1.0).toFloat()
    private val compReleaseCoeff: Float = (1.0 - exp(-1.0 / (0.250 * sampleRate)))
        .coerceIn(1e-5, 1.0).toFloat()

    // Zero-allocation frame output registers
    var outL: Float = 0f
        private set
    var outR: Float = 0f
        private set

    init {
        val scale = sampleRate / 44100.0
        val combBase = intArrayOf(1116, 1188, 1277, 1356)
        val apBase = intArrayOf(556, 441)
        val spread = max(1, (23.0 * scale).roundToInt())

        combL = Array(4) { i -> CombFilter((combBase[i] * scale).toInt()) }
        combR = Array(4) { i -> CombFilter((combBase[i] * scale).toInt() + spread) }
        allpassL = Array(2) { i -> AllpassFilter((apBase[i] * scale).toInt()) }
        allpassR = Array(2) { i -> AllpassFilter((apBase[i] * scale).toInt() + spread) }
        recomputeParams()
    }

    fun currentSettings(): DspSettings = settings

    fun canBypass(): Boolean = settings.isPcmBypassable() && eightDFade <= 0.0001

    fun updateSettings(next: DspSettings) {
        val eqTurnedOff = settings.eqEnabled && !next.eqEnabled
        val delayTurnedOff = settings.delayEnabled && !next.delayEnabled
        val reverbTurnedOff = settings.reverbEnabled && !next.reverbEnabled
        val reverbPresetChanged = settings.reverbPreset != next.reverbPreset

        settings = next
        recomputeParams()

        if (eqTurnedOff) {
            z1L.fill(0.0)
            z2L.fill(0.0)
            z1R.fill(0.0)
            z2R.fill(0.0)
        }
        if (delayTurnedOff) {
            delayBufL.fill(0f)
            delayBufR.fill(0f)
            delayLpL = 0f
            delayLpR = 0f
        }
        if (reverbTurnedOff || reverbPresetChanged) {
            combL.forEach { it.reset() }
            combR.forEach { it.reset() }
            allpassL.forEach { it.reset() }
            allpassR.forEach { it.reset() }
        }
    }

    fun resetTails() {
        z1L.fill(0.0)
        z2L.fill(0.0)
        z1R.fill(0.0)
        z2R.fill(0.0)
        eightDPrevInL = 0.0
        eightDPrevInR = 0.0
        eightDPrevOutL = 0.0
        eightDPrevOutR = 0.0
        eightDRingL.fill(0f)
        eightDRingR.fill(0f)
        delayBufL.fill(0f)
        delayBufR.fill(0f)
        delayLpL = 0f
        delayLpR = 0f
        combL.forEach { it.reset() }
        combR.forEach { it.reset() }
        allpassL.forEach { it.reset() }
        allpassR.forEach { it.reset() }
        compEnv = 0f
    }

    private fun recomputeParams() {
        preampGain = if (settings.eqEnabled) {
            val clamped = settings.preampDb.coerceIn(-12f, 12f).toDouble()
            10.0.pow(clamped / 20.0).toFloat()
        } else {
            1f
        }

        val bands = settings.normalizedBands()
        for (i in 0 until 10) {
            val gain = if (settings.eqEnabled) bands[i].toDouble().coerceIn(-12.0, 12.0) else 0.0
            val freq = EQ_BAND_FREQUENCIES_HZ[i]
            when (i) {
                0 -> setLowshelf(i, freq, gain)
                9 -> setHighshelf(i, freq, gain)
                else -> setPeaking(i, freq, 1.41, gain)
            }
            eqActiveBand[i] = abs(b0[i] - 1.0) > 1e-9 || abs(b1[i]) > 1e-9
        }

        when (settings.reverbPreset) {
            "room" -> {
                reverbFeedback = 0.68f
                reverbDamp = 0.42f
                reverbInGain = 0.16f
            }
            "plate" -> {
                reverbFeedback = 0.80f
                reverbDamp = 0.20f
                reverbInGain = 0.13f
            }
            "cathedral" -> {
                reverbFeedback = 0.89f
                reverbDamp = 0.46f
                reverbInGain = 0.085f
            }
            else -> {
                reverbFeedback = 0.83f
                reverbDamp = 0.36f
                reverbInGain = 0.11f
            }
        }
    }

    private fun setIdentity(i: Int) {
        b0[i] = 1.0
        b1[i] = 0.0
        b2[i] = 0.0
        a1[i] = 0.0
        a2[i] = 0.0
    }

    private fun setLowshelf(i: Int, freqHz: Double, gainDb: Double) {
        if (abs(gainDb) < 0.01 || freqHz <= 0.0 || freqHz >= sampleRate * 0.49) {
            setIdentity(i)
            return
        }
        val a = 10.0.pow(gainDb / 40.0)
        val w0 = 2.0 * PI * freqHz / sampleRate
        val cosW0 = cos(w0)
        val sinW0 = sin(w0)
        val twoSqrtAAlpha = sinW0 * sqrt(2.0 * a)

        val tb0 = a * ((a + 1.0) - (a - 1.0) * cosW0 + twoSqrtAAlpha)
        val tb1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cosW0)
        val tb2 = a * ((a + 1.0) - (a - 1.0) * cosW0 - twoSqrtAAlpha)
        val ta0 = (a + 1.0) + (a - 1.0) * cosW0 + twoSqrtAAlpha
        val ta1 = -2.0 * ((a - 1.0) + (a + 1.0) * cosW0)
        val ta2 = (a + 1.0) + (a - 1.0) * cosW0 - twoSqrtAAlpha

        b0[i] = tb0 / ta0
        b1[i] = tb1 / ta0
        b2[i] = tb2 / ta0
        a1[i] = ta1 / ta0
        a2[i] = ta2 / ta0
    }

    private fun setHighshelf(i: Int, freqHz: Double, gainDb: Double) {
        if (abs(gainDb) < 0.01 || freqHz <= 0.0 || freqHz >= sampleRate * 0.49) {
            setIdentity(i)
            return
        }
        val a = 10.0.pow(gainDb / 40.0)
        val w0 = 2.0 * PI * freqHz / sampleRate
        val cosW0 = cos(w0)
        val sinW0 = sin(w0)
        val twoSqrtAAlpha = sinW0 * sqrt(2.0 * a)

        val tb0 = a * ((a + 1.0) + (a - 1.0) * cosW0 + twoSqrtAAlpha)
        val tb1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cosW0)
        val tb2 = a * ((a + 1.0) + (a - 1.0) * cosW0 - twoSqrtAAlpha)
        val ta0 = (a + 1.0) - (a - 1.0) * cosW0 + twoSqrtAAlpha
        val ta1 = 2.0 * ((a - 1.0) - (a + 1.0) * cosW0)
        val ta2 = (a + 1.0) - (a - 1.0) * cosW0 - twoSqrtAAlpha

        b0[i] = tb0 / ta0
        b1[i] = tb1 / ta0
        b2[i] = tb2 / ta0
        a1[i] = ta1 / ta0
        a2[i] = ta2 / ta0
    }

    private fun setPeaking(i: Int, freqHz: Double, q: Double, gainDb: Double) {
        if (abs(gainDb) < 0.01 || freqHz <= 0.0 || freqHz >= sampleRate * 0.49) {
            setIdentity(i)
            return
        }
        val a = 10.0.pow(gainDb / 40.0)
        val w0 = 2.0 * PI * freqHz / sampleRate
        val cosW0 = cos(w0)
        val sinW0 = sin(w0)
        val alpha = sinW0 / (2.0 * max(0.1, q))

        val tb0 = 1.0 + alpha * a
        val tb1 = -2.0 * cosW0
        val tb2 = 1.0 - alpha * a
        val ta0 = 1.0 + alpha / a
        val ta1 = -2.0 * cosW0
        val ta2 = 1.0 - alpha / a

        b0[i] = tb0 / ta0
        b1[i] = tb1 / ta0
        b2[i] = tb2 / ta0
        a1[i] = ta1 / ta0
        a2[i] = ta2 / ta0
    }

    private fun readRingInterp(ring: FloatArray, writeIdx: Int, delaySamples: Double): Double {
        val len = 128
        var readPos = (writeIdx.toDouble() - delaySamples + len * 2.0) % len.toDouble()
        if (readPos < 0.0) readPos += len.toDouble()
        val f = floor(readPos)
        val i0 = f.toInt() % len
        val i1 = (i0 + 1) % len
        val frac = readPos - f
        val s0 = ring[i0].toDouble()
        val s1 = ring[i1].toDouble()
        return s0 + (s1 - s0) * frac
    }

    fun processFrame(inL: Float, inR: Float) {
        if (canBypass()) {
            outL = inL
            outR = inR
            return
        }

        var l = (inL * preampGain).toDouble()
        var r = (inR * preampGain).toDouble()

        // 1. 10-band RBJ Biquad EQ
        if (settings.eqEnabled) {
            for (i in 0 until 10) {
                if (eqActiveBand[i]) {
                    val yl = b0[i] * l + z1L[i]
                    z1L[i] = b1[i] * l - a1[i] * yl + z2L[i]
                    z2L[i] = b2[i] * l - a2[i] * yl
                    l = if (yl.isFinite()) yl else {
                        z1L[i] = 0.0
                        z2L[i] = 0.0
                        0.0
                    }

                    val yr = b0[i] * r + z1R[i]
                    z1R[i] = b1[i] * r - a1[i] * yr + z2R[i]
                    z2R[i] = b2[i] * r - a2[i] * yr
                    r = if (yr.isFinite()) yr else {
                        z1R[i] = 0.0
                        z2R[i] = 0.0
                        0.0
                    }
                }
            }
        }

        // 2. Spatial Stereo Width (Mid-Side)
        if (settings.spatialEnabled) {
            val width = settings.spatialWidth.toDouble().coerceIn(0.0, 2.0)
            val mid = 0.5 * (l + r)
            val side = 0.5 * (l - r) * width
            l = mid + side
            r = mid - side
        }

        // 3. Stereo Balance (-1..+1)
        val bal = settings.balance.toDouble().coerceIn(-1.0, 1.0)
        if (abs(bal) > 1e-4) {
            val gainL = if (bal > 0.0) 1.0 - bal else 1.0
            val gainR = if (bal < 0.0) 1.0 + bal else 1.0
            l *= gainL
            r *= gainR
        }

        // 4. 8D Audio (Brown & Duda head-shadowing + fractional ITD + equal-power pan)
        val target8d = if (settings.eightDEnabled) 1.0 else 0.0
        if (target8d > 0.5 || eightDFade > 0.0001) {
            val fs = sampleRate
            val fadeStep = 1.0 / max(1.0, 0.05 * fs)
            if (eightDFade < target8d) {
                eightDFade = min(1.0, eightDFade + fadeStep)
            } else if (eightDFade > target8d) {
                eightDFade = max(0.0, eightDFade - fadeStep)
            }

            val dir = if (settings.eightDDirection == "right_to_left") -1.0 else 1.0
            val periodSec = settings.eightDPeriodSec.toDouble().coerceIn(3.0, 30.0)
            val phaseStep = dir * (2.0 * PI / (periodSec * fs))
            eightDPhase = ((eightDPhase + phaseStep) % (2.0 * PI) + (2.0 * PI)) % (2.0 * PI)

            val mono = 0.5 * (l + r)
            val srcL = l * 0.72 + mono * 0.28
            val srcR = r * 0.72 + mono * 0.28

            eightDRingL[eightDWrite] = srcL.toFloat()
            eightDRingR[eightDWrite] = srcR.toFloat()

            val panSin = sin(eightDPhase)
            val omega0 = 7840.0
            val alphaMin = 0.14
            val thetaMin = 2.6179938779914944
            val c = 2.0 * fs
            val denom = c + omega0
            val fa1 = (omega0 - c) / denom
            val maxItd = min(48.0, 0.00058 * fs)

            val itdL = max(0.0, panSin) * maxItd
            val itdR = max(0.0, -panSin) * maxItd
            val delL = readRingInterp(eightDRingL, eightDWrite, 1.0 + itdL)
            val delR = readRingInterp(eightDRingR, eightDWrite, 1.0 + itdR)
            eightDWrite = (eightDWrite + 1) and 127

            val thetaL = acos((-panSin).coerceIn(-1.0, 1.0))
            val thetaR = acos(panSin.coerceIn(-1.0, 1.0))
            val rawAlphaL = (1.0 + 0.5 * alphaMin) + (1.0 - 0.5 * alphaMin) * cos((thetaL / thetaMin) * PI)
            val rawAlphaR = (1.0 + 0.5 * alphaMin) + (1.0 - 0.5 * alphaMin) * cos((thetaR / thetaMin) * PI)
            val alphaL = (rawAlphaL * 0.52).coerceIn(0.14, 1.02)
            val alphaR = (rawAlphaR * 0.52).coerceIn(0.14, 1.02)

            val fb0L = (alphaL * c + omega0) / denom
            val fb1L = (omega0 - alphaL * c) / denom
            val fb0R = (alphaR * c + omega0) / denom
            val fb1R = (omega0 - alphaR * c) / denom

            var filtL = fb0L * delL + fb1L * eightDPrevInL - fa1 * eightDPrevOutL
            var filtR = fb0R * delR + fb1R * eightDPrevInR - fa1 * eightDPrevOutR
            if (!filtL.isFinite()) filtL = 0.0
            if (!filtR.isFinite()) filtR = 0.0
            eightDPrevInL = delL
            eightDPrevInR = delR
            eightDPrevOutL = filtL
            eightDPrevOutR = filtR

            val frontBack = cos(eightDPhase)
            val depthGain = 0.88 + 0.12 * frontBack
            val normPan = (panSin + 1.0) * 0.5
            val ildL = cos(normPan * PI * 0.5) * 1.06 + 0.14
            val ildR = sin(normPan * PI * 0.5) * 1.06 + 0.14

            val wetL = (filtL * ildL * depthGain).coerceIn(-1.15, 1.15)
            val wetR = (filtR * ildR * depthGain).coerceIn(-1.15, 1.15)
            val mix = eightDFade
            l = l * (1.0 - mix) + wetL * mix
            r = r * (1.0 - mix) + wetR * mix

            if (target8d < 0.5 && eightDFade <= 0.0001) {
                eightDFade = 0.0
                eightDPrevInL = 0.0
                eightDPrevInR = 0.0
                eightDPrevOutL = 0.0
                eightDPrevOutR = 0.0
                eightDRingL.fill(0f)
                eightDRingR.fill(0f)
            }
        }

        var fl = l.toFloat()
        var fr = r.toFloat()

        // 5. Stereo Feedback Delay
        if (settings.delayEnabled && settings.delayMix > 0.001f) {
            val delaySec = (settings.delayTimeMs / 1000f).coerceIn(0.02f, 1.2f)
            val delaySamples = (delaySec * sampleRate).toInt().coerceIn(1, delayCap - 1)
            val readIdx = (delayWrite + delayCap - delaySamples) % delayCap
            val tapL = delayBufL[readIdx]
            val tapR = delayBufR[readIdx]

            delayLpL += (tapL - delayLpL) * delayLpAlpha
            delayLpR += (tapR - delayLpR) * delayLpAlpha

            val fb = settings.delayFeedback.coerceIn(0f, 0.85f)
            val nextL = fl + delayLpL * fb
            val nextR = fr + delayLpR * fb
            delayBufL[delayWrite] = if (nextL.isFinite()) nextL else 0f
            delayBufR[delayWrite] = if (nextR.isFinite()) nextR else 0f
            delayWrite = (delayWrite + 1) % delayCap

            val mix = settings.delayMix.coerceIn(0f, 1f)
            fl = fl * (1f - mix * 0.35f) + delayLpL * (mix * 0.85f)
            fr = fr * (1f - mix * 0.35f) + delayLpR * (mix * 0.85f)
        }

        // 6. Algorithmic Stereo Reverb (Schroeder/Freeverb)
        if (settings.reverbEnabled && settings.reverbMix > 0.001f) {
            val monoIn = (fl + fr) * reverbInGain
            var wetL = 0f
            var wetR = 0f
            for (i in 0 until 4) {
                wetL += combL[i].process(monoIn, reverbFeedback, reverbDamp)
                wetR += combR[i].process(monoIn, reverbFeedback, reverbDamp)
            }
            for (i in 0 until 2) {
                wetL = allpassL[i].process(wetL)
                wetR = allpassR[i].process(wetR)
            }
            val mix = settings.reverbMix.coerceIn(0f, 1f)
            fl = fl * (1f - mix * 0.45f) + wetL * mix
            fr = fr * (1f - mix * 0.45f) + wetR * mix
        }

        // 7. Loudness Soft Compressor
        if (settings.loudnessEnabled) {
            val peak = max(abs(fl), abs(fr))
            val coeff = if (peak > compEnv) compAttackCoeff else compReleaseCoeff
            compEnv += (peak - compEnv) * coeff
            val threshold = 0.1585f
            val noiseFloor = 0.002f
            val gain = when {
                compEnv <= noiseFloor -> 1f
                compEnv > threshold -> {
                    val over = (compEnv / threshold).toDouble()
                    (over.pow(-0.75) * 1.18).toFloat().coerceIn(0.25f, 1.5f)
                }
                else -> {
                    val ramp = ((compEnv - noiseFloor) / (threshold - noiseFloor)).coerceIn(0f, 1f)
                    1f + 0.18f * ramp
                }
            }
            fl *= gain
            fr *= gain
        }

        // 8. Smooth C1 Soft-Clipper Limiter
        outL = softClip(fl)
        outR = softClip(fr)
    }

    private class CombFilter(len: Int) {
        private val buf = FloatArray(max(1, len))
        private var idx = 0
        private var lpStore = 0f

        fun process(input: Float, feedback: Float, damp: Float): Float {
            val out = buf[idx]
            lpStore = out * (1f - damp) + lpStore * damp
            val next = input + lpStore * feedback
            buf[idx] = if (next.isFinite() && abs(next) > 1e-12f) next else 0f
            idx++
            if (idx >= buf.size) idx = 0
            return out
        }

        fun reset() {
            buf.fill(0f)
            idx = 0
            lpStore = 0f
        }
    }

    class AllpassFilter(len: Int) {
        private val buf = FloatArray(max(1, len))
        private var idx = 0

        fun process(input: Float): Float {
            val wDelayed = buf[idx]
            val wNow = input + 0.5f * wDelayed
            val out = -0.5f * wNow + wDelayed
            buf[idx] = if (wNow.isFinite() && abs(wNow) > 1e-12f) wNow else 0f
            idx++
            if (idx >= buf.size) idx = 0
            return if (out.isFinite()) out else 0f
        }

        fun reset() {
            buf.fill(0f)
            idx = 0
        }
    }

    companion object {
        private const val CLIP_THRESHOLD = 0.90f
        private const val CLIP_CEILING = 0.999f
        private const val CLIP_HEADROOM = CLIP_CEILING - CLIP_THRESHOLD

        fun softClip(x: Float): Float {
            if (!x.isFinite()) return 0f
            val absX = abs(x)
            if (absX <= CLIP_THRESHOLD) return x
            val shaped = CLIP_THRESHOLD + CLIP_HEADROOM * tanh(((absX - CLIP_THRESHOLD) / CLIP_HEADROOM).toDouble()).toFloat()
            return sign(x) * min(shaped, CLIP_CEILING)
        }
    }
}
