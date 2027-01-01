package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.QueuePlayNext
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.model.Track

fun formatDurationMs(ms: Long): String {
    val totalSec = (ms.coerceAtLeast(0L)) / 1000L
    val hours = totalSec / 3600L
    val minutes = (totalSec % 3600L) / 60L
    val seconds = totalSec % 60L
    return if (hours > 0L) {
        "%d:%02d:%02d".format(hours, minutes, seconds)
    } else {
        "%d:%02d".format(minutes, seconds)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrackRowItem(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    isLiked: Boolean = false,
    onSwipePlayNext: (() -> Unit)? = null,
    onSwipeToggleLike: (() -> Unit)? = null,
    onOpenArtist: ((idOrName: String) -> Unit)? = null,
    trailingContent: (@Composable () -> Unit)? = null,
) {
    val swipeEnabled = onSwipePlayNext != null || onSwipeToggleLike != null
    if (!swipeEnabled) {
        TrackRowContent(
            track = track,
            isActive = isActive,
            onClick = onClick,
            modifier = modifier,
            onOpenArtist = onOpenArtist,
            trailingContent = trailingContent,
        )
        return
    }

    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val haptics = LocalHapticFeedback.current

    val latestPlayNext by rememberUpdatedState(onSwipePlayNext)
    val latestToggleLike by rememberUpdatedState(onSwipeToggleLike)

    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { target ->
            when (target) {
                SwipeToDismissBoxValue.StartToEnd -> {
                    latestPlayNext?.let { action ->
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        action()
                    }
                    false
                }
                SwipeToDismissBoxValue.EndToStart -> {
                    latestToggleLike?.let { action ->
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        action()
                    }
                    false
                }
                SwipeToDismissBoxValue.Settled -> false
            }
        },
        positionalThreshold = { totalDistance -> totalDistance * 0.28f },
    )

    SwipeToDismissBox(
        state = dismissState,
        modifier = modifier.fillMaxWidth(),
        enableDismissFromStartToEnd = onSwipePlayNext != null,
        enableDismissFromEndToStart = onSwipeToggleLike != null,
        backgroundContent = {
            val direction = dismissState.dismissDirection
            val targetBg = when (direction) {
                SwipeToDismissBoxValue.StartToEnd -> colors.accent.copy(alpha = if (colors.isDark) 0.24f else 0.16f)
                SwipeToDismissBoxValue.EndToStart -> if (isLiked) {
                    colors.textMuted.copy(alpha = 0.20f)
                } else {
                    Color(0xFFE5484D).copy(alpha = if (colors.isDark) 0.26f else 0.16f)
                }
                SwipeToDismissBoxValue.Settled -> Color.Transparent
            }
            val animatedBg by animateColorAsState(
                targetValue = targetBg,
                animationSpec = tween(140),
                label = "trackSwipeBg",
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .clip(RoundedCornerShape(12.dp))
                    .background(animatedBg)
                    .padding(horizontal = 18.dp),
            ) {
                if (direction == SwipeToDismissBoxValue.StartToEnd) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterStart),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.QueuePlayNext,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = if (isEn) "Play next" else "Phát tiếp theo",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colors.accent,
                        )
                    }
                } else if (direction == SwipeToDismissBoxValue.EndToStart) {
                    val likeTint = if (isLiked) colors.textSecondary else Color(0xFFE5484D)
                    Row(
                        modifier = Modifier.align(Alignment.CenterEnd),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = when {
                                isLiked && isEn -> "Remove like"
                                isLiked -> "Bỏ thích"
                                isEn -> "Like"
                                else -> "Thích"
                            },
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = likeTint,
                        )
                        Icon(
                            imageVector = if (isLiked) Icons.Rounded.FavoriteBorder else Icons.Rounded.Favorite,
                            contentDescription = null,
                            tint = likeTint,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        },
        content = {
            TrackRowContent(
                track = track,
                isActive = isActive,
                onClick = onClick,
                onOpenArtist = onOpenArtist,
                trailingContent = trailingContent,
            )
        },
    )
}

@Composable
private fun TrackRowContent(
    track: Track,
    isActive: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenArtist: ((idOrName: String) -> Unit)? = null,
    trailingContent: (@Composable () -> Unit)? = null,
) {
    val colors = LocalMussyColors.current
    val rowBg = if (isActive) colors.bgRaised else colors.bgCanvas.copy(alpha = 0f)
    val rowBorder = if (isActive) colors.accent.copy(alpha = 0.35f) else colors.borderHairline.copy(alpha = 0f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(rowBg)
            .border(1.dp, rowBorder, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(50.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(colors.bgCard),
            contentAlignment = Alignment.Center,
        ) {
            if (!track.coverUrl.isNullOrBlank()) {
                AsyncImage(
                    model = track.coverUrl,
                    contentDescription = track.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.matchParentSize(),
                )
            } else {
                Icon(
                    imageVector = Icons.Rounded.MusicNote,
                    contentDescription = null,
                    tint = colors.textMuted,
                    modifier = Modifier.size(22.dp),
                )
            }
            if (isActive) {
                Box(
                    modifier = Modifier
                        .matchParentSize()
                        .background(colors.bgRail.copy(alpha = 0.55f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.GraphicEq,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(22.dp),
                    )
                }
            }
        }

        Spacer(modifier = Modifier.width(12.dp))

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            ClickableTrackTitleText(
                title = track.title,
                style = MaterialTheme.typography.bodyMedium.copy(
                    fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Medium,
                ),
                color = if (isActive) colors.accent else colors.textPrimary,
                onOpenArtist = onOpenArtist,
            )
            ClickableArtistCreditsText(
                artistName = track.artistName,
                albumTitle = track.albumTitle,
                trackTitle = track.title,
                primaryArtistId = track.artistId,
                style = MaterialTheme.typography.bodySmall,
                color = colors.textSecondary,
                onOpenArtist = onOpenArtist,
            )
        }

        if (track.durationSec > 0) {
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = formatDurationMs(track.durationSec * 1000L),
                style = MussyMonoStyle,
                color = colors.textMuted,
            )
        }

        if (trailingContent != null) {
            Spacer(modifier = Modifier.width(4.dp))
            trailingContent()
        }
    }
}
