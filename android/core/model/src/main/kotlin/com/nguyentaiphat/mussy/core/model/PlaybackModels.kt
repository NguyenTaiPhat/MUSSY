package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable
import kotlin.math.ceil

@Serializable
enum class RepeatMode { OFF, ALL, ONE }

@Serializable
enum class MussyThemeMode { SYSTEM, DARK, OLED, LIGHT }

@Serializable
enum class BackgroundMode { DYNAMIC, STATIC, SOLID }

@Serializable
enum class BackgroundIntensity { SUBTLE, BALANCED, VIVID }

@Serializable
enum class SurfaceStyle { GLASS, FROSTED, OUTLINE, MATTE }

enum class TrackTransitionHint {
    NONE,
    NEXT,
    PREV,
    CHANGE,
}

@Serializable
data class AppearanceSettings(
    val themeMode: MussyThemeMode = MussyThemeMode.SYSTEM,
    val backgroundMode: BackgroundMode = BackgroundMode.DYNAMIC,
    val backgroundIntensity: BackgroundIntensity = BackgroundIntensity.BALANCED,
    val surfaceStyle: SurfaceStyle = SurfaceStyle.GLASS,
    val surfaceOpacity: Int = 56, // 15..100
    val surfaceBlur: Int = 16,    // 0..32 dp
    val auroraShaderEnabled: Boolean = true,
)

data class PlaybackUiState(
    val currentTrack: Track? = null,
    val queue: List<Track> = emptyList(),
    val currentIndex: Int = -1,
    val nextIndex: Int = -1,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: RepeatMode = RepeatMode.OFF,
    val activeCodecLabel: String? = null,
    val errorMessage: String? = null,
    val crossfadeProgress: Float = 0f,
    val crossfadeTargetIndex: Int = -1,
    val transitionSeq: Long = 0L,
    val transitionHint: TrackTransitionHint = TrackTransitionHint.NONE,
)

data class TrackHandoffPreview(
    val currentTrack: Track,
    val nextTrack: Track,
    val progress: Float,
    val secondsUntilSwitch: Int,
    val isCrossfading: Boolean,
)

object TrackHandoffCalculator {
    const val DEFAULT_LEAD_WINDOW_MS = 5_000L
    const val MIN_HANDOFF_DURATION_MS = 12_000L

    fun resolveUpcomingTrack(state: PlaybackUiState): Track? {
        if (state.repeatMode == RepeatMode.ONE) return null
        val active = state.currentTrack ?: return null
        val cfTarget = state.crossfadeTargetIndex
        if (state.crossfadeProgress > 0.001f && cfTarget in state.queue.indices) {
            return state.queue[cfTarget].takeIf { it.id != active.id }
        }
        val nextIdx = when {
            state.nextIndex in state.queue.indices -> state.nextIndex
            !state.shuffleEnabled && state.currentIndex >= 0 && state.currentIndex + 1 < state.queue.size ->
                state.currentIndex + 1
            !state.shuffleEnabled && state.repeatMode == RepeatMode.ALL && state.queue.size > 1 -> 0
            else -> -1
        }
        return state.queue.getOrNull(nextIdx)?.takeIf { it.id != active.id }
    }

    fun compute(
        state: PlaybackUiState,
        crossfadeDurationSec: Int,
        sleepEndOfTrack: Boolean,
    ): TrackHandoffPreview? {
        val current = state.currentTrack ?: return null
        if (!state.isPlaying || state.repeatMode == RepeatMode.ONE || sleepEndOfTrack) return null
        val next = resolveUpcomingTrack(state) ?: return null

        val liveCf = state.crossfadeProgress.coerceIn(0f, 1f)
        val effectiveDurationMs = when {
            state.durationMs > 0L -> state.durationMs
            current.durationSec > 0 -> current.durationSec * 1000L
            else -> 0L
        }
        val remainingMs = (effectiveDurationMs - state.positionMs).coerceAtLeast(0L)

        if (liveCf > 0.001f) {
            val cfWindowMs = (crossfadeDurationSec.coerceIn(1, 12) * 1000L).coerceAtLeast(1_000L)
            val timeBased = if (remainingMs > 0L) {
                (1f - remainingMs.toFloat() / cfWindowMs.toFloat()).coerceIn(0f, 1f)
            } else {
                1f
            }
            val progress = maxOf(liveCf, timeBased).coerceIn(0f, 1f)
            val remainingSec = ceil(((1f - progress) * cfWindowMs) / 1000.0).toInt().coerceAtLeast(1)
            return TrackHandoffPreview(
                currentTrack = current,
                nextTrack = next,
                progress = progress,
                secondsUntilSwitch = remainingSec,
                isCrossfading = true,
            )
        }

        if (effectiveDurationMs <= MIN_HANDOFF_DURATION_MS || state.positionMs <= 0L) return null

        val leadWindowMs = maxOf(
            DEFAULT_LEAD_WINDOW_MS,
            (crossfadeDurationSec.coerceIn(0, 12) * 1000L),
        ).coerceAtMost((effectiveDurationMs * 0.28).toLong().coerceAtLeast(DEFAULT_LEAD_WINDOW_MS))

        if (remainingMs !in 1L..leadWindowMs) return null

        val progress = (1f - remainingMs.toFloat() / leadWindowMs.toFloat()).coerceIn(0f, 1f)
        val secondsUntilSwitch = ceil(remainingMs / 1000.0).toInt().coerceAtLeast(1)
        return TrackHandoffPreview(
            currentTrack = current,
            nextTrack = next,
            progress = progress,
            secondsUntilSwitch = secondsUntilSwitch,
            isCrossfading = false,
        )
    }
}
