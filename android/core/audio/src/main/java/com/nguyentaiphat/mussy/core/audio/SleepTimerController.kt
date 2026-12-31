package com.nguyentaiphat.mussy.core.audio

import com.nguyentaiphat.mussy.core.model.SleepTimerMode
import com.nguyentaiphat.mussy.core.model.SleepTimerState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SleepTimerController @Inject constructor() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val _state = MutableStateFlow(SleepTimerState())
    val state: StateFlow<SleepTimerState> = _state.asStateFlow()

    private var timerJob: Job? = null
    private var volumeSetter: ((Float) -> Unit)? = null
    private var pauseTrigger: (() -> Unit)? = null

    fun attachPlayerHooks(
        setVolume: (Float) -> Unit,
        onPausePlayback: () -> Unit,
    ) {
        volumeSetter = setVolume
        pauseTrigger = onPausePlayback
    }

    fun detachPlayerHooks() {
        volumeSetter = null
        pauseTrigger = null
    }

    fun startMinutes(minutes: Int) {
        val clamped = minutes.coerceIn(1, 240)
        cancel()
        val totalSec = clamped * 60
        _state.value = SleepTimerState(
            mode = SleepTimerMode.MINUTES,
            remainingSec = totalSec,
            totalMinutes = clamped,
        )
        timerJob = scope.launch {
            var remaining = totalSec
            while (isActive && remaining > 0) {
                delay(1_000L)
                remaining -= 1
                _state.value = SleepTimerState(
                    mode = SleepTimerMode.MINUTES,
                    remainingSec = remaining,
                    totalMinutes = clamped,
                )
                // Smooth 5-second fade-out before pausing
                if (remaining in 1..5) {
                    volumeSetter?.invoke((remaining / 5f).coerceIn(0.05f, 1f))
                }
            }
            if (isActive && remaining <= 0) {
                volumeSetter?.invoke(0f)
                pauseTrigger?.invoke()
                delay(250L)
                volumeSetter?.invoke(1f)
                _state.value = SleepTimerState()
            }
        }
    }

    fun startEndOfTrack() {
        cancel()
        _state.value = SleepTimerState(
            mode = SleepTimerMode.END_OF_TRACK,
            remainingSec = 0,
            totalMinutes = 0,
        )
    }

    fun onTrackEnded(): Boolean {
        if (_state.value.mode != SleepTimerMode.END_OF_TRACK) return false
        pauseTrigger?.invoke()
        _state.value = SleepTimerState()
        return true
    }

    fun cancel() {
        timerJob?.cancel()
        timerJob = null
        volumeSetter?.invoke(1f)
        _state.value = SleepTimerState()
    }
}
