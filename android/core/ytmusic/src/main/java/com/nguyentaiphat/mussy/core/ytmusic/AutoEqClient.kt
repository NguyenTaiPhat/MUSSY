package com.nguyentaiphat.mussy.core.ytmusic

import android.content.Context
import com.nguyentaiphat.mussy.core.model.AutoEqProfile
import com.nguyentaiphat.mussy.core.model.AutoEqSearchResult
import com.nguyentaiphat.mussy.core.model.EQ_BAND_FREQUENCIES_HZ
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.round

/**
 * Online AutoEQ headphone calibration database client (`jaakkopasanen/AutoEq`).
 * Direct 1:1 port of Mussy Desktop `audio_stream.rs`.
 */
@Singleton
class AutoEqClient @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
) {
    @Volatile
    private var memoryIndex: List<AutoEqSearchResult>? = null

    suspend fun searchProfiles(query: String, limit: Int = 25): List<AutoEqSearchResult> =
        withContext(Dispatchers.IO) {
            val q = query.trim().lowercase(Locale.ROOT)
            if (q.length < 2) return@withContext emptyList()
            val maxResults = limit.coerceIn(1, 50)
            val tokens = q.split(Regex("\\s+")).filter { it.isNotEmpty() }
            val index = loadOrFetchIndex()
            if (index.isEmpty()) return@withContext emptyList()

            val scored = ArrayList<Pair<Int, AutoEqSearchResult>>()
            for (item in index) {
                val nameLower = item.name.lowercase(Locale.ROOT)
                val srcLower = item.source.lowercase(Locale.ROOT)
                if (!tokens.all { tok -> nameLower.contains(tok) || srcLower.contains(tok) }) continue

                var score = when {
                    nameLower == q -> 100
                    nameLower.startsWith(q) -> 60
                    nameLower.contains(q) -> 35
                    else -> 0
                }
                if (srcLower.contains("oratory1990")) score += 12
                else if (srcLower.contains("crinacle") || srcLower.contains("rtings")) score += 8

                scored += score to item
            }

            scored.sortWith(
                compareByDescending<Pair<Int, AutoEqSearchResult>> { it.first }
                    .thenBy { it.second.name.length },
            )
            scored.take(maxResults).map { it.second }
        }

    suspend fun fetchProfile(path: String, name: String): AutoEqProfile? = withContext(Dispatchers.IO) {
        val trimmedPath = path.trim().removePrefix("./").trim('/')
        if (trimmedPath.isEmpty() ||
            trimmedPath.contains("..") ||
            trimmedPath.contains('\\') ||
            trimmedPath.startsWith("http")
        ) {
            return@withContext null
        }

        val leaf = trimmedPath.substringAfterLast('/').ifBlank { name.trim() }
        val decodedLeaf = runCatching { URLDecoder.decode(leaf, "UTF-8") }.getOrDefault(leaf)
        val encodedLeaf = URLEncoder.encode(decodedLeaf, "UTF-8").replace("+", "%20")

        val fixedUrl = "$AUTOEQ_RESULTS_BASE$trimmedPath/${encodedLeaf}%20FixedBandEQ.txt"
        val graphicUrl = "$AUTOEQ_RESULTS_BASE$trimmedPath/${encodedLeaf}%20GraphicEQ.txt"

        fetchText(fixedUrl)?.let { text ->
            parseFixedBandEqTxt(name, text)?.let { return@withContext it }
        }
        fetchText(graphicUrl)?.let { text ->
            parseGraphicEqTxt(name, text)?.let { return@withContext it }
        }
        null
    }

    private fun loadOrFetchIndex(): List<AutoEqSearchResult> {
        memoryIndex?.let { if (it.isNotEmpty()) return it }

        val cacheFile = File(context.cacheDir, "autoeq-index.md")
        if (cacheFile.exists() && System.currentTimeMillis() - cacheFile.lastModified() < INDEX_TTL_MS) {
            val cachedText = runCatching { cacheFile.readText() }.getOrNull()
            if (!cachedText.isNullOrBlank()) {
                val parsed = parseAutoEqIndex(cachedText)
                if (parsed.isNotEmpty()) {
                    memoryIndex = parsed
                    return parsed
                }
            }
        }

        val fresh = fetchText(AUTOEQ_INDEX_URL) ?: return emptyList()
        runCatching { cacheFile.writeText(fresh) }
        val parsed = parseAutoEqIndex(fresh)
        if (parsed.isNotEmpty()) {
            memoryIndex = parsed
        }
        return parsed
    }

    private fun fetchText(url: String): String? = runCatching {
        val req = Request.Builder()
            .url(url)
            .get()
            .header("User-Agent", "Mussy/1.0")
            .build()
        okHttpClient.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return@use null
            resp.body?.string()
        }
    }.getOrNull()

    companion object {
        private const val AUTOEQ_INDEX_URL =
            "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/INDEX.md"
        private const val AUTOEQ_RESULTS_BASE =
            "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/"
        private const val INDEX_TTL_MS = 7L * 24L * 60L * 60L * 1000L

        fun parseAutoEqIndex(markdown: String): List<AutoEqSearchResult> {
            val out = mutableListOf<AutoEqSearchResult>()
            for (line in markdown.lineSequence()) {
                val trimmed = line.trim()
                if (!trimmed.startsWith("- [")) continue
                val closeBracket = trimmed.indexOf("](")
                if (closeBracket < 3) continue
                val name = trimmed.substring(3, closeBracket).trim()
                val rest = trimmed.substring(closeBracket + 2)
                val closeParen = rest.indexOf(')')
                if (closeParen < 0) continue
                val rawPath = rest.substring(0, closeParen).trim()
                val path = rawPath.removePrefix("./")
                if (name.isEmpty() || path.isEmpty() || path.contains("..")) continue
                val after = rest.substring(closeParen + 1).trim()
                val source = after.removePrefix("by ").trim()
                out += AutoEqSearchResult(name = name, source = source, path = path)
            }
            return out
        }

        fun parseFixedBandEqTxt(name: String, text: String): AutoEqProfile? {
            var preampDb = 0f
            val bandPairs = mutableListOf<Pair<Double, Float>>()

            for (line in text.lineSequence()) {
                val trimmed = line.trim()
                if (trimmed.startsWith("Preamp:")) {
                    val valStr = trimmed.removePrefix("Preamp:").trim().removeSuffix("dB").trim()
                    valStr.toFloatOrNull()?.let { preampDb = it.coerceIn(-12f, 12f) }
                    continue
                }
                if (!trimmed.startsWith("Filter ")) continue
                val tokens = trimmed.split(Regex("\\s+"))
                var freq: Double? = null
                var gain: Float? = null
                for (i in tokens.indices) {
                    if (tokens[i] == "Fc" && i + 1 < tokens.size) {
                        freq = tokens[i + 1].toDoubleOrNull()
                    } else if (tokens[i] == "Gain" && i + 1 < tokens.size) {
                        gain = tokens[i + 1].toFloatOrNull()
                    }
                }
                if (freq != null && gain != null && freq > 0.0 && gain.isFinite()) {
                    bandPairs += freq to gain.coerceIn(-12f, 12f)
                }
            }
            if (bandPairs.isEmpty()) return null

            val bands = List(10) { idx ->
                val logTarget = ln(EQ_BAND_FREQUENCIES_HZ[idx])
                val nearest = bandPairs.minByOrNull { abs(ln(it.first) - logTarget) }?.second ?: 0f
                round(nearest * 10f) / 10f
            }

            return AutoEqProfile(
                name = name,
                preampDb = round(preampDb * 10f) / 10f,
                bands = bands,
            )
        }

        fun parseGraphicEqTxt(name: String, text: String): AutoEqProfile? {
            val raw = text.lineSequence()
                .map { it.trim() }
                .firstOrNull { it.startsWith("GraphicEQ:") }
                ?.removePrefix("GraphicEQ:")
                ?: return null

            val points = mutableListOf<Pair<Double, Double>>()
            for (pair in raw.split(';')) {
                val parts = pair.trim().split(Regex("\\s+"))
                if (parts.size < 2) continue
                val f = parts[0].toDoubleOrNull() ?: continue
                val g = parts[1].toDoubleOrNull() ?: continue
                if (f > 0.0 && g.isFinite()) points += f to g
            }
            if (points.size < 2) return null
            points.sortBy { it.first }

            var maxGain = 0f
            val bands = List(10) { idx ->
                val target = EQ_BAND_FREQUENCIES_HZ[idx]
                val g = when {
                    target <= points.first().first -> points.first().second
                    target >= points.last().first -> points.last().second
                    else -> {
                        var interp = 0.0
                        for (i in 0 until points.lastIndex) {
                            val a = points[i]
                            val b = points[i + 1]
                            if (target >= a.first && target <= b.first) {
                                val denom = max(1e-9, ln(b.first) - ln(a.first))
                                val t = (ln(target) - ln(a.first)) / denom
                                interp = a.second + (b.second - a.second) * t
                                break
                            }
                        }
                        interp
                    }
                }
                val clamped = g.toFloat().coerceIn(-12f, 12f)
                if (clamped > maxGain) maxGain = clamped
                round(clamped * 10f) / 10f
            }

            val preamp = if (maxGain > 0.5f) {
                (round(-maxGain * 10f) / 10f).coerceIn(-12f, 0f)
            } else {
                0f
            }

            return AutoEqProfile(
                name = name,
                preampDb = preamp,
                bands = bands,
            )
        }
    }
}
