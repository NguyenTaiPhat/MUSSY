package com.nguyentaiphat.mussy.core.audio

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaSession
import com.nguyentaiphat.mussy.core.audio.dsp.MussyDspAudioProcessor
import com.nguyentaiphat.mussy.core.database.dao.PlaybackSessionDao
import com.nguyentaiphat.mussy.core.database.entity.PlaybackSessionEntity
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.lyrics.LrcParser
import com.nguyentaiphat.mussy.core.lyrics.LyricsRepository
import com.nguyentaiphat.mussy.core.model.RepeatMode
import com.nguyentaiphat.mussy.core.model.SleepTimerMode
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.SponsorBlockSegment
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.TrackTransitionHint
import com.nguyentaiphat.mussy.core.model.YtmPlaybackSession
import com.nguyentaiphat.mussy.core.ytmusic.AudioStreamResolver
import com.nguyentaiphat.mussy.core.ytmusic.LibraryRepository
import com.nguyentaiphat.mussy.core.ytmusic.SponsorBlockClient
import com.nguyentaiphat.mussy.core.ytmusic.YtmStatsReporter
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import javax.inject.Inject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToLong
import kotlin.math.sin

@OptIn(UnstableApi::class)
@AndroidEntryPoint
class MussyPlaybackService : MediaLibraryService() {

    @Inject lateinit var resolvingDataSourceFactory: StreamResolvingDataSourceFactory
    @Inject lateinit var audioStreamResolver: AudioStreamResolver
    @Inject lateinit var playbackSessionDao: PlaybackSessionDao
    @Inject lateinit var libraryRepository: LibraryRepository
    @Inject lateinit var ytmStatsReporter: YtmStatsReporter
    @Inject lateinit var dspProcessor: MussyDspAudioProcessor
    @Inject lateinit var dspPreferencesStore: DspPreferencesStore
    @Inject lateinit var userPreferencesStore: UserPreferencesStore
    @Inject lateinit var sponsorBlockClient: SponsorBlockClient
    @Inject lateinit var sleepTimerController: SleepTimerController
    @Inject lateinit var bluetoothAutoProfileManager: BluetoothAutoProfileManager
    @Inject lateinit var playbackController: PlaybackController
    @Inject lateinit var androidAutoLibraryCallback: AndroidAutoLibraryCallback
    @Inject lateinit var lyricsRepository: LyricsRepository
    @Inject lateinit var streamCodecRegistry: StreamCodecRegistry
    @Inject lateinit var okHttpClient: OkHttpClient
    @Inject lateinit var json: Json

    private var player: ExoPlayer? = null
    private var crossfadeDeck: ExoPlayer? = null
    private var mediaLibrarySession: MediaLibrarySession? = null

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var persistTickerJob: Job? = null
    private var watchtimeJob: Job? = null
    private var playbackMonitorJob: Job? = null
    private var crossfadeJob: Job? = null
    private var sponsorFetchJob: Job? = null
    private var widgetSyncJob: Job? = null
    private var preResolveJob: Job? = null
    private var preResolvedVideoId: String? = null

    @Volatile
    private var currentStreamQuality: StreamQuality = StreamQuality.HIGH_OPUS
    @Volatile
    private var likedTrackIds: Set<String> = emptySet()

    private var retryTrackId: String? = null
    private var retryAttempts = 0
    private var lastRecordedHistoryTrackId: String? = null
    private var activeYtmSession: YtmPlaybackSession? = null
    private var activeYtmStartSec: Double = 0.0

    @Volatile
    private var smartAudioSettings: SmartAudioSettings = SmartAudioSettings()
    private var activeSponsorSegments: List<SponsorBlockSegment> = emptyList()
    private val skippedSegmentIds = HashSet<String>()
    private var activeWidgetLyrics: List<SyncedLyricLine> = emptyList()
    private var activeWidgetLyricOffsetSec: Float = 0f
    private var lastWidgetLyricIdx: Int = Int.MIN_VALUE
    private var lastWidgetTrackId: String = ""
    private var lastWidgetCoverUrl: String = ""
    private var lastWidgetCoverPath: String = ""
    private var softFadeJob: Job? = null
    private var crossfadeInProgress = false
    private var crossfadeTargetIndex = -1
    private var skipNextSoftFadeIn = false

    override fun onCreate() {
        super.onCreate()
        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val dspRenderersFactory = object : DefaultRenderersFactory(this) {
            override fun buildAudioSink(
                context: Context,
                enableFloatOutput: Boolean,
                enableAudioTrackPlaybackParams: Boolean,
            ): AudioSink = DefaultAudioSink.Builder(context)
                .setEnableFloatOutput(false)
                .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
                .setAudioProcessors(arrayOf(dspProcessor))
                .build()
        }

        val exoPlayer = ExoPlayer.Builder(this, dspRenderersFactory)
            .setMediaSourceFactory(DefaultMediaSourceFactory(resolvingDataSourceFactory))
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()

        // Secondary deck for equal-power dual-deck crossfade (does NOT steal audio focus)
        val deckB = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(resolvingDataSourceFactory))
            .setAudioAttributes(audioAttributes, false)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
            .apply { volume = 0f }

        exoPlayer.addListener(playerListener)
        player = exoPlayer
        crossfadeDeck = deckB

        // Attach Sleep Timer hooks (5s fade-out + clean pause)
        sleepTimerController.attachPlayerHooks(
            setVolume = { vol ->
                if (!crossfadeInProgress) {
                    player?.volume = vol.coerceIn(0f, 1f)
                }
            },
            onPausePlayback = {
                cancelCrossfade()
                player?.pause()
                playbackController.emitStatusToast("Hẹn giờ tắt nhạc đã tạm dừng phát")
            },
        )

        // Start Bluetooth Auto-Profile + Bluetooth Auto-Play hardware monitor
        bluetoothAutoProfileManager.start(
            onProfileSwitched = { toastMsg ->
                playbackController.emitStatusToast(toastMsg)
            },
            onAutoPlayTriggered = { deviceName ->
                val p = player
                if (p != null && p.mediaItemCount > 0 && !p.isPlaying) {
                    p.play()
                    playbackController.emitStatusToast("Tự động phát qua $deviceName")
                }
            },
        )

        // Stream live DSP settings into MussyDspAudioProcessor + Skip Silence + Speed/Pitch
        serviceScope.launch {
            dspPreferencesStore.dspSettings.collect { dsp ->
                dspProcessor.updateSettings(dsp)
                val p = player ?: return@collect
                p.skipSilenceEnabled = dsp.skipSilenceEnabled
                val safeSpeed = dsp.playbackSpeed.coerceIn(0.5f, 2.0f)
                val safePitch = dsp.playbackPitch.coerceIn(0.5f, 2.0f)
                p.playbackParameters = PlaybackParameters(safeSpeed, safePitch)
            }
        }

        serviceScope.launch {
            dspPreferencesStore.smartAudioSettings.collect { smart ->
                val wasEnabled = smartAudioSettings.sponsorBlockEnabled
                val prevCats = smartAudioSettings.sponsorBlockCategories
                smartAudioSettings = smart
                if (smart.sponsorBlockEnabled && (!wasEnabled || prevCats != smart.sponsorBlockCategories)) {
                    player?.currentMediaItem?.let { item ->
                        fetchSponsorBlockForTrack(MediaItemMapper.fromMediaItem(item))
                    }
                } else if (!smart.sponsorBlockEnabled) {
                    activeSponsorSegments = emptyList()
                }
            }
        }

        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val sessionActivity = launchIntent?.let {
            PendingIntent.getActivity(
                this,
                0,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        val sessionBuilder = MediaLibrarySession.Builder(
            this,
            exoPlayer,
            androidAutoLibraryCallback,
        )
        if (sessionActivity != null) {
            sessionBuilder.setSessionActivity(sessionActivity)
        }
        val builtSession = sessionBuilder.build()
        mediaLibrarySession = builtSession

        androidAutoLibraryCallback.onNotificationLikeToggled = { track, liked ->
            serviceScope.launch {
                val updated = if (liked) likedTrackIds + track.id else likedTrackIds - track.id
                likedTrackIds = updated
                refreshNotificationLikeButton()
                playbackController.emitStatusToast(
                    if (liked) "Đã thích ${track.title}" else "Đã bỏ thích ${track.title}",
                )
            }
        }

        serviceScope.launch {
            userPreferencesStore.streamQuality.collect { quality ->
                if (currentStreamQuality != quality) {
                    currentStreamQuality = quality
                    preResolvedVideoId = null
                }
            }
        }

        serviceScope.launch {
            libraryRepository.observeLikedTrackIds().collect { ids ->
                likedTrackIds = ids
                refreshNotificationLikeButton()
            }
        }

        // Refresh Home Screen widgets immediately when resolved OPUS/AAC codec & bitrate updates
        serviceScope.launch {
            streamCodecRegistry.activeStream.collect { pair ->
                val currentItem = player?.currentMediaItem ?: return@collect
                val track = MediaItemMapper.fromMediaItem(currentItem)
                if (pair != null && pair.first == track.videoId) {
                    val curLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx)?.text.orEmpty()
                    val nextLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx + 1)?.text.orEmpty()
                    pushWidgetSnapshotNow(
                        track = track,
                        isPlaying = player?.isPlaying == true,
                        curLine = curLine,
                        nextLine = nextLine,
                    )
                }
            }
        }

        refreshNotificationLikeButton()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? =
        mediaLibrarySession

    override fun onTaskRemoved(rootIntent: Intent?) {
        persistSessionSnapshot()
        val currentPlayer = player
        if (currentPlayer == null || !currentPlayer.playWhenReady || currentPlayer.mediaItemCount == 0) {
            stopSelf()
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        cancelCrossfade()
        softFadeJob?.cancel()
        flushActiveWatchtime(isFinal = true)
        persistSessionSnapshot()
        player?.currentMediaItem?.let { item ->
            val track = MediaItemMapper.fromMediaItem(item)
            pushWidgetSnapshotNow(
                track = track,
                isPlaying = false,
                curLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx)?.text.orEmpty(),
                nextLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx + 1)?.text.orEmpty(),
            )
        }
        sleepTimerController.detachPlayerHooks()
        bluetoothAutoProfileManager.stop()
        androidAutoLibraryCallback.onNotificationLikeToggled = null
        persistTickerJob?.cancel()
        watchtimeJob?.cancel()
        playbackMonitorJob?.cancel()
        sponsorFetchJob?.cancel()
        preResolveJob?.cancel()
        serviceScope.cancel()
        mediaLibrarySession?.release()
        mediaLibrarySession = null
        crossfadeDeck?.release()
        crossfadeDeck = null
        player?.removeListener(playerListener)
        player?.release()
        player = null
        super.onDestroy()
    }

    private val playerListener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            val activePlayer = player ?: return
            if (isPlaying) {
                retryAttempts = 0
                startPersistTicker()
                startPlaybackMonitor()
                activePlayer.currentMediaItem?.let { item ->
                    val track = MediaItemMapper.fromMediaItem(item)
                    onTrackStartedPlaying(track, activePlayer.currentPosition / 1000.0)
                    syncHomeWidgets(track, isPlaying = true, forceCoverFetch = false)
                    schedulePreResolveNextTrack(activePlayer, delayMs = 2_500L)
                }
            } else {
                cancelCrossfade()
                persistTickerJob?.cancel()
                playbackMonitorJob?.cancel()
                flushActiveWatchtime(isFinal = false)
                persistSessionSnapshot()
                activePlayer.currentMediaItem?.let { item ->
                    syncHomeWidgets(MediaItemMapper.fromMediaItem(item), isPlaying = false, forceCoverFetch = false)
                }
            }
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            cancelCrossfade()
            flushActiveWatchtime(isFinal = true)
            activeYtmSession = null
            activeSponsorSegments = emptyList()
            skippedSegmentIds.clear()
            activeWidgetLyrics = emptyList()
            activeWidgetLyricOffsetSec = 0f
            lastWidgetLyricIdx = Int.MIN_VALUE
            retryTrackId = mediaItem?.mediaId
            retryAttempts = 0
            lastRecordedHistoryTrackId = null

            // Sleep Timer: End-of-Track guard + record directional NEXT hint for smooth auto-advance animation
            if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO) {
                playbackController.recordTransitionHint(TrackTransitionHint.NEXT)
                if (sleepTimerController.onTrackEnded()) {
                    return
                }
            }

            if (mediaItem != null) {
                val track = MediaItemMapper.fromMediaItem(mediaItem)
                if (track.coverUrl.orEmpty() != lastWidgetCoverUrl) {
                    lastWidgetCoverPath = ""
                    lastWidgetCoverUrl = track.coverUrl.orEmpty()
                }
                lastWidgetTrackId = track.id
                fetchSponsorBlockForTrack(track)
                syncHomeWidgets(
                    track = track,
                    isPlaying = player?.isPlaying == true || player?.playWhenReady == true,
                    forceCoverFetch = true,
                )
                refreshNotificationLikeButton()
                player?.let { schedulePreResolveNextTrack(it, delayMs = 2_500L) }
                // Smooth 180ms anti-pop audio fade-in on manual skips (skip when Dual-Deck crossfade already blended in)
                val activeP = player
                val suppressSoftFade = skipNextSoftFadeIn
                skipNextSoftFadeIn = false
                if (activeP != null && !crossfadeInProgress && !suppressSoftFade && reason != Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) {
                    startSoftFadeIn(activeP)
                }
            } else {
                lastWidgetTrackId = ""
                lastWidgetCoverUrl = ""
                lastWidgetCoverPath = ""
                WidgetStateStore.clearToIdle(applicationContext)
            }
            persistSessionSnapshot()
        }

        override fun onPositionDiscontinuity(
            oldPosition: Player.PositionInfo,
            newPosition: Player.PositionInfo,
            reason: Int,
        ) {
            if (reason == Player.DISCONTINUITY_REASON_SEEK) {
                cancelCrossfade()
                persistSessionSnapshot()
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            cancelCrossfade()
            val activePlayer = player ?: return
            val currentItem = activePlayer.currentMediaItem ?: return
            val track = MediaItemMapper.fromMediaItem(currentItem)
            val videoId = track.videoId ?: return

            if (retryTrackId != currentItem.mediaId) {
                retryTrackId = currentItem.mediaId
                retryAttempts = 0
            }
            if (retryAttempts < MAX_STREAM_RETRIES) {
                retryAttempts += 1
                val resumePosition = activePlayer.currentPosition.coerceAtLeast(0L)
                val index = activePlayer.currentMediaItemIndex
                audioStreamResolver.reportDirectStreamForbidden(videoId)
                activePlayer.seekTo(index, resumePosition)
                activePlayer.prepare()
                activePlayer.play()
            }
        }
    }

    private fun startPlaybackMonitor() {
        if (playbackMonitorJob?.isActive == true) return
        playbackMonitorJob = serviceScope.launch {
            while (isActive) {
                delay(MONITOR_INTERVAL_MS)
                val p = player ?: break
                if (!p.isPlaying) continue
                val posMs = p.currentPosition.coerceAtLeast(0L)
                val durMs = p.duration

                // 1. SponsorBlock auto-skip check
                if (smartAudioSettings.sponsorBlockEnabled && activeSponsorSegments.isNotEmpty()) {
                    val posSec = posMs / 1000.0
                    val hit = activeSponsorSegments.firstOrNull { seg ->
                        seg.uuid !in skippedSegmentIds &&
                            posSec >= seg.startSec &&
                            posSec < seg.endSec - 0.5
                    }
                    if (hit != null) {
                        skippedSegmentIds += hit.uuid
                        val targetMs = (hit.endSec * 1000.0).roundToLong()
                        val savedSec = (hit.endSec - posSec).roundToLong().coerceAtLeast(1L)
                        p.seekTo(targetMs)
                        serviceScope.launch(Dispatchers.IO) {
                            dspPreferencesStore.recordSponsorBlockSkip(savedSec)
                        }
                        playbackController.emitStatusToast(
                            "SponsorBlock: đã bỏ qua ${categoryLabelVi(hit.category)} (${savedSec}s)",
                        )
                        continue
                    }
                }

                // 2. Live Lyrics push to Home Screen Lyrics/Cinema Widgets on line change
                if (activeWidgetLyrics.isNotEmpty()) {
                    val effectiveMs = posMs - (activeWidgetLyricOffsetSec * 1000f).toLong()
                    val idx = LrcParser.findActiveLyricIndex(activeWidgetLyrics, effectiveMs)
                    if (idx != lastWidgetLyricIdx) {
                        lastWidgetLyricIdx = idx
                        val curLine = activeWidgetLyrics.getOrNull(idx)?.text.orEmpty()
                        val nextLine = activeWidgetLyrics.getOrNull(idx + 1)?.text.orEmpty()
                        p.currentMediaItem?.let { item ->
                            val track = MediaItemMapper.fromMediaItem(item)
                            pushWidgetSnapshotNow(track, isPlaying = true, curLine = curLine, nextLine = nextLine)
                        }
                    }
                }

                // 3. Pre-resolve upcoming track OPUS stream ~20s before track end for <200ms instant switching
                if (durMs > 15_000L && (durMs - posMs) in 1_000L..PRE_RESOLVE_LEAD_MS) {
                    schedulePreResolveNextTrack(p, delayMs = 0L)
                }

                // 4. Dual-Deck Equal-Power Crossfade trigger check
                val cfSec = smartAudioSettings.crossfadeDurationSec.coerceIn(0, 12)
                if (cfSec > 0 && !crossfadeInProgress && durMs > (cfSec + 4) * 1000L) {
                    val remainingMs = durMs - posMs
                    val canCrossfade = p.repeatMode != Player.REPEAT_MODE_ONE &&
                        p.hasNextMediaItem() &&
                        sleepTimerController.state.value.mode != SleepTimerMode.END_OF_TRACK
                    if (canCrossfade && remainingMs in 600L..(cfSec * 1000L)) {
                        val nextIdx = p.nextMediaItemIndex
                        if (nextIdx != C.INDEX_UNSET && nextIdx in 0 until p.mediaItemCount) {
                            startEqualPowerCrossfade(p, nextIdx, remainingMs)
                        }
                    }
                }
            }
        }
    }

    private fun startEqualPowerCrossfade(
        mainPlayer: ExoPlayer,
        nextIndex: Int,
        durationMs: Long,
    ) {
        val deckB = crossfadeDeck ?: return
        val nextItem = mainPlayer.getMediaItemAt(nextIndex)
        crossfadeInProgress = true
        crossfadeTargetIndex = nextIndex

        deckB.setMediaItem(nextItem)
        deckB.playbackParameters = mainPlayer.playbackParameters
        deckB.volume = 0f
        deckB.prepare()
        deckB.play()

        crossfadeJob?.cancel()
        crossfadeJob = serviceScope.launch {
            // Wait briefly for deck B to buffer & become ready before fading out main deck
            var waitedMs = 0L
            while (isActive && crossfadeInProgress && deckB.playbackState == Player.STATE_BUFFERING && waitedMs < 2_500L) {
                delay(50L)
                waitedMs += 50L
            }
            if (!isActive || !crossfadeInProgress || deckB.playerError != null) {
                cancelCrossfade()
                return@launch
            }

            // Keep a 350ms safety cushion before mainPlayer naturally reaches end-of-stream so handoff never glitches
            val actualRemaining = (mainPlayer.duration - mainPlayer.currentPosition - 350L)
                .coerceIn(700L, durationMs.coerceIn(700L, 12_000L))
            val startTime = System.currentTimeMillis()
            while (isActive && crossfadeInProgress) {
                val elapsed = System.currentTimeMillis() - startTime
                val t = (elapsed.toDouble() / actualRemaining.toDouble()).coerceIn(0.0, 1.0)
                // Equal-power crossfade curve: cos(t * pi/2) & sin(t * pi/2)
                val gainOut = cos(t * PI * 0.5).toFloat().coerceIn(0f, 1f)
                val gainIn = sin(t * PI * 0.5).toFloat().coerceIn(0f, 1f)
                mainPlayer.volume = gainOut
                deckB.volume = gainIn
                playbackController.updateCrossfadeState(t.toFloat(), nextIndex)
                if (t >= 0.98) break
                delay(40L)
            }

            if (isActive && crossfadeInProgress) {
                val handoffPos = deckB.currentPosition.coerceAtLeast(0L)
                val targetIdx = crossfadeTargetIndex
                crossfadeInProgress = false
                crossfadeTargetIndex = -1
                skipNextSoftFadeIn = true
                playbackController.recordTransitionHint(TrackTransitionHint.NEXT)
                playbackController.updateCrossfadeState(0f, -1)
                deckB.pause()
                deckB.volume = 0f
                if (targetIdx in 0 until mainPlayer.mediaItemCount) {
                    mainPlayer.seekTo(targetIdx, handoffPos)
                    mainPlayer.volume = 1f
                    mainPlayer.play()
                } else {
                    skipNextSoftFadeIn = false
                    mainPlayer.volume = 1f
                }
            }
        }
    }

    private fun startSoftFadeIn(activePlayer: ExoPlayer) {
        softFadeJob?.cancel()
        activePlayer.volume = 0.08f
        softFadeJob = serviceScope.launch {
            val steps = 9
            for (i in 1..steps) {
                if (!isActive || crossfadeInProgress) return@launch
                val t = i.toFloat() / steps.toFloat()
                activePlayer.volume = (0.08f + 0.92f * sin(t * PI * 0.5).toFloat()).coerceIn(0f, 1f)
                delay(20L)
            }
            if (!crossfadeInProgress) {
                activePlayer.volume = 1f
            }
        }
    }

    private fun cancelCrossfade() {
        if (!crossfadeInProgress && crossfadeJob == null) return
        crossfadeInProgress = false
        crossfadeTargetIndex = -1
        crossfadeJob?.cancel()
        crossfadeJob = null
        playbackController.updateCrossfadeState(0f, -1)
        crossfadeDeck?.pause()
        crossfadeDeck?.volume = 0f
        player?.volume = 1f
    }

    private fun fetchSponsorBlockForTrack(track: Track) {
        sponsorFetchJob?.cancel()
        val videoId = track.videoId
        val smart = smartAudioSettings
        if (!smart.sponsorBlockEnabled || videoId.isNullOrBlank()) {
            activeSponsorSegments = emptyList()
            return
        }
        sponsorFetchJob = serviceScope.launch {
            val segments = sponsorBlockClient.fetchSegments(videoId, smart.sponsorBlockCategories)
            val currentVid = player?.currentMediaItem?.let(MediaItemMapper::fromMediaItem)?.videoId
            if (currentVid == videoId) {
                activeSponsorSegments = segments
            }
        }
    }

    private fun onTrackStartedPlaying(track: Track, startSec: Double) {
        if (lastRecordedHistoryTrackId != track.id) {
            lastRecordedHistoryTrackId = track.id
            serviceScope.launch(Dispatchers.IO) {
                runCatching { libraryRepository.recordPlayedTrack(track) }
            }
            if (activeSponsorSegments.isEmpty() && !track.videoId.isNullOrBlank()) {
                fetchSponsorBlockForTrack(track)
            }
        }

        val videoId = track.videoId ?: return
        if (activeYtmSession?.videoId == videoId) return

        activeYtmStartSec = startSec.coerceAtLeast(0.0)
        watchtimeJob?.cancel()
        watchtimeJob = serviceScope.launch(Dispatchers.IO) {
            val session = runCatching { ytmStatsReporter.reportPlaybackStart(videoId) }.getOrNull()
                ?: return@launch
            activeYtmSession = session
            delay(WATCHTIME_HEARTBEAT_MS)
            val posSec = withContext(Dispatchers.Main.immediate) {
                player?.currentPosition?.div(1000.0)
            } ?: return@launch
            if (activeYtmSession?.cpn == session.cpn) {
                runCatching {
                    ytmStatsReporter.reportWatchtime(
                        session = session,
                        startSec = activeYtmStartSec,
                        currentSec = posSec.coerceAtLeast(activeYtmStartSec),
                        isFinal = false,
                    )
                }
            }
        }
    }

    private fun flushActiveWatchtime(isFinal: Boolean) {
        val session = activeYtmSession ?: return
        val posSec = (player?.currentPosition ?: 0L) / 1000.0
        if (posSec - activeYtmStartSec < 5.0) return
        val start = activeYtmStartSec
        activeYtmStartSec = posSec
        serviceScope.launch(Dispatchers.IO) {
            runCatching {
                ytmStatsReporter.reportWatchtime(
                    session = session,
                    startSec = start,
                    currentSec = posSec,
                    isFinal = isFinal,
                )
            }
        }
    }

    private fun startPersistTicker() {
        persistTickerJob?.cancel()
        persistTickerJob = serviceScope.launch {
            while (isActive) {
                delay(PERSIST_INTERVAL_MS)
                persistSessionSnapshot()
            }
        }
    }

    private fun persistSessionSnapshot() {
        val activePlayer = player ?: return
        val count = activePlayer.mediaItemCount
        if (count <= 0) return

        val tracks = (0 until count).map { idx ->
            MediaItemMapper.fromMediaItem(activePlayer.getMediaItemAt(idx))
        }
        val currentIndex = activePlayer.currentMediaItemIndex.coerceIn(0, tracks.lastIndex)
        val positionMs = activePlayer.currentPosition.coerceAtLeast(0L)
        val repeatMode = when (activePlayer.repeatMode) {
            Player.REPEAT_MODE_ONE -> RepeatMode.ONE
            Player.REPEAT_MODE_ALL -> RepeatMode.ALL
            else -> RepeatMode.OFF
        }
        val shuffleEnabled = activePlayer.shuffleModeEnabled

        val entity = PlaybackSessionEntity(
            id = 0,
            queueJson = json.encodeToString(tracks),
            currentIndex = currentIndex,
            positionMs = positionMs,
            repeatMode = repeatMode.name,
            shuffleEnabled = shuffleEnabled,
            updatedAtMs = System.currentTimeMillis(),
        )
        serviceScope.launch(Dispatchers.IO) {
            runCatching { playbackSessionDao.upsert(entity) }
        }
    }

    private fun syncHomeWidgets(track: Track, isPlaying: Boolean, forceCoverFetch: Boolean) {
        val trackChanged = lastWidgetTrackId != track.id
        if (trackChanged) {
            lastWidgetTrackId = track.id
            activeWidgetLyrics = emptyList()
            activeWidgetLyricOffsetSec = 0f
            lastWidgetLyricIdx = Int.MIN_VALUE
            if (track.coverUrl.orEmpty() != lastWidgetCoverUrl) {
                lastWidgetCoverPath = ""
                lastWidgetCoverUrl = track.coverUrl.orEmpty()
            }
        }
        val curIdx = lastWidgetLyricIdx
        val curLine = activeWidgetLyrics.getOrNull(curIdx)?.text.orEmpty()
        val nextLine = activeWidgetLyrics.getOrNull(curIdx + 1)?.text.orEmpty()
        pushWidgetSnapshotNow(track, isPlaying, curLine, nextLine)

        val needCover = forceCoverFetch || trackChanged || lastWidgetCoverPath.isBlank()
        val needLyrics = forceCoverFetch || trackChanged || activeWidgetLyrics.isEmpty()
        if (!needCover && !needLyrics) return

        widgetSyncJob?.cancel()
        widgetSyncJob = serviceScope.launch(Dispatchers.IO) {
            val coverPath = WidgetStateStore.cacheCoverBitmap(applicationContext, okHttpClient, track.coverUrl)
            withContext(Dispatchers.Main.immediate) {
                val stillSame = player?.currentMediaItem?.let(MediaItemMapper::fromMediaItem)?.id == track.id
                if (!stillSame) return@withContext
                if (coverPath.isNotBlank()) {
                    lastWidgetCoverUrl = track.coverUrl.orEmpty()
                    lastWidgetCoverPath = coverPath
                    pushWidgetSnapshotNow(
                        track = track,
                        isPlaying = player?.isPlaying == true,
                        curLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx)?.text.orEmpty(),
                        nextLine = activeWidgetLyrics.getOrNull(lastWidgetLyricIdx + 1)?.text.orEmpty(),
                    )
                }
            }

            val lyrics = runCatching { lyricsRepository.getLyricsForTrack(track) }.getOrNull()
            withContext(Dispatchers.Main.immediate) {
                val stillSame = player?.currentMediaItem?.let(MediaItemMapper::fromMediaItem)?.id == track.id
                if (!stillSame) return@withContext
                if (lyrics != null && lyrics.found && lyrics.syncedLines.isNotEmpty()) {
                    activeWidgetLyrics = lyrics.syncedLines
                    activeWidgetLyricOffsetSec = lyrics.totalOffsetSec
                    val posMs = player?.currentPosition?.coerceAtLeast(0L) ?: 0L
                    val idx = LrcParser.findActiveLyricIndex(lyrics.syncedLines, posMs - (lyrics.totalOffsetSec * 1000f).toLong())
                    lastWidgetLyricIdx = idx
                    pushWidgetSnapshotNow(
                        track = track,
                        isPlaying = player?.isPlaying == true,
                        curLine = lyrics.syncedLines.getOrNull(idx)?.text.orEmpty(),
                        nextLine = lyrics.syncedLines.getOrNull(idx + 1)?.text.orEmpty(),
                    )
                } else {
                    pushWidgetSnapshotNow(
                        track = track,
                        isPlaying = player?.isPlaying == true,
                        curLine = "",
                        nextLine = "",
                    )
                }
            }
        }
    }

    private fun pushWidgetSnapshotNow(
        track: Track,
        isPlaying: Boolean,
        curLine: String,
        nextLine: String,
    ) {
        val activeStream = streamCodecRegistry.activeStream.value
        val codec = if (activeStream != null && activeStream.first == track.videoId) {
            val s = activeStream.second
            if (s.bitrateKbps > 0) "${s.codec.uppercase()} · ${s.bitrateKbps}k" else s.codec.uppercase()
        } else {
            "MUSSY"
        }
        WidgetStateStore.writeAndNotify(
            applicationContext,
            WidgetSnapshot(
                trackId = track.id,
                title = track.title,
                artist = track.artistName,
                codecLabel = codec,
                isPlaying = isPlaying,
                currentLyricLine = curLine,
                nextLyricLine = nextLine,
                coverUrl = track.coverUrl.orEmpty(),
                coverFilePath = lastWidgetCoverPath,
            ),
        )
    }

    private fun refreshNotificationLikeButton() {
        val currentId = player?.currentMediaItem?.mediaId
        val isLiked = currentId != null && currentId in likedTrackIds
        androidAutoLibraryCallback.updateCurrentTrackLiked(isLiked)
        mediaLibrarySession?.setCustomLayout(androidAutoLibraryCallback.buildLikeCustomLayout(isLiked))
    }

    private fun schedulePreResolveNextTrack(activePlayer: ExoPlayer, delayMs: Long) {
        if (activePlayer.repeatMode == Player.REPEAT_MODE_ONE) return
        val nextIdx = activePlayer.nextMediaItemIndex
        if (nextIdx == C.INDEX_UNSET || nextIdx !in 0 until activePlayer.mediaItemCount) return
        val nextItem = activePlayer.getMediaItemAt(nextIdx)
        val nextTrack = MediaItemMapper.fromMediaItem(nextItem)
        val nextVideoId = nextTrack.videoId?.takeIf { it.isNotBlank() } ?: return
        if (!nextTrack.localUri.isNullOrBlank()) return
        if (nextVideoId == activePlayer.currentMediaItem?.mediaId) return
        if (preResolvedVideoId == nextVideoId) return

        preResolvedVideoId = nextVideoId
        preResolveJob?.cancel()
        val quality = currentStreamQuality
        preResolveJob = serviceScope.launch(Dispatchers.IO) {
            if (delayMs > 0L) delay(delayMs)
            val resolved = runCatching {
                audioStreamResolver.resolve(
                    videoId = nextVideoId,
                    quality = quality,
                    forceRefresh = false,
                )
            }.getOrNull()
            if (resolved == null) {
                withContext(Dispatchers.Main.immediate) {
                    if (preResolvedVideoId == nextVideoId) {
                        preResolvedVideoId = null
                    }
                }
            }
        }
    }

    private fun categoryLabelVi(category: String): String = when (category) {
        "sponsor" -> "Tài trợ"
        "selfpromo" -> "Tự quảng cáo"
        "interaction" -> "Kêu gọi tương tác"
        "intro" -> "Intro"
        "outro" -> "Outro"
        "preview" -> "Xem trước"
        "music_offtopic" -> "Đoạn không phải nhạc"
        "filler" -> "Đoạn thừa"
        else -> category
    }

    companion object {
        private const val PERSIST_INTERVAL_MS = 2_000L
        private const val MONITOR_INTERVAL_MS = 300L
        private const val PRE_RESOLVE_LEAD_MS = 20_000L
        private const val WATCHTIME_HEARTBEAT_MS = 30_000L
        private const val MAX_STREAM_RETRIES = 2
    }
}
