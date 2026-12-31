package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.model.YtmPlaybackSession
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.Locale
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Auth-gated YouTube Music playback & watchtime telemetry reporter.
 * Direct 1:1 port of Mussy Desktop `ytmusic.rs` (`generate_cpn`, `rewrite_stats_url`,
 * `ytm_report_playback_start`, `ytm_report_watchtime`).
 */
@Singleton
class YtmStatsReporter @Inject constructor(
    private val innerTubeClient: InnerTubeClient,
    private val cookieStore: CookieStore,
) {
    suspend fun reportPlaybackStart(
        videoId: String,
        playlistId: String? = null,
    ): YtmPlaybackSession? {
        if (!CookieSanitizer.hasAuthSession(cookieStore.loadCookies())) return null
        val cleanVid = videoId.trim()
        if (!isValidYtmIdToken(cleanVid, 1, 64)) return null

        val cpn = generateCpn()
        val safePlaylist = playlistId?.trim()?.takeIf { isValidYtmIdToken(it, 2, 96) }
        val playerJson = runCatching {
            innerTubeClient.postWebRemixPlayer(cleanVid, cpn, safePlaylist)
        }.getOrNull() ?: return null

        val tracking = playerJson["playbackTracking"] as? JsonObject
        val rawPlaybackUrl = ((tracking?.get("videostatsPlaybackUrl") as? JsonObject)
            ?.get("baseUrl") as? JsonPrimitive)?.contentOrNull?.trim()
        val rawWatchtimeUrl = ((tracking?.get("videostatsWatchtimeUrl") as? JsonObject)
            ?.get("baseUrl") as? JsonPrimitive)?.contentOrNull?.trim()

        val watchtimeUrl = rawWatchtimeUrl?.let { rewriteStatsUrl(it, "/api/stats/watchtime", emptyList()) }
        val playbackUrl = rawPlaybackUrl?.let {
            rewriteStatsUrl(
                it,
                "/api/stats/playback",
                listOf(
                    "ver" to "2",
                    "c" to "web_remix",
                    "cver" to "1.20260101.01.00",
                    "cbrver" to "1.20260101.01.00",
                    "cpn" to cpn,
                    "fmt" to "251",
                    "rtn" to "0",
                    "rt" to "0",
                ),
            )
        }

        val reported = if (playbackUrl != null) {
            innerTubeClient.getWithAuth(playbackUrl)
        } else {
            false
        }

        return YtmPlaybackSession(
            videoId = cleanVid,
            cpn = cpn,
            watchtimeUrl = watchtimeUrl,
            playbackReported = reported,
        )
    }

    suspend fun reportWatchtime(
        session: YtmPlaybackSession,
        startSec: Double,
        currentSec: Double,
        isFinal: Boolean,
    ): Boolean {
        if (!CookieSanitizer.hasAuthSession(cookieStore.loadCookies())) return false
        val watchUrl = session.watchtimeUrl ?: return false
        val cleanCpn = session.cpn.trim()
        if (!isValidYtmIdToken(cleanCpn, 8, 32)) return false

        val safeStart = if (startSec.isFinite()) startSec.coerceIn(0.0, 86_400.0) else 0.0
        val safeCurrent = if (currentSec.isFinite()) currentSec.coerceIn(safeStart, 86_400.0) else safeStart

        val params = mutableListOf(
            "ver" to "2",
            "c" to "web_remix",
            "cver" to "1.20260101.01.00",
            "cbrver" to "1.20260101.01.00",
            "cpn" to cleanCpn,
            "st" to String.format(Locale.US, "%.3f", safeStart),
            "et" to String.format(Locale.US, "%.3f", safeCurrent),
            "cmt" to String.format(Locale.US, "%.3f", safeCurrent),
            "fmt" to "251",
        )
        if (isFinal) {
            params += "final" to "1"
        } else {
            params += "state" to "playing"
        }

        val targetUrl = rewriteStatsUrl(watchUrl, "/api/stats/watchtime", params) ?: return false
        return innerTubeClient.getWithAuth(targetUrl)
    }

    companion object {
        private const val CPN_ALPHABET =
            "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
        private val cpnCounter = AtomicLong(1L)
        private val allowedStatsHosts = setOf(
            "music.youtube.com",
            "www.youtube.com",
            "s.youtube.com",
        )

        fun isValidYtmIdToken(raw: String, minLen: Int, maxLen: Int): Boolean =
            raw.length in minLen..maxLen &&
                raw.all { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' || it == '-' || it == '_' }

        /**
         * SplitMix64-based 16-character CPN token matching Desktop `generate_cpn()`.
         */
        fun generateCpn(): String {
            val nanos = System.nanoTime()
            val seq = cpnCounter.getAndIncrement()
            var state = nanos xor (seq * -7046029254386353131L) // 0x9E3779B97F4A7C15
            val sb = StringBuilder(16)
            repeat(16) {
                state += -7046029254386353131L
                var z = state
                z = (z xor (z ushr 30)) * -4658895280553007687L // 0xBF58476D1CE4E5B9
                z = (z xor (z ushr 27)) * -7723592293110705685L // 0x94D049BB133111EB
                z = z xor (z ushr 31)
                sb.append(CPN_ALPHABET[(z ushr 58).toInt() and 0x3F])
            }
            return sb.toString()
        }

        /**
         * Validates stats URL against SSRF (HTTPS only, no userinfo, strict YouTube host allowlist,
         * strict path prefix), normalizes host to `music.youtube.com`, and merges query parameters.
         */
        fun rewriteStatsUrl(
            rawUrl: String,
            expectedPathPrefix: String,
            params: List<Pair<String, String>>,
        ): String? {
            val parsed = rawUrl.trim().toHttpUrlOrNull() ?: return null
            if (parsed.scheme != "https") return null
            if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty()) return null
            val host = parsed.host.lowercase(Locale.ROOT)
            if (host !in allowedStatsHosts) return null
            if (!parsed.encodedPath.startsWith(expectedPathPrefix)) return null

            val builder = parsed.newBuilder().host("music.youtube.com")
            if (params.isNotEmpty()) {
                val replaceKeys = params.map { it.first }.toSet()
                val kept = mutableListOf<Pair<String, String?>>()
                for (i in 0 until parsed.querySize) {
                    val name = parsed.queryParameterName(i)
                    if (name !in replaceKeys) {
                        kept += name to parsed.queryParameterValue(i)
                    }
                }
                builder.query(null)
                for ((k, v) in kept) {
                    builder.addQueryParameter(k, v)
                }
                for ((k, v) in params) {
                    builder.addQueryParameter(k, v)
                }
            }
            return builder.build().toString()
        }
    }
}
