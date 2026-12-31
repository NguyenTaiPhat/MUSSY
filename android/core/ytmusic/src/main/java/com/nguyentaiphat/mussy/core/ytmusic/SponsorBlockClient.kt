package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.model.ALL_SPONSORBLOCK_CATEGORIES
import com.nguyentaiphat.mussy.core.model.SponsorBlockSegment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SponsorBlockClient @Inject constructor(
    private val okHttpClient: OkHttpClient,
    private val json: Json,
) {
    private val cacheLock = Any()
    private val cache = LinkedHashMap<String, Pair<Long, List<SponsorBlockSegment>>>()

    suspend fun fetchSegments(
        videoId: String,
        categories: Collection<String>,
    ): List<SponsorBlockSegment> = withContext(Dispatchers.IO) {
        val trimmed = videoId.trim()
        if (!YtmParsers.isSafeVideoId(trimmed)) return@withContext emptyList()

        val allowed = ALL_SPONSORBLOCK_CATEGORIES.toSet()
        val cleanCats = categories
            .map { it.trim().lowercase(Locale.ROOT) }
            .filter { it in allowed }
            .distinct()
            .sorted()
        if (cleanCats.isEmpty()) return@withContext emptyList()

        val key = "$trimmed:${cleanCats.joinToString(",")}"
        val now = System.currentTimeMillis()
        synchronized(cacheLock) {
            cache[key]?.let { (cachedAt, segs) ->
                if (now - cachedAt < CACHE_TTL_MS) return@withContext segs
            }
        }

        val url = "https://sponsor.ajay.app/api/skipSegments".toHttpUrl().newBuilder()
            .addQueryParameter("videoID", trimmed)
            .addQueryParameter("categories", json.encodeToString(cleanCats))
            .build()

        val req = Request.Builder()
            .url(url)
            .get()
            .header("User-Agent", "Mussy/1.0 (https://github.com/NguyenTaiPhat/MUSSY)")
            .build()

        val segments = runCatching {
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use emptyList()
                val raw = resp.body?.string().orEmpty()
                if (raw.isBlank()) return@use emptyList()
                parseSponsorBlockJson(json.parseToJsonElement(raw))
            }
        }.getOrDefault(emptyList())

        synchronized(cacheLock) {
            if (cache.size >= MAX_CACHE_ENTRIES) cache.clear()
            cache[key] = now to segments
        }
        segments
    }

    companion object {
        private const val CACHE_TTL_MS = 30L * 60L * 1000L
        private const val MAX_CACHE_ENTRIES = 256

        fun parseSponsorBlockJson(root: JsonElement): List<SponsorBlockSegment> {
            val arr = root as? JsonArray ?: return emptyList()
            val out = mutableListOf<SponsorBlockSegment>()
            for (el in arr) {
                val obj = el as? JsonObject ?: continue
                val seg = obj["segment"] as? JsonArray ?: continue
                if (seg.size < 2) continue
                val start = (seg[0] as? JsonPrimitive)?.doubleOrNull ?: continue
                val end = (seg[1] as? JsonPrimitive)?.doubleOrNull ?: continue
                if (!start.isFinite() || !end.isFinite() || end <= start + 0.4) continue

                val category = (obj["category"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    ?: "sponsor"
                val uuid = (obj["UUID"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
                    ?: String.format(Locale.US, "%s-%.2f-%.2f", category, start, end)
                out += SponsorBlockSegment(
                    uuid = uuid,
                    category = category,
                    startSec = start,
                    endSec = end,
                )
            }
            out.sortBy { it.startSec }
            return out
        }
    }
}
