package com.nguyentaiphat.mussy.feature.recap

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun RecapScreen(
    onBack: () -> Unit,
    onOpenArtist: (String) -> Unit,
    contentBottomPadding: Dp = 0.dp,
    viewModel: RecapViewModel = hiltViewModel(),
) {
    val summary by viewModel.summary.collectAsStateWithLifecycle()
    val range by viewModel.selectedRange.collectAsStateWithLifecycle()
    val isExporting by viewModel.isExporting.collectAsStateWithLifecycle()
    val exportBanner by viewModel.exportBanner.collectAsStateWithLifecycle()
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val context = LocalContext.current

    LaunchedEffect(exportBanner) {
        if (exportBanner != null) {
            delay(3_200L)
            viewModel.dismissBanner()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = 8.dp),
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = if (isEn) "Back" else "Quay lại",
                    tint = colors.textPrimary,
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Recap Studio",
                    style = MaterialTheme.typography.headlineMedium,
                    color = colors.textPrimary,
                )
                Text(
                    text = if (isEn) "Listening Stats · Sound DNA · PNG Story" else "Thống kê nghe nhạc · Sound DNA · Xuất ảnh PNG",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.textMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (isExporting) {
                Box(modifier = Modifier.padding(end = 14.dp)) {
                    MussyPulseLoader(color = colors.accent, barWidth = 3.dp, maxHeight = 16.dp)
                }
            }
        }

        // Borderless coral range tabs (matching Mussy filter convention)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            listOf(
                RecapRange.LAST_7_DAYS to (if (isEn) "7 Days" else "7 ngày qua"),
                RecapRange.LAST_30_DAYS to (if (isEn) "30 Days" else "30 ngày qua"),
                RecapRange.ALL_TIME to (if (isEn) "All Time" else "Tất cả"),
            ).forEach { (r, label) ->
                val selected = range == r
                Column(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { viewModel.selectRange(r) }
                        .padding(vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.titleSmall.copy(
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        ),
                        color = if (selected) colors.accent else colors.textSecondary,
                    )
                    Spacer(Modifier.height(4.dp))
                    Box(
                        modifier = Modifier
                            .width(24.dp)
                            .height(2.5.dp)
                            .clip(CircleShape)
                            .background(if (selected) colors.accent else Color.Transparent),
                    )
                }
            }
        }

        exportBanner?.let { msg ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.accent.copy(alpha = 0.16f))
                    .border(1.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Icons.Rounded.AutoAwesome, null, tint = colors.accent, modifier = Modifier.size(16.dp))
                Text(
                    text = msg,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.textPrimary,
                )
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // 1. Hero Sound DNA Archetype + Export PNG Story Actions
            item(key = "recap_hero") {
                val dna = summary.soundDna
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(
                            Brush.linearGradient(
                                colors = listOf(
                                    colors.accent.copy(alpha = if (colors.isDark) 0.22f else 0.13f),
                                    colors.bgCard,
                                ),
                            ),
                        )
                        .border(1.dp, colors.accent.copy(alpha = 0.34f), RoundedCornerShape(20.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "SOUND DNA",
                            style = MussyBadgeStyle.copy(letterSpacing = 0.8.sp),
                            color = colors.accent,
                        )
                        Text(
                            text = dna.eqLabel,
                            style = MussyMonoStyle.copy(fontSize = 11.sp),
                            color = colors.textSecondary,
                        )
                    }

                    Text(
                        text = if (isEn) dna.archetypeEn else dna.archetypeVi,
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                        color = colors.textPrimary,
                    )
                    Text(
                        text = if (isEn) dna.subtitleEn else dna.subtitleVi,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textSecondary,
                    )

                    // Sound DNA 5-Axis Radar + Axis Breakdown
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        SoundDnaRadarCanvas(
                            scores = dna.axes,
                            accent = colors.accent,
                            gridColor = colors.textMuted.copy(alpha = 0.25f),
                            modifier = Modifier.size(136.dp),
                        )
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            val labels = if (isEn) {
                                listOf("Sub-Bass", "Vocals", "Detail", "Energy", "Late Night")
                            } else {
                                listOf("Dải trầm", "Giọng hát", "Chi tiết", "Năng lượng", "Cú đêm")
                            }
                            labels.zip(dna.axes).forEach { (lbl, score) ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Text(
                                        text = lbl,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.textSecondary,
                                        modifier = Modifier.width(66.dp),
                                        maxLines = 1,
                                    )
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(5.dp)
                                            .clip(CircleShape)
                                            .background(colors.textPrimary.copy(alpha = 0.10f)),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth(score.coerceIn(0.1f, 1f))
                                                .height(5.dp)
                                                .clip(CircleShape)
                                                .background(colors.accent),
                                        )
                                    }
                                    Text(
                                        text = "${(score * 100).toInt()}%",
                                        style = MussyMonoStyle.copy(fontSize = 10.sp),
                                        color = colors.textMuted,
                                    )
                                }
                            }
                        }
                    }

                    // Export & Share 1080×1920 PNG Story buttons
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.ctaPrimaryBg)
                                .clickable(enabled = !isExporting) { viewModel.sharePoster(context, isEn) }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.Share, null, tint = colors.ctaPrimaryInk, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (isEn) "Share Story PNG" else "Chia sẻ Story PNG",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.ctaPrimaryInk,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(colors.bgCardSolid)
                                .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                .clickable(enabled = !isExporting) { viewModel.savePosterToGallery(isEn) }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.Download, null, tint = colors.textPrimary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (isEn) "Save to Gallery" else "Lưu ảnh PNG",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            // 2. 2×2 Listening KPIs
            item(key = "recap_kpis") {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        RecapKpiTile(
                            label = if (isEn) "Listening Time" else "Tổng thời gian nghe",
                            value = RecapAnalytics.formatDurationCompact(summary.totalListenedSec, isEn),
                            highlight = true,
                            modifier = Modifier.weight(1f),
                        )
                        RecapKpiTile(
                            label = if (isEn) "Total Plays" else "Lượt phát",
                            value = "${summary.totalPlays}",
                            highlight = false,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        RecapKpiTile(
                            label = if (isEn) "Unique Artists" else "Nghệ sĩ đã nghe",
                            value = "${summary.uniqueArtists}",
                            highlight = false,
                            modifier = Modifier.weight(1f),
                        )
                        RecapKpiTile(
                            label = if (isEn) "Peak Hour" else "Khung giờ vàng",
                            value = RecapAnalytics.formatHourLabel(summary.peakHour),
                            highlight = false,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            // 3. 24-Hour Listening Rhythm Bar Chart
            item(key = "recap_rhythm") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(colors.bgCard)
                        .border(1.dp, colors.borderHairline, RoundedCornerShape(18.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (isEn) "24-Hour Listening Rhythm" else "Nhịp nghe nhạc 24 giờ",
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        if (summary.sponsorBlockSavedSec > 0) {
                            Text(
                                text = if (isEn) "SponsorBlock -${summary.sponsorBlockSavedSec}s" else "SponsorBlock tiết kiệm ${summary.sponsorBlockSavedSec}s",
                                style = MussyMonoStyle.copy(fontSize = 10.5.sp),
                                color = colors.accent,
                            )
                        }
                    }

                    HourlyBarChart(
                        hourlyCounts = summary.hourlyCounts,
                        peakHour = summary.peakHour,
                        accent = colors.accent,
                        barIdle = colors.textPrimary.copy(alpha = 0.14f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(82.dp),
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        listOf("00h", "06h", "12h", "18h", "23h").forEach { lbl ->
                            Text(lbl, style = MussyMonoStyle.copy(fontSize = 10.sp), color = colors.textMuted)
                        }
                    }
                }
            }

            // 4. Top Artists Carousel
            if (summary.topArtists.isNotEmpty()) {
                item(key = "recap_artists_header") {
                    Text(
                        text = if (isEn) "Top Artists" else "Nghệ sĩ nghe nhiều nhất",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                    )
                }
                item(key = "recap_artists_row") {
                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        itemsIndexed(summary.topArtists, key = { _, a -> a.artistName }) { idx, artist ->
                            Column(
                                modifier = Modifier
                                    .width(106.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
                                    .clickable { onOpenArtist(artist.artistName) }
                                    .padding(10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(64.dp)
                                        .clip(CircleShape)
                                        .background(colors.bgRaised),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (!artist.coverUrl.isNullOrBlank()) {
                                        AsyncImage(
                                            model = artist.coverUrl,
                                            contentDescription = artist.artistName,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize(),
                                        )
                                    } else {
                                        Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted)
                                    }
                                }
                                Text(
                                    text = "#${idx + 1} ${artist.artistName}",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = if (isEn) "${artist.playCount} plays" else "${artist.playCount} lượt",
                                    style = MussyMonoStyle.copy(fontSize = 10.5.sp),
                                    color = colors.accent,
                                )
                            }
                        }
                    }
                }
            }

            // 5. Top Tracks List (1-tap play)
            item(key = "recap_tracks_header") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (isEn) "Top Tracks" else "Bài hát yêu thích nhất",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.textPrimary,
                    )
                    if (summary.usingFallbackLibrary) {
                        Text(
                            text = if (isEn) "Based on library" else "Tổng hợp từ thư viện",
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.textMuted,
                        )
                    }
                }
            }

            if (summary.topTracks.isEmpty()) {
                item(key = "recap_empty") {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(colors.bgCard)
                            .border(1.dp, colors.borderHairline, RoundedCornerShape(16.dp))
                            .padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted, modifier = Modifier.size(30.dp))
                        Text(
                            text = if (isEn) "No listening history yet" else "Chưa có lịch sử nghe nhạc",
                            style = MaterialTheme.typography.titleSmall,
                            color = colors.textPrimary,
                        )
                        Text(
                            text = if (isEn) "Play a few tracks and your Sound DNA & charts will light up here." else "Nghe vài bài hát để mở khóa Sound DNA và biểu đồ nghe nhạc của bạn.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                }
            } else {
                itemsIndexed(summary.topTracks, key = { idx, t -> "${t.trackId}_$idx" }) { idx, track ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(colors.bgCard)
                            .border(1.dp, colors.borderHairline, RoundedCornerShape(14.dp))
                            .clickable { viewModel.playTopTrack(track) }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            text = "%02d".format(idx + 1),
                            style = MussyMonoStyle.copy(fontWeight = FontWeight.Bold, fontSize = 13.sp),
                            color = if (idx < 3) colors.accent else colors.textMuted,
                            modifier = Modifier.width(24.dp),
                        )
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.bgRaised),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (!track.coverUrl.isNullOrBlank()) {
                                AsyncImage(
                                    model = track.coverUrl,
                                    contentDescription = track.title,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize(),
                                )
                            } else {
                                Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted, modifier = Modifier.size(18.dp))
                            }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = track.title,
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = track.artistName,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Text(
                            text = if (isEn) "${track.playCount}x" else "${track.playCount} lượt",
                            style = MussyMonoStyle.copy(fontSize = 11.sp),
                            color = colors.textMuted,
                        )
                        Icon(
                            imageVector = Icons.Rounded.PlayArrow,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }

            item(key = "recap_bottom_spacer") {
                Spacer(Modifier.height(contentBottomPadding + 24.dp))
            }
        }
    }
}

@Composable
private fun RecapKpiTile(
    label: String,
    value: String,
    highlight: Boolean,
    modifier: Modifier = Modifier,
) {
    val colors = LocalMussyColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(colors.bgCard)
            .border(1.dp, if (highlight) colors.accent.copy(alpha = 0.35f) else colors.borderHairline, RoundedCornerShape(16.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = colors.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
            color = if (highlight) colors.accent else colors.textPrimary,
            maxLines = 1,
        )
    }
}

@Composable
private fun SoundDnaRadarCanvas(
    scores: List<Float>,
    accent: Color,
    gridColor: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val radius = (minOf(size.width, size.height) * 0.44f).coerceAtLeast(10f)
        val sides = scores.size.coerceAtLeast(3)

        fun vertex(index: Int, frac: Float): Offset {
            val angle = -PI / 2.0 + (2.0 * PI * index / sides)
            return Offset(
                x = cx + (radius * frac * cos(angle)).toFloat(),
                y = cy + (radius * frac * sin(angle)).toFloat(),
            )
        }

        // 3 concentric web rings
        listOf(0.35f, 0.68f, 1.0f).forEach { ring ->
            val p = Path().apply {
                for (i in 0 until sides) {
                    val v = vertex(i, ring)
                    if (i == 0) moveTo(v.x, v.y) else lineTo(v.x, v.y)
                }
                close()
            }
            drawPath(p, color = gridColor, style = Stroke(width = 1.dp.toPx()))
        }
        // Spokes
        for (i in 0 until sides) {
            drawLine(gridColor, Offset(cx, cy), vertex(i, 1f), strokeWidth = 1.dp.toPx())
        }

        // Sound DNA polygon
        val poly = Path().apply {
            for (i in 0 until sides) {
                val v = vertex(i, scores[i].coerceIn(0.15f, 1f))
                if (i == 0) moveTo(v.x, v.y) else lineTo(v.x, v.y)
            }
            close()
        }
        drawPath(poly, color = accent.copy(alpha = 0.24f))
        drawPath(poly, color = accent, style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round))
        for (i in 0 until sides) {
            val v = vertex(i, scores[i].coerceIn(0.15f, 1f))
            drawCircle(color = Color.White, radius = 3.dp.toPx(), center = v)
            drawCircle(color = accent, radius = 1.8.dp.toPx(), center = v)
        }
    }
}

@Composable
private fun HourlyBarChart(
    hourlyCounts: List<Int>,
    peakHour: Int,
    accent: Color,
    barIdle: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        if (hourlyCounts.isEmpty()) return@Canvas
        val maxVal = hourlyCounts.maxOrNull()?.coerceAtLeast(1) ?: 1
        val count = hourlyCounts.size
        val gap = 3.dp.toPx()
        val barW = ((size.width - gap * (count - 1)) / count).coerceAtLeast(2f)
        for (i in 0 until count) {
            val frac = (hourlyCounts[i].toFloat() / maxVal.toFloat()).coerceIn(0.08f, 1f)
            val barH = size.height * frac
            val left = i * (barW + gap)
            drawRoundRect(
                color = if (i == peakHour && hourlyCounts[i] > 0) accent else barIdle,
                topLeft = Offset(left, size.height - barH),
                size = Size(barW, barH),
                cornerRadius = CornerRadius(barW / 2f, barW / 2f),
            )
        }
    }
}
