package com.nguyentaiphat.mussy.widget

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionSendBroadcast
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.background
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ContentScale
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.state.GlanceStateDefinition
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.nguyentaiphat.mussy.core.audio.WidgetSnapshot
import com.nguyentaiphat.mussy.core.audio.WidgetStateStore

private val AccentCoral = Color(0xFFFF6B3D)
private val DarkCard = Color(0xFF141418)
private val DarkScrim = Color(0xBB0C0C10)
private val DarkDeepScrim = Color(0xD80B0B0F)
private val PillSurface = Color(0xFF1B1B22)
private val WhiteInk = Color(0xFFFFFFFF)
private val MutedInk = Color(0xFFB8B8C4)
private val SoftInk = Color(0xFF8C8C9A)

private val WIDGET_REV_KEY = longPreferencesKey("mussy_widget_rev")

private fun openAppAction(context: Context): Action {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    } ?: Intent(Intent.ACTION_MAIN).setPackage(context.packageName)
    return actionStartActivity(intent)
}

private fun controlAction(context: Context, action: String): Action =
    actionSendBroadcast(Intent(context, MussyWidgetActionReceiver::class.java).setAction(action))

/**
 * Observes BOTH in-process [WidgetStateStore.snapshotFlow] (instant zero-latency recomposition
 * inside an already-running Glance session) AND Glance's [PreferencesGlanceStateDefinition]
 * revision key (forces fresh recomposition across OS wakes/process restarts).
 */
@Composable
private fun rememberLiveWidgetState(context: Context): Pair<WidgetSnapshot, android.graphics.Bitmap?> {
    val prefs = currentState<Preferences>()
    val rev = prefs[WIDGET_REV_KEY] ?: 0L
    val liveSnap by WidgetStateStore.snapshotFlow.collectAsState()
    val snap = remember(liveSnap, rev) {
        val disk = WidgetStateStore.read(context)
        if (disk.updatedAtMs >= liveSnap.updatedAtMs) disk else liveSnap
    }
    val coverBitmap = remember(snap.trackId, snap.coverFilePath, snap.coverUrl, snap.updatedAtMs, rev) {
        WidgetStateStore.loadCoverBitmap(context, snap)
    }
    return snap to coverBitmap
}

/**
 * 1. Mussy Poster Widget (4×2) — Full-bleed album artwork backdrop + sleek studio controls.
 */
class MussyPosterWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        WidgetStateStore.ensureLoaded(context)
        provideContent {
            val (snap, bitmap) = rememberLiveWidgetState(context)
            PosterWidgetContent(context = context, snap = snap, coverBitmap = bitmap)
        }
    }
}

@Composable
private fun PosterWidgetContent(
    context: Context,
    snap: WidgetSnapshot,
    coverBitmap: android.graphics.Bitmap?,
) {
    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .cornerRadius(22.dp)
            .background(ColorProvider(DarkCard))
            .clickable(openAppAction(context)),
    ) {
        if (coverBitmap != null) {
            Image(
                provider = ImageProvider(coverBitmap),
                contentDescription = snap.title,
                contentScale = ContentScale.Crop,
                modifier = GlanceModifier.fillMaxSize(),
            )
            Box(
                modifier = GlanceModifier
                    .fillMaxSize()
                    .background(ColorProvider(DarkScrim)),
            ) {}
        }

        Column(
            modifier = GlanceModifier
                .fillMaxSize()
                .padding(14.dp),
            verticalAlignment = Alignment.Vertical.Bottom,
        ) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                Image(
                    provider = ImageProvider(R.drawable.ic_widget_logo),
                    contentDescription = "Mussy",
                    modifier = GlanceModifier.size(16.dp),
                )
                Spacer(GlanceModifier.width(6.dp))
                Text(
                    text = if (snap.hasActiveTrack) snap.codecLabel.ifBlank { "MUSSY" } else "MUSSY",
                    style = TextStyle(
                        color = ColorProvider(AccentCoral),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
            }

            Spacer(GlanceModifier.defaultWeight())

            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(
                        text = snap.title,
                        style = TextStyle(
                            color = ColorProvider(WhiteInk),
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        maxLines = 1,
                    )
                    Text(
                        text = snap.artist,
                        style = TextStyle(
                            color = ColorProvider(MutedInk),
                            fontSize = 12.sp,
                        ),
                        maxLines = 1,
                    )
                }

                Spacer(GlanceModifier.width(8.dp))

                WidgetControlRow(context = context, isPlaying = snap.isPlaying, compact = false)
            }
        }
    }
}

/**
 * 2. Mussy Cinema Widget (4×3) — Large cinematic showcase with live lyric preview & codec badge.
 */
class MussyCinemaWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        WidgetStateStore.ensureLoaded(context)
        provideContent {
            val (snap, bitmap) = rememberLiveWidgetState(context)
            CinemaWidgetContent(context = context, snap = snap, coverBitmap = bitmap)
        }
    }
}

@Composable
private fun CinemaWidgetContent(
    context: Context,
    snap: WidgetSnapshot,
    coverBitmap: android.graphics.Bitmap?,
) {
    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .cornerRadius(24.dp)
            .background(ColorProvider(DarkCard))
            .clickable(openAppAction(context)),
    ) {
        if (coverBitmap != null) {
            Image(
                provider = ImageProvider(coverBitmap),
                contentDescription = snap.title,
                contentScale = ContentScale.Crop,
                modifier = GlanceModifier.fillMaxSize(),
            )
            Box(
                modifier = GlanceModifier
                    .fillMaxSize()
                    .background(ColorProvider(DarkDeepScrim)),
            ) {}
        }

        Column(
            modifier = GlanceModifier
                .fillMaxSize()
                .padding(16.dp),
        ) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                Image(
                    provider = ImageProvider(R.drawable.ic_widget_logo),
                    contentDescription = "Mussy",
                    modifier = GlanceModifier.size(18.dp),
                )
                Spacer(GlanceModifier.width(7.dp))
                Text(
                    text = if (snap.hasActiveTrack) {
                        "Mussy · ${snap.codecLabel.ifBlank { "Hi-Fi" }}"
                    } else {
                        "Mussy"
                    },
                    style = TextStyle(
                        color = ColorProvider(AccentCoral),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
            }

            Spacer(GlanceModifier.height(10.dp))

            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                WidgetCoverThumb(bitmap = coverBitmap, size = 62.dp)
                Spacer(GlanceModifier.width(12.dp))
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(
                        text = snap.title,
                        style = TextStyle(
                            color = ColorProvider(WhiteInk),
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        maxLines = 2,
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = snap.artist,
                        style = TextStyle(
                            color = ColorProvider(MutedInk),
                            fontSize = 13.sp,
                        ),
                        maxLines = 1,
                    )
                }
            }

            Spacer(GlanceModifier.defaultWeight())

            if (snap.currentLyricLine.isNotBlank()) {
                Text(
                    text = snap.currentLyricLine,
                    style = TextStyle(
                        color = ColorProvider(WhiteInk),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                    ),
                    maxLines = 2,
                )
                Spacer(GlanceModifier.height(8.dp))
            }

            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                horizontalAlignment = Alignment.Horizontal.CenterHorizontally,
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                WidgetControlRow(context = context, isPlaying = snap.isPlaying, compact = false)
            }
        }
    }
}

/**
 * 3. Mussy Live Lyrics Widget (4×2) — Current synced lyric line + upcoming line right on Home Screen.
 */
class MussyLyricsWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        WidgetStateStore.ensureLoaded(context)
        provideContent {
            val (snap, bitmap) = rememberLiveWidgetState(context)
            LyricsWidgetContent(context = context, snap = snap, coverBitmap = bitmap)
        }
    }
}

@Composable
private fun LyricsWidgetContent(
    context: Context,
    snap: WidgetSnapshot,
    coverBitmap: android.graphics.Bitmap?,
) {
    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .cornerRadius(22.dp)
            .background(ColorProvider(DarkCard))
            .clickable(openAppAction(context)),
    ) {
        if (coverBitmap != null) {
            Image(
                provider = ImageProvider(coverBitmap),
                contentDescription = snap.title,
                contentScale = ContentScale.Crop,
                modifier = GlanceModifier.fillMaxSize(),
            )
            Box(
                modifier = GlanceModifier
                    .fillMaxSize()
                    .background(ColorProvider(DarkDeepScrim)),
            ) {}
        }

        Column(
            modifier = GlanceModifier
                .fillMaxSize()
                .padding(14.dp),
        ) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.Vertical.CenterVertically,
            ) {
                WidgetCoverThumb(bitmap = coverBitmap, size = 34.dp)
                Spacer(GlanceModifier.width(9.dp))
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(
                        text = snap.title,
                        style = TextStyle(
                            color = ColorProvider(WhiteInk),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        maxLines = 1,
                    )
                    Text(
                        text = snap.artist,
                        style = TextStyle(
                            color = ColorProvider(SoftInk),
                            fontSize = 11.sp,
                        ),
                        maxLines = 1,
                    )
                }
                Box(
                    modifier = GlanceModifier
                        .size(34.dp)
                        .cornerRadius(17.dp)
                        .background(ColorProvider(AccentCoral))
                        .clickable(controlAction(context, WidgetStateStore.ACTION_WIDGET_TOGGLE_PLAY)),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(
                        provider = ImageProvider(if (snap.isPlaying) R.drawable.ic_widget_pause else R.drawable.ic_widget_play),
                        contentDescription = "Play/Pause",
                        modifier = GlanceModifier.size(18.dp),
                    )
                }
            }

            Spacer(GlanceModifier.defaultWeight())

            val fallbackLyricText = when {
                !snap.hasActiveTrack -> "Chạm để mở Mussy & nghe nhạc"
                snap.isPlaying -> "Đang đồng bộ lời bài hát…"
                else -> "Chạm để tiếp tục phát nhạc"
            }

            Text(
                text = snap.currentLyricLine.ifBlank { fallbackLyricText },
                style = TextStyle(
                    color = ColorProvider(if (snap.currentLyricLine.isNotBlank()) WhiteInk else MutedInk),
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 2,
            )
            if (snap.nextLyricLine.isNotBlank()) {
                Spacer(GlanceModifier.height(3.dp))
                Text(
                    text = snap.nextLyricLine,
                    style = TextStyle(
                        color = ColorProvider(SoftInk),
                        fontSize = 12.sp,
                    ),
                    maxLines = 1,
                )
            }
        }
    }
}

/**
 * 4. Mussy Pill Widget (4×1) — Sleek compact floating capsule matching Mussy MiniPlayerDock.
 */
class MussyPillWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        WidgetStateStore.ensureLoaded(context)
        provideContent {
            val (snap, bitmap) = rememberLiveWidgetState(context)
            PillWidgetContent(context = context, snap = snap, coverBitmap = bitmap)
        }
    }
}

@Composable
private fun PillWidgetContent(
    context: Context,
    snap: WidgetSnapshot,
    coverBitmap: android.graphics.Bitmap?,
) {
    Row(
        modifier = GlanceModifier
            .fillMaxSize()
            .cornerRadius(24.dp)
            .background(ColorProvider(PillSurface))
            .clickable(openAppAction(context))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.Vertical.CenterVertically,
    ) {
        WidgetCoverThumb(bitmap = coverBitmap, size = 40.dp)
        Spacer(GlanceModifier.width(10.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = snap.title,
                style = TextStyle(
                    color = ColorProvider(WhiteInk),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 1,
            )
            Text(
                text = snap.artist,
                style = TextStyle(
                    color = ColorProvider(MutedInk),
                    fontSize = 11.5.sp,
                ),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(6.dp))
        WidgetControlRow(context = context, isPlaying = snap.isPlaying, compact = true)
    }
}

@Composable
private fun WidgetCoverThumb(bitmap: android.graphics.Bitmap?, size: Dp) {
    Box(
        modifier = GlanceModifier
            .size(size)
            .cornerRadius(10.dp)
            .background(ColorProvider(Color(0xFF23232C))),
        contentAlignment = Alignment.Center,
    ) {
        if (bitmap != null) {
            Image(
                provider = ImageProvider(bitmap),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = GlanceModifier.fillMaxSize(),
            )
        } else {
            Image(
                provider = ImageProvider(R.drawable.ic_widget_logo),
                contentDescription = null,
                modifier = GlanceModifier.size(size * 0.55f),
            )
        }
    }
}

@Composable
private fun WidgetControlRow(
    context: Context,
    isPlaying: Boolean,
    compact: Boolean,
) {
    Row(verticalAlignment = Alignment.Vertical.CenterVertically) {
        if (!compact) {
            Box(
                modifier = GlanceModifier
                    .size(34.dp)
                    .cornerRadius(17.dp)
                    .clickable(controlAction(context, WidgetStateStore.ACTION_WIDGET_PREV)),
                contentAlignment = Alignment.Center,
            ) {
                Image(
                    provider = ImageProvider(R.drawable.ic_widget_prev),
                    contentDescription = "Previous",
                    modifier = GlanceModifier.size(20.dp),
                )
            }
            Spacer(GlanceModifier.width(4.dp))
        }

        Box(
            modifier = GlanceModifier
                .size(if (compact) 36.dp else 40.dp)
                .cornerRadius(20.dp)
                .background(ColorProvider(AccentCoral))
                .clickable(controlAction(context, WidgetStateStore.ACTION_WIDGET_TOGGLE_PLAY)),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                provider = ImageProvider(if (isPlaying) R.drawable.ic_widget_pause else R.drawable.ic_widget_play),
                contentDescription = "Play/Pause",
                modifier = GlanceModifier.size(if (compact) 20.dp else 22.dp),
            )
        }

        Spacer(GlanceModifier.width(4.dp))

        Box(
            modifier = GlanceModifier
                .size(34.dp)
                .cornerRadius(17.dp)
                .clickable(controlAction(context, WidgetStateStore.ACTION_WIDGET_NEXT)),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                provider = ImageProvider(R.drawable.ic_widget_next),
                contentDescription = "Next",
                modifier = GlanceModifier.size(20.dp),
            )
        }
    }
}

class MussyPosterWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = MussyPosterWidget()
}

class MussyCinemaWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = MussyCinemaWidget()
}

class MussyLyricsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = MussyLyricsWidget()
}

class MussyPillWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = MussyPillWidget()
}

object MussyWidgetUpdater {
    private suspend fun <T : GlanceAppWidget> forceRefreshWidgetType(
        context: Context,
        manager: GlanceAppWidgetManager,
        widget: T,
        rev: Long,
    ) {
        val ids = runCatching { manager.getGlanceIds(widget::class.java) }.getOrDefault(emptyList())
        if (ids.isEmpty()) return
        for (glanceId in ids) {
            runCatching {
                updateAppWidgetState(context, PreferencesGlanceStateDefinition, glanceId) { prefs ->
                    prefs.toMutablePreferences().apply {
                        this[WIDGET_REV_KEY] = rev
                    }
                }
                widget.update(context, glanceId)
            }
        }
    }

    suspend fun updateAll(context: Context) {
        val appContext = context.applicationContext
        val manager = GlanceAppWidgetManager(appContext)
        val rev = System.currentTimeMillis()
        forceRefreshWidgetType(appContext, manager, MussyPosterWidget(), rev)
        forceRefreshWidgetType(appContext, manager, MussyCinemaWidget(), rev)
        forceRefreshWidgetType(appContext, manager, MussyLyricsWidget(), rev)
        forceRefreshWidgetType(appContext, manager, MussyPillWidget(), rev)
    }
}
