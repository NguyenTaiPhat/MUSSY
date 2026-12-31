package com.nguyentaiphat.mussy.feature.recap

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.min

/**
 * Pure native Android Canvas/Bitmap 1080×1920 Recap Story Poster renderer & exporter.
 * Zero WebView overhead; outputs crisp PNGs ready for Instagram/Facebook Story sharing or Gallery save.
 */
@Singleton
class RecapPosterExporter @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    suspend fun exportToCachePng(
        summary: RecapSummary,
        isEnglish: Boolean,
    ): File = withContext(Dispatchers.Default) {
        val bmp = renderPosterBitmap(summary, isEnglish)
        try {
            val dir = File(context.cacheDir, "recap_exports").apply { mkdirs() }
            val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
            val file = File(dir, "mussy_recap_${summary.range.name.lowercase()}_$stamp.png")
            FileOutputStream(file).use { out ->
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            }
            file
        } finally {
            bmp.recycle()
        }
    }

    suspend fun saveToGallery(
        summary: RecapSummary,
        isEnglish: Boolean,
    ): Result<Uri> = withContext(Dispatchers.IO) {
        runCatching {
            val pngFile = exportToCachePng(summary, isEnglish)
            val fileName = pngFile.name
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Mussy")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: error("Không thể tạo file ảnh trong Thư viện")
            resolver.openOutputStream(uri)?.use { out ->
                pngFile.inputStream().use { input -> input.copyTo(out) }
            } ?: error("Không mở được luồng ghi ảnh")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val done = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
                resolver.update(uri, done, null, null)
            }
            uri
        }
    }

    suspend fun buildShareIntent(
        summary: RecapSummary,
        isEnglish: Boolean,
    ): Result<Intent> = withContext(Dispatchers.IO) {
        runCatching {
            val file = exportToCachePng(summary, isEnglish)
            val authority = "${context.packageName}.fileprovider"
            val uri = FileProvider.getUriForFile(context, authority, file)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(
                    Intent.EXTRA_TEXT,
                    if (isEnglish) "My Mussy Sound DNA & Listening Recap" else "Tổng kết âm nhạc & Sound DNA của tôi trên Mussy",
                )
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            Intent.createChooser(
                send,
                if (isEnglish) "Share Mussy Recap" else "Chia sẻ ảnh Mussy Recap",
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun renderPosterBitmap(summary: RecapSummary, isEnglish: Boolean): Bitmap {
        val w = 1080
        val h = 1920
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)

        val coral = Color.parseColor("#FF6B3D")
        val coralSoft = Color.parseColor("#44FF6B3D")
        val cardFill = Color.parseColor("#1A1A1E")
        val cardBorder = Color.parseColor("#2E2E35")
        val textWhite = Color.parseColor("#F5F5F7")
        val textMuted = Color.parseColor("#A1A1AA")

        // 1. Deep Obsidian Studio Backdrop
        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, 0f, h.toFloat(),
                intArrayOf(Color.parseColor("#161113"), Color.parseColor("#0D0D10"), Color.parseColor("#120E10")),
                floatArrayOf(0f, 0.52f, 1f),
                Shader.TileMode.CLAMP,
            )
        }
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), bgPaint)

        // 2. Warm Coral Radial Aura
        val auraTop = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                w * 0.82f, h * 0.14f, 620f,
                intArrayOf(Color.parseColor("#4DFF6B3D"), Color.parseColor("#14FF6B3D"), Color.TRANSPARENT),
                floatArrayOf(0f, 0.45f, 1f),
                Shader.TileMode.CLAMP,
            )
        }
        canvas.drawCircle(w * 0.82f, h * 0.14f, 620f, auraTop)

        val auraBot = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                w * 0.18f, h * 0.86f, 540f,
                intArrayOf(Color.parseColor("#33FF6B3D"), Color.TRANSPARENT),
                null,
                Shader.TileMode.CLAMP,
            )
        }
        canvas.drawCircle(w * 0.18f, h * 0.86f, 540f, auraBot)

        val padX = 72f

        // 3. Top Brand Header + Period Pill
        val brandPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = coral
            textSize = 36f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            letterSpacing = 0.08f
        }
        canvas.drawText("MUSSY RECAP STUDIO", padX, 128f, brandPaint)

        val rangeText = when (summary.range) {
            RecapRange.LAST_7_DAYS -> if (isEnglish) "LAST 7 DAYS" else "7 NGÀY QUA"
            RecapRange.LAST_30_DAYS -> if (isEnglish) "LAST 30 DAYS" else "30 NGÀY QUA"
            RecapRange.ALL_TIME -> if (isEnglish) "ALL TIME" else "TẤT CẢ THỜI GIAN"
        }
        val pillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = coralSoft }
        val pillTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = coral
            textSize = 26f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val pillW = pillTextPaint.measureText(rangeText) + 48f
        val pillRect = RectF(w - padX - pillW, 92f, w - padX, 144f)
        canvas.drawRoundRect(pillRect, 26f, 26f, pillPaint)
        canvas.drawText(rangeText, pillRect.left + 24f, pillRect.bottom - 17f, pillTextPaint)

        // 4. Sound DNA Headline
        val dnaTitle = if (isEnglish) summary.soundDna.archetypeEn else summary.soundDna.archetypeVi
        val dnaSub = if (isEnglish) summary.soundDna.subtitleEn else summary.soundDna.subtitleVi

        val heroPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textWhite
            textSize = 68f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        canvas.drawText(ellipsize(dnaTitle, heroPaint, w - padX * 2), padX, 244f, heroPaint)

        val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 29f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val subLines = wrapTwoLines(dnaSub, subPaint, w - padX * 2)
        subLines.forEachIndexed { idx, line ->
            canvas.drawText(line, padX, 294f + idx * 36f, subPaint)
        }

        // 5. Four Key KPI Cards (2×2 Grid)
        val cardFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = cardFill }
        val cardStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = cardBorder
            style = Paint.Style.STROKE
            strokeWidth = 2.5f
        }
        val kpiValPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textWhite
            textSize = 52f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val kpiLblPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 26f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }

        val kpis = listOf(
            (if (isEnglish) "Listening Time" else "Thời gian nghe") to RecapAnalytics.formatDurationCompact(summary.totalListenedSec, isEnglish),
            (if (isEnglish) "Total Plays" else "Lượt phát") to "${summary.totalPlays}",
            (if (isEnglish) "Artists Explored" else "Nghệ sĩ") to "${summary.uniqueArtists}",
            (if (isEnglish) "Peak Hour" else "Giờ vàng") to RecapAnalytics.formatHourLabel(summary.peakHour),
        )
        val kpiW = (w - padX * 2 - 28f) / 2f
        val kpiH = 158f
        val kpiTop = 356f
        kpis.forEachIndexed { i, (label, value) ->
            val col = i % 2
            val row = i / 2
            val left = padX + col * (kpiW + 28f)
            val top = kpiTop + row * (kpiH + 24f)
            val rect = RectF(left, top, left + kpiW, top + kpiH)
            canvas.drawRoundRect(rect, 28f, 28f, cardFillPaint)
            canvas.drawRoundRect(rect, 28f, 28f, cardStrokePaint)
            canvas.drawText(label, left + 30f, top + 56f, kpiLblPaint)
            kpiValPaint.color = if (i == 0) coral else textWhite
            canvas.drawText(value, left + 30f, top + 124f, kpiValPaint)
        }

        // 6. 10-Band EQ Sound Signature Card
        val eqCardTop = 724f
        val eqCardRect = RectF(padX, eqCardTop, w - padX, eqCardTop + 250f)
        canvas.drawRoundRect(eqCardRect, 28f, 28f, cardFillPaint)
        canvas.drawRoundRect(eqCardRect, 28f, 28f, cardStrokePaint)

        val secTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = coral
            textSize = 26f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            letterSpacing = 0.06f
        }
        canvas.drawText(
            if (isEnglish) "SOUND DNA · ${summary.soundDna.eqLabel.uppercase(Locale.ROOT)}"
            else "SOUND DNA · ${summary.soundDna.eqLabel.uppercase(Locale.ROOT)}",
            eqCardRect.left + 32f,
            eqCardRect.top + 52f,
            secTitlePaint,
        )

        val eqPlotLeft = eqCardRect.left + 44f
        val eqPlotRight = eqCardRect.right - 44f
        val eqPlotTop = eqCardRect.top + 82f
        val eqPlotBot = eqCardRect.bottom - 62f
        val eqZeroY = (eqPlotTop + eqPlotBot) / 2f

        val zeroLinePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#35353D")
            strokeWidth = 2f
        }
        canvas.drawLine(eqPlotLeft, eqZeroY, eqPlotRight, eqZeroY, zeroLinePaint)

        val bands = summary.eqBands.ifEmpty { List(10) { 0f } }
        val stepX = (eqPlotRight - eqPlotLeft) / (bands.size - 1).coerceAtLeast(1)
        val pts = bands.mapIndexed { idx, g ->
            val x = eqPlotLeft + stepX * idx
            val norm = (g.coerceIn(-8f, 8f) + 8f) / 16f
            val y = eqPlotBot - norm * (eqPlotBot - eqPlotTop)
            x to y
        }
        val curve = Path().apply {
            moveTo(pts.first().first, pts.first().second)
            for (i in 0 until pts.lastIndex) {
                val (x0, y0) = pts[i]
                val (x1, y1) = pts[i + 1]
                val midX = (x0 + x1) / 2f
                cubicTo(midX, y0, midX, y1, x1, y1)
            }
        }
        val fill = Path(curve).apply {
            lineTo(pts.last().first, eqZeroY)
            lineTo(pts.first().first, eqZeroY)
            close()
        }
        val curveFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#3DFF6B3D")
            style = Paint.Style.FILL
        }
        val curveStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = coral
            style = Paint.Style.STROKE
            strokeWidth = 6f
            strokeCap = Paint.Cap.ROUND
        }
        val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = textWhite }
        val freqLblPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 21f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val freqLabels = listOf("31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k")
        canvas.drawPath(fill, curveFillPaint)
        canvas.drawPath(curve, curveStrokePaint)
        pts.forEachIndexed { idx, (x, y) ->
            canvas.drawCircle(x, y, 7f, dotPaint)
            freqLabels.getOrNull(idx)?.let { lbl ->
                canvas.drawText(lbl, x, eqCardRect.bottom - 22f, freqLblPaint)
            }
        }

        // 7. Top 5 Tracks Card
        val tracksTop = 1004f
        val tracksRect = RectF(padX, tracksTop, w - padX, tracksTop + 520f)
        canvas.drawRoundRect(tracksRect, 28f, 28f, cardFillPaint)
        canvas.drawRoundRect(tracksRect, 28f, 28f, cardStrokePaint)

        canvas.drawText(
            if (isEnglish) "TOP TRACKS" else "BÀI HÁT NGHE NHIỀU NHẤT",
            tracksRect.left + 32f,
            tracksRect.top + 54f,
            secTitlePaint,
        )

        val rankPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = coral
            textSize = 34f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val rowTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textWhite
            textSize = 32f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val rowSubPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 25f
        }
        val countPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 25f
            textAlign = Paint.Align.RIGHT
        }

        val top5 = summary.topTracks.take(5)
        if (top5.isEmpty()) {
            canvas.drawText(
                if (isEnglish) "Play songs in Mussy to build your Recap." else "Nghe thêm nhạc trên Mussy để mở khóa bảng xếp hạng.",
                tracksRect.left + 32f,
                tracksRect.top + 140f,
                rowSubPaint,
            )
        } else {
            top5.forEachIndexed { idx, item ->
                val y = tracksRect.top + 126f + idx * 84f
                canvas.drawText("${idx + 1}", tracksRect.left + 34f, y, rankPaint)
                val maxTitleW = tracksRect.width() - 250f
                canvas.drawText(ellipsize(item.title, rowTitlePaint, maxTitleW), tracksRect.left + 92f, y - 6f, rowTitlePaint)
                canvas.drawText(ellipsize(item.artistName, rowSubPaint, maxTitleW), tracksRect.left + 92f, y + 28f, rowSubPaint)
                val playsText = if (isEnglish) "${item.playCount} plays" else "${item.playCount} lượt"
                canvas.drawText(playsText, tracksRect.right - 32f, y + 4f, countPaint)
            }
        }

        // 8. Top 3 Artists Strip
        val artistTop = 1554f
        val artistRect = RectF(padX, artistTop, w - padX, artistTop + 210f)
        canvas.drawRoundRect(artistRect, 28f, 28f, cardFillPaint)
        canvas.drawRoundRect(artistRect, 28f, 28f, cardStrokePaint)

        canvas.drawText(
            if (isEnglish) "TOP ARTISTS" else "NGHỆ SĨ NỔI BẬT",
            artistRect.left + 32f,
            artistRect.top + 52f,
            secTitlePaint,
        )
        val top3Artists = summary.topArtists.take(3)
        val colW = (artistRect.width() - 64f) / 3f
        top3Artists.forEachIndexed { idx, art ->
            val x = artistRect.left + 32f + idx * colW
            canvas.drawText("#${idx + 1}", x, artistRect.top + 104f, rankPaint)
            canvas.drawText(ellipsize(art.artistName, rowTitlePaint, colW - 18f), x, artistRect.top + 148f, rowTitlePaint)
            val sub = if (isEnglish) "${art.playCount} plays" else "${art.playCount} lượt"
            canvas.drawText(sub, x, artistRect.top + 182f, rowSubPaint)
        }

        // 9. Footer Brand Stamp
        val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = textMuted
            textSize = 26f
            letterSpacing = 0.04f
        }
        canvas.drawText("Mussy Android · Hi-Fi PCM 32-bit", padX, h - 68f, footerPaint)
        val rightFooter = Paint(footerPaint).apply {
            color = coral
            textAlign = Paint.Align.RIGHT
        }
        canvas.drawText("v1.0.0", w - padX, h - 68f, rightFooter)

        return bmp
    }

    private fun wrapTwoLines(text: String, paint: Paint, maxWidth: Float): List<String> {
        if (paint.measureText(text) <= maxWidth) return listOf(text)
        val words = text.trim().split(Regex("\\s+"))
        val line1 = StringBuilder()
        var splitIdx = words.size
        for (i in words.indices) {
            val candidate = if (line1.isEmpty()) words[i] else "$line1 ${words[i]}"
            if (paint.measureText(candidate) <= maxWidth) {
                line1.clear()
                line1.append(candidate)
            } else {
                splitIdx = i
                break
            }
        }
        if (splitIdx >= words.size) return listOf(ellipsize(text, paint, maxWidth))
        val rem = words.subList(splitIdx, words.size).joinToString(" ")
        return listOf(line1.toString(), ellipsize(rem, paint, maxWidth))
    }

    private fun ellipsize(text: String, paint: Paint, maxWidth: Float): String {
        if (paint.measureText(text) <= maxWidth) return text
        val suffix = "…"
        val suffixW = paint.measureText(suffix)
        var end = min(text.length, 64)
        while (end > 1 && paint.measureText(text, 0, end) + suffixW > maxWidth) {
            end--
        }
        return text.substring(0, end).trimEnd() + suffix
    }
}
