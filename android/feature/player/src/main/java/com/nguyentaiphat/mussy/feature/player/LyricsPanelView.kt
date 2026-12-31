package com.nguyentaiphat.mussy.feature.player

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.BluetoothAudio
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nguyentaiphat.mussy.core.designsystem.component.MussyPulseLoader
import com.nguyentaiphat.mussy.core.designsystem.component.MussySheetSystemBars
import com.nguyentaiphat.mussy.core.designsystem.component.TrackListSkeleton
import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyStrings
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyBadgeStyle
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyMonoStyle
import com.nguyentaiphat.mussy.core.lyrics.LrcParser
import com.nguyentaiphat.mussy.core.lyrics.LyricsSyncEngine
import com.nguyentaiphat.mussy.core.model.LyricsCandidate
import com.nguyentaiphat.mussy.core.model.LyricsFormat
import com.nguyentaiphat.mussy.core.model.LyricsPayload
import com.nguyentaiphat.mussy.core.model.LyricsSyncBadge
import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import com.nguyentaiphat.mussy.core.model.Track
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun LyricsPanelView(
    track: Track,
    payload: LyricsPayload?,
    isLoading: Boolean,
    isPlaying: Boolean,
    positionMs: Long,
    candidates: List<LyricsCandidate>,
    isSearchingCandidates: Boolean,
    onSeekTo: (Long) -> Unit,
    onAdjustOffset: (Float) -> Unit,
    onResetOffset: () -> Unit,
    onSearchCandidates: (title: String, artist: String) -> Unit,
    onApplyCandidate: (LyricsCandidate) -> Unit,
    onSaveCustomLyrics: (String) -> Unit,
    onClearCustomLyrics: () -> Unit,
    modifier: Modifier = Modifier,
    durationMs: Long = 0L,
    btLatencyMs: Int = 0,
    onAnchorLine: ((lineTimeMs: Long, currentPositionMs: Long) -> Unit)? = null,
    onRefreshLyrics: (() -> Unit)? = null,
    playbackSpeed: Float = 1f,
    isPageVisible: Boolean = true,
) {
    val colors = LocalMussyColors.current
    val strings = LocalMussyStrings.current
    val isEn = strings.langCode == "en"
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var showMatchSheet by remember { mutableStateOf(false) }
    var showPasteSheet by remember { mutableStateOf(false) }
    var anchorTargetLine by remember(track.id) { mutableStateOf<SyncedLyricLine?>(null) }

    // 60fps smooth interpolated playback clock (speed-aware, immune to clock-source jitter)
    var smoothPositionMs by remember(track.id) { mutableLongStateOf(positionMs) }
    LaunchedEffect(positionMs, isPlaying, playbackSpeed, track.id) {
        smoothPositionMs = positionMs
        if (!isPlaying) return@LaunchedEffect
        val anchorPosMs = positionMs
        val rate = playbackSpeed.coerceIn(0.25f, 3f)
        var firstFrameNanos = -1L
        while (true) {
            withFrameNanos { frameNanos ->
                if (firstFrameNanos < 0L) firstFrameNanos = frameNanos
                val elapsedMs = (((frameNanos - firstFrameNanos) / 1_000_000.0) * rate).toLong()
                smoothPositionMs = (anchorPosMs + elapsedMs).coerceAtLeast(0L)
            }
        }
    }

    if (showMatchSheet) {
        var queryTitle by remember(track.id) { mutableStateOf(track.title) }
        var queryArtist by remember(track.id) { mutableStateOf(track.artistName) }

        LaunchedEffect(showMatchSheet) {
            onSearchCandidates(queryTitle, queryArtist)
        }

        ModalBottomSheet(
            onDismissRequest = { showMatchSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = colors.bgCardSolid,
            contentColor = colors.textPrimary,
            scrimColor = Color.Black.copy(alpha = 0.62f),
        ) {
            MussySheetSystemBars()
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 18.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = strings.matchLyrics,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                OutlinedTextField(
                    value = queryTitle,
                    onValueChange = { queryTitle = it },
                    label = { Text(strings.songTitleHint) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = queryArtist,
                    onValueChange = { queryArtist = it },
                    label = { Text(strings.artistNameHint) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.accent)
                            .clickable { onSearchCandidates(queryTitle, queryArtist) }
                            .padding(horizontal = 14.dp, vertical = 9.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Rounded.Search, null, tint = colors.accentInk, modifier = Modifier.size(16.dp))
                            Text(
                                text = strings.searchLyricsAction,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accentInk,
                            )
                        }
                    }
                }

                if (isSearchingCandidates) {
                    TrackListSkeleton(count = 4)
                } else if (candidates.isEmpty()) {
                    Text(
                        text = strings.noSyncedLyrics,
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.textMuted,
                        modifier = Modifier.padding(vertical = 16.dp),
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(280.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(candidates, key = { it.id }) { cand ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(12.dp))
                                    .clickable {
                                        onApplyCandidate(cand)
                                        showMatchSheet = false
                                    }
                                    .padding(12.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Text(
                                        text = cand.title,
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = colors.textPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f),
                                    )
                                    val badge = when {
                                        cand.hasWordTiming -> "YRC · KARAOKE"
                                        cand.format == LyricsFormat.LRC -> "LRC"
                                        else -> "PLAIN"
                                    }
                                    Text(
                                        text = badge,
                                        style = MussyBadgeStyle,
                                        color = if (cand.hasWordTiming) colors.accent else colors.textSecondary,
                                    )
                                }
                                Text(
                                    text = buildString {
                                        append(cand.artist)
                                        if (cand.durationSec > 0) {
                                            append(" · ")
                                            append(formatDurationMs(cand.durationSec * 1000L))
                                        }
                                        append(" · ")
                                        append(cand.source.uppercase(Locale.ROOT))
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (cand.preview.isNotBlank()) {
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = cand.preview,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.textSecondary,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }

    if (showPasteSheet) {
        val initialDraft = remember(payload) {
            payload?.plainText.orEmpty()
        }
        var draftText by remember(track.id, initialDraft) { mutableStateOf(initialDraft) }

        ModalBottomSheet(
            onDismissRequest = { showPasteSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = colors.bgCardSolid,
            contentColor = colors.textPrimary,
            scrimColor = Color.Black.copy(alpha = 0.62f),
        ) {
            MussySheetSystemBars()
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 18.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = if (payload?.isCustom == true) strings.editPastedLyrics else strings.pasteLyrics,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.textPrimary,
                )
                OutlinedTextField(
                    value = draftText,
                    onValueChange = { draftText = it },
                    placeholder = { Text(strings.pasteLyricsHint) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(220.dp),
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (payload?.isCustom == true) {
                        TextButton(
                            onClick = {
                                onClearCustomLyrics()
                                showPasteSheet = false
                            },
                        ) {
                            Text(strings.clearCustomLyrics, color = colors.statusNegative)
                        }
                    } else {
                        Spacer(Modifier.width(1.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = { showPasteSheet = false }) {
                            Text(strings.cancel, color = colors.textSecondary)
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.accent)
                                .clickable {
                                    onSaveCustomLyrics(draftText)
                                    showPasteSheet = false
                                }
                                .padding(horizontal = 16.dp, vertical = 9.dp),
                        ) {
                            Text(
                                text = strings.saveLyrics,
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.accentInk,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }

    Column(
        modifier = modifier.fillMaxSize(),
    ) {
        // Studio Lyrics Toolbar (sync quality badge + BT latency indicator + refresh / match / paste)
        val offsetSec = payload?.offsetSec ?: 0f
        val autoOffsetSec = payload?.autoOffsetSec ?: 0f
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            // Left: Clear sync quality badge + live Bluetooth latency chip
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.weight(1f),
            ) {
                val statusLabel = when {
                    payload == null || !payload.found -> strings.lyrics
                    payload.isCustom -> strings.customLyricsBadge
                    payload.syncBadge == LyricsSyncBadge.MV_AUTO_SYNCED ->
                        if (isEn) String.format(Locale.US, "MV AUTO %+.1fs", autoOffsetSec)
                        else String.format(Locale.US, "BÙ MV %+.1fs", autoOffsetSec)
                    payload.syncBadge == LyricsSyncBadge.SPEED_SCALED ->
                        String.format(Locale.US, "SPEED %.2f×", payload.timeScale)
                    payload.syncBadge == LyricsSyncBadge.VIDEO_EXACT -> when (payload.sourceProvider) {
                        "ytm_timed" -> "YTM SYNC"
                        "simpmusic" -> "SIMPMUSIC"
                        else -> if (isEn) "VIDEO SYNC" else "KHỚP VIDEO"
                    }
                    payload.syncBadge == LyricsSyncBadge.CAPTIONS ->
                        if (isEn) "VIDEO CC" else "PHỤ ĐỀ CC"
                    payload.syncBadge == LyricsSyncBadge.DURATION_EXACT ->
                        if (isEn) "EXACT SYNC" else "KHỚP NHỊP"
                    payload.sourceProvider.isNotBlank() -> payload.sourceProvider.uppercase(Locale.ROOT)
                    else -> strings.lyrics
                }
                val highlightBadge = payload?.syncBadge in setOf(
                    LyricsSyncBadge.VIDEO_EXACT,
                    LyricsSyncBadge.DURATION_EXACT,
                    LyricsSyncBadge.MV_AUTO_SYNCED,
                    LyricsSyncBadge.SPEED_SCALED,
                )
                Text(
                    text = statusLabel,
                    style = MussyBadgeStyle,
                    color = if (highlightBadge) colors.accent else colors.textMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 4.dp),
                )
                if (btLatencyMs > 0 && payload?.found == true && payload.syncedLines.isNotEmpty()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(colors.bgCard.copy(alpha = 0.65f))
                            .padding(horizontal = 5.dp, vertical = 2.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.BluetoothAudio,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(11.dp),
                        )
                        Text(
                            text = "−${btLatencyMs}ms",
                            style = MussyMonoStyle.copy(fontSize = 10.sp),
                            color = colors.textSecondary,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }

            // Right: Refresh, Match & Paste borderless controls
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (onRefreshLyrics != null && !isLoading) {
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                            .clickable(onClick = onRefreshLyrics),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = if (isEn) "Reload lyrics" else "Tải lại lời",
                            tint = colors.textSecondary,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { showMatchSheet = true }
                        .padding(horizontal = 4.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(Icons.Rounded.Search, null, tint = colors.accent, modifier = Modifier.size(15.dp))
                    Text(
                        text = strings.matchLyrics,
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.accent,
                    )
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { showPasteSheet = true }
                        .padding(horizontal = 4.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(Icons.Rounded.Edit, null, tint = colors.textSecondary, modifier = Modifier.size(14.dp))
                    Text(
                        text = if (payload?.isCustom == true) strings.editPastedLyrics else strings.pasteLyrics,
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.textSecondary,
                    )
                }
            }
        }

        // Precision sync offset bar (±0.5s & ±0.1s fine steps + 1-Tap Anchor Sync hint)
        if (payload?.found == true && payload.syncedLines.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 6.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = strings.syncOffset,
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.textMuted,
                    )
                    listOf(
                        -0.5f to "−0.5",
                        -0.1f to "−0.1",
                    ).forEach { (delta, label) ->
                        Text(
                            text = label,
                            style = MussyMonoStyle.copy(fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold),
                            color = colors.textSecondary,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { onAdjustOffset(delta) }
                                .padding(horizontal = 5.dp, vertical = 3.dp),
                        )
                    }
                    Text(
                        text = String.format(Locale.US, "%+.2fs", payload.totalOffsetSec),
                        style = MussyMonoStyle.copy(fontSize = 12.sp, fontWeight = FontWeight.Bold),
                        color = if (abs(payload.totalOffsetSec) > 0.04f) colors.accent else colors.textPrimary,
                    )
                    listOf(
                        0.1f to "+0.1",
                        0.5f to "+0.5",
                    ).forEach { (delta, label) ->
                        Text(
                            text = label,
                            style = MussyMonoStyle.copy(fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold),
                            color = colors.textSecondary,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { onAdjustOffset(delta) }
                                .padding(horizontal = 5.dp, vertical = 3.dp),
                        )
                    }
                    if (abs(offsetSec) > 0.04f) {
                        Icon(
                            imageVector = Icons.Rounded.RestartAlt,
                            contentDescription = strings.resetDefault,
                            tint = colors.accent,
                            modifier = Modifier
                                .size(18.dp)
                                .clip(CircleShape)
                                .clickable(onClick = onResetOffset),
                        )
                    }
                }
                if (onAnchorLine != null) {
                    Text(
                        text = if (isEn) {
                            "Tap a line to seek · Long-press the line being sung to lock beat instantly"
                        } else {
                            "Chạm câu để tua · Nhấn giữ câu đang hát để khớp nhịp 1 chạm"
                        },
                        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp),
                        color = colors.textMuted.copy(alpha = 0.78f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }

        // Main Lyrics Content Area
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
        ) {
            when {
                isLoading -> {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        MussyPulseLoader(color = colors.accent, barWidth = 4.dp, maxHeight = 26.dp)
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = strings.loadingLyrics,
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.textSecondary,
                        )
                    }
                }

                payload?.isInstrumental == true -> {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(Icons.Rounded.MusicNote, null, tint = colors.accent, modifier = Modifier.size(40.dp))
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = strings.instrumentalTrack,
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = strings.instrumentalTrackDesc,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                    }
                }

                payload?.found == true && payload.syncedLines.isNotEmpty() -> {
                    val lines = payload.syncedLines
                    val totalOffsetMs = (payload.totalOffsetSec * 1000f).toLong() + btLatencyMs.toLong()
                    val activeIndex by remember(lines, totalOffsetMs) {
                        derivedStateOf {
                            LrcParser.findActiveLyricIndex(lines, smoothPositionMs - totalOffsetMs)
                        }
                    }
                    val listState = rememberLazyListState()
                    val isUserDragging by listState.interactionSource.collectIsDraggedAsState()
                    var autoScrollPaused by remember(track.id) { mutableStateOf(false) }
                    var userDragEpoch by remember(track.id) { mutableIntStateOf(0) }
                    var viewportHeightPx by remember { mutableIntStateOf(0) }
                    var didInitialSnap by remember(track.id, lines.size) { mutableStateOf(false) }

                    // Pause auto-scroll ONLY on actual user finger drag (never on programmatic animateScrollToItem!)
                    LaunchedEffect(isUserDragging) {
                        if (isUserDragging) {
                            autoScrollPaused = true
                            userDragEpoch++
                        }
                    }

                    // Automatically resume smooth following 4.5s after user stops manually browsing
                    LaunchedEffect(autoScrollPaused, isUserDragging, userDragEpoch) {
                        if (autoScrollPaused && !isUserDragging) {
                            delay(4500L)
                            autoScrollPaused = false
                        }
                    }

                    // Helper: Apple Music-grade exponential ease-out glide without abrupt relayout snaps
                    suspend fun glideToLine(targetIndex: Int) {
                        val info = listState.layoutInfo
                        val vh = viewportHeightPx.takeIf { it > 0 } ?: info.viewportSize.height
                        val topPadPx = -info.viewportStartOffset
                        val focalInViewport = if (vh > 0) (vh * 0.34f).roundToInt() else 360
                        val visible = info.visibleItemsInfo.firstOrNull { it.index == targetIndex }
                        if (visible != null) {
                            val itemTopInViewport = visible.offset + topPadPx
                            val desiredTopInViewport = focalInViewport - (visible.size / 2)
                            val deltaPx = (itemTopInViewport - desiredTopInViewport).toFloat()
                            if (abs(deltaPx) > 2f) {
                                listState.animateScrollBy(
                                    value = deltaPx,
                                    animationSpec = tween(
                                        durationMillis = 560,
                                        easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f),
                                    ),
                                )
                            }
                        } else {
                            val offsetFromContentTop = (focalInViewport - topPadPx).coerceAtLeast(0)
                            listState.animateScrollToItem(index = targetIndex, scrollOffset = -offsetFromContentTop)
                        }
                    }

                    // Snap immediately to active line on first open / track switch so mid-song lyrics open centered
                    LaunchedEffect(track.id, lines.size, viewportHeightPx > 0) {
                        if (!didInitialSnap && viewportHeightPx > 0 && activeIndex >= 0 && !autoScrollPaused) {
                            didInitialSnap = true
                            val topPadPx = -listState.layoutInfo.viewportStartOffset
                            val offsetFromContentTop = ((viewportHeightPx * 0.34f).roundToInt() - topPadPx).coerceAtLeast(0)
                            listState.scrollToItem(index = activeIndex, scrollOffset = -offsetFromContentTop)
                        }
                    }

                    // Smoothly glide active line into focal sweet spot as every lyric advances
                    LaunchedEffect(activeIndex, autoScrollPaused, isPageVisible, track.id) {
                        if (!autoScrollPaused && activeIndex >= 0) {
                            glideToLine(activeIndex)
                        }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .onSizeChanged { viewportHeightPx = it.height },
                    ) {
                        LazyColumn(
                            state = listState,
                            modifier = Modifier
                                .fillMaxSize()
                                .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
                                .drawWithContent {
                                    drawContent()
                                    val h = size.height.coerceAtLeast(1f)
                                    val topStop = (36.dp.toPx() / h).coerceIn(0.02f, 0.16f)
                                    val botStop = (1f - (48.dp.toPx() / h)).coerceIn(0.80f, 0.98f)
                                    drawRect(
                                        brush = Brush.verticalGradient(
                                            0.0f to Color.Transparent,
                                            topStop to Color.Black,
                                            botStop to Color.Black,
                                            1.0f to Color.Transparent,
                                        ),
                                        blendMode = BlendMode.DstIn,
                                    )
                                },
                            contentPadding = PaddingValues(top = 64.dp, bottom = 156.dp),
                            verticalArrangement = Arrangement.spacedBy(22.dp),
                        ) {
                            itemsIndexed(lines, key = { idx, line -> "${line.timeMs}_$idx" }) { idx, line ->
                                val isActive = idx == activeIndex
                                val distance = if (activeIndex >= 0) abs(idx - activeIndex) else idx
                                SyncedLyricRow(
                                    line = line,
                                    isActive = isActive,
                                    distance = distance,
                                    onTap = {
                                        anchorTargetLine = null
                                        autoScrollPaused = false
                                        onSeekTo((line.timeMs + totalOffsetMs).coerceAtLeast(0L))
                                    },
                                    onLongPress = if (onAnchorLine != null) {
                                        {
                                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                            anchorTargetLine = line
                                        }
                                    } else null,
                                )
                            }

                            payload.rightsAttribution?.takeIf { it.isNotBlank() }?.let { credit ->
                                item(key = "lyrics_attribution") {
                                    Text(
                                        text = credit,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.textMuted.copy(alpha = 0.7f),
                                        modifier = Modifier.padding(top = 12.dp),
                                    )
                                }
                            }
                        }

                        // Jump-back-to-active pill when user scrolls away
                        androidx.compose.animation.AnimatedVisibility(
                            visible = autoScrollPaused && activeIndex >= 0 && anchorTargetLine == null,
                            enter = fadeIn(),
                            exit = fadeOut(),
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .padding(bottom = 10.dp),
                        ) {
                            Row(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(colors.bgCardSolid.copy(alpha = 0.96f))
                                    .border(1.dp, colors.accent.copy(alpha = 0.55f), CircleShape)
                                    .clickable {
                                        autoScrollPaused = false
                                        scope.launch {
                                            glideToLine(activeIndex)
                                        }
                                    }
                                    .padding(horizontal = 14.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                val activeAbove = activeIndex < listState.firstVisibleItemIndex
                                Icon(
                                    imageVector = if (activeAbove) Icons.Rounded.ArrowUpward else Icons.Rounded.ArrowDownward,
                                    contentDescription = null,
                                    tint = colors.accent,
                                    modifier = Modifier.size(15.dp),
                                )
                                Text(
                                    text = strings.backToActiveLine,
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.textPrimary,
                                )
                            }
                        }

                        // 1-Tap Anchor Sync floating confirmation card on long-press
                        androidx.compose.animation.AnimatedVisibility(
                            visible = anchorTargetLine != null && onAnchorLine != null,
                            enter = fadeIn(),
                            exit = fadeOut(),
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .padding(bottom = 8.dp),
                        ) {
                            anchorTargetLine?.let { target ->
                                val previewOffset = LyricsSyncEngine.computeAnchorOffsetSec(
                                    currentPositionMs = smoothPositionMs,
                                    lineTimeMs = target.timeMs,
                                    autoOffsetSec = payload.autoOffsetSec,
                                    btLatencyMs = btLatencyMs.toLong(),
                                )
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(colors.bgCardSolid.copy(alpha = 0.98f))
                                        .border(1.dp, colors.accent.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.MyLocation,
                                        contentDescription = null,
                                        tint = colors.accent,
                                        modifier = Modifier.size(20.dp),
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = target.text,
                                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                                            color = colors.textPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Text(
                                            text = if (isEn) {
                                                String.format(Locale.US, "Sync beat here (%+.2fs)", previewOffset + payload.autoOffsetSec)
                                            } else {
                                                String.format(Locale.US, "Đặt câu này vào đúng giây hiện tại (%+.2fs)", previewOffset + payload.autoOffsetSec)
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.textSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    Text(
                                        text = if (isEn) "Cancel" else "Hủy",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = colors.textMuted,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable { anchorTargetLine = null }
                                            .padding(horizontal = 6.dp, vertical = 6.dp),
                                    )
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(9.dp))
                                            .background(colors.accent)
                                            .clickable {
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                onAnchorLine?.invoke(target.timeMs, smoothPositionMs)
                                                anchorTargetLine = null
                                                autoScrollPaused = false
                                            }
                                            .padding(horizontal = 10.dp, vertical = 6.dp),
                                    ) {
                                        Text(
                                            text = if (isEn) "Lock" else "Khớp ngay",
                                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                            color = colors.accentInk,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                payload?.found == true && !payload.plainText.isNullOrBlank() -> {
                    val plainScroll = rememberScrollState()
                    val plainDragging by plainScroll.interactionSource.collectIsDraggedAsState()
                    var autoPacePlain by remember(track.id) { mutableStateOf(true) }

                    LaunchedEffect(plainDragging) {
                        if (plainDragging) autoPacePlain = false
                    }

                    // Gentle proportional auto-pace scrolling for plain-only lyrics (8% -> 92% of track duration)
                    LaunchedEffect(autoPacePlain, isPlaying, smoothPositionMs / 350L, durationMs, plainScroll.maxValue) {
                        if (autoPacePlain && isPlaying && durationMs > 15_000L && plainScroll.maxValue > 40) {
                            val startMs = (durationMs * 0.08f).toLong()
                            val endMs = (durationMs * 0.92f).toLong()
                            val frac = ((smoothPositionMs - startMs).toFloat() / (endMs - startMs).coerceAtLeast(1L).toFloat())
                                .coerceIn(0f, 1f)
                            val targetY = (plainScroll.maxValue * frac).roundToInt()
                            if (abs(plainScroll.value - targetY) > 6) {
                                plainScroll.animateScrollTo(targetY, tween(320))
                            }
                        }
                    }

                    Box(modifier = Modifier.fillMaxSize()) {
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .verticalScroll(plainScroll)
                                .padding(top = 10.dp, bottom = 54.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text(
                                text = payload.plainText.orEmpty(),
                                style = MaterialTheme.typography.titleMedium.copy(
                                    fontSize = 18.sp,
                                    lineHeight = 28.sp,
                                    fontWeight = FontWeight.Medium,
                                ),
                                color = colors.textPrimary.copy(alpha = 0.9f),
                            )
                            payload.rightsAttribution?.takeIf { it.isNotBlank() }?.let { credit ->
                                Text(
                                    text = credit,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.textMuted,
                                )
                            }
                        }

                        if (durationMs > 15_000L) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(bottom = 8.dp)
                                    .clip(CircleShape)
                                    .background(if (autoPacePlain) colors.accent.copy(alpha = 0.16f) else colors.bgCardSolid.copy(alpha = 0.92f))
                                    .border(
                                        1.dp,
                                        if (autoPacePlain) colors.accent.copy(alpha = 0.55f) else colors.borderHairline,
                                        CircleShape,
                                    )
                                    .clickable { autoPacePlain = !autoPacePlain }
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                            ) {
                                Text(
                                    text = if (isEn) {
                                        if (autoPacePlain) "Auto-pace: ON" else "Auto-pace: OFF"
                                    } else {
                                        if (autoPacePlain) "Tự cuộn: BẬT" else "Tự cuộn: TẮT"
                                    },
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = if (autoPacePlain) colors.accent else colors.textSecondary,
                                )
                            }
                        }
                    }
                }

                else -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(Icons.Rounded.MusicNote, null, tint = colors.textMuted, modifier = Modifier.size(38.dp))
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = strings.noSyncedLyrics,
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.textPrimary,
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = strings.noSyncedLyricsDesc,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.textSecondary,
                        )
                        Spacer(Modifier.height(16.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.accent)
                                    .clickable { showMatchSheet = true }
                                    .padding(horizontal = 14.dp, vertical = 9.dp),
                            ) {
                                Text(
                                    text = strings.matchLyrics,
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.accentInk,
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.bgCard)
                                    .border(1.dp, colors.borderHairline, RoundedCornerShape(10.dp))
                                    .clickable { showPasteSheet = true }
                                    .padding(horizontal = 14.dp, vertical = 9.dp),
                            ) {
                                Text(
                                    text = strings.pasteLyrics,
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
                                    color = colors.textPrimary,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun SyncedLyricRow(
    line: SyncedLyricLine,
    isActive: Boolean,
    distance: Int,
    onTap: () -> Unit,
    onLongPress: (() -> Unit)? = null,
) {
    val colors = LocalMussyColors.current
    val targetAlpha = when {
        isActive -> 1f
        distance <= 1 -> 0.48f
        distance == 2 -> 0.30f
        else -> 0.17f
    }
    val animatedAlpha by animateFloatAsState(
        targetValue = targetAlpha,
        animationSpec = tween(durationMillis = 420, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)),
        label = "lyricAlpha",
    )
    // Scale strictly <= 1.0f anchored left-center: ZERO layout height jump & ZERO right-edge overflow
    val animatedScale by animateFloatAsState(
        targetValue = if (isActive) 1.0f else 0.94f,
        animationSpec = spring(dampingRatio = 0.86f, stiffness = 220f),
        label = "lyricScale",
    )
    // Constant fontSize & lineHeight across all rows prevents jerky height relayout jumps on line switch
    val lineStyle = MaterialTheme.typography.headlineMedium.copy(
        fontSize = 22.sp,
        lineHeight = 31.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.25).sp,
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp)
            .graphicsLayer {
                transformOrigin = TransformOrigin(0f, 0.5f)
                scaleX = animatedScale
                scaleY = animatedScale
            }
            .alpha(animatedAlpha)
            .combinedClickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onTap,
                onLongClick = onLongPress,
            ),
    ) {
        Text(
            text = line.text,
            style = lineStyle,
            color = if (isActive) colors.textPrimary else colors.textSecondary,
        )
    }
}
