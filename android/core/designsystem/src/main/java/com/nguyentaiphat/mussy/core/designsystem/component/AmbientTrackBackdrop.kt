package com.nguyentaiphat.mussy.core.designsystem.component

import android.os.Build
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import coil3.size.Precision
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyAppearance
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import com.nguyentaiphat.mussy.core.model.BackgroundMode

/**
 * Full-app ambient cover wash matching Mussy Desktop `AmbientTrackBackdrop.tsx`.
 * Zero-recomposition 120Hz design:
 *  - Downsamples cover artwork to 128x128 before GPU RenderEffect blur (matching Desktop `ambient-bake.ts`).
 *  - Defers infinite drift animation reads strictly into `graphicsLayer` (draw phase only).
 *  - Memoizes `ColorFilter` and vertical readability veil brushes.
 */
@Composable
fun AmbientTrackBackdrop(
    coverUrl: String?,
    isPlaying: Boolean,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    val appearance = LocalMussyAppearance.current

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(colors.bgCanvasSolid),
    ) {
        if (appearance.backgroundMode == BackgroundMode.SOLID) {
            return@Box
        }

        val animateMotion = appearance.backgroundMode == BackgroundMode.DYNAMIC && isPlaying

        // Layer 1: Optional hardware-accelerated AGSL Liquid Aurora Shader (API 33+, fallback API 26-32)
        if (appearance.auroraShaderEnabled) {
            LiquidAuroraOverlay(
                animate = animateMotion || coverUrl.isNullOrBlank(),
                intensity = appearance.backgroundIntensity,
                modifier = Modifier.fillMaxSize(),
            )
        }

        if (coverUrl.isNullOrBlank()) {
            return@Box
        }

        val layerAlpha = if (colors.isDark) {
            when (appearance.backgroundIntensity) {
                BackgroundIntensity.SUBTLE -> 0.28f
                BackgroundIntensity.BALANCED -> 0.46f
                BackgroundIntensity.VIVID -> 0.66f
            }
        } else {
            when (appearance.backgroundIntensity) {
                BackgroundIntensity.SUBTLE -> 0.24f
                BackgroundIntensity.BALANCED -> 0.40f
                BackgroundIntensity.VIVID -> 0.56f
            }
        }

        val saturation = when (appearance.backgroundIntensity) {
            BackgroundIntensity.SUBTLE -> 1.35f
            BackgroundIntensity.BALANCED -> 1.75f
            BackgroundIntensity.VIVID -> 2.10f
        }
        val colorFilter = remember(saturation) {
            ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(saturation) })
        }

        val shouldDrift = appearance.backgroundMode == BackgroundMode.DYNAMIC && isPlaying
        val driftState: State<Float> = if (shouldDrift) {
            val transition = rememberInfiniteTransition(label = "ambient_drift")
            transition.animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(durationMillis = 16_000, easing = LinearEasing),
                    repeatMode = RepeatMode.Reverse,
                ),
                label = "ambient_offset",
            )
        } else {
            remember { mutableFloatStateOf(0.5f) }
        }

        val blurRadius = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (appearance.surfaceBlur.coerceAtLeast(12) * 1.9f).dp
        } else {
            0.dp
        }

        val context = LocalContext.current

        Crossfade(
            targetState = coverUrl,
            animationSpec = tween(durationMillis = 700),
            label = "ambient_cover_crossfade",
        ) { activeUrl ->
            val downsampledRequest = remember(context, activeUrl) {
                ImageRequest.Builder(context)
                    .data(activeUrl)
                    .size(128)
                    .precision(Precision.INEXACT)
                    .crossfade(false)
                    .build()
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .alpha(layerAlpha),
            ) {
                AsyncImage(
                    model = downsampledRequest,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    colorFilter = colorFilter,
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            val d = driftState.value
                            scaleX = 1.35f
                            scaleY = 1.35f
                            translationX = (d - 0.5f) * 60f
                            translationY = (0.5f - d) * 44f
                        }
                        .then(if (blurRadius > 0.dp) Modifier.blur(blurRadius) else Modifier),
                )
            }
        }

        val veilBrush = remember(colors.bgCanvasSolid, colors.isDark) {
            Brush.verticalGradient(
                colorStops = arrayOf(
                    0.0f to colors.bgCanvasSolid.copy(alpha = if (colors.isDark) 0.42f else 0.56f),
                    0.45f to colors.bgCanvasSolid.copy(alpha = if (colors.isDark) 0.58f else 0.66f),
                    1.0f to colors.bgCanvasSolid.copy(alpha = if (colors.isDark) 0.80f else 0.82f),
                ),
            )
        }

        // Balanced readability veil over ambient wash for both Light & Dark themes
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(veilBrush),
        )
    }
}
