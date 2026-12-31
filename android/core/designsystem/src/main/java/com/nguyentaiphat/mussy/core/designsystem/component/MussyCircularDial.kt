package com.nguyentaiphat.mussy.core.designsystem.component

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Interactive 270-degree circular Hi-Fi studio rotary dial for opacity, blur, and DSP controls.
 * Set [showCardFrame] = false when placed inside an existing studio rack card to avoid nested boxes.
 */
@Composable
fun MussyCircularDial(
    label: String,
    value: Int,
    valueRange: IntRange,
    valueText: String,
    onValueChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    step: Int = 1,
    dialSize: Dp = 112.dp,
    bipolar: Boolean = false,
    showCardFrame: Boolean = true,
    enabled: Boolean = true,
) {
    val colors = LocalMussyColors.current
    val haptics = LocalHapticFeedback.current
    val currentVal by rememberUpdatedState(value)
    val latestOnChange by rememberUpdatedState(onValueChange)

    val span = (valueRange.last - valueRange.first).coerceAtLeast(1)
    val fraction = ((value - valueRange.first).toFloat() / span.toFloat()).coerceIn(0f, 1f)
    val activeAccent = if (enabled) colors.accent else colors.textMuted.copy(alpha = 0.45f)

    fun updateFromPoint(point: Offset, width: Int, height: Int) {
        val cx = width / 2f
        val cy = height / 2f
        val dx = point.x - cx
        val dy = point.y - cy
        var deg = (atan2(dy.toDouble(), dx.toDouble()) * 180.0 / PI).toFloat()
        if (deg < 0f) deg += 360f
        val rel = (deg - 135f + 360f) % 360f
        val mappedFraction = when {
            rel <= 270f -> rel / 270f
            rel < 315f -> 1f
            else -> 0f
        }
        val next = (valueRange.first + (mappedFraction * span).roundToInt()).coerceIn(valueRange)
        if (next != currentVal) {
            latestOnChange(next)
        }
    }

    val containerModifier = if (showCardFrame) {
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(colors.bgRaised)
            .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 12.dp)
    } else {
        modifier.padding(horizontal = 4.dp, vertical = 4.dp)
    }

    Column(
        modifier = containerModifier,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .size(dialSize)
                .pointerInput(valueRange) {
                    detectTapGestures { offset ->
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        updateFromPoint(offset, size.width, size.height)
                    }
                }
                .pointerInput(valueRange) {
                    detectDragGestures(
                        onDragStart = { offset -> updateFromPoint(offset, size.width, size.height) },
                        onDrag = { change, _ ->
                            change.consume()
                            updateFromPoint(change.position, size.width, size.height)
                        },
                    )
                },
            contentAlignment = Alignment.Center,
        ) {
            Canvas(modifier = Modifier.size(dialSize)) {
                val strokeW = 7.dp.toPx()
                val pad = strokeW + 7.dp.toPx()
                val arcSize = Size(size.width - pad * 2f, size.height - pad * 2f)
                val topLeft = Offset(pad, pad)
                val center = Offset(size.width / 2f, size.height / 2f)
                val radius = arcSize.width / 2f

                // Outer studio scale ticks (11 fine notches)
                val tickOff = colors.textMuted.copy(alpha = if (colors.isDark) 0.24f else 0.20f)
                for (i in 0..10) {
                    val t = i / 10f
                    val deg = 135f + t * 270f
                    val rad = deg * PI / 180.0
                    val innerR = radius + strokeW * 0.65f
                    val isMajor = i == 0 || i == 5 || i == 10
                    val outerR = innerR + if (isMajor) 4.dp.toPx() else 2.dp.toPx()
                    val lit = if (bipolar) {
                        (fraction >= 0.5f && t in 0.5f..fraction) || (fraction < 0.5f && t in fraction..0.5f)
                    } else {
                        t <= fraction
                    }
                    drawLine(
                        color = if (lit) activeAccent.copy(alpha = 0.72f) else tickOff,
                        start = Offset(center.x + (innerR * cos(rad)).toFloat(), center.y + (innerR * sin(rad)).toFloat()),
                        end = Offset(center.x + (outerR * cos(rad)).toFloat(), center.y + (outerR * sin(rad)).toFloat()),
                        strokeWidth = if (isMajor) 1.6.dp.toPx() else 1.1.dp.toPx(),
                        cap = StrokeCap.Round,
                    )
                }

                // Brushed studio inner knob cap with top sheen
                val innerDiscR = (radius - strokeW * 0.88f).coerceAtLeast(18f)
                drawCircle(
                    brush = Brush.verticalGradient(
                        colors = if (colors.isDark) {
                            listOf(Color(0xFF26262C), Color(0xFF151519))
                        } else {
                            listOf(Color(0xFFFFFFFF), Color(0xFFEBEBEF))
                        },
                        startY = center.y - innerDiscR,
                        endY = center.y + innerDiscR,
                    ),
                    radius = innerDiscR,
                    center = center,
                )
                drawCircle(
                    color = if (colors.isDark) Color.White.copy(alpha = 0.09f) else Color.Black.copy(alpha = 0.08f),
                    radius = innerDiscR,
                    center = center,
                    style = Stroke(width = 1.dp.toPx()),
                )

                // Recessed 270° background groove
                drawArc(
                    color = colors.textPrimary.copy(alpha = if (colors.isDark) 0.12f else 0.09f),
                    startAngle = 135f,
                    sweepAngle = 270f,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokeW, cap = StrokeCap.Round),
                )

                // Active coral sweep arc
                if (bipolar) {
                    val deltaSweep = (fraction - 0.5f) * 270f
                    if (abs(deltaSweep) > 0.5f) {
                        drawArc(
                            color = activeAccent,
                            startAngle = 270f,
                            sweepAngle = deltaSweep,
                            useCenter = false,
                            topLeft = topLeft,
                            size = arcSize,
                            style = Stroke(width = strokeW, cap = StrokeCap.Round),
                        )
                    }
                } else {
                    val sweep = 270f * fraction
                    if (sweep > 0.5f) {
                        drawArc(
                            brush = Brush.sweepGradient(
                                0.0f to activeAccent.copy(alpha = 0.85f),
                                0.55f to activeAccent,
                                1.0f to activeAccent,
                                center = center,
                            ),
                            startAngle = 135f,
                            sweepAngle = sweep,
                            useCenter = false,
                            topLeft = topLeft,
                            size = arcSize,
                            style = Stroke(width = strokeW, cap = StrokeCap.Round),
                        )
                    }
                }

                // Precision glowing rotary pointer dot riding on the track
                val tipRad = (135f + 270f * fraction) * PI / 180.0
                val thumbCenter = Offset(
                    x = center.x + (radius * cos(tipRad)).toFloat(),
                    y = center.y + (radius * sin(tipRad)).toFloat(),
                )
                drawCircle(
                    color = activeAccent.copy(alpha = 0.28f),
                    radius = 8.dp.toPx(),
                    center = thumbCenter,
                )
                drawCircle(
                    color = Color.White,
                    radius = 4.8.dp.toPx(),
                    center = thumbCenter,
                )
                drawCircle(
                    color = activeAccent,
                    radius = 4.8.dp.toPx(),
                    center = thumbCenter,
                    style = Stroke(width = 1.8.dp.toPx()),
                )
            }

            // Center tabular value readout
            Text(
                text = valueText,
                style = MussyMonoStyle.copy(
                    fontSize = if (dialSize >= 108.dp) 15.sp else 13.5.sp,
                    fontWeight = FontWeight.Bold,
                ),
                color = if (enabled) colors.textPrimary else colors.textMuted,
                maxLines = 1,
                softWrap = false,
            )
        }

        Spacer(Modifier.height(3.dp))

        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
            color = if (enabled) colors.textPrimary else colors.textSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )

        Spacer(Modifier.height(5.dp))

        // Sleek minimal +/- fine-tune steppers
        Row(
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(26.dp)
                    .clip(CircleShape)
                    .background(colors.textPrimary.copy(alpha = if (colors.isDark) 0.08f else 0.06f))
                    .clickable(enabled = value > valueRange.first) {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onValueChange((value - step).coerceIn(valueRange))
                    },
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Remove,
                    contentDescription = "Giảm",
                    tint = if (value > valueRange.first) colors.textPrimary else colors.textMuted.copy(alpha = 0.30f),
                    modifier = Modifier.size(14.dp),
                )
            }

            Box(
                modifier = Modifier
                    .size(26.dp)
                    .clip(CircleShape)
                    .background(colors.textPrimary.copy(alpha = if (colors.isDark) 0.08f else 0.06f))
                    .clickable(enabled = value < valueRange.last) {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onValueChange((value + step).coerceIn(valueRange))
                    },
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Add,
                    contentDescription = "Tăng",
                    tint = if (value < valueRange.last) colors.textPrimary else colors.textMuted.copy(alpha = 0.30f),
                    modifier = Modifier.size(14.dp),
                )
            }
        }
    }
}
