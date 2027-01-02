package com.nguyentaiphat.mussy.core.audio

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean

data class WidgetSnapshot(
    val trackId: String = "",
    val title: String = "Mussy",
    val artist: String = "Chạm để nghe nhạc",
    val codecLabel: String = "MUSSY",
    val isPlaying: Boolean = false,
    val currentLyricLine: String = "",
    val nextLyricLine: String = "",
    val coverUrl: String = "",
    val coverFilePath: String = "",
    val updatedAtMs: Long = 0L,
) {
    val hasActiveTrack: Boolean
        get() = trackId.isNotBlank()
}

object WidgetStateStore {
    private const val PREFS_NAME = "mussy_widget_snapshot"
    private const val KEY_TRACK_ID = "track_id"
    private const val KEY_TITLE = "title"
    private const val KEY_ARTIST = "artist"
    private const val KEY_CODEC = "codec"
    private const val KEY_IS_PLAYING = "is_playing"
    private const val KEY_LYRIC_CUR = "lyric_cur"
    private const val KEY_LYRIC_NEXT = "lyric_next"
    private const val KEY_COVER_URL = "cover_url"
    private const val KEY_COVER_PATH = "cover_path"
    private const val KEY_UPDATED_AT = "updated_at"

    private const val WIDGET_ACTION_RECEIVER_CLASS =
        "com.nguyentaiphat.mussy.widget.MussyWidgetActionReceiver"

    const val ACTION_REFRESH_WIDGETS = "com.nguyentaiphat.mussy.ACTION_REFRESH_WIDGETS"
    const val ACTION_WIDGET_TOGGLE_PLAY = "com.nguyentaiphat.mussy.ACTION_WIDGET_TOGGLE_PLAY"
    const val ACTION_WIDGET_NEXT = "com.nguyentaiphat.mussy.ACTION_WIDGET_NEXT"
    const val ACTION_WIDGET_PREV = "com.nguyentaiphat.mussy.ACTION_WIDGET_PREV"

    private val loaded = AtomicBoolean(false)
    private val _snapshotFlow = MutableStateFlow(WidgetSnapshot())
    val snapshotFlow: StateFlow<WidgetSnapshot> = _snapshotFlow.asStateFlow()

    fun ensureLoaded(context: Context): WidgetSnapshot {
        if (loaded.compareAndSet(false, true)) {
            val disk = readFromPrefs(context)
            if (disk.updatedAtMs >= _snapshotFlow.value.updatedAtMs) {
                _snapshotFlow.value = disk
            }
        }
        return _snapshotFlow.value
    }

    fun read(context: Context): WidgetSnapshot {
        val disk = readFromPrefs(context)
        if (!loaded.getAndSet(true) || disk.updatedAtMs > _snapshotFlow.value.updatedAtMs) {
            _snapshotFlow.value = disk
        }
        return _snapshotFlow.value
    }

    private fun readFromPrefs(context: Context): WidgetSnapshot {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawTrackId = prefs.getString(KEY_TRACK_ID, "").orEmpty()
        return WidgetSnapshot(
            trackId = rawTrackId,
            title = prefs.getString(KEY_TITLE, "Mussy").orEmpty().ifBlank { "Mussy" },
            artist = prefs.getString(KEY_ARTIST, "Chạm để nghe nhạc").orEmpty().ifBlank { "Chạm để nghe nhạc" },
            codecLabel = prefs.getString(KEY_CODEC, "MUSSY").orEmpty().ifBlank { "MUSSY" },
            isPlaying = prefs.getBoolean(KEY_IS_PLAYING, false),
            currentLyricLine = prefs.getString(KEY_LYRIC_CUR, "").orEmpty(),
            nextLyricLine = prefs.getString(KEY_LYRIC_NEXT, "").orEmpty(),
            coverUrl = prefs.getString(KEY_COVER_URL, "").orEmpty(),
            coverFilePath = prefs.getString(KEY_COVER_PATH, "").orEmpty(),
            updatedAtMs = prefs.getLong(KEY_UPDATED_AT, 0L),
        )
    }

    fun writeAndNotify(context: Context, snapshot: WidgetSnapshot) {
        val appContext = context.applicationContext
        val now = System.currentTimeMillis()
        val stamped = snapshot.copy(
            title = snapshot.title.ifBlank { "Mussy" },
            artist = snapshot.artist.ifBlank { "Chạm để nghe nhạc" },
            codecLabel = snapshot.codecLabel.ifBlank { "MUSSY" },
            updatedAtMs = maxOf(now, _snapshotFlow.value.updatedAtMs + 1L),
        )

        // Update live in-process StateFlow synchronously FIRST so active Glance sessions recompose immediately.
        loaded.set(true)
        _snapshotFlow.value = stamped

        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_TRACK_ID, stamped.trackId)
            .putString(KEY_TITLE, stamped.title)
            .putString(KEY_ARTIST, stamped.artist)
            .putString(KEY_CODEC, stamped.codecLabel)
            .putBoolean(KEY_IS_PLAYING, stamped.isPlaying)
            .putString(KEY_LYRIC_CUR, stamped.currentLyricLine)
            .putString(KEY_LYRIC_NEXT, stamped.nextLyricLine)
            .putString(KEY_COVER_URL, stamped.coverUrl)
            .putString(KEY_COVER_PATH, stamped.coverFilePath)
            .putLong(KEY_UPDATED_AT, stamped.updatedAtMs)
            .apply()

        // Explicit component broadcast so Android 12-15 / OneUI never drops widget refresh notifications.
        val intent = Intent(ACTION_REFRESH_WIDGETS).apply {
            component = ComponentName(appContext.packageName, WIDGET_ACTION_RECEIVER_CLASS)
        }
        runCatching { appContext.sendBroadcast(intent) }
    }

    fun clearToIdle(context: Context) {
        writeAndNotify(context, WidgetSnapshot())
    }

    suspend fun cacheCoverBitmap(
        context: Context,
        okHttpClient: OkHttpClient,
        coverUrl: String?,
    ): String = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val trimmed = coverUrl?.trim().orEmpty()
        if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
            return@withContext ""
        }

        // Content-addressed filename per coverUrl ensures Glance never serves a stale bitmap
        // from the previous track and eliminates partial-write races.
        val hashTag = trimmed.hashCode().toUInt().toString(16)
        val target = File(appContext.cacheDir, "widget_cover_$hashTag.jpg")
        if (target.exists() && target.length() > 1024L) {
            return@withContext target.absolutePath
        }

        runCatching {
            val req = Request.Builder().url(trimmed).build()
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use ""
                val bytes = resp.body?.bytes() ?: return@use ""
                val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@use ""
                val scaled = scaleCenterSquare(raw, 360)
                if (scaled !== raw) raw.recycle()

                val tmp = File(appContext.cacheDir, "widget_cover_$hashTag.tmp")
                FileOutputStream(tmp).use { fos ->
                    scaled.compress(Bitmap.CompressFormat.JPEG, 86, fos)
                }
                scaled.recycle()

                if (!tmp.renameTo(target)) {
                    tmp.copyTo(target, overwrite = true)
                    tmp.delete()
                }
                cleanupOldCoverFiles(appContext.cacheDir, keepName = target.name)
                target.absolutePath
            }
        }.getOrDefault("")
    }

    fun loadCoverBitmap(context: Context, snapshot: WidgetSnapshot): Bitmap? {
        val path = snapshot.coverFilePath
        if (path.isBlank() || !snapshot.hasActiveTrack) return null
        val file = File(path)
        if (!file.exists() || file.length() <= 0L) return null
        // Guard against any stale filename from a different cover URL
        if (snapshot.coverUrl.isNotBlank() && file.name.startsWith("widget_cover_")) {
            val expectedTag = "widget_cover_${snapshot.coverUrl.trim().hashCode().toUInt().toString(16)}.jpg"
            if (file.name != expectedTag) return null
        }
        return runCatching {
            BitmapFactory.decodeFile(file.absolutePath)
        }.getOrNull()
    }

    private fun cleanupOldCoverFiles(cacheDir: File, keepName: String) {
        runCatching {
            cacheDir.listFiles()?.forEach { file ->
                val name = file.name
                if ((name == "widget_cover.jpg" || name.startsWith("widget_cover_")) && name != keepName) {
                    file.delete()
                }
            }
        }
    }

    private fun scaleCenterSquare(src: Bitmap, sizePx: Int): Bitmap {
        val minDim = minOf(src.width, src.height).coerceAtLeast(1)
        val x = (src.width - minDim) / 2
        val y = (src.height - minDim) / 2
        val cropped = Bitmap.createBitmap(src, x, y, minDim, minDim)
        val scaled = Bitmap.createScaledBitmap(cropped, sizePx, sizePx, true)
        if (cropped !== src && cropped !== scaled) cropped.recycle()
        return scaled
    }
}
