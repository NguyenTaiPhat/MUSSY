package com.nguyentaiphat.mussy.core.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.MussyThemeMode

val MussyMonoStyle = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Medium,
    fontSize = 12.sp,
    lineHeight = 16.sp,
    letterSpacing = 0.2.sp,
    fontFeatureSettings = "tnum",
)

val MussyBadgeStyle = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.SemiBold,
    fontSize = 11.sp,
    lineHeight = 14.sp,
    letterSpacing = 0.7.sp,
    fontFeatureSettings = "tnum",
)

private val MussyTypography = Typography(
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.4).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.25).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        letterSpacing = (-0.15).sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp,
    ),
)

@Composable
fun MussyTheme(
    mode: MussyThemeMode = MussyThemeMode.SYSTEM,
    appearance: AppearanceSettings = AppearanceSettings(themeMode = mode),
    hasAmbientBackdrop: Boolean = false,
    accentOverride: Color? = null,
    languageCode: String = "vi",
    content: @Composable () -> Unit,
) {
    val systemDark = isSystemInDarkTheme()
    val base = when (appearance.themeMode) {
        MussyThemeMode.DARK -> MussyPalette.Dark
        MussyThemeMode.OLED -> MussyPalette.Oled
        MussyThemeMode.LIGHT -> MussyPalette.Light
        MussyThemeMode.SYSTEM -> if (systemDark) MussyPalette.Dark else MussyPalette.Light
    }
    val colors = MussyPalette.applyAppearance(
        base = base,
        settings = appearance,
        hasAmbientBackdrop = hasAmbientBackdrop,
        accentOverride = accentOverride,
    )

    val materialScheme = if (colors.isDark) {
        darkColorScheme(
            primary = colors.accent,
            onPrimary = colors.accentInk,
            background = colors.bgCanvasSolid,
            onBackground = colors.textPrimary,
            surface = colors.bgCardSolid,
            onSurface = colors.textPrimary,
            surfaceVariant = colors.bgRaised,
            onSurfaceVariant = colors.textSecondary,
            outline = colors.borderHairline,
            error = colors.statusNegative,
        )
    } else {
        lightColorScheme(
            primary = colors.accent,
            onPrimary = colors.accentInk,
            background = colors.bgCanvasSolid,
            onBackground = colors.textPrimary,
            surface = colors.bgCardSolid,
            onSurface = colors.textPrimary,
            surfaceVariant = colors.bgRaised,
            onSurfaceVariant = colors.textSecondary,
            outline = colors.borderHairline,
            error = colors.statusNegative,
        )
    }

    val strings = if (languageCode == "en") MussyStringsEn else MussyStringsVi

    CompositionLocalProvider(
        LocalMussyColors provides colors,
        LocalMussyAppearance provides appearance,
        LocalMussyStrings provides strings,
    ) {
        MaterialTheme(
            colorScheme = materialScheme,
            typography = MussyTypography,
            content = content,
        )
    }
}
