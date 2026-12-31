package com.nguyentaiphat.mussy.core.designsystem.theme

import android.graphics.Bitmap
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Contrast-safe artwork accent extractor.
 * Pure Kotlin HSV + WCAG luminance logic in [extractContrastSafeAccentArgb] is JVM-testable with zero
 * Android Palette dependency and executes in <1ms on a 48x48 downsampled bitmap.
 */
object ArtworkAccentExtractor {
    private const val HUE_BINS = 36
    private const val MIN_COLORFUL_WEIGHT = 4.5f
    private const val MAX_CACHE_SIZE = 64

    private val cacheLock = Any()
    private val accentCache = object : LinkedHashMap<String, Color>(MAX_CACHE_SIZE, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Color>?): Boolean =
            size > MAX_CACHE_SIZE
    }

    fun getCached(coverUrl: String, isDark: Boolean): Color? = synchronized(cacheLock) {
        accentCache["${if (isDark) "D" else "L"}|$coverUrl"]
    }

    fun putCached(coverUrl: String, isDark: Boolean, color: Color) = synchronized(cacheLock) {
        accentCache["${if (isDark) "D" else "L"}|$coverUrl"] = color
    }

    /**
     * Extracts a vivid, contrast-clamped ARGB accent color from sampled [pixels].
     * Returns `null` for near-monochrome / grayscale covers so callers cleanly keep signature Mussy Coral.
     */
    fun extractContrastSafeAccentArgb(pixels: IntArray, isDark: Boolean): Int? {
        if (pixels.isEmpty()) return null

        val binWeight = FloatArray(HUE_BINS)
        val binSatSum = FloatArray(HUE_BINS)
        val binValSum = FloatArray(HUE_BINS)
        val binHueSin = FloatArray(HUE_BINS)
        val binHueCos = FloatArray(HUE_BINS)
        val hsv = FloatArray(3)
        var totalColorfulWeight = 0f

        for (argb in pixels) {
            val alpha = (argb ushr 24) and 0xFF
            if (alpha < 200) continue
            val r = ((argb ushr 16) and 0xFF) / 255f
            val g = ((argb ushr 8) and 0xFF) / 255f
            val b = (argb and 0xFF) / 255f

            rgbToHsv(r, g, b, hsv)
            val h = hsv[0]
            val s = hsv[1]
            val v = hsv[2]

            if (s < 0.22f || v < 0.14f || v > 0.96f) continue

            val satWeight = s.pow(1.6f)
            val midValBonus = 1f - abs(v - 0.58f) * 0.75f
            val weight = (satWeight * midValBonus).coerceAtLeast(0.05f)
            val bin = ((h / 10f).toInt()).coerceIn(0, HUE_BINS - 1)
            val rad = Math.toRadians(h.toDouble())

            binWeight[bin] += weight
            binSatSum[bin] += s * weight
            binValSum[bin] += v * weight
            binHueSin[bin] += kotlin.math.sin(rad).toFloat() * weight
            binHueCos[bin] += kotlin.math.cos(rad).toFloat() * weight
            totalColorfulWeight += weight
        }

        if (totalColorfulWeight < MIN_COLORFUL_WEIGHT) return null

        var bestBin = 0
        var bestScore = -1f
        for (i in 0 until HUE_BINS) {
            // Smooth 3-bin neighborhood score so hues near a bin edge don't split awkwardly
            val prev = (i + HUE_BINS - 1) % HUE_BINS
            val next = (i + 1) % HUE_BINS
            val score = binWeight[i] + 0.35f * (binWeight[prev] + binWeight[next])
            if (score > bestScore && binWeight[i] > 0f) {
                bestScore = score
                bestBin = i
            }
        }
        val w = binWeight[bestBin]
        if (w <= 0f) return null

        var avgHue = Math.toDegrees(kotlin.math.atan2(binHueSin[bestBin].toDouble(), binHueCos[bestBin].toDouble())).toFloat()
        if (avgHue < 0f) avgHue += 360f
        val avgSat = (binSatSum[bestBin] / w).coerceIn(0f, 1f)
        val avgVal = (binValSum[bestBin] / w).coerceIn(0f, 1f)

        return normalizeForThemeContrast(avgHue, avgSat, avgVal, isDark)
    }

    internal fun normalizeForThemeContrast(
        hue: Float,
        saturation: Float,
        value: Float,
        isDark: Boolean,
    ): Int {
        val targetSat = if (isDark) {
            saturation.coerceIn(0.56f, 0.82f)
        } else {
            saturation.coerceIn(0.62f, 0.88f)
        }
        var targetVal = if (isDark) {
            value.coerceIn(0.80f, 0.98f)
        } else {
            value.coerceIn(0.46f, 0.70f)
        }

        var argb = hsvToArgb(hue, targetSat, targetVal)
        // Iteratively refine brightness/saturation until WCAG contrast against surface holds cleanly
        if (isDark) {
            // Dark canvas #141415 (lum ~0.007): target relative luminance >= 0.24 (>= 4.8:1 contrast)
            var sat = targetSat
            var iter = 0
            while (relativeLuminance(argb) < 0.24 && iter < 8) {
                targetVal = (targetVal + 0.05f).coerceAtMost(1f)
                sat = (sat - 0.06f).coerceAtLeast(0.42f)
                argb = hsvToArgb(hue, sat, targetVal)
                iter++
            }
        } else {
            // Light canvas #FAFAFA (lum ~0.955): target relative luminance <= 0.20 (>= 4.1:1 contrast)
            var iter = 0
            while (relativeLuminance(argb) > 0.20 && iter < 8) {
                targetVal = (targetVal - 0.05f).coerceAtLeast(0.34f)
                argb = hsvToArgb(hue, targetSat, targetVal)
                iter++
            }
        }
        return argb
    }

    fun relativeLuminance(argb: Int): Double {
        fun linearize(channel: Int): Double {
            val c = channel / 255.0
            return if (c <= 0.03928) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
        }
        val r = linearize((argb ushr 16) and 0xFF)
        val g = linearize((argb ushr 8) and 0xFF)
        val b = linearize(argb and 0xFF)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    fun contrastRatio(argbA: Int, argbB: Int): Double {
        val l1 = relativeLuminance(argbA)
        val l2 = relativeLuminance(argbB)
        val hi = max(l1, l2)
        val lo = min(l1, l2)
        return (hi + 0.05) / (lo + 0.05)
    }

    fun idealInkFor(accentArgb: Int): Color =
        if (relativeLuminance(accentArgb) >= 0.40) Color(0xFF12110F) else Color(0xFFFFFFFF)

    private fun rgbToHsv(r: Float, g: Float, b: Float, out: FloatArray) {
        val maxC = max(r, max(g, b))
        val minC = min(r, min(g, b))
        val delta = maxC - minC

        val h = when {
            delta < 1e-5f -> 0f
            maxC == r -> 60f * (((g - b) / delta) % 6f)
            maxC == g -> 60f * (((b - r) / delta) + 2f)
            else -> 60f * (((r - g) / delta) + 4f)
        }.let { if (it < 0f) it + 360f else it }

        val s = if (maxC < 1e-5f) 0f else delta / maxC
        out[0] = h
        out[1] = s
        out[2] = maxC
    }

    private fun hsvToArgb(h: Float, s: Float, v: Float): Int {
        val hue = ((h % 360f) + 360f) % 360f
        val c = v * s
        val x = c * (1f - abs((hue / 60f) % 2f - 1f))
        val m = v - c
        val (r1, g1, b1) = when {
            hue < 60f -> Triple(c, x, 0f)
            hue < 120f -> Triple(x, c, 0f)
            hue < 180f -> Triple(0f, c, x)
            hue < 240f -> Triple(0f, x, c)
            hue < 300f -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        val r = ((r1 + m).coerceIn(0f, 1f) * 255f).toInt()
        val g = ((g1 + m).coerceIn(0f, 1f) * 255f).toInt()
        val b = ((b1 + m).coerceIn(0f, 1f) * 255f).toInt()
        return (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    }
}

@Composable
fun rememberDynamicAccentColor(
    coverUrl: String?,
    enabled: Boolean,
    isDark: Boolean,
): Color {
    val context = LocalContext.current
    var extractedColor by remember { mutableStateOf(MussyPalette.Accent) }

    LaunchedEffect(coverUrl, enabled, isDark) {
        if (!enabled || coverUrl.isNullOrBlank()) {
            extractedColor = MussyPalette.Accent
            return@LaunchedEffect
        }
        ArtworkAccentExtractor.getCached(coverUrl, isDark)?.let { cached ->
            extractedColor = cached
            return@LaunchedEffect
        }
        val computed = withContext(Dispatchers.Default) {
            runCatching {
                val loader = SingletonImageLoader.get(context)
                val req = ImageRequest.Builder(context)
                    .data(coverUrl)
                    .size(48)
                    .allowHardware(false)
                    .build()
                val res = loader.execute(req) as? SuccessResult ?: return@runCatching null
                val rawBitmap = res.image.toBitmap()
                val swBitmap = if (rawBitmap.config == Bitmap.Config.ARGB_8888) {
                    rawBitmap
                } else {
                    rawBitmap.copy(Bitmap.Config.ARGB_8888, false)
                }
                val pixels = IntArray(swBitmap.width * swBitmap.height)
                swBitmap.getPixels(pixels, 0, swBitmap.width, 0, 0, swBitmap.width, swBitmap.height)
                if (swBitmap !== rawBitmap) swBitmap.recycle()
                ArtworkAccentExtractor.extractContrastSafeAccentArgb(pixels, isDark)?.let { Color(it) }
            }.getOrNull()
        } ?: MussyPalette.Accent

        ArtworkAccentExtractor.putCached(coverUrl, isDark, computed)
        extractedColor = computed
    }

    val target = if (enabled) extractedColor else MussyPalette.Accent
    val animated by animateColorAsState(
        targetValue = target,
        animationSpec = tween(durationMillis = 620),
        label = "mussyDynamicAccent",
    )
    return animated
}
