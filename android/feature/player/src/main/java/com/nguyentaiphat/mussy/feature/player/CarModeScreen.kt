package com.nguyentaiphat.mussy.feature.player

import android.app.Activity
import android.view.WindowManager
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.MussyLogoMark
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.lyrics.LrcParser

/**
 * Driver-safe high-contrast Car Mode with oversized 80–96dp touch targets,
 * active keep-screen-on window flag, and glanceable current lyric line.
 */
@Composable
fun CarModeScreen(
    onExit: () -> Unit,
    viewModel: PlayerViewModel = hiltViewModel(),
) {
    val state by viewModel.playbackState.collectAsStateWithLifecycle()
    val progressState by viewModel.playbackProgress.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedTrackIds.collectAsStateWithLifecycle()
    val lyricsPayload by viewModel.lyricsPayload.collectAsStateWithLifecycle()
    val btLatencyMs by viewModel.activeBtLyricsLatencyMs.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val haptics = LocalHapticFeedback.current
    val context = LocalContext.current

    // Keep screen awake while in Car Mode, restore automatically on exit
    DisposableEffect(Unit) {
        val window = (context as? Activity)?.window
        window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    val track = state.currentTrack
    val isLiked = track != null && track.id in likedIds
    val effectiveDurationMs = progressState.durationMs.takeIf { it > 0L } ?: state.durationMs
    val progress = if (effectiveDurationMs > 0L) {
        (progressState.positionMs.toFloat() / effectiveDurationMs.toFloat()).coerceIn(0f, 1f)
    } else {
        0f
    }

    val activeLyricLine = if (lyricsPayload?.found == true && lyricsPayload!!.syncedLines.isNotEmpty()) {
        val effMs = progressState.positionMs - btLatencyMs - (lyricsPayload!!.totalOffsetSec * 1000f).toLong()
        val idx = LrcParser.findActiveLyricIndex(lyricsPayload!!.syncedLines, effMs)
        lyricsPayload!!.syncedLines.getOrNull(idx)?.text.orEmpty()
    } else {
        ""
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF070709)),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(
                            colors.accent.copy(alpha = 0.16f),
                            Color.Transparent,
                            Color(0xFF050507),
                        ),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Top Driver Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    MussyLogoMark(size = 22.dp)
                    Icon(
                        imageVector = Icons.Rounded.DirectionsCar,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(22.dp),
                    )
                    Text(
                        text = if (isEn) "Car Mode" else "Chế độ Lái xe",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                }

                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White.copy(alpha = 0.14f))
                        .border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(16.dp))
                        .clickable(onClick = onExit)
                        .padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(Icons.Rounded.Close, null, tint = Color.White, modifier = Modifier.size(20.dp))
                    Text(
                        text = if (isEn) "Exit" else "Thoát",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                }
            }

            Spacer(Modifier.weight(0.6f))

            // Cover Art
            Box(
                modifier = Modifier
                    .size(168.dp)
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color(0xFF18181F))
                    .border(1.5.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(24.dp)),
                contentAlignment = Alignment.Center,
            ) {
                if (!track?.coverUrl.isNullOrBlank()) {
                    AsyncImage(
                        model = track?.coverUrl,
                        contentDescription = track?.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Icon(Icons.Rounded.MusicNote, null, tint = Color.White.copy(alpha = 0.4f), modifier = Modifier.size(64.dp))
                }
            }

            Spacer(Modifier.height(22.dp))

            // Oversized Glanceable Title & Artist
            Text(
                text = track?.title ?: if (isEn) "Nothing playing" else "Chưa phát bài hát nào",
                style = MaterialTheme.typography.headlineMedium.copy(
                    fontSize = 28.sp,
                    lineHeight = 34.sp,
                    fontWeight = FontWeight.Bold,
                ),
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = track?.artistName ?: "Mussy",
                style = MaterialTheme.typography.titleLarge.copy(
                    fontSize = 19.sp,
                    fontWeight = FontWeight.Medium,
                ),
                color = Color.White.copy(alpha = 0.72f),
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )

            if (activeLyricLine.isNotBlank()) {
                Spacer(Modifier.height(14.dp))
                Text(
                    text = activeLyricLine,
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold,
                    ),
                    color = colors.accent,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Spacer(Modifier.weight(0.5f))

            // Thick Glanceable Progress Bar + Time
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.16f)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(progress)
                        .height(8.dp)
                        .clip(CircleShape)
                        .background(colors.accent),
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(formatDurationMs(progressState.positionMs), style = MussyMonoStyle.copy(fontSize = 14.sp), color = Color.White.copy(alpha = 0.8f))
                Text(formatDurationMs(effectiveDurationMs), style = MussyMonoStyle.copy(fontSize = 14.sp), color = Color.White.copy(alpha = 0.55f))
            }

            Spacer(Modifier.height(26.dp))

            // Giant Driver-Safe Transport Controls (84dp · 100dp · 84dp)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                Box(
                    modifier = Modifier
                        .size(84.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.12f))
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.skipPrevious()
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipPrevious,
                        contentDescription = if (isEn) "Previous" else "Bài trước",
                        tint = Color.White,
                        modifier = Modifier.size(46.dp),
                    )
                }

                Box(
                    modifier = Modifier
                        .size(100.dp)
                        .clip(CircleShape)
                        .background(colors.accent)
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.togglePlayPause()
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    if (state.isBuffering) {
                        MussyPulseLoader(color = Color.White, barWidth = 4.dp, maxHeight = 28.dp)
                    } else {
                        Icon(
                            imageVector = if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (state.isPlaying) "Pause" else "Play",
                            tint = Color.White,
                            modifier = Modifier.size(54.dp),
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .size(84.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.12f))
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.skipNext()
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipNext,
                        contentDescription = if (isEn) "Next" else "Bài tiếp theo",
                        tint = Color.White,
                        modifier = Modifier.size(46.dp),
                    )
                }
            }

            Spacer(Modifier.height(22.dp))

            // Secondary Wide Driver-Safe Action Row (Like · Shuffle)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .height(58.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (isLiked) colors.accent.copy(alpha = 0.22f) else Color.White.copy(alpha = 0.10f))
                        .clickable(enabled = track != null) {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.toggleLikeCurrent()
                        },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    Icon(
                        imageVector = if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = null,
                        tint = if (isLiked) colors.accent else Color.White,
                        modifier = Modifier.size(24.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (isLiked) (if (isEn) "Liked" else "Đã thích") else (if (isEn) "Like" else "Thích"),
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = if (isLiked) colors.accent else Color.White,
                    )
                }

                Row(
                    modifier = Modifier
                        .weight(1f)
                        .height(58.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (state.shuffleEnabled) colors.accent.copy(alpha = 0.22f) else Color.White.copy(alpha = 0.10f))
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.toggleShuffle()
                        },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Shuffle,
                        contentDescription = null,
                        tint = if (state.shuffleEnabled) colors.accent else Color.White,
                        modifier = Modifier.size(24.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = strings.shuffle,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = if (state.shuffleEnabled) colors.accent else Color.White,
                    )
                }
            }
        }
    }
}
