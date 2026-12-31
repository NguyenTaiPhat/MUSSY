package com.nguyentaiphat.mussy.core.audio

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream

data class WidgetSnapshot(
    val trackId: String = "",
    val title: String = "Mussy",
    val artist: String = "Chạm để nghe nhạc",
    val codecLabel: String = "OPUS",
    val isPlaying: Boolean = false,
    val currentLyricLine: String = "",
    val nextLyricLine: String = "",
    val coverUrl: String = "",
    val coverFilePath: String = "",
    val updatedAtMs: Long = 0L,
)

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

    const val ACTION_REFRESH_WIDGETS = "com.nguyentaiphat.mussy.ACTION_REFRESH_WIDGETS"
    const val ACTION_WIDGET_TOGGLE_PLAY = "com.nguyentaiphat.mussy.ACTION_WIDGET_TOGGLE_PLAY"
    const val ACTION_WIDGET_NEXT = "com.nguyentaiphat.mussy.ACTION_WIDGET_NEXT"
    const val ACTION_WIDGET_PREV = "com.nguyentaiphat.mussy.ACTION_WIDGET_PREV"

    fun read(context: Context): WidgetSnapshot {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return WidgetSnapshot(
            trackId = prefs.getString(KEY_TRACK_ID, "").orEmpty(),
            title = prefs.getString(KEY_TITLE, "Mussy").orEmpty().ifBlank { "Mussy" },
            artist = prefs.getString(KEY_ARTIST, "Chạm để nghe nhạc").orEmpty().ifBlank { "Chạm để nghe nhạc" },
            codecLabel = prefs.getString(KEY_CODEC, "OPUS").orEmpty(),
            isPlaying = prefs.getBoolean(KEY_IS_PLAYING, false),
            currentLyricLine = prefs.getString(KEY_LYRIC_CUR, "").orEmpty(),
            nextLyricLine = prefs.getString(KEY_LYRIC_NEXT, "").orEmpty(),
            coverUrl = prefs.getString(KEY_COVER_URL, "").orEmpty(),
            coverFilePath = prefs.getString(KEY_COVER_PATH, "").orEmpty(),
            updatedAtMs = prefs.getLong(KEY_UPDATED_AT, 0L),
        )
    }

    fun writeAndNotify(context: Context, snapshot: WidgetSnapshot) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_TRACK_ID, snapshot.trackId)
            .putString(KEY_TITLE, snapshot.title)
            .putString(KEY_ARTIST, snapshot.artist)
            .putString(KEY_CODEC, snapshot.codecLabel)
            .putBoolean(KEY_IS_PLAYING, snapshot.isPlaying)
            .putString(KEY_LYRIC_CUR, snapshot.currentLyricLine)
            .putString(KEY_LYRIC_NEXT, snapshot.nextLyricLine)
            .putString(KEY_COVER_URL, snapshot.coverUrl)
            .putString(KEY_COVER_PATH, snapshot.coverFilePath)
            .putLong(KEY_UPDATED_AT, System.currentTimeMillis())
            .apply()

        val intent = Intent(ACTION_REFRESH_WIDGETS).setPackage(context.packageName)
        runCatching { context.sendBroadcast(intent) }
    }

    suspend fun cacheCoverBitmap(
        context: Context,
        okHttpClient: OkHttpClient,
        coverUrl: String?,
    ): String = withContext(Dispatchers.IO) {
        val trimmed = coverUrl?.trim().orEmpty()
        if (!trimmed.startsWith("https://")) return@withContext ""
        val target = File(context.cacheDir, "widget_cover.jpg")
        val existing = read(context)
        if (existing.coverUrl == trimmed && target.exists() && target.length() > 1024L) {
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
                FileOutputStream(target).use { fos ->
                    scaled.compress(Bitmap.CompressFormat.JPEG, 86, fos)
                }
                scaled.recycle()
                target.absolutePath
            }
        }.getOrDefault("")
    }

    fun loadCoverBitmap(context: Context, snapshot: WidgetSnapshot): Bitmap? {
        val path = snapshot.coverFilePath
        if (path.isBlank()) return null
        val file = File(path)
        if (!file.exists() || file.length() <= 0L) return null
        return runCatching { BitmapFactory.decodeFile(file.absolutePath) }.getOrNull()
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
