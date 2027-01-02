package com.nguyentaiphat.mussy.core.audio

import android.content.ComponentName
import android.content.Context
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.nguyentaiphat.mussy.core.database.dao.PlaybackSessionDao
import com.nguyentaiphat.mussy.core.model.PlaybackProgress
import com.nguyentaiphat.mussy.core.model.PlaybackUiState
import com.nguyentaiphat.mussy.core.model.RepeatMode
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.TrackTransitionHint
import com.nguyentaiphat.mussy.core.ytmusic.YtmRepository
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PlaybackController @Inject constructor(
    @ApplicationContext private val context: Context,
    private val playbackSessionDao: PlaybackSessionDao,
    private val streamCodecRegistry: StreamCodecRegistry,
    private val ytmRepository: YtmRepository,
    private val json: Json,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val _state = MutableStateFlow(PlaybackUiState())
    val state: StateFlow<PlaybackUiState> = _state.asStateFlow()

    /**
     * High-frequency playback clock & crossfade channel decoupled from [state] so non-player screens
     * (MainActivity, NavHost, Home, Explore, Search, Library) never recompose on 120ms position ticks.
     */
    private val _progress = MutableStateFlow(PlaybackProgress())
    val progress: StateFlow<PlaybackProgress> = _progress.asStateFlow()

    private val _statusToast = MutableStateFlow<String?>(null)
    val statusToast: StateFlow<String?> = _statusToast.asStateFlow()

    private var controller: MediaController? = null
    private var positionTickerJob: Job? = null
    private var sessionRestored = false
    private var pendingTransitionHint: TrackTransitionHint = TrackTransitionHint.NONE

    init {
        scope.launch {
            streamCodecRegistry.activeStream.collect { pair ->
                val currentVid = _state.value.currentTrack?.videoId
                if (pair != null && pair.first == currentVid) {
                    val label = "${pair.second.codec.uppercase()} · ${pair.second.bitrateKbps} kbps"
                    _state.update { it.copy(activeCodecLabel = label) }
                }
            }
        }
    }

    fun consumeStatusToast() {
        _statusToast.value = null
    }

    fun emitStatusToast(message: String) {
        _statusToast.value = message
    }

    fun recordTransitionHint(hint: TrackTransitionHint) {
        pendingTransitionHint = hint
    }

    fun updateCrossfadeState(progress: Float, targetIndex: Int) {
        val clamped = progress.coerceIn(0f, 1f)
        val normalizedTarget = if (clamped > 0f) targetIndex else -1
        _progress.update { prev ->
            if (prev.crossfadeProgress == clamped && prev.crossfadeTargetIndex == normalizedTarget) {
                prev
            } else {
                prev.copy(
                    crossfadeProgress = clamped,
                    crossfadeTargetIndex = normalizedTarget,
                )
            }
        }
    }

    private suspend fun ensureController(): MediaController {
        controller?.let { if (it.isConnected) return it }
        val token = SessionToken(context, ComponentName(context, MussyPlaybackService::class.java))
        val built = MediaController.Builder(context, token).buildAsync().await()
        built.addListener(controllerListener)
        controller = built
        syncFromPlayer(built)
        return built
    }

    fun restoreLastSession() {
        if (sessionRestored) return
        sessionRestored = true
        scope.launch {
            val saved = withContext(Dispatchers.IO) {
                runCatching { playbackSessionDao.getSession() }.getOrNull()
            } ?: return@launch
            val tracks = runCatching {
                json.decodeFromString<List<Track>>(saved.queueJson)
            }.getOrDefault(emptyList())
            if (tracks.isEmpty()) return@launch

            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.mediaItemCount > 0) {
                syncFromPlayer(ctrl)
                return@launch
            }
            val safeIndex = saved.currentIndex.coerceIn(0, tracks.lastIndex)
            val items = tracks.map(MediaItemMapper::toMediaItem)
            ctrl.setMediaItems(items, safeIndex, saved.positionMs.coerceAtLeast(0L))
            ctrl.shuffleModeEnabled = saved.shuffleEnabled
            ctrl.repeatMode = when (saved.repeatMode) {
                RepeatMode.ONE.name -> Player.REPEAT_MODE_ONE
                RepeatMode.ALL.name -> Player.REPEAT_MODE_ALL
                else -> Player.REPEAT_MODE_OFF
            }
            ctrl.prepare()
            syncFromPlayer(ctrl)
        }
    }

    fun playQueue(tracks: List<Track>, startIndex: Int = 0) {
        playQueueAtPosition(tracks, startIndex, startPositionMs = 0L, autoPlay = true)
    }

    fun playQueueAtPosition(
        tracks: List<Track>,
        startIndex: Int = 0,
        startPositionMs: Long = 0L,
        autoPlay: Boolean = true,
    ) {
        if (tracks.isEmpty()) return
        val safeIndex = startIndex.coerceIn(0, tracks.lastIndex)
        val safePos = startPositionMs.coerceAtLeast(0L)
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            val items = tracks.map(MediaItemMapper::toMediaItem)
            pendingTransitionHint = TrackTransitionHint.CHANGE
            _state.update { it.copy(errorMessage = null, activeCodecLabel = null) }
            ctrl.setMediaItems(items, safeIndex, safePos)
            ctrl.prepare()
            if (autoPlay) {
                ctrl.play()
            } else {
                ctrl.pause()
            }
            syncFromPlayer(ctrl)
        }
    }

    fun pauseIfPlaying() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.isPlaying) {
                ctrl.pause()
                syncFromPlayer(ctrl)
            }
        }
    }

    fun playShuffled(tracks: List<Track>) {
        if (tracks.isEmpty()) return
        playQueue(tracks.shuffled(), 0)
    }

    fun addToQueueNext(track: Track) {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            val item = MediaItemMapper.toMediaItem(track)
            if (ctrl.mediaItemCount == 0) {
                ctrl.setMediaItems(listOf(item), 0, 0L)
                ctrl.prepare()
                ctrl.play()
            } else {
                val insertIdx = (ctrl.currentMediaItemIndex + 1).coerceAtMost(ctrl.mediaItemCount)
                ctrl.addMediaItem(insertIdx, item)
            }
            syncFromPlayer(ctrl)
            _statusToast.value = "Sẽ phát tiếp theo: ${track.title}"
        }
    }

    fun appendToQueue(tracks: List<Track>, toastMessage: String? = null) {
        if (tracks.isEmpty()) return
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            val items = tracks.map(MediaItemMapper::toMediaItem)
            if (ctrl.mediaItemCount == 0) {
                ctrl.setMediaItems(items, 0, 0L)
                ctrl.prepare()
                ctrl.play()
            } else {
                ctrl.addMediaItems(items)
            }
            syncFromPlayer(ctrl)
            toastMessage?.let { _statusToast.value = it }
        }
    }

    /**
     * Starts a Smart Radio session from [seedTrack] via YouTube Music `next` endpoint (`RDAMVM{videoId}`).
     */
    fun startRadioFor(seedTrack: Track, replaceQueue: Boolean = true) {
        val videoId = seedTrack.videoId
        if (videoId.isNullOrBlank()) {
            _statusToast.value = "Smart Radio chỉ hỗ trợ bài hát từ YouTube Music"
            return
        }
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (replaceQueue) {
                _state.update { it.copy(errorMessage = null, activeCodecLabel = null) }
                ctrl.setMediaItems(listOf(MediaItemMapper.toMediaItem(seedTrack)), 0, 0L)
                ctrl.prepare()
                ctrl.play()
                syncFromPlayer(ctrl)
            }
            _statusToast.value = "Đang tạo Radio từ ${seedTrack.title}…"
            val radioTracks = withContext(Dispatchers.IO) {
                ytmRepository.getRadioTracks(videoId, limit = 15)
            }
            if (radioTracks.isNotEmpty()) {
                val existingIds = (0 until ctrl.mediaItemCount)
                    .map { ctrl.getMediaItemAt(it).mediaId }
                    .toHashSet()
                val fresh = radioTracks.filter { it.id !in existingIds }
                if (fresh.isNotEmpty()) {
                    ctrl.addMediaItems(fresh.map(MediaItemMapper::toMediaItem))
                    syncFromPlayer(ctrl)
                    _statusToast.value = "Đã thêm ${fresh.size} bài vào Smart Radio"
                }
            } else {
                _statusToast.value = "Không tìm thấy bài tương tự cho Radio"
            }
        }
    }

    fun retryCurrentTrack() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.mediaItemCount == 0) return@launch
            _state.update { it.copy(errorMessage = null, isBuffering = true) }
            val idx = ctrl.currentMediaItemIndex.coerceIn(0, ctrl.mediaItemCount - 1)
            val pos = ctrl.currentPosition.coerceAtLeast(0L)
            ctrl.seekTo(idx, pos)
            ctrl.prepare()
            ctrl.play()
            syncFromPlayer(ctrl)
        }
    }

    private suspend fun ensureQueueRestored(ctrl: MediaController) {
        if (ctrl.mediaItemCount > 0) return
        val saved = withContext(Dispatchers.IO) {
            runCatching { playbackSessionDao.getSession() }.getOrNull()
        } ?: return
        val tracks = runCatching {
            json.decodeFromString<List<Track>>(saved.queueJson)
        }.getOrDefault(emptyList())
        if (tracks.isEmpty()) return
        val safeIndex = saved.currentIndex.coerceIn(0, tracks.lastIndex)
        val items = tracks.map(MediaItemMapper::toMediaItem)
        ctrl.setMediaItems(items, safeIndex, saved.positionMs.coerceAtLeast(0L))
        ctrl.shuffleModeEnabled = saved.shuffleEnabled
        ctrl.repeatMode = when (saved.repeatMode) {
            RepeatMode.ONE.name -> Player.REPEAT_MODE_ONE
            RepeatMode.ALL.name -> Player.REPEAT_MODE_ALL
            else -> Player.REPEAT_MODE_OFF
        }
        ctrl.prepare()
    }

    suspend fun togglePlayPauseFromWidget() {
        val ctrl = runCatching { ensureController() }.getOrNull() ?: return
        ensureQueueRestored(ctrl)
        if (ctrl.mediaItemCount == 0) return
        if (ctrl.isPlaying) {
            ctrl.pause()
        } else {
            if (ctrl.playbackState == Player.STATE_IDLE) {
                ctrl.prepare()
            }
            ctrl.play()
        }
        syncFromPlayer(ctrl)
    }

    suspend fun skipNextFromWidget() {
        val ctrl = runCatching { ensureController() }.getOrNull() ?: return
        ensureQueueRestored(ctrl)
        if (ctrl.hasNextMediaItem()) {
            pendingTransitionHint = TrackTransitionHint.NEXT
            ctrl.seekToNextMediaItem()
            ctrl.play()
            syncFromPlayer(ctrl)
        }
    }

    suspend fun skipPreviousFromWidget() {
        val ctrl = runCatching { ensureController() }.getOrNull() ?: return
        ensureQueueRestored(ctrl)
        if (ctrl.mediaItemCount == 0) return
        if (ctrl.currentPosition > 3_000L || !ctrl.hasPreviousMediaItem()) {
            ctrl.seekTo(0L)
        } else {
            pendingTransitionHint = TrackTransitionHint.PREV
            ctrl.seekToPreviousMediaItem()
        }
        ctrl.play()
        syncFromPlayer(ctrl)
    }

    fun togglePlayPause() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.isPlaying) {
                ctrl.pause()
            } else {
                if (ctrl.playbackState == Player.STATE_IDLE && ctrl.mediaItemCount > 0) {
                    ctrl.prepare()
                }
                ctrl.play()
            }
            syncFromPlayer(ctrl)
        }
    }

    fun skipNext() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.hasNextMediaItem()) {
                pendingTransitionHint = TrackTransitionHint.NEXT
                ctrl.seekToNextMediaItem()
                ctrl.play()
                syncFromPlayer(ctrl)
            }
        }
    }

    fun skipPrevious() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (ctrl.currentPosition > 3_000L || !ctrl.hasPreviousMediaItem()) {
                ctrl.seekTo(0L)
            } else {
                pendingTransitionHint = TrackTransitionHint.PREV
                ctrl.seekToPreviousMediaItem()
            }
            ctrl.play()
            syncFromPlayer(ctrl)
        }
    }

    fun seekTo(positionMs: Long) {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            val clamped = positionMs.coerceAtLeast(0L)
            ctrl.seekTo(clamped)
            _progress.update { it.copy(positionMs = clamped) }
        }
    }

    fun toggleShuffle() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            ctrl.shuffleModeEnabled = !ctrl.shuffleModeEnabled
            syncFromPlayer(ctrl)
        }
    }

    fun cycleRepeatMode() {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            ctrl.repeatMode = when (ctrl.repeatMode) {
                Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
                Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
                else -> Player.REPEAT_MODE_OFF
            }
            syncFromPlayer(ctrl)
        }
    }

    fun playQueueIndex(index: Int) {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (index in 0 until ctrl.mediaItemCount) {
                pendingTransitionHint = TrackTransitionHint.CHANGE
                ctrl.seekTo(index, 0L)
                ctrl.prepare()
                ctrl.play()
                syncFromPlayer(ctrl)
            }
        }
    }

    fun removeFromQueue(index: Int) {
        scope.launch {
            val ctrl = runCatching { ensureController() }.getOrNull() ?: return@launch
            if (index in 0 until ctrl.mediaItemCount) {
                ctrl.removeMediaItem(index)
                syncFromPlayer(ctrl)
            }
        }
    }

    private val controllerListener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) {
            syncFromPlayer(player)
        }

        override fun onPlayerError(error: PlaybackException) {
            _state.update {
                it.copy(
                    isBuffering = false,
                    isPlaying = false,
                    errorMessage = error.localizedMessage ?: "Không thể phát bài hát này",
                )
            }
        }
    }

    private fun syncFromPlayer(player: Player) {
        val count = player.mediaItemCount
        val queue = (0 until count).map { idx ->
            MediaItemMapper.fromMediaItem(player.getMediaItemAt(idx))
        }
        val currentIdx = if (count > 0) player.currentMediaItemIndex.coerceIn(0, count - 1) else -1
        val nextIdx = player.nextMediaItemIndex.takeIf { it != C.INDEX_UNSET && it in 0 until count } ?: -1
        val currentTrack = queue.getOrNull(currentIdx)
        val rawDuration = player.duration
        val durationMs = when {
            rawDuration > 0L -> rawDuration
            currentTrack != null && currentTrack.durationSec > 0 -> currentTrack.durationSec * 1000L
            else -> 0L
        }
        val activeCodec = when {
            currentTrack?.videoId != null -> streamCodecRegistry.activeStream.value
                ?.takeIf { it.first == currentTrack.videoId }
                ?.let { "${it.second.codec.uppercase()} · ${it.second.bitrateKbps} kbps" }
            currentTrack != null && !currentTrack.localUri.isNullOrBlank() -> "LOCAL · OFFLINE"
            else -> null
        }

        val repeat = when (player.repeatMode) {
            Player.REPEAT_MODE_ONE -> RepeatMode.ONE
            Player.REPEAT_MODE_ALL -> RepeatMode.ALL
            else -> RepeatMode.OFF
        }
        val isPlaying = player.isPlaying
        val isBuffering = player.playbackState == Player.STATE_BUFFERING
        val currentPosMs = player.currentPosition.coerceAtLeast(0L)
        val prevTrackId = _state.value.currentTrack?.id
        val trackChangedNow = currentTrack?.id != null &&
            prevTrackId != null &&
            currentTrack.id != prevTrackId

        _progress.update { prev ->
            prev.copy(
                positionMs = currentPosMs,
                durationMs = durationMs,
                crossfadeProgress = if (trackChangedNow) 0f else prev.crossfadeProgress,
                crossfadeTargetIndex = if (trackChangedNow) -1 else prev.crossfadeTargetIndex,
            )
        }

        _state.update { prev ->
            val trackChanged = currentTrack?.id != null &&
                prev.currentTrack?.id != null &&
                currentTrack.id != prev.currentTrack?.id
            val resolvedHint = if (trackChanged) {
                val hint = when {
                    pendingTransitionHint != TrackTransitionHint.NONE -> pendingTransitionHint
                    prev.currentIndex >= 0 && currentIdx >= 0 && queue.size > 1 -> when {
                        currentIdx == prev.currentIndex + 1 -> TrackTransitionHint.NEXT
                        currentIdx == prev.currentIndex - 1 -> TrackTransitionHint.PREV
                        prev.currentIndex == queue.size - 1 && currentIdx == 0 -> TrackTransitionHint.NEXT
                        prev.currentIndex == 0 && currentIdx == queue.size - 1 -> TrackTransitionHint.PREV
                        else -> TrackTransitionHint.CHANGE
                    }
                    else -> TrackTransitionHint.CHANGE
                }
                pendingTransitionHint = TrackTransitionHint.NONE
                hint
            } else {
                prev.transitionHint
            }
            prev.copy(
                currentTrack = currentTrack,
                queue = queue,
                currentIndex = currentIdx,
                nextIndex = nextIdx,
                isPlaying = isPlaying,
                isBuffering = isBuffering,
                durationMs = durationMs,
                shuffleEnabled = player.shuffleModeEnabled,
                repeatMode = repeat,
                activeCodecLabel = activeCodec ?: if (prev.currentTrack?.id == currentTrack?.id) prev.activeCodecLabel else null,
                errorMessage = if (isPlaying || isBuffering) null else prev.errorMessage,
                transitionSeq = if (trackChanged) prev.transitionSeq + 1L else prev.transitionSeq,
                transitionHint = resolvedHint,
            )
        }

        if (isPlaying) {
            startPositionTicker()
        } else {
            positionTickerJob?.cancel()
        }
    }

    private fun startPositionTicker() {
        if (positionTickerJob?.isActive == true) return
        positionTickerJob = scope.launch {
            while (isActive) {
                val ctrl = controller
                if (ctrl == null || !ctrl.isPlaying) break
                val pos = ctrl.currentPosition.coerceAtLeast(0L)
                val dur = ctrl.duration.takeIf { it > 0L }
                _progress.update { prev ->
                    val nextDur = dur ?: prev.durationMs
                    if (prev.positionMs == pos && prev.durationMs == nextDur) {
                        prev
                    } else {
                        prev.copy(
                            positionMs = pos,
                            durationMs = nextDur,
                        )
                    }
                }
                delay(120L)
            }
        }
    }
}
