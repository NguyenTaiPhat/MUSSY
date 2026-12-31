package com.nguyentaiphat.mussy.core.designsystem.component

import android.graphics.RuntimeShader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.model.BackgroundIntensity
import kotlin.math.cos
import kotlin.math.sin

private const val LIQUID_AURORA_AGSL = """
uniform float2 uResolution;
uniform float uTime;
uniform float uIntensity;
uniform float uIsDark;

half4 main(float2 fragCoord) {
    float2 uv = fragCoord / max(uResolution, float2(1.0, 1.0));
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float2 p = float2((uv.x - 0.5) * aspect, uv.y - 0.5);

    // Subtle organic domain warp
    float t = uTime * 0.35;
    float2 q = float2(
        sin(p.y * 2.4 + t * 1.1) * 0.16 + cos(p.x * 1.9 - t * 0.8) * 0.12,
        cos(p.x * 2.2 - t * 0.9) * 0.16 + sin(p.y * 1.8 + t * 1.2) * 0.12
    );
    float2 w = p + q;

    // 3 drifting studio aurora lobes (Coral, Indigo-Violet, Warm Amber/Rose)
    float2 c1 = float2(sin(t * 0.85) * 0.32, cos(t * 0.65) * 0.28 - 0.16);
    float2 c2 = float2(cos(t * 0.72) * 0.36 + 0.12, sin(t * 0.90) * 0.30 + 0.14);
    float2 c3 = float2(sin(t * 0.58 + 2.1) * 0.28 - 0.14, cos(t * 0.77 + 1.3) * 0.26 + 0.08);

    float b1 = exp(-dot(w - c1, w - c1) * 4.4);
    float b2 = exp(-dot(w - c2, w - c2) * 3.8);
    float b3 = exp(-dot(w - c3, w - c3) * 4.8);

    float3 coralDark  = float3(1.00, 0.42, 0.24);
    float3 violetDark = float3(0.39, 0.40, 0.95);
    float3 roseDark   = float3(0.88, 0.26, 0.46);

    float3 coralLight  = float3(1.00, 0.62, 0.46);
    float3 violetLight = float3(0.60, 0.64, 0.98);
    float3 roseLight   = float3(0.96, 0.58, 0.72);

    float3 colA = mix(coralLight, coralDark, uIsDark);
    float3 colB = mix(violetLight, violetDark, uIsDark);
    float3 colC = mix(roseLight, roseDark, uIsDark);

    float3 color = colA * b1 + colB * b2 + colC * b3;
    float energy = clamp((b1 + b2 + b3) * 0.55, 0.0, 1.0);
    float alpha = energy * uIntensity;
    return half4(half3(color * alpha), half(alpha));
}
"""

/**
 * Hardware-accelerated AGSL Liquid Aurora background on Android 13+ (API 33+),
 * with a clean multi-lobe radial gradient fallback on Android 8–12 (API 26–32).
 * Reads `timeSec` strictly inside the Canvas draw phase so frame updates trigger ZERO recompositions.
 */
@Composable
fun LiquidAuroraOverlay(
    animate: Boolean,
    intensity: BackgroundIntensity,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    val timeSecState = remember { mutableFloatStateOf(0f) }

    LaunchedEffect(animate) {
        if (!animate) return@LaunchedEffect
        var lastNanos = 0L
        while (true) {
            withFrameNanos { frameNanos ->
                if (lastNanos != 0L) {
                    val dt = ((frameNanos - lastNanos).coerceIn(0L, 50_000_000L)) / 1_000_000_000f
                    timeSecState.floatValue = (timeSecState.floatValue + dt) % 3_600f
                }
                lastNanos = frameNanos
            }
        }
    }

    val intensityAlpha = if (colors.isDark) {
        when (intensity) {
            BackgroundIntensity.SUBTLE -> 0.24f
            BackgroundIntensity.BALANCED -> 0.38f
            BackgroundIntensity.VIVID -> 0.54f
        }
    } else {
        when (intensity) {
            BackgroundIntensity.SUBTLE -> 0.18f
            BackgroundIntensity.BALANCED -> 0.30f
            BackgroundIntensity.VIVID -> 0.44f
        }
    }

    val timeSecProvider = remember { { timeSecState.floatValue } }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        AgslLiquidAuroraCanvas(
            timeSecProvider = timeSecProvider,
            intensityAlpha = intensityAlpha,
            isDark = colors.isDark,
            modifier = modifier,
        )
    } else {
        LegacyAuroraCanvas(
            timeSecProvider = timeSecProvider,
            intensityAlpha = intensityAlpha,
            isDark = colors.isDark,
            modifier = modifier,
        )
    }
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
@Composable
private fun AgslLiquidAuroraCanvas(
    timeSecProvider: () -> Float,
    intensityAlpha: Float,
    isDark: Boolean,
    modifier: Modifier,
) {
    val shader = remember { RuntimeShader(LIQUID_AURORA_AGSL) }
    val brush = remember(shader) { ShaderBrush(shader) }

    Canvas(modifier = modifier.fillMaxSize()) {
        if (size.width <= 1f || size.height <= 1f) return@Canvas
        shader.setFloatUniform("uResolution", size.width, size.height)
        shader.setFloatUniform("uTime", timeSecProvider())
        shader.setFloatUniform("uIntensity", intensityAlpha)
        shader.setFloatUniform("uIsDark", if (isDark) 1f else 0f)
        drawRect(brush = brush)
    }
}

@Composable
private fun LegacyAuroraCanvas(
    timeSecProvider: () -> Float,
    intensityAlpha: Float,
    isDark: Boolean,
    modifier: Modifier,
) {
    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        if (w <= 1f || h <= 1f) return@Canvas
        val t = timeSecProvider() * 0.35f
        val radius = maxOf(w, h) * 0.65f

        val c1 = Offset(w * (0.38f + sin(t * 0.8f) * 0.18f), h * (0.28f + cos(t * 0.6f) * 0.12f))
        val c2 = Offset(w * (0.68f + cos(t * 0.7f) * 0.16f), h * (0.62f + sin(t * 0.85f) * 0.14f))

        val coral = if (isDark) Color(0xFFFF6B3D) else Color(0xFFFF9E75)
        val indigo = if (isDark) Color(0xFF6366F1) else Color(0xFF99A3FA)

        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(coral.copy(alpha = intensityAlpha * 0.8f), Color.Transparent),
                center = c1,
                radius = radius,
            ),
            radius = radius,
            center = c1,
        )
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(indigo.copy(alpha = intensityAlpha * 0.72f), Color.Transparent),
                center = c2,
                radius = radius,
            ),
            radius = radius,
            center = c2,
        )
    }
}
