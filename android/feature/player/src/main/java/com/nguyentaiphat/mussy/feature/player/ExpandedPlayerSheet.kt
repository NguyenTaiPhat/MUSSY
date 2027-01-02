package com.nguyentaiphat.mussy.feature.player

import android.os.Build
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.Crossfade
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.DownloadForOffline
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import coil3.size.Precision
import com.nguyentaiphat.mussy.core.designsystem.component.AnimatedHeartButton
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableArtistCreditsText
import com.nguyentaiphat.mussy.core.designsystem.component.ClickableTrackTitleText
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.TrackActionSheet
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.lyrics.LrcParser
import com.nguyentaiphat.mussy.core.model.DownloadStatus
import com.nguyentaiphat.mussy.core.model.LyricsPayload
import com.nguyentaiphat.mussy.core.model.RepeatMode
import com.nguyentaiphat.mussy.core.model.SleepTimerMode
import com.nguyentaiphat.mussy.core.model.TrackHandoffCalculator
import kotlinx.coroutines.launch
import kotlin.math.abs

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun ExpandedPlayerSheet(
    onDismiss: () -> Unit,
    onOpenArtist: ((String) -> Unit)? = null,
    onOpenAlbum: ((browseId: String, title: String?, artist: String?, cover: String?) -> Unit)? = null,
    onOpenSoundStudio: ((String) -> Unit)? = null,
    onOpenCarMode: (() -> Unit)? = null,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedVisibilityScope: AnimatedVisibilityScope? = null,
    predictiveBackProgress: Float = 0f,
    viewModel: PlayerViewModel = hiltViewModel(),
) {
    val state by viewModel.playbackState.collectAsStateWithLifecycle()
    val progress by viewModel.playbackProgress.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val downloadedIds by viewModel.downloadedTrackIds.collectAsStateWithLifecycle()
    val activeDownloads by viewModel.activeDownloads.collectAsStateWithLifecycle()
    val playlists by viewModel.localPlaylists.collectAsStateWithLifecycle()
    val dsp by viewModel.dspSettings.collectAsStateWithLifecycle()
    val smartAudio by viewModel.smartAudioSettings.collectAsStateWithLifecycle()
    val sleepTimer by viewModel.sleepTimer.collectAsStateWithLifecycle()
    val lyricsPayload by viewModel.lyricsPayload.collectAsStateWithLifecycle()
    val lyricsLoading by viewModel.lyricsLoading.collectAsStateWithLifecycle()
    val lyricsCandidates by viewModel.lyricsCandidates.collectAsStateWithLifecycle()
    val lyricsSearching by viewModel.lyricsSearching.collectAsStateWithLifecycle()
    val btLatencyMs by viewModel.activeBtLyricsLatencyMs.collectAsStateWithLifecycle()
    val track = state.currentTrack ?: return
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val dspActive = !dsp.isPcmBypassable() || dsp.skipSilenceEnabled ||
        kotlin.math.abs(dsp.playbackSpeed - 1f) > 0.01f || kotlin.math.abs(dsp.playbackPitch - 1f) > 0.01f

    // Vertical 2-page flow: Page 0 = Now Playing, Page 1 (pull/scroll down below Now Playing) = Synced Lyrics
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { 2 })
    val onLyricsPage = pagerState.currentPage == 1

    var showQueue by remember { mutableStateOf(false) }
    var showMoreSheet by remember { mutableStateOf(false) }
    val isLiked = track.id in likedIds
    val isDownloaded = track.id in downloadedIds
    val activeDownload = activeDownloads[track.id]
    var isScrubbing by remember { mutableStateOf(false) }
    var scrubFraction by remember { mutableFloatStateOf(0f) }
    val artworkDragX = remember { Animatable(0f) }
    var dragThresholdTicked by remember { mutableStateOf(false) }
    val prevKickX = remember { Animatable(0f) }
    val nextKickX = remember { Animatable(0f) }
    var pendingDirHint by remember { mutableStateOf<TrackTransitionDirection?>(null) }
    val transitionDirection = rememberTrackTransitionDirection(
        trackId = track.id,
        queueIndex = state.currentIndex,
        queueSize = state.queue.size,
        pendingHint = pendingDirHint,
        onHintConsumed = { pendingDirHint = null },
        serviceHint = state.transitionHint,
        transitionSeq = state.transitionSeq,
    )
    val nextTrack = remember(state.currentTrack?.id, state.nextIndex, state.currentIndex, state.queue, state.shuffleEnabled, state.repeatMode) {
        TrackHandoffCalculator.resolveUpcomingTrack(state)
    }
    val prevTrack = remember(state.currentTrack?.id, state.currentIndex, state.queue, state.repeatMode) {
        TrackHandoffCalculator.resolvePreviousTrack(state)
    }
    val coverBreathScale by animateFloatAsState(
        targetValue = if (state.isPlaying || state.isBuffering) 1.0f else 0.89f,
        animationSpec = spring(dampingRatio = 0.72f, stiffness = 360f),
        label = "coverBreathScale",
    )
    val coverBreathShadow by animateDpAsState(
        targetValue = if (state.isPlaying || state.isBuffering) 22.dp else 8.dp,
        animationSpec = spring(dampingRatio = 0.80f, stiffness = 360f),
        label = "coverBreathShadow",
    )
    val playBtnCorner by animateDpAsState(
        targetValue = if (state.isPlaying && !state.isBuffering) 20.dp else 32.dp,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 420f),
        label = "playBtnMorph",
    )
    val miniPlayCorner by animateDpAsState(
        targetValue = if (state.isPlaying && !state.isBuffering) 11.dp else 18.dp,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 420f),
        label = "miniPlayMorph",
    )
    val scrubTimeScale by animateFloatAsState(
        targetValue = if (isScrubbing) 1.08f else 1.0f,
        animationSpec = spring(dampingRatio = 0.70f, stiffness = 480f),
        label = "scrubTimeScale",
    )
    // Cache recent track lyrics payload briefly so outgoing lyrics fade & lift upward cleanly on track change
    val recentLyricsByTrackId = remember { mutableStateMapOf<String, LyricsPayload>() }
    LaunchedEffect(lyricsPayload) {
        val activePayload = lyricsPayload ?: return@LaunchedEffect
        recentLyricsByTrackId[activePayload.trackId] = activePayload
        if (recentLyricsByTrackId.size > 3) {
            val oldest = recentLyricsByTrackId.keys.firstOrNull { it != activePayload.trackId }
            if (oldest != null) recentLyricsByTrackId.remove(oldest)
        }
    }
    val handoffPreview = remember(
        state.currentTrack?.id,
        state.nextIndex,
        state.currentIndex,
        state.queue,
        progress.positionMs,
        progress.durationMs,
        state.isPlaying,
        state.repeatMode,
        state.shuffleEnabled,
        progress.crossfadeProgress,
        progress.crossfadeTargetIndex,
        smartAudio.crossfadeDurationSec,
        sleepTimer.mode,
    ) {
        TrackHandoffCalculator.compute(
            state = state,
            progress = progress,
            crossfadeDurationSec = smartAudio.crossfadeDurationSec,
            sleepEndOfTrack = sleepTimer.mode == SleepTimerMode.END_OF_TRACK,
        )
    }
    val dismissDragY = remember { Animatable(0f) }

    // Downward overscroll on Page 0 cleanly translates/scales and dismisses ExpandedPlayerSheet
    val dismissThresholdPx = with(density) { 125.dp.toPx() }
    val dismissFlingMinDragPx = with(density) { 36.dp.toPx() }
    val maxDismissDragPx = with(density) { 320.dp.toPx() }
    val page0DismissConnection = remember(pagerState, onDismiss, dismissThresholdPx, dismissFlingMinDragPx, maxDismissDragPx) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                val cur = dismissDragY.value
                if (available.y < 0f && cur > 0f) {
                    val next = (cur + available.y).coerceAtLeast(0f)
                    scope.launch { dismissDragY.snapTo(next) }
                    return Offset(0f, next - cur)
                }
                return Offset.Zero
            }

            override fun onPostScroll(
                consumed: Offset,
                available: Offset,
                source: NestedScrollSource,
            ): Offset {
                if (source == NestedScrollSource.UserInput &&
                    pagerState.currentPage == 0 &&
                    pagerState.currentPageOffsetFraction <= 0.001f &&
                    available.y > 0f
                ) {
                    val next = (dismissDragY.value + available.y * 0.85f).coerceIn(0f, maxDismissDragPx)
                    scope.launch { dismissDragY.snapTo(next) }
                    return Offset(0f, available.y)
                }
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                val cur = dismissDragY.value
                if (pagerState.currentPage == 0 &&
                    pagerState.currentPageOffsetFraction <= 0.001f &&
                    (cur >= dismissThresholdPx ||
                        (cur >= dismissFlingMinDragPx && available.y > 850f))
                ) {
                    dismissDragY.snapTo(0f)
                    onDismiss()
                    return available
                }
                if (cur > 0f) {
                    dismissDragY.animateTo(0f, spring(dampingRatio = 0.82f, stiffness = 460f))
                }
                return Velocity.Zero
            }
        }
    }

    val effectiveDurationMs = progress.durationMs.takeIf { it > 0L } ?: state.durationMs
    val liveFraction = if (effectiveDurationMs > 0L) {
        (progress.positionMs.toFloat() / effectiveDurationMs.toFloat()).coerceIn(0f, 1f)
    } else {
        0f
    }
    val sliderFraction = if (isScrubbing) scrubFraction else liveFraction
    val displayPosMs = if (isScrubbing) (scrubFraction * effectiveDurationMs).toLong() else progress.positionMs
    val hasError = state.errorMessage != null

    // Live active lyric preview line shown inside the Lyrics Peek Card at the bottom of Now Playing
    val livePreviewLine: String? = remember(lyricsPayload, progress.positionMs, btLatencyMs) {
        val payload = lyricsPayload ?: return@remember null
        if (!payload.found) return@remember null
        if (payload.syncedLines.isNotEmpty()) {
            val effectiveMs = progress.positionMs - btLatencyMs - (payload.totalOffsetSec * 1000f).toLong()
            val idx = LrcParser.findActiveLyricIndex(payload.syncedLines, effectiveMs)
            payload.syncedLines.getOrNull(idx.coerceAtLeast(0))?.text?.takeIf { it.isNotBlank() }
        } else {
            payload.plainText
                ?.lineSequence()
                ?.map { it.trim() }
                ?.firstOrNull { it.isNotEmpty() }
        }
    }

    if (showQueue) {
        QueueBottomSheet(
            queue = state.queue,
            currentIndex = state.currentIndex,
            onSelectIndex = { idx ->
                viewModel.playQueueIndex(idx)
                showQueue = false
            },
            onRemoveIndex = viewModel::removeFromQueue,
            onDismiss = { showQueue = false },
        )
    }

    if (showMoreSheet) {
        TrackActionSheet(
            track = track,
            isLiked = isLiked,
            playlists = playlists,
            onToggleLike = viewModel::toggleLikeCurrent,
            onPlayNext = { viewModel.playNext(track) },
            onAddToQueue = { viewModel.addToQueue(track) },
            onStartRadio = if (!track.videoId.isNullOrBlank()) viewModel::startRadioForCurrent else null,
            onAddToPlaylist = { pid -> viewModel.addTrackToPlaylist(pid, track) },
            onCreatePlaylistWithTrack = { name -> viewModel.createPlaylistWithTrack(name, track) },
            onOpenArtist = onOpenArtist?.let { cb ->
                {
                    onDismiss()
                    cb(track.artistId ?: track.artistName)
                }
            },
            onOpenArtistTarget = onOpenArtist?.let { cb ->
                { target ->
                    onDismiss()
                    cb(target)
                }
            },
            onOpenAlbum = if (onOpenAlbum != null && !track.albumId.isNullOrBlank()) {
                {
                    onDismiss()
                    onOpenAlbum(track.albumId!!, track.albumTitle, track.artistName, track.coverUrl)
                }
            } else null,
            onDismiss = { showMoreSheet = false },
        )
    }

    val sheetSurfaceSharedModifier = if (sharedTransitionScope != null && animatedVisibilityScope != null) {
        with(sharedTransitionScope) {
            Modifier.sharedBounds(
                sharedContentState = rememberSharedContentState(key = "mussy_player_surface"),
                animatedVisibilityScope = animatedVisibilityScope,
                boundsTransform = { _, _ -> spring(dampingRatio = 0.88f, stiffness = 420f) },
            )
        }
    } else {
        Modifier
    }

    val heroCoverSharedModifier = if (sharedTransitionScope != null && animatedVisibilityScope != null && !onLyricsPage) {
        with(sharedTransitionScope) {
            Modifier.sharedElement(
                sharedContentState = rememberSharedContentState(key = "mussy_player_cover"),
                animatedVisibilityScope = animatedVisibilityScope,
                boundsTransform = { _, _ -> spring(dampingRatio = 0.84f, stiffness = 400f) },
            )
        }
    } else {
        Modifier
    }

    val backFraction = predictiveBackProgress.coerceIn(0f, 1f)
    val dragProgress = (dismissDragY.value / dismissThresholdPx.coerceAtLeast(1f)).coerceIn(0f, 1f)
    val combinedCollapse = maxOf(backFraction, dragProgress * 0.65f).coerceIn(0f, 1f)
    val ambientColorFilter = remember {
        ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(1.65f) })
    }

    // Solid opaque base prevents any bleed-through from Home/Search underneath even when ambient backdrop is active
    Box(
        modifier = Modifier
            .fillMaxSize()
            .then(sheetSurfaceSharedModifier)
            .graphicsLayer {
                val scale = 1f - (backFraction * 0.11f) - (dragProgress * 0.045f)
                scaleX = scale.coerceAtLeast(0.86f)
                scaleY = scale.coerceAtLeast(0.86f)
                translationY = dismissDragY.value + (backFraction * 44.dp.toPx())
                val radiusPx = (combinedCollapse * 28.dp.toPx())
                if (radiusPx > 0.5f) {
                    clip = true
                    shape = RoundedCornerShape(radiusPx)
                }
            }
            .background(colors.bgCanvasSolid)
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
                onClick = {},
            ),
    ) {
        // Downsampled (128x128) blurred album-art ambient crossfade (120Hz zero-jank)
        Crossfade(
            targetState = track.coverUrl,
            animationSpec = tween(durationMillis = 920),
            label = "expandedAmbientCover",
            modifier = Modifier.fillMaxSize(),
        ) { activeCover ->
            if (!activeCover.isNullOrBlank()) {
                val ambientReq = remember(context, activeCover) {
                    ImageRequest.Builder(context)
                        .data(activeCover)
                        .size(128)
                        .precision(Precision.INEXACT)
                        .crossfade(false)
                        .build()
                }
                AsyncImage(
                    model = ambientReq,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    colorFilter = ambientColorFilter,
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            scaleX = 1.45f
                            scaleY = 1.45f
                        }
                        .alpha(if (colors.isDark) 0.34f else 0.22f)
                        .then(
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                Modifier.blur(40.dp)
                            } else {
                                Modifier
                            },
                        ),
                )
            }
        }

        // Subtle ambient coral/studio glow + readability veil layered cleanly OVER the opaque base
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colorStops = arrayOf(
                            0.0f to colors.accent.copy(alpha = if (colors.isDark) 0.14f else 0.08f),
                            0.42f to colors.bgCanvasSolid.copy(alpha = if (colors.isDark) 0.56f else 0.66f),
                            1.0f to colors.bgCanvasSolid.copy(alpha = 0.94f),
                        ),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Top Chrome (always draggable downward with live sheet translation)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp)
                    .pointerInput(Unit) {
                        detectVerticalDragGestures(
                            onDragStart = { scope.launch { dismissDragY.stop() } },
                            onVerticalDrag = { _, dragAmount ->
                                val next = (dismissDragY.value + dragAmount).coerceIn(0f, maxDismissDragPx)
                                scope.launch { dismissDragY.snapTo(next) }
                            },
                            onDragCancel = {
                                scope.launch { dismissDragY.animateTo(0f, spring(dampingRatio = 0.82f, stiffness = 460f)) }
                            },
                            onDragEnd = {
                                if (dismissDragY.value > dismissThresholdPx * 0.85f) {
                                    scope.launch { dismissDragY.snapTo(0f) }
                                    onDismiss()
                                } else {
                                    scope.launch { dismissDragY.animateTo(0f, spring(dampingRatio = 0.82f, stiffness = 460f)) }
                                }
                            },
                        )
                    },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(
                    modifier = Modifier
                        .width(36.dp)
                        .height(4.dp)
                        .clip(CircleShape)
                        .background(colors.textMuted.copy(alpha = 0.35f)),
                )

                Spacer(Modifier.height(6.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(
                            imageVector = Icons.Rounded.KeyboardArrowDown,
                            contentDescription = "Thu gọn",
                            tint = colors.textPrimary,
                            modifier = Modifier.size(30.dp),
                        )
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        // Borderless orange-text mode toggle synced with VerticalPager
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Text(
                                text = strings.nowPlaying,
                                style = MussyBadgeStyle.copy(
                                    fontSize = 12.sp,
                                    fontWeight = if (!onLyricsPage) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (!onLyricsPage) colors.accent else colors.textMuted,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { scope.launch { pagerState.animateScrollToPage(0) } }
                                    .padding(horizontal = 4.dp, vertical = 2.dp),
                            )
                            Text(
                                text = strings.lyrics,
                                style = MussyBadgeStyle.copy(
                                    fontSize = 12.sp,
                                    fontWeight = if (onLyricsPage) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (onLyricsPage) colors.accent else colors.textMuted,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { scope.launch { pagerState.animateScrollToPage(1) } }
                                    .padding(horizontal = 4.dp, vertical = 2.dp),
                            )
                        }
                        state.activeCodecLabel?.let { codec ->
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = codec,
                                style = MussyBadgeStyle.copy(letterSpacing = 0.3.sp),
                                color = if (isDownloaded) colors.statusPositive else colors.accent,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }

                    IconButton(onClick = { showQueue = true }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.QueueMusic,
                            contentDescription = strings.queue,
                            tint = colors.textPrimary,
                        )
                    }
                }
            }

            // VerticalPager: Page 0 = Now Playing + Live Lyrics Peek Card; Page 1 (below) = Full Auto-Scrolling Lyrics
            VerticalPager(
                state = pagerState,
                beyondViewportPageCount = 1,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .nestedScroll(page0DismissConnection),
            ) { page ->
                if (page == 0) {
                    // ==================== PAGE 0: NOW PLAYING ====================
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        // Full 1:1 Artwork Deck with Live Next/Prev Peek, Breathing Cover, and seamless handoff
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f)
                                .padding(vertical = 8.dp)
                                .pointerInput(track.id) {
                                    detectHorizontalDragGestures(
                                        onDragStart = {
                                            dragThresholdTicked = false
                                            scope.launch { artworkDragX.stop() }
                                        },
                                        onHorizontalDrag = { _, dragAmount ->
                                            val nextVal = (artworkDragX.value + dragAmount).coerceIn(-360f, 360f)
                                            val crossed = abs(nextVal) >= 95f
                                            if (crossed && !dragThresholdTicked) {
                                                dragThresholdTicked = true
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                            } else if (!crossed && dragThresholdTicked) {
                                                dragThresholdTicked = false
                                            }
                                            scope.launch { artworkDragX.snapTo(nextVal) }
                                        },
                                        onDragCancel = {
                                            dragThresholdTicked = false
                                            scope.launch { artworkDragX.animateTo(0f, spring(dampingRatio = 0.68f, stiffness = 420f)) }
                                        },
                                        onDragEnd = {
                                            val delta = artworkDragX.value
                                            dragThresholdTicked = false
                                            when {
                                                delta <= -95f -> {
                                                    pendingDirHint = TrackTransitionDirection.NEXT
                                                    scope.launch { artworkDragX.snapTo(0f) }
                                                    viewModel.skipNext()
                                                }
                                                delta >= 95f -> {
                                                    pendingDirHint = TrackTransitionDirection.PREV
                                                    scope.launch { artworkDragX.snapTo(0f) }
                                                    viewModel.skipPrevious()
                                                }
                                                else -> {
                                                    scope.launch { artworkDragX.animateTo(0f, spring(dampingRatio = 0.68f, stiffness = 420f)) }
                                                }
                                            }
                                        },
                                    )
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            MussyPosterDeckCrossfade(
                                track = track,
                                direction = transitionDirection,
                                handoff = handoffPreview,
                                nextTrack = nextTrack,
                                prevTrack = prevTrack,
                                cornerRadius = 20.dp,
                                spreadFraction = 0.14f,
                                interactiveDragOffsetPx = artworkDragX.value,
                                dragPeekRangePx = 240f,
                                breathingScale = coverBreathScale,
                                baseShadowElevation = coverBreathShadow,
                                modifier = Modifier
                                    .fillMaxWidth(0.80f)
                                    .aspectRatio(1f)
                                    .then(heroCoverSharedModifier),
                            )
                        }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                        MussyTrackHandoffBridge(
                            handoff = handoffPreview,
                            onJumpNext = {
                                pendingDirHint = TrackTransitionDirection.NEXT
                                viewModel.skipNext()
                            },
                            modifier = Modifier.padding(bottom = 4.dp),
                        )

                        // Title & Artist (Choreographed Stagger: Cover 0ms -> Title +45ms -> Artist +85ms) + Offline Download + 2-Way Like Heart
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                MussyTrackSlotReveal(
                                    targetKey = track.id to track.title,
                                    direction = transitionDirection,
                                    staggerDelayMs = 45,
                                    modifier = Modifier.fillMaxWidth(),
                                ) { (_, titleText) ->
                                    ClickableTrackTitleText(
                                        title = titleText,
                                        style = MaterialTheme.typography.headlineMedium,
                                        color = colors.textPrimary,
                                        onOpenArtist = onOpenArtist?.let { cb ->
                                            { target ->
                                                onDismiss()
                                                cb(target)
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                Spacer(Modifier.height(3.dp))
                                MussyTrackSlotReveal(
                                    targetKey = track.id to track.artistName,
                                    direction = transitionDirection,
                                    staggerDelayMs = 85,
                                    modifier = Modifier.fillMaxWidth(),
                                ) { (_, artistText) ->
                                    ClickableArtistCreditsText(
                                        artistName = artistText,
                                        albumTitle = track.albumTitle,
                                        trackTitle = track.title,
                                        primaryArtistId = track.artistId,
                                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal),
                                        color = colors.textSecondary,
                                        onOpenArtist = onOpenArtist?.let { cb ->
                                            { target ->
                                                onDismiss()
                                                cb(target)
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                if (hasError) {
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "Không thể tải nguồn phát — bấm thử lại hoặc chuyển bài",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.statusNegative,
                                        maxLines = 2,
                                    )
                                }
                            }

                            if (!track.videoId.isNullOrBlank()) {
                                if (activeDownload != null && activeDownload.status == DownloadStatus.DOWNLOADING) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable(onClick = viewModel::toggleDownloadCurrentTrack)
                                            .padding(horizontal = 8.dp, vertical = 6.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            text = "${(activeDownload.progressFraction * 100).toInt()}%",
                                            style = MussyMonoStyle.copy(fontWeight = FontWeight.SemiBold),
                                            color = colors.accent,
                                        )
                                    }
                                } else {
                                    IconButton(onClick = viewModel::toggleDownloadCurrentTrack) {
                                        Icon(
                                            imageVector = if (isDownloaded) Icons.Rounded.CloudDone else Icons.Rounded.DownloadForOffline,
                                            contentDescription = if (isDownloaded) strings.downloadedOffline else strings.downloadOffline,
                                            tint = if (isDownloaded) colors.statusPositive else colors.textSecondary,
                                            modifier = Modifier.size(24.dp),
                                        )
                                    }
                                }
                            }

                            AnimatedHeartButton(
                                isLiked = isLiked,
                                onToggle = viewModel::toggleLikeCurrent,
                                activeColor = colors.accent,
                                inactiveColor = colors.textSecondary,
                                buttonSize = 44.dp,
                                iconSize = 26.dp,
                            )
                        }

                        Spacer(Modifier.height(12.dp))

                        // Custom Mussy Studio Hairline Scrubber
                        MussyHairlineScrubber(
                            fraction = sliderFraction,
                            isDragging = isScrubbing,
                            activeColor = colors.accent,
                            trackColor = colors.textMuted.copy(alpha = 0.25f),
                            onScrubChange = { f ->
                                isScrubbing = true
                                scrubFraction = f
                            },
                            onScrubFinished = { f ->
                                if (effectiveDurationMs > 0L) {
                                    viewModel.seekTo((f * effectiveDurationMs).toLong())
                                }
                                isScrubbing = false
                            },
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = formatDurationMs(displayPosMs),
                                style = MussyMonoStyle.copy(
                                    fontWeight = if (isScrubbing) FontWeight.SemiBold else FontWeight.Normal,
                                ),
                                color = if (isScrubbing) colors.accent else colors.textSecondary,
                                modifier = Modifier.graphicsLayer {
                                    scaleX = scrubTimeScale
                                    scaleY = scrubTimeScale
                                },
                            )
                            Text(
                                text = formatDurationMs(effectiveDurationMs),
                                style = MussyMonoStyle,
                                color = colors.textMuted,
                            )
                        }

                        Spacer(Modifier.height(10.dp))

                        // Transport Controls
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            IconButton(onClick = viewModel::toggleShuffle) {
                                Icon(
                                    imageVector = Icons.Rounded.Shuffle,
                                    contentDescription = "Trộn bài",
                                    tint = if (state.shuffleEnabled) colors.accent else colors.textMuted,
                                )
                            }

                            IconButton(
                                onClick = {
                                    pendingDirHint = TrackTransitionDirection.PREV
                                    scope.launch {
                                        prevKickX.snapTo(0f)
                                        prevKickX.animateTo(-6f, tween(80))
                                        prevKickX.animateTo(0f, spring(dampingRatio = 0.52f, stiffness = 500f))
                                    }
                                    viewModel.skipPrevious()
                                },
                                modifier = Modifier.size(50.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.SkipPrevious,
                                    contentDescription = "Bài trước",
                                    tint = colors.textPrimary,
                                    modifier = Modifier
                                        .size(34.dp)
                                        .graphicsLayer { translationX = prevKickX.value.dp.toPx() },
                                )
                            }

                            val bigPlayShape = RoundedCornerShape(playBtnCorner)
                            Box(
                                modifier = Modifier
                                    .size(64.dp)
                                    .clip(bigPlayShape)
                                    .background(colors.ctaPrimaryBg),
                                contentAlignment = Alignment.Center,
                            ) {
                                when {
                                    hasError -> {
                                        IconButton(
                                            onClick = viewModel::retryCurrentTrack,
                                            modifier = Modifier.fillMaxSize(),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Refresh,
                                                contentDescription = "Thử lại",
                                                tint = colors.ctaPrimaryInk,
                                                modifier = Modifier.size(30.dp),
                                            )
                                        }
                                    }
                                    state.isBuffering -> {
                                        MussyPulseLoader(
                                            color = colors.ctaPrimaryInk,
                                            barWidth = 3.5.dp,
                                            maxHeight = 20.dp,
                                        )
                                    }
                                    else -> {
                                        IconButton(
                                            onClick = viewModel::togglePlayPause,
                                            modifier = Modifier.fillMaxSize(),
                                        ) {
                                            AnimatedContent(
                                                targetState = state.isPlaying,
                                                transitionSpec = {
                                                    (fadeIn(tween(150)) + scaleIn(tween(180), initialScale = 0.72f))
                                                        .togetherWith(fadeOut(tween(110)) + scaleOut(tween(120), targetScale = 0.72f))
                                                },
                                                label = "bigPlayIconSwap",
                                            ) { playing ->
                                                Icon(
                                                    imageVector = if (playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                                    contentDescription = if (playing) "Tạm dừng" else "Phát",
                                                    tint = colors.ctaPrimaryInk,
                                                    modifier = Modifier.size(32.dp),
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            IconButton(
                                onClick = {
                                    pendingDirHint = TrackTransitionDirection.NEXT
                                    scope.launch {
                                        nextKickX.snapTo(0f)
                                        nextKickX.animateTo(6f, tween(80))
                                        nextKickX.animateTo(0f, spring(dampingRatio = 0.52f, stiffness = 500f))
                                    }
                                    viewModel.skipNext()
                                },
                                modifier = Modifier.size(50.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.SkipNext,
                                    contentDescription = "Bài tiếp theo",
                                    tint = colors.textPrimary,
                                    modifier = Modifier
                                        .size(34.dp)
                                        .graphicsLayer { translationX = nextKickX.value.dp.toPx() },
                                )
                            }

                            IconButton(onClick = viewModel::cycleRepeatMode) {
                                val icon = if (state.repeatMode == RepeatMode.ONE) {
                                    Icons.Rounded.RepeatOne
                                } else {
                                    Icons.Rounded.Repeat
                                }
                                Icon(
                                    imageVector = icon,
                                    contentDescription = "Lặp lại",
                                    tint = if (state.repeatMode != RepeatMode.OFF) colors.accent else colors.textMuted,
                                )
                            }
                        }

                        Spacer(Modifier.height(8.dp))

                        // Footer Actions: Smart Radio · Sound Studio · Sleep Timer · Car Mode · More
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            IconButton(
                                onClick = viewModel::startRadioForCurrent,
                                enabled = !track.videoId.isNullOrBlank(),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Radio,
                                    contentDescription = "Smart Radio",
                                    tint = if (!track.videoId.isNullOrBlank()) colors.textSecondary else colors.textMuted.copy(alpha = 0.35f),
                                    modifier = Modifier.size(21.dp),
                                )
                            }

                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable(enabled = onOpenSoundStudio != null) {
                                        onOpenSoundStudio?.invoke("fx")
                                    }
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.GraphicEq,
                                    contentDescription = "Sound Studio",
                                    tint = if (dspActive) colors.accent else colors.textSecondary,
                                    modifier = Modifier.size(19.dp),
                                )
                                Text(
                                    text = if (dspActive) "DSP" else "Studio",
                                    style = MussyBadgeStyle.copy(letterSpacing = 0.3.sp),
                                    color = if (dspActive) colors.accent else colors.textSecondary,
                                    maxLines = 1,
                                    softWrap = false,
                                )
                            }

                            val sleepActive = sleepTimer.mode != SleepTimerMode.OFF
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable(enabled = onOpenSoundStudio != null) {
                                        onOpenSoundStudio?.invoke("smart")
                                    }
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Bedtime,
                                    contentDescription = "Hẹn giờ tắt",
                                    tint = if (sleepActive) colors.accent else colors.textSecondary,
                                    modifier = Modifier.size(19.dp),
                                )
                                if (sleepActive) {
                                    val timerLabel = if (sleepTimer.mode == SleepTimerMode.END_OF_TRACK) {
                                        "Hết bài"
                                    } else {
                                        val totalSec = sleepTimer.remainingSec.coerceAtLeast(0)
                                        "%d:%02d".format(totalSec / 60, totalSec % 60)
                                    }
                                    Text(
                                        text = timerLabel,
                                        style = MussyMonoStyle.copy(fontSize = 11.sp, fontWeight = FontWeight.SemiBold),
                                        color = colors.accent,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }

                            if (onOpenCarMode != null) {
                                IconButton(onClick = onOpenCarMode) {
                                    Icon(
                                        imageVector = Icons.Rounded.DirectionsCar,
                                        contentDescription = "Chế độ Lái xe",
                                        tint = colors.textSecondary,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            }

                            IconButton(onClick = { showMoreSheet = true }) {
                                Icon(
                                    imageVector = Icons.Rounded.MoreHoriz,
                                    contentDescription = "Tùy chọn khác",
                                    tint = colors.textSecondary,
                                    modifier = Modifier.size(21.dp),
                                )
                            }
                        }

                        Spacer(Modifier.height(6.dp))

                        // Minimal frameless editorial Lyrics cue — zero box, zero border, zero gradient clutter
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) { scope.launch { pagerState.animateScrollToPage(1) } }
                                .padding(top = 6.dp, bottom = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .width(28.dp)
                                    .height(3.dp)
                                    .clip(CircleShape)
                                    .background(colors.textMuted.copy(alpha = 0.32f)),
                            )
                            val previewText = when {
                                livePreviewLine != null -> livePreviewLine
                                lyricsLoading -> strings.loadingLyrics
                                else -> strings.lyrics
                            }
                            AnimatedContent(
                                targetState = previewText,
                                transitionSpec = {
                                    (fadeIn(tween(260)) + slideInVertically(tween(260)) { it / 3 })
                                        .togetherWith(fadeOut(tween(200)) + slideOutVertically(tween(200)) { -it / 3 })
                                },
                                label = "liveLyricPreview",
                            ) { lineText ->
                                Text(
                                    text = lineText,
                                    style = if (livePreviewLine != null) {
                                        MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
                                    } else {
                                        MaterialTheme.typography.labelMedium
                                    },
                                    color = if (livePreviewLine != null) {
                                        colors.textPrimary.copy(alpha = 0.80f)
                                    } else {
                                        colors.textMuted
                                    },
                                    textAlign = TextAlign.Center,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                                )
                            }
                        }
                        }
                    }
                } else {
                    // ==================== PAGE 1: FULL AUTO-SCROLLING LYRICS (BELOW NOW PLAYING) ====================
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 24.dp),
                    ) {
                        Spacer(Modifier.height(4.dp))

                        // Compact live track header + Play/Pause + quick return to Now Playing
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(colors.bgCard)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .clickable { scope.launch { pagerState.animateScrollToPage(0) } },
                                contentAlignment = Alignment.Center,
                            ) {
                                MussyPosterDeckCrossfade(
                                    track = track,
                                    direction = transitionDirection,
                                    handoff = handoffPreview,
                                    cornerRadius = 8.dp,
                                    spreadFraction = 0.24f,
                                    fallbackIconSize = 18.dp,
                                    modifier = Modifier.fillMaxSize(),
                                )
                            }
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { scope.launch { pagerState.animateScrollToPage(0) } },
                            ) {
                                MussyTrackSlotReveal(
                                    targetKey = track.id to track.title,
                                    direction = transitionDirection,
                                    staggerDelayMs = 45,
                                    modifier = Modifier.fillMaxWidth(),
                                ) { (_, titleText) ->
                                    Text(
                                        text = titleText,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                MussyTrackSlotReveal(
                                    targetKey = track.id to track.artistName,
                                    direction = transitionDirection,
                                    staggerDelayMs = 85,
                                    modifier = Modifier.fillMaxWidth(),
                                ) { (_, artistText) ->
                                    Text(
                                        text = artistText,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(miniPlayCorner))
                                    .background(colors.ctaPrimaryBg)
                                    .clickable {
                                        if (!state.isBuffering) viewModel.togglePlayPause()
                                    },
                                contentAlignment = Alignment.Center,
                            ) {
                                if (state.isBuffering) {
                                    MussyPulseLoader(
                                        color = colors.ctaPrimaryInk,
                                        barWidth = 2.5.dp,
                                        maxHeight = 14.dp,
                                    )
                                } else {
                                    Icon(
                                        imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                        contentDescription = if (state.isPlaying) "Tạm dừng" else "Phát",
                                        tint = colors.ctaPrimaryInk,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            }
                        }

                        MussyTrackHandoffBridge(
                            handoff = handoffPreview,
                            onJumpNext = {
                                pendingDirHint = TrackTransitionDirection.NEXT
                                viewModel.skipNext()
                            },
                            modifier = Modifier.padding(top = 4.dp),
                        )

                        Spacer(Modifier.height(6.dp))

                        AnimatedContent(
                            targetState = track,
                            contentKey = { it.id },
                            transitionSpec = {
                                val goingUp = transitionDirection != TrackTransitionDirection.PREV
                                val lyricsEnterEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
                                val lyricsExitEasing = CubicBezierEasing(0.4f, 0f, 1f, 1f)
                                val enter = fadeIn(tween(340, delayMillis = 65, easing = FastOutSlowInEasing)) +
                                    slideInVertically(tween(380, delayMillis = 45, easing = lyricsEnterEasing)) { h ->
                                        if (goingUp) (h * 0.08f).toInt() else -(h * 0.08f).toInt()
                                    }
                                val exit = fadeOut(tween(210, easing = FastOutSlowInEasing)) +
                                    slideOutVertically(tween(240, easing = lyricsExitEasing)) { h ->
                                        if (goingUp) -(h * 0.07f).toInt() else (h * 0.07f).toInt()
                                    }
                                enter.togetherWith(exit)
                            },
                            label = "lyricsTrackSwap",
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f),
                        ) { animatedTrack ->
                            val matchesCurrent = animatedTrack.id == track.id
                            val resolvedPayload = if (matchesCurrent) {
                                lyricsPayload?.takeIf { it.trackId == animatedTrack.id }
                                    ?: recentLyricsByTrackId[animatedTrack.id]
                            } else {
                                recentLyricsByTrackId[animatedTrack.id]
                            }
                            LyricsPanelView(
                                track = animatedTrack,
                                payload = resolvedPayload,
                                isLoading = lyricsLoading && matchesCurrent && resolvedPayload == null,
                                isPlaying = state.isPlaying && matchesCurrent,
                                positionMs = if (matchesCurrent) progress.positionMs else 0L,
                                durationMs = if (matchesCurrent) effectiveDurationMs else 0L,
                                btLatencyMs = btLatencyMs,
                                candidates = lyricsCandidates,
                                isSearchingCandidates = lyricsSearching,
                                onSeekTo = viewModel::seekTo,
                                onAdjustOffset = viewModel::adjustLyricsOffset,
                                onResetOffset = viewModel::resetLyricsOffset,
                                onAnchorLine = viewModel::anchorLyricLineToPosition,
                                onRefreshLyrics = viewModel::refreshLyrics,
                                onSearchCandidates = viewModel::searchLyricsCandidates,
                                onApplyCandidate = viewModel::applyLyricsCandidate,
                                onSaveCustomLyrics = viewModel::saveCustomLyrics,
                                onClearCustomLyrics = viewModel::clearCustomLyrics,
                                playbackSpeed = dsp.playbackSpeed,
                                isPageVisible = onLyricsPage && matchesCurrent,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }

                        Spacer(Modifier.height(4.dp))

                        // Compact bottom hairline scrubber inside Lyrics page for live seeking while singing
                        MussyHairlineScrubber(
                            fraction = sliderFraction,
                            isDragging = isScrubbing,
                            activeColor = colors.accent,
                            trackColor = colors.textMuted.copy(alpha = 0.25f),
                            onScrubChange = { f ->
                                isScrubbing = true
                                scrubFraction = f
                            },
                            onScrubFinished = { f ->
                                if (effectiveDurationMs > 0L) {
                                    viewModel.seekTo((f * effectiveDurationMs).toLong())
                                }
                                isScrubbing = false
                            },
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = formatDurationMs(displayPosMs),
                                style = MussyMonoStyle.copy(fontSize = 11.sp),
                                color = colors.textSecondary,
                            )
                            Text(
                                text = formatDurationMs(effectiveDurationMs),
                                style = MussyMonoStyle.copy(fontSize = 11.sp),
                                color = colors.textMuted,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MussyHairlineScrubber(
    fraction: Float,
    isDragging: Boolean,
    activeColor: Color,
    trackColor: Color,
    onScrubChange: (Float) -> Unit,
    onScrubFinished: (Float) -> Unit,
) {
    val haptics = LocalHapticFeedback.current
    var latestFraction by remember { mutableFloatStateOf(fraction) }
    if (!isDragging) {
        latestFraction = fraction
    }
    val animatedTrackH by animateDpAsState(
        targetValue = if (isDragging) 7.dp else 3.5.dp,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 460f),
        label = "scrubberHeight",
    )
    val animatedThumbR by animateDpAsState(
        targetValue = if (isDragging) 8.5.dp else 5.5.dp,
        animationSpec = spring(dampingRatio = 0.64f, stiffness = 460f),
        label = "scrubberThumb",
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(28.dp)
            .pointerInput(Unit) {
                detectTapGestures { offset ->
                    val f = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                    latestFraction = f
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onScrubFinished(f)
                }
            }
            .pointerInput(Unit) {
                detectHorizontalDragGestures(
                    onDragStart = { offset ->
                        val f = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestFraction = f
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onScrubChange(f)
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val f = (change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestFraction = f
                        onScrubChange(f)
                    },
                    onDragEnd = { onScrubFinished(latestFraction) },
                    onDragCancel = { onScrubFinished(latestFraction) },
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxWidth().height(20.dp)) {
            val trackH = animatedTrackH.toPx()
            val y = (size.height - trackH) / 2f
            val corner = CornerRadius(trackH / 2f, trackH / 2f)

            drawRoundRect(
                color = trackColor,
                topLeft = Offset(0f, y),
                size = Size(size.width, trackH),
                cornerRadius = corner,
            )

            val clamped = fraction.coerceIn(0f, 1f)
            val fillW = size.width * clamped
            if (fillW > 0f) {
                drawRoundRect(
                    color = activeColor,
                    topLeft = Offset(0f, y),
                    size = Size(fillW, trackH),
                    cornerRadius = corner,
                )
            }

            val thumbRadius = animatedThumbR.toPx()
            val cx = fillW.coerceIn(thumbRadius, (size.width - thumbRadius).coerceAtLeast(thumbRadius))
            if (isDragging) {
                drawCircle(
                    color = activeColor.copy(alpha = 0.26f),
                    radius = thumbRadius * 1.65f,
                    center = Offset(cx, size.height / 2f),
                )
            }
            drawCircle(
                color = activeColor,
                radius = thumbRadius,
                center = Offset(cx, size.height / 2f),
            )
        }
    }
}
