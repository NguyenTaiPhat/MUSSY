package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors

/**
 * Exact Compose port of the official Mussy logo (`src/components/brand/MussyLogo.tsx` & `public/logo.svg`):
 * 64x64 rounded dark/card tile with subtle warm coral radial glow and 4 asymmetric vertical equalizer bars.
 */
@Composable
fun MussyLogoMark(
    modifier: Modifier = Modifier,
    size: Dp = 32.dp,
    alwaysDarkTile: Boolean = false,
) {
    val colors = LocalMussyColors.current
    val useDarkTile = alwaysDarkTile || colors.isDark

    val tileStart = if (useDarkTile) Color(0xFF1A1A1E) else colors.bgCard
    val tileEnd = if (useDarkTile) Color(0xFF101012) else colors.bgRaised
    val borderColor = if (useDarkTile) Color(0x1FEDEDED) else colors.borderHairline
    val primaryBarStart = if (useDarkTile) Color(0xFFF5F5F7) else colors.textPrimary
    val primaryBarEnd = if (useDarkTile) Color(0xFFDADAE0) else colors.textPrimary
    val mutedBarColor = if (useDarkTile) Color(0xFF9E9EA6) else colors.textMuted

    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val s = w / 64f
        val tileCorner = CornerRadius(15f * s, 15f * s)

        // Tile gradient fill
        drawRoundRect(
            brush = Brush.verticalGradient(listOf(tileStart, tileEnd)),
            cornerRadius = tileCorner,
        )

        // Subtle coral radial glow at (42%, 34%), radius 48%
        drawRoundRect(
            brush = Brush.radialGradient(
                colors = listOf(Color(0x3DFF6B3D), Color.Transparent),
                center = Offset(w * 0.42f, h * 0.34f),
                radius = w * 0.50f,
            ),
            cornerRadius = tileCorner,
        )

        // Hairline border
        val strokeW = (1.5f * s).coerceAtLeast(1f)
        drawRoundRect(
            color = borderColor,
            topLeft = Offset(strokeW / 2f, strokeW / 2f),
            size = Size(w - strokeW, h - strokeW),
            cornerRadius = CornerRadius(14.25f * s, 14.25f * s),
            style = Stroke(width = strokeW),
        )

        val whiteBarBrush = Brush.verticalGradient(
            colors = listOf(primaryBarStart, primaryBarEnd),
            startY = 18f * s,
            endY = 48f * s,
        )
        val accentBarBrush = Brush.verticalGradient(
            colors = listOf(Color(0xFFFF8A5B), Color(0xFFFF5C2B)),
            startY = 14f * s,
            endY = 50f * s,
        )

        // Bar 1: x=13, y=21, w=6.5, h=23, rx=3.25
        drawRoundRect(
            brush = whiteBarBrush,
            topLeft = Offset(13f * s, 21f * s),
            size = Size(6.5f * s, 23f * s),
            cornerRadius = CornerRadius(3.25f * s, 3.25f * s),
        )

        // Bar 2 (Hero Coral Accent): x=23, y=14, w=7, h=36, rx=3.5
        drawRoundRect(
            brush = accentBarBrush,
            topLeft = Offset(23f * s, 14f * s),
            size = Size(7f * s, 36f * s),
            cornerRadius = CornerRadius(3.5f * s, 3.5f * s),
        )

        // Bar 3: x=34, y=22.5, w=6.5, h=23.5, rx=3.25
        drawRoundRect(
            brush = whiteBarBrush,
            topLeft = Offset(34f * s, 22.5f * s),
            size = Size(6.5f * s, 23.5f * s),
            cornerRadius = CornerRadius(3.25f * s, 3.25f * s),
        )

        // Bar 4: x=44.5, y=18.5, w=6, h=24.5, rx=3
        drawRoundRect(
            color = mutedBarColor,
            topLeft = Offset(44.5f * s, 18.5f * s),
            size = Size(6f * s, 24.5f * s),
            cornerRadius = CornerRadius(3f * s, 3f * s),
        )
    }
}

@Composable
fun MussyLogo(
    modifier: Modifier = Modifier,
    iconSize: Dp = 32.dp,
    compact: Boolean = false,
) {
    val colors = LocalMussyColors.current
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MussyLogoMark(size = iconSize)
        if (!compact) {
            Spacer(Modifier.width(10.dp))
            Text(
                text = "Mussy",
                style = MaterialTheme.typography.titleLarge.copy(
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = (-0.4).sp,
                ),
                color = colors.textPrimary,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}
