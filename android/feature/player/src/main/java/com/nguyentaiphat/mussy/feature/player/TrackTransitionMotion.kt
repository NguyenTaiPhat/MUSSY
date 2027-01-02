package com.nguyentaiphat.mussy.feature.player

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.TrackHandoffPreview
import com.nguyentaiphat.mussy.core.model.TrackTransitionHint
import kotlin.math.abs

enum class TrackTransitionDirection {
    NEXT,
    PREV,
    CHANGE,
}

private val DeckSmoothEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
private val SlotOvershootEasing = CubicBezierEasing(0.22f, 1.12f, 0.36f, 1f)
private const val HANDOFF_PRE_SPREAD_MAX_T = 0.38f

/**
 * Tracks directional transitions (`NEXT` / `PREV` / `CHANGE`) automatically from service/controller hints
 * (including end-of-track auto-advance & dual-deck crossfade even when Shuffle is ON), queue index deltas,
 * and explicit user swipe/tap hints.
 */
@Composable
fun rememberTrackTransitionDirection(
    trackId: String,
    queueIndex: Int,
    queueSize: Int,
    pendingHint: TrackTransitionDirection?,
    onHintConsumed: () -> Unit,
    serviceHint: TrackTransitionHint = TrackTransitionHint.NONE,
    transitionSeq: Long = 0L,
): TrackTransitionDirection {
    var lastTrackId by remember { mutableStateOf(trackId) }
    var lastIndex by remember { mutableIntStateOf(queueIndex) }
    var lastSeq by remember { mutableStateOf(transitionSeq) }
    var activeDirection by remember { mutableStateOf(TrackTransitionDirection.CHANGE) }

    if (trackId != lastTrackId) {
        val hintFromService = if (transitionSeq != lastSeq && serviceHint != TrackTransitionHint.NONE) {
            when (serviceHint) {
                TrackTransitionHint.NEXT -> TrackTransitionDirection.NEXT
                TrackTransitionHint.PREV -> TrackTransitionDirection.PREV
                TrackTransitionHint.CHANGE -> TrackTransitionDirection.CHANGE
                TrackTransitionHint.NONE -> null
            }
        } else {
            null
        }

        activeDirection = when {
            pendingHint != null -> pendingHint
            hintFromService != null -> hintFromService
            lastIndex >= 0 && queueIndex >= 0 && queueSize > 1 -> when {
                queueIndex == lastIndex + 1 -> TrackTransitionDirection.NEXT
                queueIndex == lastIndex - 1 -> TrackTransitionDirection.PREV
                lastIndex == queueSize - 1 && queueIndex == 0 -> TrackTransitionDirection.NEXT
                lastIndex == 0 && queueIndex == queueSize - 1 -> TrackTransitionDirection.PREV
                else -> TrackTransitionDirection.CHANGE
            }
            else -> TrackTransitionDirection.CHANGE
        }
        lastTrackId = trackId
        lastIndex = queueIndex
        lastSeq = transitionSeq
        if (pendingHint != null) {
            onHintConsumed()
        }
    }
    return activeDirection
}

/**
 * 2-Card Deck Swap + Continuous End-of-Track Handoff Exchange:
 * - During the final seconds of a song (`handoff != null`), the upcoming track's artwork card fans out
 *   from behind the right edge along the exact deck curve (`t = 0 .. 0.38`) while the outgoing card yields left.
 * - The instant the track auto-advances (or crossfade completes), the swap seamlessly continues from that
 *   exact pre-spread pose (`t -> 1.0`), crossing Z-order at `t = 0.46` so both cards physically exchange places
 *   with zero teleport or visual reset.
 * - On manual skip/swipe mid-song, runs the full 640ms 2-card deck swap (`0 -> 1`).
 */
@Composable
fun MussyPosterDeckCrossfade(
    track: Track,
    direction: TrackTransitionDirection,
    modifier: Modifier = Modifier,
    handoff: TrackHandoffPreview? = null,
    nextTrack: Track? = null,
    prevTrack: Track? = null,
    cornerRadius: Dp = 20.dp,
    spreadFraction: Float = 0.14f,
    interactiveDragOffsetPx: Float = 0f,
    dragPeekRangePx: Float = 260f,
    breathingScale: Float = 1f,
    baseShadowElevation: Dp? = null,
    fallbackIconSize: Dp = 64.dp,
) {
    val colors = LocalMussyColors.current
    val shape: Shape = RoundedCornerShape(cornerRadius)
    val frontShadow = baseShadowElevation ?: if (cornerRadius >= 16.dp) 14.dp else 3.dp
    val backShadow = if (cornerRadius >= 16.dp) 10.dp else 2.dp

    var currentEntry by remember { mutableStateOf(track) }
    var previousEntry by remember { mutableStateOf<Track?>(null) }
    var activeDir by remember { mutableStateOf(direction) }
    val progress = remember { Animatable(1f) }

    // Smoothly track end-of-track handoff anticipation so auto-switch continues without any jump
    val rawHandoffTarget = if (handoff != null && handoff.currentTrack.id == currentEntry.id) {
        handoff.progress.coerceIn(0f, 1f)
    } else {
        0f
    }
    val smoothHandoff by animateFloatAsState(
        targetValue = rawHandoffTarget,
        animationSpec = tween(durationMillis = 190, easing = LinearEasing),
        label = "handoffSmooth",
    )
    // Smoothstep S-curve for graceful anticipation
    val handoffEased = smoothHandoff * smoothHandoff * (3f - 2f * smoothHandoff)
    val previewDeckT = handoffEased * HANDOFF_PRE_SPREAD_MAX_T

    var lastPreviewT by remember { mutableFloatStateOf(0f) }
    var lastPreviewNextTrack by remember { mutableStateOf<Track?>(null) }

    // Track live interactive finger-drag peek progress so releasing past threshold continues seamlessly
    val safeDragRange = dragPeekRangePx.coerceAtLeast(80f)
    val dragNorm = (abs(interactiveDragOffsetPx) / safeDragRange).coerceIn(0f, 1f)
    val dragPeekDir = if (interactiveDragOffsetPx < 0f) {
        TrackTransitionDirection.NEXT
    } else {
        TrackTransitionDirection.PREV
    }
    val dragPeekTrack = when {
        interactiveDragOffsetPx < -2f -> nextTrack?.takeIf { it.id != currentEntry.id }
        interactiveDragOffsetPx > 2f -> prevTrack?.takeIf { it.id != currentEntry.id }
        else -> null
    }
    val dragDeckT = (dragNorm * 0.43f).coerceIn(0f, 0.43f)

    var lastDragPeekT by remember { mutableFloatStateOf(0f) }
    var lastDragPeekTrackId by remember { mutableStateOf<String?>(null) }
    var lastDragPeekDir by remember { mutableStateOf(TrackTransitionDirection.NEXT) }

    val isSwapping = previousEntry != null && progress.value < 0.999f
    if (!isSwapping) {
        if (dragPeekTrack != null && dragDeckT > 0.03f) {
            lastDragPeekT = dragDeckT
            lastDragPeekTrackId = dragPeekTrack.id
            lastDragPeekDir = dragPeekDir
        } else if (abs(interactiveDragOffsetPx) <= 0.5f && lastDragPeekT > 0f && track.id == currentEntry.id) {
            // Keep brief peek memory only until snap-back finishes if user didn't switch
            if (lastDragPeekT < 0.10f) {
                lastDragPeekT = 0f
                lastDragPeekTrackId = null
            }
        }

        if (handoff != null && handoff.currentTrack.id == currentEntry.id && previewDeckT > 0.005f) {
            lastPreviewT = previewDeckT
            lastPreviewNextTrack = handoff.nextTrack
        } else if (rawHandoffTarget <= 0.001f && smoothHandoff <= 0.005f) {
            lastPreviewT = 0f
            lastPreviewNextTrack = null
        }
    }

    LaunchedEffect(track.id) {
        if (track.id != currentEntry.id) {
            val wasRapidInterrupt = previousEntry != null && progress.value < 0.92f
            val continuingFromDrag = lastDragPeekTrackId == track.id &&
                lastDragPeekDir == direction &&
                lastDragPeekT > 0.05f
            val continuingFromHandoff = direction == TrackTransitionDirection.NEXT &&
                lastPreviewNextTrack?.id == track.id &&
                lastPreviewT > 0.03f
            val startT = when {
                continuingFromDrag -> lastDragPeekT.coerceIn(0.16f, 0.44f)
                continuingFromHandoff -> lastPreviewT.coerceIn(0f, HANDOFF_PRE_SPREAD_MAX_T)
                // Rapid consecutive skips: jump right to the Z-crossing so the newly chosen cover leads immediately
                wasRapidInterrupt -> 0.44f
                else -> 0f
            }

            previousEntry = currentEntry
            currentEntry = track
            activeDir = direction
            lastPreviewT = 0f
            lastPreviewNextTrack = null
            lastDragPeekT = 0f
            lastDragPeekTrackId = null

            progress.snapTo(startT)
            val durationMs = when {
                wasRapidInterrupt -> 290
                continuingFromDrag -> ((1f - startT) * 560f).toInt().coerceIn(280, 460)
                continuingFromHandoff -> ((1f - startT) * 760f).toInt().coerceIn(440, 660)
                direction == TrackTransitionDirection.CHANGE -> 580
                else -> 620
            }
            progress.animateTo(
                targetValue = 1f,
                animationSpec = tween(
                    durationMillis = durationMs,
                    easing = DeckSmoothEasing,
                ),
            )
            previousEntry = null
        } else {
            currentEntry = track
        }
    }

    val t = progress.value
    val isAnimatingSwap = previousEntry != null && t < 0.999f
    val showDragPeek = !isAnimatingSwap && dragPeekTrack != null && abs(interactiveDragOffsetPx) > 2f
    val showHandoffPreview = !isAnimatingSwap &&
        !showDragPeek &&
        abs(interactiveDragOffsetPx) < 2f &&
        previewDeckT > 0.005f &&
        (handoff?.nextTrack ?: lastPreviewNextTrack) != null

    val previewNextTrack = handoff?.nextTrack ?: lastPreviewNextTrack

    Box(
        modifier = modifier,
        contentAlignment = Alignment.Center,
    ) {
        // Case 1: Active 2-Card Exchange (outgoing ghost crosses behind incoming card at t = 0.46)
        previousEntry?.takeIf { isAnimatingSwap }?.let { outgoing ->
            val outPose = evalDeckPose(
                t = t,
                isIncoming = false,
                direction = activeDir,
                spreadX = spreadFraction,
            )
            PosterDeckCard(
                coverUrl = outgoing.coverUrl,
                title = null,
                shape = shape,
                shadowElevation = frontShadow,
                fallbackIconSize = fallbackIconSize,
                borderColor = colors.borderHairline,
                bgColor = colors.bgCardSolid,
                iconTint = colors.textMuted,
                modifier = Modifier
                    .fillMaxSize()
                    .zIndex(outPose.zIndex)
                    .graphicsLayer {
                        translationX = outPose.txFrac * size.width
                        translationY = outPose.tyFrac * size.height + outPose.tyDp.dp.toPx()
                        scaleX = outPose.scale * breathingScale
                        scaleY = outPose.scale * breathingScale
                        rotationZ = outPose.rotationDeg
                        alpha = outPose.alpha
                    },
            )
        }

        // Case 2a: Live 1:1 Interactive Finger-Follow Peek (next cover on left drag, prev cover on right drag)
        if (showDragPeek) {
            val activePeekTrack = dragPeekTrack!!
            val peekPose = evalDeckPose(
                t = dragDeckT,
                isIncoming = true,
                direction = dragPeekDir,
                spreadX = spreadFraction,
            )
            val peekAlpha = (0.35f + dragNorm * 0.65f).coerceIn(0f, 1f)
            val peekScaleBoost = lerp(0.84f, 0.95f, dragNorm)
            PosterDeckCard(
                coverUrl = activePeekTrack.coverUrl,
                title = null,
                shape = shape,
                shadowElevation = backShadow,
                fallbackIconSize = fallbackIconSize,
                borderColor = colors.borderHairline,
                bgColor = colors.bgCardSolid,
                iconTint = colors.textMuted,
                modifier = Modifier
                    .fillMaxSize()
                    .zIndex(10f)
                    .graphicsLayer {
                        translationX = peekPose.txFrac * size.width
                        translationY = peekPose.tyFrac * size.height + peekPose.tyDp.dp.toPx()
                        scaleX = peekScaleBoost * breathingScale
                        scaleY = peekScaleBoost * breathingScale
                        rotationZ = peekPose.rotationDeg * 0.85f
                        alpha = peekAlpha
                    },
            )
        }

        // Case 2b: End-of-Track Pre-Exchange Preview (incoming next track peeks out from behind right)
        if (showHandoffPreview && previewNextTrack != null) {
            val upcomingPose = evalDeckPose(
                t = previewDeckT,
                isIncoming = true,
                direction = TrackTransitionDirection.NEXT,
                spreadX = spreadFraction,
            )
            val revealAlpha = (upcomingPose.alpha * (handoffEased * 1.65f).coerceIn(0f, 1f)).coerceIn(0f, 0.96f)
            PosterDeckCard(
                coverUrl = previewNextTrack.coverUrl,
                title = null,
                shape = shape,
                shadowElevation = backShadow,
                fallbackIconSize = fallbackIconSize,
                borderColor = colors.borderHairline,
                bgColor = colors.bgCardSolid,
                iconTint = colors.textMuted,
                modifier = Modifier
                    .fillMaxSize()
                    .zIndex(10f)
                    .graphicsLayer {
                        translationX = upcomingPose.txFrac * size.width
                        translationY = upcomingPose.tyFrac * size.height + upcomingPose.tyDp.dp.toPx()
                        scaleX = upcomingPose.scale * breathingScale
                        scaleY = upcomingPose.scale * breathingScale
                        rotationZ = upcomingPose.rotationDeg
                        alpha = revealAlpha
                    },
            )
        }

        // Active / incoming front card
        val activePose = when {
            isAnimatingSwap -> evalDeckPose(
                t = t,
                isIncoming = true,
                direction = activeDir,
                spreadX = spreadFraction,
            )
            showHandoffPreview -> evalDeckPose(
                t = previewDeckT,
                isIncoming = false,
                direction = TrackTransitionDirection.NEXT,
                spreadX = spreadFraction,
            )
            else -> DeckPose(0f, 0f, 0f, 1f, 0f, 1f, 20f)
        }

        PosterDeckCard(
            coverUrl = currentEntry.coverUrl,
            title = currentEntry.title,
            shape = shape,
            shadowElevation = frontShadow,
            fallbackIconSize = fallbackIconSize,
            borderColor = colors.borderHairline,
            bgColor = colors.bgCard,
            iconTint = colors.textMuted,
            modifier = Modifier
                .fillMaxSize()
                .zIndex(activePose.zIndex)
                .graphicsLayer {
                    val dragShift = if (isAnimatingSwap) 0f else interactiveDragOffsetPx * 0.72f
                    val dragTilt = if (isAnimatingSwap) 0f else (interactiveDragOffsetPx / safeDragRange).coerceIn(-1f, 1f) * 5.2f
                    val dragScale = if (isAnimatingSwap) 1f else (1f - (dragNorm * 0.085f))
                    translationX = activePose.txFrac * size.width + dragShift
                    translationY = activePose.tyFrac * size.height + activePose.tyDp.dp.toPx()
                    scaleX = activePose.scale * dragScale * breathingScale
                    scaleY = activePose.scale * dragScale * breathingScale
                    rotationZ = activePose.rotationDeg + dragTilt
                    alpha = activePose.alpha
                },
        )
    }
}

/**
 * Minimal, borderless single-line "Up Next" handoff cue (1:1 Desktop `TrackHandoffBridge`) that softly
 * fades in during the final seconds before auto-advance. Tapping immediately completes the track exchange.
 */
@Composable
fun MussyTrackHandoffBridge(
    handoff: TrackHandoffPreview?,
    onJumpNext: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"

    AnimatedVisibility(
        visible = handoff != null,
        enter = fadeIn(tween(260, easing = DeckSmoothEasing)) +
            expandVertically(tween(260, easing = DeckSmoothEasing)),
        exit = fadeOut(tween(180)) + shrinkVertically(tween(180)),
        modifier = modifier,
    ) {
        val active = handoff ?: return@AnimatedVisibility
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .clickable(onClick = onJumpNext)
                .padding(vertical = 4.dp, horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(14.dp),
                )
                Text(
                    text = if (isEn) "Up next" else "Tiếp theo",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.textMuted,
                    maxLines = 1,
                    softWrap = false,
                )
                Text(
                    text = active.nextTrack.title,
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
            }
            Text(
                text = "${active.secondsUntilSwitch}s",
                style = MussyMonoStyle.copy(fontSize = 11.sp, fontWeight = FontWeight.Medium),
                color = if (active.isCrossfading) colors.accent else colors.textMuted,
                maxLines = 1,
                softWrap = false,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
    }
}

/**
 * Razor-thin glowing progress sweep along the top edge of `MiniPlayerDock` during the final handoff window
 * (1:1 Desktop `DockProgressSweep`).
 */
@Composable
fun MussyDockHandoffSweep(
    handoff: TrackHandoffPreview?,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    val target = handoff?.progress?.coerceIn(0f, 1f) ?: 0f
    val smooth by animateFloatAsState(
        targetValue = target,
        animationSpec = tween(durationMillis = 190, easing = LinearEasing),
        label = "dockHandoffSweep",
    )
    if (handoff == null && smooth <= 0.005f) return

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp)
            .height(2.dp)
            .clip(CircleShape),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    transformOrigin = TransformOrigin(0f, 0.5f)
                    scaleX = smooth.coerceIn(0f, 1f)
                }
                .background(
                    Brush.horizontalGradient(
                        colors = listOf(
                            accent.copy(alpha = 0.45f),
                            accent,
                            Color.White.copy(alpha = 0.90f),
                        ),
                    ),
                ),
        )
    }
}

@Composable
private fun PosterDeckCard(
    coverUrl: String?,
    title: String?,
    shape: Shape,
    shadowElevation: Dp,
    fallbackIconSize: Dp,
    borderColor: Color,
    bgColor: Color,
    iconTint: Color,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier = modifier
            .shadow(shadowElevation, shape, clip = false)
            .clip(shape)
            .background(bgColor)
            .border(1.dp, borderColor, shape),
        contentAlignment = Alignment.Center,
    ) {
        if (!coverUrl.isNullOrBlank()) {
            key(coverUrl) {
                AsyncImage(
                    model = coverUrl,
                    contentDescription = title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        } else {
            Icon(
                imageVector = Icons.Rounded.MusicNote,
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.fillMaxSize(0.32f),
            )
        }
    }
}

private data class DeckPose(
    val txFrac: Float,
    val tyFrac: Float,
    val tyDp: Float,
    val scale: Float,
    val rotationDeg: Float,
    val alpha: Float,
    val zIndex: Float,
)

private fun lerp(a: Float, b: Float, f: Float): Float = a + (b - a) * f

private fun evalDeckPose(
    t: Float,
    isIncoming: Boolean,
    direction: TrackTransitionDirection,
    spreadX: Float,
): DeckPose {
    val p = t.coerceIn(0f, 1f)
    return when (direction) {
        TrackTransitionDirection.NEXT, TrackTransitionDirection.PREV -> {
            val sign = if (direction == TrackTransitionDirection.NEXT) 1f else -1f
            if (isIncoming) {
                when {
                    p < 0.42f -> {
                        val u = p / 0.42f
                        DeckPose(
                            txFrac = lerp(0.06f * sign, spreadX * sign, u),
                            tyFrac = 0f,
                            tyDp = lerp(8f, -3f, u),
                            scale = lerp(0.80f, 0.87f, u),
                            rotationDeg = lerp(0f, 3.0f * sign, u),
                            alpha = lerp(0.60f, 1f, u),
                            zIndex = 10f,
                        )
                    }
                    p < 0.46f -> {
                        val u = (p - 0.42f) / 0.04f
                        DeckPose(
                            txFrac = spreadX * sign,
                            tyFrac = 0f,
                            tyDp = -3f,
                            scale = lerp(0.87f, 0.90f, u),
                            rotationDeg = 3.0f * sign,
                            alpha = 1f,
                            zIndex = 20f,
                        )
                    }
                    else -> {
                        val u = (p - 0.46f) / 0.54f
                        DeckPose(
                            txFrac = lerp(spreadX * sign, 0f, u),
                            tyFrac = 0f,
                            tyDp = lerp(-3f, 0f, u),
                            scale = lerp(0.90f, 1f, u),
                            rotationDeg = lerp(3.0f * sign, 0f, u),
                            alpha = 1f,
                            zIndex = 20f,
                        )
                    }
                }
            } else {
                // Outgoing card stays strictly opaque (alpha = 1f) while in front (zIndex = 20f)
                // so the peeking incoming card behind NEVER bleeds through with a seam.
                when {
                    p < 0.42f -> {
                        val u = p / 0.42f
                        DeckPose(
                            txFrac = lerp(0f, -spreadX * sign, u),
                            tyFrac = 0f,
                            tyDp = lerp(0f, 4f, u),
                            scale = lerp(1f, 0.87f, u),
                            rotationDeg = lerp(0f, -3.0f * sign, u),
                            alpha = 1f,
                            zIndex = 20f,
                        )
                    }
                    p < 0.46f -> {
                        val u = (p - 0.42f) / 0.04f
                        DeckPose(
                            txFrac = -spreadX * sign,
                            tyFrac = 0f,
                            tyDp = 4f,
                            scale = lerp(0.87f, 0.85f, u),
                            rotationDeg = -3.0f * sign,
                            alpha = lerp(1f, 0.92f, u),
                            zIndex = 10f,
                        )
                    }
                    else -> {
                        val u = (p - 0.46f) / 0.54f
                        DeckPose(
                            txFrac = lerp(-spreadX * sign, -0.05f * sign, u),
                            tyFrac = 0f,
                            tyDp = lerp(4f, 10f, u),
                            scale = lerp(0.85f, 0.78f, u),
                            rotationDeg = lerp(-3.0f * sign, 0f, u),
                            alpha = lerp(0.92f, 0f, u),
                            zIndex = 10f,
                        )
                    }
                }
            }
        }

        TrackTransitionDirection.CHANGE -> {
            if (isIncoming) {
                when {
                    p < 0.42f -> {
                        val u = p / 0.42f
                        DeckPose(
                            txFrac = lerp(0f, 0.11f, u),
                            tyFrac = lerp(0.08f, -0.09f, u),
                            tyDp = 0f,
                            scale = lerp(0.82f, 0.89f, u),
                            rotationDeg = lerp(-1.8f, 2.0f, u),
                            alpha = lerp(0.55f, 1f, u),
                            zIndex = 10f,
                        )
                    }
                    p < 0.46f -> DeckPose(0.11f, -0.09f, 0f, 0.91f, 2.0f, 1f, 20f)
                    else -> {
                        val u = (p - 0.46f) / 0.54f
                        DeckPose(
                            txFrac = lerp(0.11f, 0f, u),
                            tyFrac = lerp(-0.09f, 0f, u),
                            tyDp = 0f,
                            scale = lerp(0.91f, 1f, u),
                            rotationDeg = lerp(2.0f, 0f, u),
                            alpha = 1f,
                            zIndex = 20f,
                        )
                    }
                }
            } else {
                when {
                    p < 0.42f -> {
                        val u = p / 0.42f
                        DeckPose(
                            txFrac = lerp(0f, -0.11f, u),
                            tyFrac = lerp(0f, 0.09f, u),
                            tyDp = 0f,
                            scale = lerp(1f, 0.88f, u),
                            rotationDeg = lerp(0f, -2.0f, u),
                            alpha = 1f,
                            zIndex = 20f,
                        )
                    }
                    p < 0.46f -> DeckPose(-0.11f, 0.09f, 0f, 0.86f, -2.0f, 0.90f, 10f)
                    else -> {
                        val u = (p - 0.46f) / 0.54f
                        DeckPose(
                            txFrac = lerp(-0.11f, 0f, u),
                            tyFrac = lerp(0.09f, 0f, u),
                            tyDp = lerp(0f, 10f, u),
                            scale = lerp(0.86f, 0.78f, u),
                            rotationDeg = lerp(-2.0f, 0f, u),
                            alpha = lerp(0.90f, 0f, u),
                            zIndex = 10f,
                        )
                    }
                }
            }
        }
    }
}

/**
 * 1:1 Desktop Slot-Machine / Odometer Staggered Reveal (`trackSlotUp / trackSlotDown`, 480ms + 68ms stagger).
 */
@Composable
fun <T> MussyTrackSlotReveal(
    targetKey: T,
    direction: TrackTransitionDirection,
    modifier: Modifier = Modifier,
    staggerDelayMs: Int = 0,
    content: @Composable (T) -> Unit,
) {
    val goingUp = direction != TrackTransitionDirection.PREV
    AnimatedContent(
        targetState = targetKey,
        contentAlignment = Alignment.CenterStart,
        modifier = modifier.clipToBounds(),
        transitionSpec = {
            val enter = slideInVertically(
                animationSpec = tween(
                    durationMillis = 420,
                    delayMillis = staggerDelayMs,
                    easing = SlotOvershootEasing,
                ),
                initialOffsetY = { h -> if (goingUp) h else -h },
            ) + fadeIn(
                animationSpec = tween(
                    durationMillis = 280,
                    delayMillis = staggerDelayMs,
                ),
            )
            val exit = slideOutVertically(
                animationSpec = tween(
                    durationMillis = 170,
                    easing = DeckSmoothEasing,
                ),
                targetOffsetY = { h -> if (goingUp) -(h * 0.7f).toInt() else (h * 0.7f).toInt() },
            ) + fadeOut(animationSpec = tween(durationMillis = 140))
            (enter togetherWith exit).using(SizeTransform(clip = false))
        },
        label = "mussyTrackSlot",
    ) { state ->
        content(state)
    }
}

/**
 * Subtle specular light shutter sweeping across `MiniPlayerDock` on track switch (1:1 Desktop `dockShutterNext/Prev`).
 */
@Composable
fun MussyDockShutterSweep(
    trackId: String,
    direction: TrackTransitionDirection,
    accent: Color,
    modifier: Modifier = Modifier,
) {
    var lastId by remember { mutableStateOf(trackId) }
    val sweep = remember { Animatable(1f) }
    var activeDir by remember { mutableStateOf(direction) }

    LaunchedEffect(trackId) {
        if (trackId != lastId) {
            lastId = trackId
            activeDir = direction
            sweep.snapTo(0f)
            sweep.animateTo(1f, tween(durationMillis = 520, easing = DeckSmoothEasing))
        }
    }

    val p = sweep.value
    if (p >= 0.999f) return

    val bandAlpha = when {
        p < 0.22f -> (p / 0.22f) * 0.22f
        else -> ((1f - p) / 0.78f) * 0.22f
    }

    Box(
        modifier = modifier
            .graphicsLayer {
                val fromX = if (activeDir == TrackTransitionDirection.PREV) -size.width else size.width
                val toX = -fromX
                translationX = lerp(fromX, toX, p)
                alpha = bandAlpha
            }
            .background(
                Brush.horizontalGradient(
                    colors = listOf(
                        Color.Transparent,
                        Color.White.copy(alpha = 0.65f),
                        accent.copy(alpha = 0.45f),
                        Color.Transparent,
                    ),
                ),
            ),
    )
}
