package com.nguyentaiphat.mussy.feature.player

import android.os.Build
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.Crossfade
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import coil3.size.Precision
import com.nguyentaiphat.mussy.core.designsystem.component.AnimatedHeartButton
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyAppearance
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.PlaybackProgress
import com.nguyentaiphat.mussy.core.model.PlaybackUiState
import com.nguyentaiphat.mussy.core.model.SleepTimerMode
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.TrackHandoffCalculator
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlin.math.abs

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun MiniPlayerDock(
    onExpand: () -> Unit,
    modifier: Modifier = Modifier,
    sharedTransitionScope: SharedTransitionScope? = null,
    animatedVisibilityScope: AnimatedVisibilityScope? = null,
    viewModel: PlayerViewModel = hiltViewModel(),
) {
    val state by viewModel.playbackState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val smartAudio by viewModel.smartAudioSettings.collectAsStateWithLifecycle()
    val sleepTimer by viewModel.sleepTimer.collectAsStateWithLifecycle()
    val track = state.currentTrack ?: return
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val appearance = LocalMussyAppearance.current
    val haptics = LocalHapticFeedback.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val dockDragX = remember { Animatable(0f) }
    val nextKickX = remember { Animatable(0f) }
    var dragThresholdTicked by remember { mutableStateOf(false) }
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

    val hasError = state.errorMessage != null && !state.isBuffering
    val isLiked = track.id in likedIds
    val dockShape = RoundedCornerShape(18.dp)
    val playBtnCorner by animateDpAsState(
        targetValue = if (state.isPlaying && !state.isBuffering && !hasError) 12.dp else 19.dp,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 440f),
        label = "miniPlayMorph",
    )

    val glassOverlayAlpha = when {
        colors.isDark -> (appearance.surfaceOpacity / 100f * 0.72f + 0.18f).coerceIn(0.32f, 0.90f)
        else -> (appearance.surfaceOpacity / 100f * 0.72f + 0.22f).coerceIn(0.42f, 0.92f)
    }
    val rimColor = when {
        hasError -> colors.statusNegative.copy(alpha = 0.50f)
        colors.isDark -> Color.White.copy(alpha = 0.15f)
        else -> Color.White.copy(alpha = 0.75f)
    }

    val surfaceSharedModifier = if (sharedTransitionScope != null && animatedVisibilityScope != null) {
        with(sharedTransitionScope) {
            Modifier.sharedBounds(
                sharedContentState = rememberSharedContentState(key = "mussy_player_surface"),
                animatedVisibilityScope = animatedVisibilityScope,
                boundsTransform = { _, _ -> spring(dampingRatio = 0.88f, stiffness = 420f) },
                clipInOverlayDuringTransition = OverlayClip(dockShape),
            )
        }
    } else {
        Modifier
    }

    val coverSharedModifier = if (sharedTransitionScope != null && animatedVisibilityScope != null) {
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

    val backdropColorFilter = remember {
        ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(1.65f) })
    }
    val glassGradientBrush = remember(colors.isDark, colors.bgCardSolid, glassOverlayAlpha) {
        Brush.verticalGradient(
            colorStops = arrayOf(
                0.0f to (if (colors.isDark) Color.White.copy(alpha = 0.08f) else Color.White.copy(alpha = 0.35f)),
                0.28f to colors.bgCardSolid.copy(alpha = glassOverlayAlpha),
                1.0f to colors.bgCardSolid.copy(alpha = (glassOverlayAlpha + 0.12f).coerceAtMost(0.95f)),
            ),
        )
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 6.dp)
            .then(surfaceSharedModifier)
            .shadow(
                elevation = if (colors.isDark) 14.dp else 10.dp,
                shape = dockShape,
                ambientColor = Color.Black.copy(alpha = 0.35f),
                spotColor = Color.Black.copy(alpha = 0.40f),
            )
            .clip(dockShape)
            .background(colors.bgCardSolid.copy(alpha = 0.92f))
            .border(width = 1.dp, color = rimColor, shape = dockShape)
            .pointerInput(track.id) {
                detectHorizontalDragGestures(
                    onDragStart = {
                        dragThresholdTicked = false
                        scope.launch { dockDragX.stop() }
                    },
                    onHorizontalDrag = { _, dragAmount ->
                        val nextVal = (dockDragX.value + dragAmount).coerceIn(-160f, 160f)
                        val crossed = abs(nextVal) >= 84f
                        if (crossed && !dragThresholdTicked) {
                            dragThresholdTicked = true
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        } else if (!crossed && dragThresholdTicked) {
                            dragThresholdTicked = false
                        }
                        scope.launch { dockDragX.snapTo(nextVal) }
                    },
                    onDragCancel = {
                        dragThresholdTicked = false
                        scope.launch { dockDragX.animateTo(0f, spring(dampingRatio = 0.72f, stiffness = 440f)) }
                    },
                    onDragEnd = {
                        val delta = dockDragX.value
                        dragThresholdTicked = false
                        when {
                            delta <= -84f -> {
                                pendingDirHint = TrackTransitionDirection.NEXT
                                scope.launch { dockDragX.snapTo(0f) }
                                viewModel.skipNext()
                            }
                            delta >= 84f -> {
                                pendingDirHint = TrackTransitionDirection.PREV
                                scope.launch { dockDragX.snapTo(0f) }
                                viewModel.skipPrevious()
                            }
                            else -> {
                                scope.launch { dockDragX.animateTo(0f, spring(dampingRatio = 0.68f, stiffness = 440f)) }
                            }
                        }
                    },
                )
            }
            .clickable(onClick = onExpand),
    ) {
        // 1. Downsampled (96x96) blurred album artwork glass backdrop with smooth 720ms crossfade
        Crossfade(
            targetState = track.coverUrl,
            animationSpec = tween(durationMillis = 720),
            label = "miniDockCoverWash",
            modifier = Modifier.matchParentSize(),
        ) { activeCover ->
            if (!activeCover.isNullOrBlank()) {
                val request = remember(context, activeCover) {
                    ImageRequest.Builder(context)
                        .data(activeCover)
                        .size(96)
                        .precision(Precision.INEXACT)
                        .crossfade(false)
                        .build()
                }
                AsyncImage(
                    model = request,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    colorFilter = backdropColorFilter,
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            scaleX = 1.65f
                            scaleY = 1.65f
                        }
                        .alpha(if (colors.isDark) 0.42f else 0.30f)
                        .then(
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                Modifier.blur((appearance.surfaceBlur.coerceAtLeast(14) * 1.3f).dp)
                            } else {
                                Modifier
                            },
                        ),
                )
            }
        }

        // 2. Frosted translucent glass overlay + subtle top specular highlight
        Box(
            modifier = Modifier
                .matchParentSize()
                .background(glassGradientBrush),
        )

        // 2b. Specular light shutter sweep across dock on track change
        MussyDockShutterSweep(
            trackId = track.id,
            direction = transitionDirection,
            accent = colors.accent,
            modifier = Modifier.matchParentSize(),
        )

        // 2c. Isolated end-of-track handoff sweep (reads progress flow without recomposing outer dock)
        MiniDockHandoffBar(
            state = state,
            progressFlow = viewModel.playbackProgress,
            crossfadeDurationSec = smartAudio.crossfadeDurationSec,
            sleepEndOfTrack = sleepTimer.mode == SleepTimerMode.END_OF_TRACK,
            accent = colors.accent,
            modifier = Modifier.align(Alignment.TopCenter),
        )

        // 3. Content + Bottom Glowing Progress Hairline
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 10.dp, end = 8.dp, top = 8.dp, bottom = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Rounded-xl cover art with shared element morph + live finger-follow peek + end-of-track handoff
                MiniDockCoverSlot(
                    state = state,
                    progressFlow = viewModel.playbackProgress,
                    transitionDirection = transitionDirection,
                    nextTrack = nextTrack,
                    prevTrack = prevTrack,
                    interactiveDragOffsetPx = dockDragX.value * 0.55f,
                    crossfadeDurationSec = smartAudio.crossfadeDurationSec,
                    sleepEndOfTrack = sleepTimer.mode == SleepTimerMode.END_OF_TRACK,
                    modifier = Modifier
                        .size(44.dp)
                        .then(coverSharedModifier)
                        .shadow(4.dp, RoundedCornerShape(11.dp), clip = false),
                )

                Spacer(Modifier.width(10.dp))

                // Title (+45ms) + Zero-Recomposition Canvas Waveform + Artist (+85ms) & Isolated Live Playback Clock
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .graphicsLayer {
                            translationX = dockDragX.value * 0.18f
                            alpha = (1f - (abs(dockDragX.value) / 260f)).coerceIn(0.65f, 1f)
                        },
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        MussyTrackSlotReveal(
                            targetKey = track.id to track.title,
                            direction = transitionDirection,
                            staggerDelayMs = 45,
                            modifier = Modifier.weight(1f, fill = false),
                        ) { (_, titleText) ->
                            Text(
                                text = titleText,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                ),
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        if (state.isPlaying && !state.isBuffering && !hasError) {
                            MiniAudioWaveform(color = colors.accent)
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        val subtitle = when {
                            hasError -> if (isEn) "Stream error · Tap to retry" else "Lỗi nguồn phát · Chạm thử lại"
                            state.isBuffering -> if (isEn) "Loading stream…" else "Đang tải nguồn phát…"
                            else -> track.artistName
                        }
                        MussyTrackSlotReveal(
                            targetKey = track.id to subtitle,
                            direction = transitionDirection,
                            staggerDelayMs = 85,
                            modifier = Modifier.weight(1f, fill = false),
                        ) { (_, subText) ->
                            Text(
                                text = subText,
                                style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.5.sp),
                                color = if (hasError) colors.statusNegative else colors.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        if (!hasError) {
                            MiniDockClockText(
                                progressFlow = viewModel.playbackProgress,
                                fallbackDurationMs = state.durationMs,
                                textColor = colors.textMuted,
                            )
                        }
                    }
                }

                Spacer(Modifier.width(4.dp))

                // Spring-pop Like Heart Button directly on dock
                AnimatedHeartButton(
                    isLiked = isLiked,
                    onToggle = viewModel::toggleLikeCurrent,
                    activeColor = colors.accent,
                    inactiveColor = colors.textSecondary,
                    buttonSize = 34.dp,
                    iconSize = 18.dp,
                )

                Spacer(Modifier.width(2.dp))

                // Morphing Glass Play / Pause / Retry Pill Button (circle <-> soft squircle + wave loader)
                val playBtnShape = RoundedCornerShape(playBtnCorner)
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(playBtnShape)
                        .background(
                            if (hasError) colors.accent.copy(alpha = 0.16f)
                            else colors.textPrimary.copy(alpha = if (colors.isDark) 0.12f else 0.08f),
                        )
                        .clickable {
                            when {
                                hasError -> viewModel.retryCurrentTrack()
                                !state.isBuffering -> viewModel.togglePlayPause()
                            }
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    when {
                        hasError -> {
                            Icon(
                                imageVector = Icons.Rounded.Refresh,
                                contentDescription = "Thử lại",
                                tint = colors.accent,
                                modifier = Modifier.size(19.dp),
                            )
                        }
                        state.isBuffering -> {
                            MussyPulseLoader(
                                color = colors.accent,
                                barWidth = 2.5.dp,
                                maxHeight = 14.dp,
                            )
                        }
                        else -> {
                            AnimatedContent(
                                targetState = state.isPlaying,
                                transitionSpec = {
                                    (fadeIn(tween(150)) + scaleIn(tween(180), initialScale = 0.72f))
                                        .togetherWith(fadeOut(tween(110)) + scaleOut(tween(120), targetScale = 0.72f))
                                },
                                label = "miniPlayIconSwap",
                            ) { playing ->
                                Icon(
                                    imageVector = if (playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                    contentDescription = if (playing) "Tạm dừng" else "Phát",
                                    tint = colors.textPrimary,
                                    modifier = Modifier.size(21.dp),
                                )
                            }
                        }
                    }
                }

                // Skip Next Button with directional spring kick
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .clickable {
                            pendingDirHint = TrackTransitionDirection.NEXT
                            scope.launch {
                                nextKickX.snapTo(0f)
                                nextKickX.animateTo(5f, tween(80))
                                nextKickX.animateTo(0f, spring(dampingRatio = 0.55f, stiffness = 520f))
                            }
                            viewModel.skipNext()
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipNext,
                        contentDescription = "Bài tiếp theo",
                        tint = colors.textSecondary,
                        modifier = Modifier
                            .size(20.dp)
                            .graphicsLayer { translationX = nextKickX.value.dp.toPx() },
                    )
                }
            }

            // Isolated bottom glowing progress hairline (draw-only Canvas, zero relayout)
            MiniDockProgressHairline(
                progressFlow = viewModel.playbackProgress,
                fallbackDurationMs = state.durationMs,
                hasError = hasError,
                trackColor = colors.textPrimary.copy(alpha = if (colors.isDark) 0.10f else 0.08f),
                activeStartColor = if (hasError) colors.statusNegative else colors.accent.copy(alpha = 0.78f),
                activeEndColor = if (hasError) colors.statusNegative else colors.accent,
            )
        }
    }
}

@Composable
private fun MiniDockHandoffBar(
    state: PlaybackUiState,
    progressFlow: StateFlow<PlaybackProgress>,
    crossfadeDurationSec: Int,
    sleepEndOfTrack: Boolean,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    val progress by progressFlow.collectAsStateWithLifecycle()
    val handoff = remember(state, progress, crossfadeDurationSec, sleepEndOfTrack) {
        TrackHandoffCalculator.compute(
            state = state,
            progress = progress,
            crossfadeDurationSec = crossfadeDurationSec,
            sleepEndOfTrack = sleepEndOfTrack,
        )
    }
    MussyDockHandoffSweep(
        handoff = handoff,
        accent = accent,
        modifier = modifier,
    )
}

@Composable
private fun MiniDockCoverSlot(
    state: PlaybackUiState,
    progressFlow: StateFlow<PlaybackProgress>,
    transitionDirection: TrackTransitionDirection,
    nextTrack: Track?,
    prevTrack: Track?,
    interactiveDragOffsetPx: Float,
    crossfadeDurationSec: Int,
    sleepEndOfTrack: Boolean,
    modifier: Modifier = Modifier,
) {
    val track = state.currentTrack ?: return
    val progress by progressFlow.collectAsStateWithLifecycle()
    val handoff = remember(state, progress, crossfadeDurationSec, sleepEndOfTrack) {
        TrackHandoffCalculator.compute(
            state = state,
            progress = progress,
            crossfadeDurationSec = crossfadeDurationSec,
            sleepEndOfTrack = sleepEndOfTrack,
        )
    }
    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        MussyPosterDeckCrossfade(
            track = track,
            direction = transitionDirection,
            handoff = handoff,
            nextTrack = nextTrack,
            prevTrack = prevTrack,
            cornerRadius = 11.dp,
            spreadFraction = 0.24f,
            interactiveDragOffsetPx = interactiveDragOffsetPx,
            dragPeekRangePx = 110f,
            fallbackIconSize = 20.dp,
            modifier = Modifier.fillMaxSize(),
        )
    }
}

@Composable
private fun MiniDockClockText(
    progressFlow: StateFlow<PlaybackProgress>,
    fallbackDurationMs: Long,
    textColor: Color,
) {
    val progress by progressFlow.collectAsStateWithLifecycle()
    val durMs = progress.durationMs.takeIf { it > 0L } ?: fallbackDurationMs
    if (durMs <= 0L) return
    Text(
        text = "·",
        style = MaterialTheme.typography.labelSmall,
        color = textColor,
    )
    Text(
        text = "${formatDurationMs(progress.positionMs)} / ${formatDurationMs(durMs)}",
        style = MussyMonoStyle.copy(fontSize = 10.5.sp),
        color = textColor,
        maxLines = 1,
        softWrap = false,
    )
}

@Composable
private fun MiniDockProgressHairline(
    progressFlow: StateFlow<PlaybackProgress>,
    fallbackDurationMs: Long,
    hasError: Boolean,
    trackColor: Color,
    activeStartColor: Color,
    activeEndColor: Color,
) {
    val progressState = progressFlow.collectAsStateWithLifecycle()
    val brush = remember(activeStartColor, activeEndColor, hasError) {
        Brush.horizontalGradient(listOf(activeStartColor, activeEndColor))
    }

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp)
            .padding(bottom = 3.dp)
            .height(2.5.dp),
    ) {
        val p = progressState.value
        val dur = p.durationMs.takeIf { it > 0L } ?: fallbackDurationMs
        val fraction = if (dur > 0L) (p.positionMs.toFloat() / dur.toFloat()).coerceIn(0f, 1f) else 0f
        val corner = CornerRadius(size.height / 2f, size.height / 2f)

        drawRoundRect(
            color = trackColor,
            size = size,
            cornerRadius = corner,
        )
        val fillW = size.width * fraction
        if (fillW > 0.5f) {
            drawRoundRect(
                brush = brush,
                size = Size(fillW, size.height),
                cornerRadius = corner,
            )
        }
    }
}

/**
 * Draw-phase only 4-bar equalizer waveform: reads animation states strictly inside Canvas draw scope
 * so animating at 120Hz triggers ZERO recompositions.
 */
@Composable
private fun MiniAudioWaveform(color: Color) {
    val transition = rememberInfiniteTransition(label = "mini_waveform")
    val bar1 = transition.animateFloat(
        initialValue = 0.25f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(420, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "b1",
    )
    val bar2 = transition.animateFloat(
        initialValue = 0.95f,
        targetValue = 0.30f,
        animationSpec = infiniteRepeatable(
            animation = tween(520, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "b2",
    )
    val bar3 = transition.animateFloat(
        initialValue = 0.40f,
        targetValue = 0.90f,
        animationSpec = infiniteRepeatable(
            animation = tween(360, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "b3",
    )
    val bar4 = transition.animateFloat(
        initialValue = 0.80f,
        targetValue = 0.25f,
        animationSpec = infiniteRepeatable(
            animation = tween(480, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "b4",
    )

    Canvas(
        modifier = Modifier
            .width(12.5.dp)
            .height(11.dp),
    ) {
        val barW = 2.dp.toPx()
        val gap = 1.5.dp.toPx()
        val corner = CornerRadius(barW / 2f, barW / 2f)
        val levels = floatArrayOf(bar1.value, bar2.value, bar3.value, bar4.value)
        for (i in 0 until 4) {
            val h = (size.height * levels[i]).coerceAtLeast(barW)
            val x = i * (barW + gap)
            drawRoundRect(
                color = color,
                topLeft = Offset(x, size.height - h),
                size = Size(barW, h),
                cornerRadius = corner,
            )
        }
    }
}
