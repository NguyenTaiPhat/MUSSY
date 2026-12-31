package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable
import kotlin.math.abs

val EQ_BAND_FREQUENCIES_HZ: List<Double> = listOf(
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
)

val EQ_BAND_LABELS: List<String> = listOf(
    "31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k",
)

val DEFAULT_SPONSORBLOCK_CATEGORIES: Set<String> = linkedSetOf(
    "sponsor",
    "selfpromo",
    "interaction",
    "intro",
    "outro",
    "music_offtopic",
)

val ALL_SPONSORBLOCK_CATEGORIES: List<String> = listOf(
    "sponsor",
    "selfpromo",
    "interaction",
    "intro",
    "outro",
    "preview",
    "music_offtopic",
    "filler",
)

val EQ_STATIC_PRESETS: Map<String, List<Float>> = linkedMapOf(
    "flat" to listOf(0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f),
    "bass_boost" to listOf(5.5f, 4.5f, 3.0f, 1.5f, 0.5f, 0f, 0f, 0.5f, 1.0f, 1.0f),
    "vocal" to listOf(-2.0f, -1.5f, -0.5f, 1.0f, 2.5f, 3.5f, 3.5f, 2.5f, 1.0f, -0.5f),
    "acoustic" to listOf(2.0f, 1.5f, 1.0f, 0.5f, 1.0f, 1.5f, 2.0f, 2.5f, 2.0f, 1.5f),
    "electronic" to listOf(4.5f, 3.5f, 1.5f, -0.5f, -1.0f, 0.5f, 2.0f, 3.0f, 3.5f, 4.0f),
    "rock" to listOf(3.5f, 2.5f, 1.0f, -0.5f, -1.0f, 0.5f, 2.0f, 3.0f, 3.5f, 3.0f),
    "late_night" to listOf(2.5f, 2.0f, 1.0f, 0.5f, 0.5f, 1.0f, 1.0f, -0.5f, -1.5f, -2.5f),
)

@Serializable
data class DspSettings(
    val eqEnabled: Boolean = true,
    val preampDb: Float = 0f,
    val presetId: String = "flat",
    val bands: List<Float> = List(10) { 0f },
    val autoeqProfileName: String? = null,
    val spatialEnabled: Boolean = false,
    val spatialWidth: Float = 1.25f,
    val balance: Float = 0f,
    val loudnessEnabled: Boolean = false,
    val softFadeEnabled: Boolean = true,
    val eightDEnabled: Boolean = false,
    val eightDDirection: String = "left_to_right",
    val eightDPeriodSec: Float = 10f,
    val reverbEnabled: Boolean = false,
    val reverbPreset: String = "hall",
    val reverbMix: Float = 0.28f,
    val delayEnabled: Boolean = false,
    val delayTimeMs: Float = 280f,
    val delayFeedback: Float = 0.30f,
    val delayMix: Float = 0.22f,
    val skipSilenceEnabled: Boolean = false,
    val playbackSpeed: Float = 1.0f,
    val playbackPitch: Float = 1.0f,
) {
    /**
     * Returns true when every PCM processing stage is inactive or unity gain,
     * enabling bit-exact zero-overhead bypass on the audio thread.
     */
    fun isPcmBypassable(): Boolean {
        val eqActive = eqEnabled && (abs(preampDb) >= 0.01f || bands.any { abs(it) >= 0.01f })
        val spatialActive = spatialEnabled && abs(spatialWidth - 1.0f) >= 0.005f
        val balanceActive = abs(balance) >= 0.001f
        val reverbActive = reverbEnabled && reverbMix > 0.001f
        val delayActive = delayEnabled && delayMix > 0.001f
        return !eqActive &&
            !spatialActive &&
            !balanceActive &&
            !eightDEnabled &&
            !reverbActive &&
            !delayActive &&
            !loudnessEnabled
    }

    fun normalizedBands(): FloatArray = FloatArray(10) { idx ->
        bands.getOrElse(idx) { 0f }.coerceIn(-12f, 12f)
    }
}

@Serializable
data class SponsorBlockSegment(
    val uuid: String,
    val category: String,
    val startSec: Double,
    val endSec: Double,
)

@Serializable
data class AutoEqSearchResult(
    val name: String,
    val source: String,
    val path: String,
)

@Serializable
data class AutoEqProfile(
    val name: String,
    val preampDb: Float,
    val bands: List<Float>,
)

@Serializable
enum class SleepTimerMode { OFF, MINUTES, END_OF_TRACK }

@Serializable
data class SleepTimerState(
    val mode: SleepTimerMode = SleepTimerMode.OFF,
    val remainingSec: Int = 0,
    val totalMinutes: Int = 0,
)

@Serializable
data class ConnectedAudioDevice(
    val deviceKey: String,
    val displayName: String,
    val isBluetooth: Boolean,
    val isWired: Boolean,
)

@Serializable
data class BluetoothDeviceProfile(
    val deviceKey: String,
    val deviceName: String,
    val profileLabel: String,
    val dspSettings: DspSettings,
    val updatedAtMs: Long = 0L,
)

@Serializable
data class SmartAudioSettings(
    val crossfadeDurationSec: Int = 5, // 0..12
    val sponsorBlockEnabled: Boolean = true,
    val sponsorBlockCategories: List<String> = DEFAULT_SPONSORBLOCK_CATEGORIES.toList(),
    val sponsorBlockSkippedSec: Long = 0L,
    val sponsorBlockSkipCount: Int = 0,
    val btAutoProfileEnabled: Boolean = true,
)
