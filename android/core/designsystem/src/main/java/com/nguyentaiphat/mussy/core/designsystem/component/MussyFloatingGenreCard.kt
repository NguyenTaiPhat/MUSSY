package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Piano
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.GenreItem
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Shared 0..2π continuous phase clock for floating genre artwork cards.
 * Read exclusively inside `graphicsLayer` lambdas so all floating covers animate on the GPU with ZERO recomposition.
 */
@Composable
fun rememberGenreFloatPhase(): State<Float> {
    val transition = rememberInfiniteTransition(label = "genreFloatClock")
    return transition.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 5_400, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "genreFloatAngle",
    )
}

/**
 * Signature Mussy genre card featuring 3 staggered, tilted, levitating album covers floating across
 * different heights & depths (NOT lined up flat along the bottom edge).
 * Used cleanly in both `ExploreScreen` and `TasteOnboardingScreen`.
 */
@Composable
fun MussyFloatingGenreCard(
    genre: GenreItem,
    phaseState: State<Float>,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    phaseOffsetRad: Float = 0f,
    selected: Boolean = false,
    cardHeight: Dp = 114.dp,
) {
    val colors = LocalMussyColors.current
    val shape = RoundedCornerShape(16.dp)
    val startColor = Color(genre.gradientStartHex)
    val midColor = Color(genre.gradientMidHex)
    val endColor = Color(genre.gradientEndHex)
    val genreIcon = genreIconForSlug(genre.slug)

    Box(
        modifier = modifier
            .height(cardHeight)
            .shadow(elevation = if (selected) 10.dp else 6.dp, shape = shape, clip = false)
            .clip(shape)
            .background(
                Brush.linearGradient(
                    colorStops = arrayOf(
                        0.0f to startColor,
                        0.52f to midColor,
                        1.0f to endColor,
                    ),
                    start = Offset(0f, 0f),
                    end = Offset(520f, 340f),
                ),
            )
            .border(
                width = if (selected) 2.5.dp else 1.dp,
                color = if (selected) Color.White else Color.White.copy(alpha = 0.16f),
                shape = shape,
            )
            .clickable(onClick = onClick),
    ) {
        // Soft top-left studio highlight
        Box(
            modifier = Modifier
                .size(116.dp)
                .graphicsLayer {
                    translationX = -32f
                    translationY = -34f
                }
                .background(
                    Brush.radialGradient(
                        colors = listOf(Color.White.copy(alpha = 0.22f), Color.Transparent),
                    ),
                ),
        )

        // Floating Cover 1 — High top-right drifting tile (tilted left, perched high, clear of tagline pill)
        FloatingCoverTile(
            coverUrl = genre.coverUrls.getOrNull(2),
            fallbackIcon = Icons.Rounded.Album,
            iconAlpha = 0.45f,
            sizeDp = 36.dp,
            baseX = (-22).dp,
            baseY = (-10).dp,
            baseRotation = -16f,
            bobAmplitudeDp = 3.0f,
            swayDeg = 2.4f,
            phaseState = phaseState,
            phaseOffset = phaseOffsetRad + 0.4f,
            tileAlpha = 0.88f,
            elevation = 6.dp,
            modifier = Modifier.align(Alignment.TopEnd),
        )

        // Floating Cover 3 — Low trailing tile drifting lower-right (kept clear of bottom-left genre title)
        FloatingCoverTile(
            coverUrl = genre.coverUrls.getOrNull(1),
            fallbackIcon = Icons.Rounded.Album,
            iconAlpha = 0.52f,
            sizeDp = 40.dp,
            baseX = (-20).dp,
            baseY = 16.dp,
            baseRotation = -10f,
            bobAmplitudeDp = 2.6f,
            swayDeg = -1.9f,
            phaseState = phaseState,
            phaseOffset = phaseOffsetRad + 2.3f,
            tileAlpha = 0.94f,
            elevation = 8.dp,
            modifier = Modifier.align(Alignment.BottomEnd),
        )

        // Floating Cover 2 — Hero mid-air right tile (prominent, angled playfully, deepest shadow)
        FloatingCoverTile(
            coverUrl = genre.coverUrls.getOrNull(0),
            fallbackIcon = genreIcon,
            iconAlpha = 0.90f,
            sizeDp = 52.dp,
            baseX = 12.dp,
            baseY = 4.dp,
            baseRotation = 17f,
            bobAmplitudeDp = 3.6f,
            swayDeg = 2.1f,
            phaseState = phaseState,
            phaseOffset = phaseOffsetRad + 4.1f,
            tileAlpha = 1f,
            elevation = 12.dp,
            modifier = Modifier.align(Alignment.CenterEnd),
        )

        // Left-side contrast veil keeps white Vietnamese typography razor-sharp over the floating stack
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.horizontalGradient(
                        colorStops = arrayOf(
                            0.0f to endColor.copy(alpha = 0.38f),
                            0.52f to midColor.copy(alpha = 0.15f),
                            0.72f to Color.Transparent,
                        ),
                    ),
                ),
        )

        // Top-left frosted tagline pill + Bottom-left bold genre title
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 11.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            if (genre.tagline.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.34f))
                        .padding(horizontal = 7.dp, vertical = 2.5.dp),
                ) {
                    Text(
                        text = genre.tagline,
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 0.1.sp,
                        ),
                        color = Color.White.copy(alpha = 0.94f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            } else {
                Spacer(Modifier.height(1.dp))
            }

            Text(
                text = genre.name,
                style = MaterialTheme.typography.titleMedium.copy(
                    fontSize = 14.5.sp,
                    lineHeight = 18.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = (-0.25).sp,
                    shadow = Shadow(
                        color = Color.Black.copy(alpha = 0.50f),
                        offset = Offset(0f, 2f),
                        blurRadius = 8f,
                    ),
                ),
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.fillMaxWidth(0.58f),
            )
        }

        // Optional selection checkmark badge (used in TasteOnboardingScreen)
        if (selected) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .zIndex(30f)
                    .padding(8.dp)
                    .size(22.dp)
                    .shadow(4.dp, CircleShape, clip = false)
                    .clip(CircleShape)
                    .background(Color.White),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Check,
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(14.dp),
                )
            }
        }
    }
}

@Composable
private fun FloatingCoverTile(
    coverUrl: String?,
    fallbackIcon: ImageVector,
    iconAlpha: Float,
    sizeDp: Dp,
    baseX: Dp,
    baseY: Dp,
    baseRotation: Float,
    bobAmplitudeDp: Float,
    swayDeg: Float,
    phaseState: State<Float>,
    phaseOffset: Float,
    tileAlpha: Float,
    elevation: Dp,
    modifier: Modifier = Modifier,
) {
    val tileShape = RoundedCornerShape(10.dp)
    Box(
        modifier = modifier
            .size(sizeDp)
            .graphicsLayer {
                val theta = phaseState.value + phaseOffset
                val dyPx = (sin(theta.toDouble()).toFloat() * bobAmplitudeDp).dp.toPx()
                val dxPx = (cos((theta * 0.5f).toDouble()).toFloat() * (bobAmplitudeDp * 0.45f)).dp.toPx()
                val dRot = cos(theta.toDouble()).toFloat() * swayDeg
                translationX = baseX.toPx() + dxPx
                translationY = baseY.toPx() + dyPx
                rotationZ = baseRotation + dRot
            }
            .alpha(tileAlpha)
            .shadow(elevation = elevation, shape = tileShape, clip = false)
            .clip(tileShape)
            .background(Color.Black.copy(alpha = 0.28f))
            .border(1.dp, Color.White.copy(alpha = 0.34f), tileShape),
        contentAlignment = Alignment.Center,
    ) {
        if (!coverUrl.isNullOrBlank()) {
            AsyncImage(
                model = coverUrl,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Icon(
                imageVector = fallbackIcon,
                contentDescription = null,
                tint = Color.White.copy(alpha = iconAlpha),
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

private fun genreIconForSlug(slug: String): ImageVector = when (slug) {
    "ambient" -> Icons.Rounded.Cloud
    "lofi" -> Icons.Rounded.Headphones
    "synthwave" -> Icons.Rounded.AutoAwesome
    "electronic" -> Icons.Rounded.Bolt
    "instrumental" -> Icons.Rounded.Piano
    "focus" -> Icons.Rounded.Psychology
    "downtempo" -> Icons.Rounded.FavoriteBorder
    "acoustic" -> Icons.Rounded.MusicNote
    else -> Icons.Rounded.MusicNote
}
