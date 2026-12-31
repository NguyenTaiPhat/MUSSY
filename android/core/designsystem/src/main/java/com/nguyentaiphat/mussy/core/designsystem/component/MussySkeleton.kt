package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors

@Composable
fun rememberMussyShimmerBrush(): Brush {
    val colors = LocalMussyColors.current
    val transition = rememberInfiniteTransition(label = "mussy_shimmer")
    val translate by transition.animateFloat(
        initialValue = -400f,
        targetValue = 1200f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1250, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "shimmer_offset",
    )

    val base = if (colors.isDark) Color.White.copy(alpha = 0.06f) else Color.Black.copy(alpha = 0.06f)
    val highlight = if (colors.isDark) Color.White.copy(alpha = 0.14f) else Color.White.copy(alpha = 0.65f)

    return Brush.linearGradient(
        colors = listOf(base, highlight, base),
        start = Offset(translate - 260f, 0f),
        end = Offset(translate, 220f),
    )
}

@Composable
fun SkeletonBox(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(10.dp),
    brush: Brush = rememberMussyShimmerBrush(),
) {
    Box(
        modifier = modifier
            .clip(shape)
            .background(brush),
    )
}

/**
 * Sleek 3-bar breathing pulse indicator replacing spinning circles inside buttons and compact docks.
 */
@Composable
fun MussyPulseLoader(
    color: Color = LocalMussyColors.current.accent,
    barWidth: Dp = 3.dp,
    maxHeight: Dp = 16.dp,
    modifier: Modifier = Modifier,
) {
    val transition = rememberInfiniteTransition(label = "mussy_pulse")
    val p1 by transition.animateFloat(
        initialValue = 0.28f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(480, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "p1",
    )
    val p2 by transition.animateFloat(
        initialValue = 0.95f,
        targetValue = 0.30f,
        animationSpec = infiniteRepeatable(
            animation = tween(560, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "p2",
    )
    val p3 by transition.animateFloat(
        initialValue = 0.35f,
        targetValue = 0.90f,
        animationSpec = infiniteRepeatable(
            animation = tween(420, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "p3",
    )

    Row(
        modifier = modifier.height(maxHeight),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        listOf(p1, p2, p3).forEach { factor ->
            Box(
                modifier = Modifier
                    .width(barWidth)
                    .height(maxHeight * factor)
                    .clip(CircleShape)
                    .background(color),
            )
        }
    }
}

@Composable
fun TrackRowSkeleton(
    brush: Brush = rememberMussyShimmerBrush(),
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SkeletonBox(modifier = Modifier.size(48.dp), shape = RoundedCornerShape(9.dp), brush = brush)
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            SkeletonBox(modifier = Modifier.fillMaxWidth(0.68f).height(13.dp), shape = RoundedCornerShape(6.dp), brush = brush)
            SkeletonBox(modifier = Modifier.fillMaxWidth(0.42f).height(10.dp), shape = RoundedCornerShape(5.dp), brush = brush)
        }
        Spacer(Modifier.width(12.dp))
        SkeletonBox(modifier = Modifier.width(34.dp).height(11.dp), shape = RoundedCornerShape(5.dp), brush = brush)
    }
}

@Composable
fun TrackListSkeleton(
    count: Int = 7,
    modifier: Modifier = Modifier,
) {
    val brush = rememberMussyShimmerBrush()
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        repeat(count) {
            TrackRowSkeleton(brush = brush)
        }
    }
}

@Composable
fun HomeSkeletonLoader(modifier: Modifier = Modifier) {
    val brush = rememberMussyShimmerBrush()
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        // Search bar + filter pills
        SkeletonBox(modifier = Modifier.fillMaxWidth().height(46.dp), shape = RoundedCornerShape(12.dp), brush = brush)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SkeletonBox(modifier = Modifier.width(72.dp).height(30.dp), shape = CircleShape, brush = brush)
            SkeletonBox(modifier = Modifier.width(68.dp).height(30.dp), shape = CircleShape, brush = brush)
            SkeletonBox(modifier = Modifier.width(78.dp).height(30.dp), shape = CircleShape, brush = brush)
        }

        // Quick-Play 2-col grid (3 rows)
        SkeletonBox(modifier = Modifier.width(110.dp).height(18.dp), shape = RoundedCornerShape(6.dp), brush = brush)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(3) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SkeletonBox(modifier = Modifier.weight(1f).height(54.dp), shape = RoundedCornerShape(10.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.weight(1f).height(54.dp), shape = RoundedCornerShape(10.dp), brush = brush)
                }
            }
        }

        // Horizontal album cards carousel
        SkeletonBox(modifier = Modifier.width(150.dp).height(18.dp), shape = RoundedCornerShape(6.dp), brush = brush)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(3) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    SkeletonBox(modifier = Modifier.fillMaxWidth().aspectRatio(1f), shape = RoundedCornerShape(12.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.fillMaxWidth(0.8f).height(12.dp), shape = RoundedCornerShape(5.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.fillMaxWidth(0.55f).height(10.dp), shape = RoundedCornerShape(5.dp), brush = brush)
                }
            }
        }
    }
}

@Composable
fun ExploreTrendingSkeleton(modifier: Modifier = Modifier) {
    val brush = rememberMussyShimmerBrush()
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SkeletonBox(modifier = Modifier.width(155.dp).height(20.dp), shape = RoundedCornerShape(6.dp), brush = brush)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(3) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SkeletonBox(modifier = Modifier.fillMaxWidth().aspectRatio(1f), shape = RoundedCornerShape(14.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.fillMaxWidth(0.82f).height(12.dp), shape = RoundedCornerShape(5.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.fillMaxWidth(0.55f).height(10.dp), shape = RoundedCornerShape(5.dp), brush = brush)
                }
            }
        }
    }
}

@Composable
fun ArtistSkeletonLoader(modifier: Modifier = Modifier) {
    val brush = rememberMussyShimmerBrush()
    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Hero Banner block with bottom avatar & title shimmer
        Box(modifier = Modifier.fillMaxWidth().height(255.dp)) {
            SkeletonBox(modifier = Modifier.fillMaxSize(), shape = RoundedCornerShape(0.dp), brush = brush)
            Row(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                SkeletonBox(modifier = Modifier.size(68.dp), shape = CircleShape, brush = brush)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SkeletonBox(modifier = Modifier.width(180.dp).height(22.dp), shape = RoundedCornerShape(7.dp), brush = brush)
                    SkeletonBox(modifier = Modifier.width(120.dp).height(13.dp), shape = RoundedCornerShape(5.dp), brush = brush)
                }
            }
        }

        // Action pills row
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SkeletonBox(modifier = Modifier.width(82.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
            SkeletonBox(modifier = Modifier.width(78.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
            SkeletonBox(modifier = Modifier.width(78.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
            Spacer(Modifier.weight(1f))
            SkeletonBox(modifier = Modifier.width(90.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
        }

        // Bio shimmer card + Track list rows
        SkeletonBox(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(58.dp),
            shape = RoundedCornerShape(12.dp),
            brush = brush,
        )
        Column(modifier = Modifier.padding(horizontal = 6.dp)) {
            repeat(5) {
                TrackRowSkeleton(brush = brush)
            }
        }
    }
}

@Composable
fun AlbumOrPlaylistSkeletonLoader(modifier: Modifier = Modifier) {
    val brush = rememberMussyShimmerBrush()
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(top = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SkeletonBox(modifier = Modifier.size(196.dp), shape = RoundedCornerShape(18.dp), brush = brush)
        SkeletonBox(modifier = Modifier.width(110.dp).height(12.dp), shape = RoundedCornerShape(5.dp), brush = brush)
        SkeletonBox(modifier = Modifier.width(210.dp).height(22.dp), shape = RoundedCornerShape(7.dp), brush = brush)
        SkeletonBox(modifier = Modifier.width(130.dp).height(14.dp), shape = RoundedCornerShape(5.dp), brush = brush)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SkeletonBox(modifier = Modifier.width(92.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
            SkeletonBox(modifier = Modifier.width(96.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
            SkeletonBox(modifier = Modifier.width(74.dp).height(38.dp), shape = RoundedCornerShape(12.dp), brush = brush)
        }
        Spacer(Modifier.height(4.dp))
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
            repeat(5) {
                TrackRowSkeleton(brush = brush)
            }
        }
    }
}
