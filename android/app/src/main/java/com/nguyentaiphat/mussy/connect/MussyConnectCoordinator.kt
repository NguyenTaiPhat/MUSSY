package com.nguyentaiphat.mussy.connect

import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.sync.LanPlaybackSyncPayload
import com.nguyentaiphat.mussy.core.sync.LanPlaybackTrackPayload
import com.nguyentaiphat.mussy.core.sync.MussyLanSyncBridge
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.abs

/**
 * Global app-wide coordinator linking [PlaybackController] with [MussyLanSyncBridge] so real-time
 * playback handoff (Phone <-> Windows PC) works across every screen and in the background.
 */
@Singleton
class MussyConnectCoordinator @Inject constructor(
    private val playbackController: PlaybackController,
    private val lanSyncBridge: MussyLanSyncBridge,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val started = AtomicBoolean(false)
    private val eventSeq = AtomicInteger(1)

    @Volatile
    private var applyingRemoteUntilMs: Long = 0L
    @Volatile
    private var lastAppliedEventId: String = ""
    @Volatile
    private var lastPushedSig: String = ""

    fun start() {
        if (!started.compareAndSet(false, true)) return

        lanSyncBridge.playbackSnapshotProvider = {
            buildCurrentPlaybackPayload("sync")
        }
        lanSyncBridge.onPauseLocalRequested = {
            applyingRemoteUntilMs = System.currentTimeMillis() + 2_200L
            playbackController.pauseIfPlaying()
        }

        // 1. Incoming remote playback sync / handoff from paired PC
        scope.launch {
            lanSyncBridge.incomingPlaybackEvents.collect { payload ->
                applyIncomingPlayback(payload)
            }
        }

        // 2. Incoming remote control (e.g. PC took over audio -> cleanly pause phone without echo)
        scope.launch {
            lanSyncBridge.incomingControlEvents.collect { cmd ->
                if (cmd == "pause") {
                    applyingRemoteUntilMs = System.currentTimeMillis() + 2_200L
                    playbackController.pauseIfPlaying()
                }
            }
        }

        // 3. Push live track / play-pause updates to paired PC automatically
        scope.launch {
            playbackController.state
                .map { st ->
                    Triple(
                        st.currentTrack?.videoId ?: st.currentTrack?.id.orEmpty(),
                        st.isPlaying,
                        st.transitionSeq,
                    )
                }
                .distinctUntilChanged()
                .collect { (trackKey, isPlaying, seq) ->
                    if (trackKey.isBlank()) return@collect
                    if (lanSyncBridge.pairedPeer.value == null) return@collect
                    if (!lanSyncBridge.liveFollowEnabled.value) return@collect
                    if (System.currentTimeMillis() < applyingRemoteUntilMs) return@collect

                    delay(180L)
                    if (System.currentTimeMillis() < applyingRemoteUntilMs) return@collect
                    val sig = "$trackKey|$isPlaying|$seq"
                    if (sig == lastPushedSig) return@collect
                    lastPushedSig = sig

                    val action = if (isPlaying) "sync" else "pause"
                    val payload = buildCurrentPlaybackPayload(action) ?: return@collect
                    lanSyncBridge.pushPlayback(payload)
                }
        }
    }

    suspend fun handoffToPeer(pauseLocal: Boolean = true): Boolean {
        if (lanSyncBridge.pairedPeer.value == null) return false
        val payload = buildCurrentPlaybackPayload("handoff")?.copy(
            isPlaying = true,
            autoPlay = true,
        ) ?: return false
        val ok = lanSyncBridge.pushPlayback(payload)
        if (ok && pauseLocal) {
            applyingRemoteUntilMs = System.currentTimeMillis() + 2_200L
            playbackController.pauseIfPlaying()
        }
        return ok
    }

    fun buildCurrentPlaybackPayload(action: String): LanPlaybackSyncPayload? {
        val state = playbackController.state.value
        val progress = playbackController.progress.value
        val current = state.currentTrack ?: return null
        val currentLan = toLanTrack(current) ?: return null

        val rawQueue = state.queue.ifEmpty { listOf(current) }
        val rawIdx = state.currentIndex.coerceIn(0, rawQueue.lastIndex)
        val start = (rawIdx - 10).coerceAtLeast(0)
        val end = (start + 35).coerceAtMost(rawQueue.size)

        val lanQueue = mutableListOf<LanPlaybackTrackPayload>()
        var mappedIdx = 0
        for (i in start until end) {
            val t = rawQueue[i]
            val mapped = toLanTrack(t) ?: continue
            if (i == rawIdx || t.id == current.id) {
                mappedIdx = lanQueue.size
            }
            lanQueue += mapped
        }
        if (lanQueue.isEmpty()) {
            lanQueue += currentLan
            mappedIdx = 0
        }

        return LanPlaybackSyncPayload(
            eventId = "adr-${System.currentTimeMillis()}-${eventSeq.getAndIncrement()}",
            originDeviceId = lanSyncBridge.deviceId,
            originName = lanSyncBridge.deviceName,
            sentAtMs = System.currentTimeMillis(),
            action = action,
            track = currentLan,
            queue = lanQueue,
            queueIndex = mappedIdx,
            positionMs = progress.positionMs.coerceAtLeast(0L),
            isPlaying = state.isPlaying,
            autoPlay = state.isPlaying,
        )
    }

    private suspend fun applyIncomingPlayback(payload: LanPlaybackSyncPayload) {
        if (payload.action != "handoff" && !lanSyncBridge.liveFollowEnabled.value) return
        if (payload.originDeviceId == lanSyncBridge.deviceId) return
        if (payload.eventId.isNotBlank() && payload.eventId == lastAppliedEventId) return
        if (payload.eventId.isNotBlank()) lastAppliedEventId = payload.eventId

        val incomingTrack = payload.track?.let(::fromLanTrack)
        if (incomingTrack == null) {
            if (payload.action == "pause") {
                applyingRemoteUntilMs = System.currentTimeMillis() + 2_000L
                playbackController.pauseIfPlaying()
            }
            return
        }

        val latencyMs = if (payload.isPlaying) {
            (System.currentTimeMillis() - payload.sentAtMs).coerceIn(0L, 2_000L)
        } else {
            0L
        }
        val compensatedMs = (payload.positionMs + latencyMs).coerceAtLeast(0L)

        val normalizedQueue = payload.queue.mapNotNull(::fromLanTrack).ifEmpty { listOf(incomingTrack) }
        val matchedIdx = normalizedQueue.indexOfFirst { it.videoId == incomingTrack.videoId }
        val safeIdx = (if (matchedIdx >= 0) matchedIdx else payload.queueIndex)
            .coerceIn(0, normalizedQueue.lastIndex)

        val state = playbackController.state.value
        val progress = playbackController.progress.value
        val isSameTrack = state.currentTrack?.videoId != null &&
            state.currentTrack?.videoId == incomingTrack.videoId

        applyingRemoteUntilMs = System.currentTimeMillis() + 2_600L

        if (!isSameTrack) {
            playbackController.playQueueAtPosition(
                tracks = normalizedQueue,
                startIndex = safeIdx,
                startPositionMs = compensatedMs,
                autoPlay = payload.isPlaying || payload.autoPlay,
            )
        } else {
            if (abs(progress.positionMs - compensatedMs) > 2_500L || payload.action == "seek" || payload.action == "handoff") {
                playbackController.seekTo(compensatedMs)
            }
            if (payload.isPlaying && !state.isPlaying) {
                playbackController.togglePlayPause()
            } else if (!payload.isPlaying && state.isPlaying && payload.action == "pause") {
                playbackController.pauseIfPlaying()
            }
        }

        playbackController.emitStatusToast(
            "Đang phát tiếp \"${incomingTrack.title}\" từ ${payload.originName}",
        )

        val shouldPausePeer = payload.isPlaying &&
            (payload.action == "handoff" || lanSyncBridge.autoPausePeerOnReceive.value)
        if (shouldPausePeer) {
            lanSyncBridge.sendControl("pause")
        }
    }

    private fun toLanTrack(track: Track): LanPlaybackTrackPayload? {
        val vid = track.videoId?.trim()?.takeIf { it.isNotEmpty() }
            ?: track.id.removePrefix("ytm-").removePrefix("yt_").takeIf { it.length in 6..20 }
            ?: return null
        return LanPlaybackTrackPayload(
            id = "ytm-$vid",
            videoId = vid,
            title = track.title,
            artistName = track.artistName,
            albumTitle = track.albumTitle,
            coverUrl = track.coverUrl,
            durationSec = track.durationSec.coerceAtLeast(0),
        )
    }

    private fun fromLanTrack(item: LanPlaybackTrackPayload): Track? {
        val vid = item.videoId.trim().takeIf { it.isNotEmpty() }
            ?: item.id.removePrefix("ytm-").removePrefix("yt_").trim().takeIf { it.length in 6..20 }
            ?: return null
        return Track(
            id = "ytm-$vid",
            title = item.title.ifBlank { "Unknown Track" },
            artistName = item.artistName.ifBlank { "YouTube Music" },
            albumTitle = item.albumTitle,
            coverUrl = item.coverUrl?.takeIf { it.isNotBlank() }
                ?: "https://i.ytimg.com/vi/$vid/hqdefault.jpg",
            durationSec = item.durationSec.coerceAtLeast(0),
            sourceType = AudioSourceType.YOUTUBE,
            videoId = vid,
        )
    }
}
