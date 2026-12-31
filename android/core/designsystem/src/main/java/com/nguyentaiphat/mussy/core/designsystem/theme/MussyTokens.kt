package com.nguyentaiphat.mussy.core.designsystem.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.SurfaceStyle

@Immutable
data class MussyColors(
    val bgRail: Color,
    val bgCanvas: Color,
    val bgCanvasSolid: Color,
    val bgCard: Color,
    val bgCardSolid: Color,
    val bgRaised: Color,
    val borderHairline: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val ctaPrimaryBg: Color,
    val ctaPrimaryInk: Color,
    val accent: Color,
    val accentInk: Color,
    val statusPositive: Color,
    val statusNegative: Color,
    val isDark: Boolean,
    val surfaceAlpha: Float,
    val effectiveBlurDp: Int,
)

object MussyPalette {
    val Accent = Color(0xFFFF6B3D)
    val AccentInk = Color(0xFF12110F)

    val Dark = MussyColors(
        bgRail = Color(0xFF0F0F10),
        bgCanvas = Color(0xFF141415),
        bgCanvasSolid = Color(0xFF141415),
        bgCard = Color(0xFF19191B),
        bgCardSolid = Color(0xFF19191B),
        bgRaised = Color(0xFF232325),
        borderHairline = Color(0x18EDEDED),
        textPrimary = Color(0xFFEDEDED),
        textSecondary = Color(0xFFA1A1A6),
        textMuted = Color(0xFF85858B),
        ctaPrimaryBg = Color(0xFFEDEDED),
        ctaPrimaryInk = Color(0xFF141415),
        accent = Accent,
        accentInk = AccentInk,
        statusPositive = Color(0xFF4CC38A),
        statusNegative = Color(0xFFE5484D),
        isDark = true,
        surfaceAlpha = 0.72f,
        effectiveBlurDp = 16,
    )

    val Oled = Dark.copy(
        bgRail = Color(0xFF000000),
        bgCanvas = Color(0xFF000000),
        bgCanvasSolid = Color(0xFF000000),
        bgCard = Color(0xFF0D0D0F),
        bgCardSolid = Color(0xFF0D0D0F),
        bgRaised = Color(0xFF161618),
        borderHairline = Color(0x1FEDEDED),
        textPrimary = Color(0xFFF5F5F5),
        textMuted = Color(0xFF7E7E85),
    )

    val Light = MussyColors(
        bgRail = Color(0xFFF4F4F5),
        bgCanvas = Color(0xFFFAFAFA),
        bgCanvasSolid = Color(0xFFFAFAFA),
        bgCard = Color(0xFFFFFFFF),
        bgCardSolid = Color(0xFFFFFFFF),
        bgRaised = Color(0xFFF0F0F3),
        borderHairline = Color(0x18171717),
        textPrimary = Color(0xFF171717),
        textSecondary = Color(0xFF525252),
        textMuted = Color(0xFF737373),
        ctaPrimaryBg = Color(0xFF171717),
        ctaPrimaryInk = Color(0xFFFAFAFA),
        accent = Accent,
        accentInk = AccentInk,
        statusPositive = Color(0xFF16A34A),
        statusNegative = Color(0xFFDC2626),
        isDark = false,
        surfaceAlpha = 0.72f,
        effectiveBlurDp = 16,
    )

    /**
     * Applies Desktop Appearance Studio translucency rules (`glass`, `frosted`, `outline`, `matte` + `surfaceOpacity`)
     * to both Dark/OLED and Light palettes.
     */
    fun applyAppearance(
        base: MussyColors,
        settings: AppearanceSettings,
        hasAmbientBackdrop: Boolean,
        accentOverride: Color? = null,
    ): MussyColors {
        val rawOpacity = settings.surfaceOpacity.coerceIn(15, 100) / 100f
        val computedAlpha = when (settings.surfaceStyle) {
            SurfaceStyle.MATTE -> (rawOpacity + 0.38f).coerceIn(0.88f, 1.0f)
            SurfaceStyle.OUTLINE -> (rawOpacity * 0.34f).coerceIn(0.10f, 0.48f)
            SurfaceStyle.FROSTED -> (rawOpacity + 0.08f).coerceIn(0.26f, 0.90f)
            SurfaceStyle.GLASS -> rawOpacity.coerceIn(0.18f, 0.96f)
        }
        val blurDp = when (settings.surfaceStyle) {
            SurfaceStyle.MATTE -> 0
            SurfaceStyle.FROSTED -> (settings.surfaceBlur * 1.35f).toInt().coerceAtMost(32)
            SurfaceStyle.OUTLINE -> (settings.surfaceBlur * 0.65f).toInt().coerceAtLeast(0)
            SurfaceStyle.GLASS -> settings.surfaceBlur
        }
        val borderAlpha = when (settings.surfaceStyle) {
            SurfaceStyle.FROSTED -> if (base.isDark) 0.18f else 0.16f
            SurfaceStyle.OUTLINE -> if (base.isDark) 0.22f else 0.20f
            SurfaceStyle.MATTE -> if (base.isDark) 0.10f else 0.10f
            SurfaceStyle.GLASS -> if (base.isDark) 0.13f else 0.12f
        }
        val borderBase = if (base.isDark) Color.White else Color.Black

        val translucentActive = settings.backgroundMode != BackgroundMode.SOLID && hasAmbientBackdrop
        val effectiveCardAlpha = if (translucentActive) computedAlpha else {
            // Even without an ambient track cover, let lower surfaceOpacity subtly blend cards into canvas
            (computedAlpha + 0.18f).coerceIn(0.45f, 1f)
        }
        val railAlpha = if (translucentActive) {
            (computedAlpha + 0.24f).coerceIn(0.78f, 0.95f)
        } else {
            0.96f
        }

        val resolvedAccent = accentOverride ?: base.accent
        val resolvedAccentInk = if (accentOverride != null) {
            ArtworkAccentExtractor.idealInkFor(accentOverride.toArgb())
        } else {
            base.accentInk
        }

        return base.copy(
            bgCanvas = if (translucentActive) Color.Transparent else base.bgCanvasSolid,
            bgRail = base.bgRail.copy(alpha = railAlpha),
            bgCard = base.bgCardSolid.copy(alpha = effectiveCardAlpha),
            bgRaised = base.bgRaised.copy(alpha = (effectiveCardAlpha + 0.10f).coerceIn(0.28f, 0.96f)),
            borderHairline = borderBase.copy(alpha = borderAlpha),
            accent = resolvedAccent,
            accentInk = resolvedAccentInk,
            surfaceAlpha = computedAlpha,
            effectiveBlurDp = blurDp,
        )
    }
}

val LocalMussyColors = staticCompositionLocalOf { MussyPalette.Dark }
val LocalMussyAppearance = staticCompositionLocalOf { AppearanceSettings() }
