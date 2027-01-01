package com.nguyentaiphat.mussy.core.ytmusic

import android.util.Log
import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.model.ResolvedAudioStream
import com.nguyentaiphat.mussy.core.model.StreamQuality
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

data class AudioCandidate(
    val itag: Int,
    val url: String,
    val mimeType: String,
    val codec: String,
    val bitrateBps: Long,
    val contentLength: Long?,
    val durationSec: Long,
)

data class PlayerClientProfile(
    val name: String,
    val userAgent: String,
    val endpoint: String,
    val useAuth: Boolean,
    val clientFields: Map<String, Any>,
)

@Singleton
class AudioStreamResolver(
    private val okHttpClient: OkHttpClient,
    private val cookieStore: CookieStore,
    private val json: Json,
    private val webPoStreamResolver: WebPoStreamResolver? = null,
    private val allowLoopbackForTest: Boolean = false,
    private val customProfiles: List<PlayerClientProfile>? = null,
    private val visitorDataUrl: String = "https://www.youtube.com/",
) {
    @Inject
    constructor(
        okHttpClient: OkHttpClient,
        cookieStore: CookieStore,
        json: Json,
        webPoStreamResolver: WebPoStreamResolver,
    ) : this(
        okHttpClient = okHttpClient,
        cookieStore = cookieStore,
        json = json,
        webPoStreamResolver = webPoStreamResolver,
        allowLoopbackForTest = false,
        customProfiles = null,
        visitorDataUrl = "https://www.youtube.com/",
    )

    private val cacheLock = Any()
    private val streamCache = object : LinkedHashMap<String, ResolvedAudioStream>(128, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ResolvedAudioStream>?): Boolean =
            size > MAX_CACHE_ENTRIES
    }
    private val inFlightResolves = ConcurrentHashMap<String, CompletableDeferred<ResolvedAudioStream?>>()

    @Volatile
    private var cachedVisitorData: Pair<Long, String>? = null
    @Volatile
    private var preferWebPoUntilMs: Long = 0L

    /**
     * Triggers background warm-up of Chromium WebView + BotGuard WebPO + Innertube player.
     */
    fun warmUpAsync() {
        webPoStreamResolver?.warmUpAsync()
    }

    suspend fun resolve(
        videoId: String,
        quality: StreamQuality = StreamQuality.HIGH_OPUS,
        forceRefresh: Boolean = false,
    ): ResolvedAudioStream? = withContext(Dispatchers.IO) {
        val trimmed = videoId.trim()
        if (!YtmParsers.isSafeVideoId(trimmed)) return@withContext null

        val cacheKey = "${trimmed}_${quality.wireKey}"
        if (!forceRefresh) {
            getCachedStream(cacheKey)?.let { return@withContext it }
            val myDeferred = CompletableDeferred<ResolvedAudioStream?>()
            val existing = inFlightResolves.putIfAbsent(cacheKey, myDeferred)
            if (existing != null) {
                return@withContext existing.await()
            }
            var result: ResolvedAudioStream? = null
            try {
                result = resolveUncached(trimmed, quality, cacheKey, forceRefresh = false)
                result
            } finally {
                if (!myDeferred.isCompleted) {
                    myDeferred.complete(result)
                }
                inFlightResolves.remove(cacheKey, myDeferred)
            }
        } else {
            evict(trimmed)
            resolveUncached(trimmed, quality, cacheKey, forceRefresh = true)
        }
    }

    private data class ProfileAttemptResult(
        val resolved: ResolvedAudioStream? = null,
        val fallbackWithoutPreflight: ResolvedAudioStream? = null,
        val sawForbidden: Boolean = false,
    )

    private fun tryProfile(
        trimmed: String,
        profile: PlayerClientProfile,
        visitorData: String?,
        quality: StreamQuality,
    ): ProfileAttemptResult {
        val candidates = fetchPlayerCandidates(trimmed, profile, visitorData)
        if (candidates.isEmpty()) return ProfileAttemptResult()

        var fallbackWithoutPreflight: ResolvedAudioStream? = null
        var sawForbidden = false
        val ordered = orderCandidatesForQuality(candidates, quality)
        for (candidate in ordered) {
            if (!isAllowedStreamUrl(candidate.url, allowLoopbackForTest)) continue
            val preflight = preflightStreamUrl(candidate.url, profile.userAgent, candidate.contentLength)
            if (preflight.explicitlyForbidden) {
                sawForbidden = true
                runCatching { Log.w("MussyWebPO", "preflight 403 on ${profile.name} itag=${candidate.itag} for $trimmed — aborting profile") }
                // Once a client profile hits YouTube's PoToken 403 cliff, all remaining itags
                // from the same profile share the same blocked client session: abort immediately.
                break
            }
            if (!preflight.ok) {
                if (fallbackWithoutPreflight == null) {
                    fallbackWithoutPreflight = ResolvedAudioStream(
                        streamUrl = candidate.url,
                        userAgent = profile.userAgent,
                        mimeType = candidate.mimeType,
                        bitrateKbps = ((candidate.bitrateBps / 1000L).toInt()).coerceAtLeast(32),
                        itag = candidate.itag,
                        codec = candidate.codec,
                        durationSec = candidate.durationSec,
                        contentLength = candidate.contentLength,
                        expiresAtMs = parseExpireMsFromUrl(candidate.url),
                    )
                }
                continue
            }
            val resolved = ResolvedAudioStream(
                streamUrl = candidate.url,
                userAgent = profile.userAgent,
                mimeType = candidate.mimeType,
                bitrateKbps = ((candidate.bitrateBps / 1000L).toInt()).coerceAtLeast(32),
                itag = candidate.itag,
                codec = candidate.codec,
                durationSec = candidate.durationSec,
                contentLength = preflight.contentLength.takeIf { it > 0L } ?: candidate.contentLength,
                expiresAtMs = parseExpireMsFromUrl(candidate.url),
            )
            runCatching { Log.i("MussyWebPO", "direct preflight OK on ${profile.name} itag=${candidate.itag} len=${resolved.contentLength} for $trimmed") }
            return ProfileAttemptResult(resolved = resolved)
        }
        return ProfileAttemptResult(
            fallbackWithoutPreflight = fallbackWithoutPreflight,
            sawForbidden = sawForbidden,
        )
    }

    private suspend fun resolveUncached(
        trimmed: String,
        quality: StreamQuality,
        cacheKey: String,
        forceRefresh: Boolean,
    ): ResolvedAudioStream? {
        // Fast-path: if YouTube recently enforced PoToken on direct clients, try warm WebPO first
        if (customProfiles == null && webPoStreamResolver != null && System.currentTimeMillis() < preferWebPoUntilMs) {
            resolveViaWebPo(trimmed, quality, forceRefresh)?.let { resolved ->
                putCachedStream(cacheKey, resolved)
                return resolved
            }
        }

        val visitorData = getOrFetchVisitorData()
        val hasCookies = !cookieStore.loadCookies().isNullOrBlank()
        val wantsPremium = quality == StreamQuality.HIGH_OPUS || quality == StreamQuality.HIGH_AAC

        var fallbackWithoutPreflight: ResolvedAudioStream? = null
        var sawForbidden = false

        if (customProfiles != null) {
            for (profile in customProfiles) {
                val attempt = tryProfile(trimmed, profile, visitorData, quality)
                attempt.resolved?.let { resolved ->
                    putCachedStream(cacheKey, resolved)
                    return resolved
                }
                if (fallbackWithoutPreflight == null) {
                    fallbackWithoutPreflight = attempt.fallbackWithoutPreflight
                }
                if (attempt.sawForbidden) sawForbidden = true
            }
        } else {
            val profiles = buildDefaultProfiles(wantsPremium && hasCookies)
            val authProfiles = profiles.filter { it.useAuth }
            val unauthProfiles = profiles.filterNot { it.useAuth }

            for (profile in authProfiles) {
                val attempt = tryProfile(trimmed, profile, visitorData, quality)
                attempt.resolved?.let { resolved ->
                    putCachedStream(cacheKey, resolved)
                    return resolved
                }
                if (fallbackWithoutPreflight == null) {
                    fallbackWithoutPreflight = attempt.fallbackWithoutPreflight
                }
                if (attempt.sawForbidden) sawForbidden = true
            }

            if (unauthProfiles.isNotEmpty()) {
                val attempts = coroutineScope {
                    unauthProfiles.map { profile ->
                        async(Dispatchers.IO) { tryProfile(trimmed, profile, visitorData, quality) }
                    }.map { it.await() }
                }
                for (attempt in attempts) {
                    attempt.resolved?.let { resolved ->
                        putCachedStream(cacheKey, resolved)
                        return resolved
                    }
                    if (fallbackWithoutPreflight == null) {
                        fallbackWithoutPreflight = attempt.fallbackWithoutPreflight
                    }
                    if (attempt.sawForbidden) sawForbidden = true
                }
            }
        }

        // Direct clients were blocked (e.g. YouTube 1.5MB/EOF PoToken cliff): use Chromium WebView BotGuard WebPO
        if (customProfiles == null && webPoStreamResolver != null) {
            if (sawForbidden) {
                preferWebPoUntilMs = System.currentTimeMillis() + WEBPO_PREFER_WINDOW_MS
            }
            resolveViaWebPo(trimmed, quality, forceRefresh)?.let { resolved ->
                preferWebPoUntilMs = System.currentTimeMillis() + WEBPO_PREFER_WINDOW_MS
                putCachedStream(cacheKey, resolved)
                return resolved
            }
        }

        // Only return un-preflighted fallback if preflight failed due to transient timeout (never cache explicit 403s)
        if (fallbackWithoutPreflight != null && customProfiles == null) {
            return fallbackWithoutPreflight
        }
        return null
    }

    private suspend fun resolveViaWebPo(
        videoId: String,
        quality: StreamQuality,
        forceRefresh: Boolean,
    ): ResolvedAudioStream? {
        suspend fun attempt(force: Boolean): ResolvedAudioStream? {
            val result = webPoStreamResolver?.resolveWithFallback(videoId, quality, force) ?: return null
            val candidate = result.stream
            if (!isAllowedStreamUrl(candidate.streamUrl, allowLoopbackForTest)) return null

            val primaryPreflight = preflightStreamUrl(candidate.streamUrl, candidate.userAgent, candidate.contentLength)
            if (primaryPreflight.ok) {
                return candidate.copy(
                    contentLength = primaryPreflight.contentLength.takeIf { it > 0L } ?: candidate.contentLength,
                )
            }

            // If videoId-bound pot got 403 at EOF, immediately test visitorData-bound sessionPot on the SAME URL
            val altUrl = result.altStreamUrl
            if (primaryPreflight.explicitlyForbidden && !altUrl.isNullOrBlank() && isAllowedStreamUrl(altUrl, allowLoopbackForTest)) {
                val altPreflight = preflightStreamUrl(altUrl, candidate.userAgent, candidate.contentLength)
                if (altPreflight.ok) {
                    return candidate.copy(
                        streamUrl = altUrl,
                        contentLength = altPreflight.contentLength.takeIf { it > 0L } ?: candidate.contentLength,
                        expiresAtMs = parseExpireMsFromUrl(altUrl) ?: candidate.expiresAtMs,
                    )
                }
            }

            // Transient network error during preflight (not explicit 403/410) -> still hand off to ExoPlayer
            if (!primaryPreflight.explicitlyForbidden) {
                return candidate
            }
            return null
        }

        attempt(forceRefresh)?.let { return it }
        if (!forceRefresh) {
            return attempt(force = true)
        }
        return null
    }

    fun evict(videoId: String) = synchronized(cacheLock) {
        val prefix = "${videoId.trim()}_"
        val keys = streamCache.keys.filter { it.startsWith(prefix) }
        keys.forEach { streamCache.remove(it) }
    }

    /**
     * Called when an actual audio chunk hits HTTP 403/410 on a direct client so the immediate
     * retry bypasses PoToken-gated direct profiles and mints via WebPoStreamResolver.
     */
    fun reportDirectStreamForbidden(videoId: String) {
        evict(videoId)
        preferWebPoUntilMs = System.currentTimeMillis() + WEBPO_PREFER_WINDOW_MS
    }

    private fun getCachedStream(key: String): ResolvedAudioStream? = synchronized(cacheLock) {
        val entry = streamCache[key] ?: return null
        val expiresAt = entry.expiresAtMs
        if (expiresAt != null && System.currentTimeMillis() >= expiresAt - EXPIRE_SAFETY_MARGIN_MS) {
            streamCache.remove(key)
            return null
        }
        entry
    }

    private fun putCachedStream(key: String, stream: ResolvedAudioStream) = synchronized(cacheLock) {
        streamCache[key] = stream
    }

    private fun getOrFetchVisitorData(): String? {
        val existing = cachedVisitorData
        val now = System.currentTimeMillis()
        if (existing != null && now - existing.first < VISITOR_DATA_TTL_MS && existing.second.isNotBlank()) {
            return existing.second
        }
        return try {
            val req = Request.Builder()
                .url(visitorDataUrl)
                .header(
                    "User-Agent",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                )
                .build()
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return null
                val html = resp.body?.string().orEmpty()
                extractVisitorData(html)?.also { vd ->
                    cachedVisitorData = now to vd
                }
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchPlayerCandidates(
        videoId: String,
        profile: PlayerClientProfile,
        visitorData: String?,
    ): List<AudioCandidate> {
        val clientObj = buildJsonObject {
            for ((k, v) in profile.clientFields) {
                when (v) {
                    is String -> put(k, v)
                    is Int -> put(k, v)
                    is Boolean -> put(k, v)
                }
            }
            if (!visitorData.isNullOrBlank()) {
                put("visitorData", visitorData)
            }
        }
        val bodyJson = buildJsonObject {
            put("videoId", videoId)
            put("contentCheckOk", true)
            put("racyCheckOk", true)
            putJsonObject("context") {
                put("client", clientObj)
            }
        }

        val builder = Request.Builder()
            .url(profile.endpoint)
            .post(bodyJson.toString().toRequestBody(JSON_MEDIA_TYPE))
            .header("User-Agent", profile.userAgent)
            .header("Content-Type", "application/json")

        if (!visitorData.isNullOrBlank()) {
            builder.header("X-Goog-Visitor-Id", visitorData)
        }

        if (profile.useAuth) {
            val cookies = cookieStore.loadCookies()
            if (!cookies.isNullOrBlank()) {
                builder.header("Origin", SapisidHashSigner.YTM_ORIGIN)
                builder.header("Referer", "https://music.youtube.com/")
                builder.header("X-Origin", SapisidHashSigner.YTM_ORIGIN)
                builder.header("X-Goog-AuthUser", "0")
                builder.header("Cookie", cookies)
                SapisidHashSigner.compute(cookies)?.let { auth ->
                    builder.header("Authorization", auth)
                }
            }
        }

        return try {
            okHttpClient.newCall(builder.build()).execute().use { resp ->
                if (!resp.isSuccessful) return emptyList()
                val raw = resp.body?.string().orEmpty()
                if (raw.isBlank()) return emptyList()
                val root = json.parseToJsonElement(raw) as? JsonObject ?: return emptyList()
                extractAudioCandidates(root, allowLoopbackForTest)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private data class PreflightResult(
        val ok: Boolean,
        val contentLength: Long = 0L,
        val explicitlyForbidden: Boolean = false,
    )

    /**
     * Verifies stream readability across EOF, head, and 1 MB offsets to catch YouTube's
     * 1 MB / 1.5 MB..EOF PoToken cliffs. When `expectedContentLength > 1.5 MB`, probes EOF
     * FIRST so blocked direct clients fail fast in a single HTTP request (~120ms).
     */
    private fun preflightStreamUrl(
        url: String,
        userAgent: String,
        expectedContentLength: Long? = null,
    ): PreflightResult {
        fun probe(rangeHeader: String): Pair<Int, String?>? {
            return try {
                val req = Request.Builder()
                    .url(url)
                    .header("User-Agent", userAgent)
                    .header("Range", rangeHeader)
                    .build()
                okHttpClient.newCall(req).execute().use { resp ->
                    resp.code to resp.header("Content-Range")
                }
            } catch (_: Exception) {
                null
            }
        }

        if (expectedContentLength != null && expectedContentLength > EOF_CLIFF_MIN_BYTES) {
            val eofStart = expectedContentLength - 2L
            val eofEnd = expectedContentLength - 1L
            val (statusEof, _) = probe("bytes=$eofStart-$eofEnd") ?: return PreflightResult(ok = false)
            if (statusEof == 403 || statusEof == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (statusEof >= 400 && statusEof != 416) return PreflightResult(ok = false)

            val (status0, contentRange0) = probe("bytes=0-1") ?: return PreflightResult(ok = false)
            if (status0 == 403 || status0 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (status0 >= 400) return PreflightResult(ok = false)
            val totalLen = parseTotalFromContentRange(contentRange0) ?: expectedContentLength

            val (status2, _) = probe("bytes=1048576-1048577") ?: return PreflightResult(ok = false)
            if (status2 == 403 || status2 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (status2 >= 400 && status2 != 416) return PreflightResult(ok = false)
            return PreflightResult(ok = true, contentLength = totalLen)
        }

        val (status0, contentRange0) = probe("bytes=0-1") ?: return PreflightResult(ok = false)
        if (status0 == 403 || status0 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
        if (status0 >= 400) return PreflightResult(ok = false)
        val totalLen = parseTotalFromContentRange(contentRange0) ?: expectedContentLength ?: 0L

        if (totalLen > EOF_CLIFF_MIN_BYTES) {
            val eofStart = totalLen - 2L
            val eofEnd = totalLen - 1L
            val (status3, _) = probe("bytes=$eofStart-$eofEnd") ?: return PreflightResult(ok = false)
            if (status3 == 403 || status3 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (status3 >= 400 && status3 != 416) return PreflightResult(ok = false)
        }
        if (totalLen == 0L || totalLen > 1_048_577L) {
            val (status2, _) = probe("bytes=1048576-1048577") ?: return PreflightResult(ok = false)
            if (status2 == 403 || status2 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (status2 >= 400 && status2 != 416) return PreflightResult(ok = false)
        } else if (totalLen > 524_289L) {
            val (status1, _) = probe("bytes=524288-524289") ?: return PreflightResult(ok = false)
            if (status1 == 403 || status1 == 410) return PreflightResult(ok = false, explicitlyForbidden = true)
            if (status1 >= 400 && status1 != 416) return PreflightResult(ok = false)
        }
        return PreflightResult(ok = true, contentLength = totalLen)
    }

    companion object {
        private const val MAX_CACHE_ENTRIES = 128
        private const val EXPIRE_SAFETY_MARGIN_MS = 120_000L
        private const val VISITOR_DATA_TTL_MS = 30L * 60L * 1000L
        private const val WEBPO_PREFER_WINDOW_MS = 20L * 60L * 1000L
        private const val EOF_CLIFF_MIN_BYTES = 1_572_864L
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

        fun isAllowedStreamUrl(rawUrl: String, allowLoopback: Boolean = false): Boolean {
            val parsed = rawUrl.trim().toHttpUrlOrNull() ?: return false
            if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty()) return false
            val host = parsed.host.lowercase()
            if (allowLoopback && (host == "127.0.0.1" || host == "localhost")) {
                return true
            }
            if (parsed.scheme != "https") return false
            return host == "googlevideo.com" || host.endsWith(".googlevideo.com")
        }

        fun extractVisitorData(html: String): String? {
            val marker = "\"visitorData\":\""
            val start = html.indexOf(marker)
            if (start < 0) return null
            val contentStart = start + marker.length
            val end = html.indexOf('"', contentStart)
            if (end <= contentStart) return null
            val value = html.substring(contentStart, end)
            return value.takeIf { it.isNotEmpty() && it.length <= 1024 }
        }

        fun parseExpireMsFromUrl(rawUrl: String): Long? {
            val parsed = rawUrl.trim().toHttpUrlOrNull() ?: return null
            val sec = parsed.queryParameter("expire")?.toLongOrNull() ?: return null
            return sec * 1000L
        }

        fun parseTotalFromContentRange(header: String?): Long? {
            if (header.isNullOrBlank()) return null
            val slash = header.lastIndexOf('/')
            if (slash < 0 || slash + 1 >= header.length) return null
            return header.substring(slash + 1).trim().toLongOrNull()
        }

        fun extractAudioCandidates(
            root: JsonObject,
            allowLoopback: Boolean = false,
        ): List<AudioCandidate> {
            val fallbackDuration = (root["videoDetails"] as? JsonObject)
                ?.get("lengthSeconds")?.jsonPrimitive?.contentOrNull?.toLongOrNull() ?: 0L

            val adaptiveFormats = (root["streamingData"] as? JsonObject)
                ?.get("adaptiveFormats") as? JsonArray ?: return emptyList()

            val out = mutableListOf<AudioCandidate>()
            for (el in adaptiveFormats) {
                val fmt = el as? JsonObject ?: continue
                val url = fmt["url"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                if (url.isEmpty() || !isAllowedStreamUrl(url, allowLoopback)) continue
                val mime = fmt["mimeType"]?.jsonPrimitive?.contentOrNull.orEmpty()
                if (!mime.startsWith("audio/")) continue

                val itag = fmt["itag"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 0
                val bitrate = fmt["averageBitrate"]?.jsonPrimitive?.longOrNull
                    ?: fmt["bitrate"]?.jsonPrimitive?.longOrNull
                    ?: 0L
                val contentLength = fmt["contentLength"]?.jsonPrimitive?.contentOrNull?.toLongOrNull()
                val durationSec = fmt["approxDurationMs"]?.jsonPrimitive?.contentOrNull?.toLongOrNull()
                    ?.div(1000L)
                    ?.takeIf { it > 0L }
                    ?: fallbackDuration

                val lower = mime.lowercase()
                val codec = when {
                    lower.contains("opus") -> "opus"
                    lower.contains("mp4a") || lower.contains("aac") -> "aac"
                    else -> "audio"
                }

                out += AudioCandidate(
                    itag = itag,
                    url = url,
                    mimeType = mime,
                    codec = codec,
                    bitrateBps = bitrate,
                    contentLength = contentLength,
                    durationSec = durationSec,
                )
            }
            return out
        }

        fun pickBestCandidate(
            candidates: List<AudioCandidate>,
            quality: StreamQuality,
        ): AudioCandidate? = orderCandidatesForQuality(candidates, quality).firstOrNull()

        fun orderCandidatesForQuality(
            candidates: List<AudioCandidate>,
            quality: StreamQuality,
        ): List<AudioCandidate> {
            if (candidates.isEmpty()) return emptyList()
            val preferredItags = when (quality) {
                StreamQuality.LOW -> listOf(250, 249, 139, 251, 140)
                StreamQuality.MEDIUM -> listOf(251, 140, 250, 774, 141)
                StreamQuality.HIGH_AAC -> listOf(141, 140, 774, 251, 250)
                StreamQuality.HIGH_OPUS -> listOf(774, 251, 141, 140, 250)
            }
            val ordered = mutableListOf<AudioCandidate>()
            val used = HashSet<String>()
            for (target in preferredItags) {
                candidates.firstOrNull { it.itag == target && used.add(it.url) }?.let { ordered += it }
            }
            val remaining = when (quality) {
                StreamQuality.LOW -> candidates.filter { used.add(it.url) }.sortedBy { it.bitrateBps }
                StreamQuality.HIGH_AAC -> candidates.filter { used.add(it.url) }
                    .sortedWith(compareByDescending<AudioCandidate> { it.codec == "aac" }.thenByDescending { it.bitrateBps })
                else -> candidates.filter { used.add(it.url) }
                    .sortedWith(compareByDescending<AudioCandidate> { it.codec == "opus" }.thenByDescending { it.bitrateBps })
            }
            ordered.addAll(remaining)
            return ordered
        }

        private fun buildDefaultProfiles(includeAuthedAndroidMusic: Boolean): List<PlayerClientProfile> {
            val list = mutableListOf<PlayerClientProfile>()
            if (includeAuthedAndroidMusic) {
                list += PlayerClientProfile(
                    name = "ANDROID_MUSIC",
                    userAgent = "com.google.android.apps.youtube.music/8.05.51 (Linux; U; Android 14; en_US; Pixel 8) gzip",
                    endpoint = "https://music.youtube.com/youtubei/v1/player?prettyPrint=false",
                    useAuth = true,
                    clientFields = mapOf(
                        "clientName" to "ANDROID_MUSIC",
                        "clientVersion" to "8.05.51",
                        "androidSdkVersion" to 34,
                        "osName" to "Android",
                        "osVersion" to "14",
                        "hl" to "en",
                        "gl" to "US",
                    ),
                )
            }
            list += PlayerClientProfile(
                name = "ANDROID_VR",
                userAgent = "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
                endpoint = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                useAuth = false,
                clientFields = mapOf(
                    "clientName" to "ANDROID_VR",
                    "clientVersion" to "1.65.10",
                    "androidSdkVersion" to 32,
                    "deviceMake" to "Oculus",
                    "deviceModel" to "Quest 3",
                    "osName" to "Android",
                    "osVersion" to "12L",
                    "hl" to "en",
                    "gl" to "US",
                ),
            )
            list += PlayerClientProfile(
                name = "IOS",
                userAgent = "com.google.ios.youtube/20.14.2 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
                endpoint = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                useAuth = false,
                clientFields = mapOf(
                    "clientName" to "IOS",
                    "clientVersion" to "20.14.2",
                    "deviceMake" to "Apple",
                    "deviceModel" to "iPhone16,2",
                    "osName" to "iPhone",
                    "osVersion" to "18.3.2.22D82",
                    "hl" to "en",
                    "gl" to "US",
                ),
            )
            return list
        }
    }
}
