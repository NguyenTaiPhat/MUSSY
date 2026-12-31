package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class InnerTubeClient @Inject constructor(
    private val okHttpClient: OkHttpClient,
    private val cookieStore: CookieStore,
    private val json: Json,
) {
    suspend fun postBrowse(
        browseId: String? = null,
        params: String? = null,
        continuation: String? = null,
        hl: String = "vi",
        gl: String = "VN",
    ): JsonObject = withContext(Dispatchers.IO) {
        val url = if (!continuation.isNullOrBlank()) {
            "$BASE_URL/browse?ctoken=$continuation&continuation=$continuation&type=next&prettyPrint=false"
        } else {
            "$BASE_URL/browse?prettyPrint=false"
        }
        val payload = buildJsonObject {
            put("context", buildWebRemixContext(hl, gl))
            if (continuation.isNullOrBlank()) {
                if (!browseId.isNullOrBlank()) put("browseId", browseId)
                if (!params.isNullOrBlank()) put("params", params)
            }
        }
        executePost(url, payload)
    }

    suspend fun postSearch(
        query: String,
        params: String? = SEARCH_SONGS_PARAMS,
        continuation: String? = null,
        hl: String = "vi",
        gl: String = "VN",
    ): JsonObject = withContext(Dispatchers.IO) {
        val url = if (!continuation.isNullOrBlank()) {
            "$BASE_URL/search?ctoken=$continuation&continuation=$continuation&type=next&prettyPrint=false"
        } else {
            "$BASE_URL/search?prettyPrint=false"
        }
        val payload = buildJsonObject {
            put("context", buildWebRemixContext(hl, gl))
            if (continuation.isNullOrBlank()) {
                put("query", query)
                if (!params.isNullOrBlank()) put("params", params)
            }
        }
        executePost(url, payload)
    }

    suspend fun postNext(
        videoId: String,
        playlistId: String? = null,
        hl: String = "vi",
        gl: String = "VN",
    ): JsonObject = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("context", buildWebRemixContext(hl, gl))
            put("videoId", videoId)
            put("playlistId", playlistId ?: "RDAMVM$videoId")
            put("isAudioOnly", true)
        }
        executePost("$BASE_URL/next?prettyPrint=false", payload)
    }

    suspend fun postLike(
        videoId: String,
        liked: Boolean,
        hl: String = "vi",
        gl: String = "VN",
    ): JsonObject = withContext(Dispatchers.IO) {
        val endpoint = if (liked) "like/like" else "like/removelike"
        val payload = buildJsonObject {
            put("context", buildWebRemixContext(hl, gl))
            putJsonObject("target") {
                put("videoId", videoId)
            }
        }
        executePost("$BASE_URL/$endpoint?prettyPrint=false", payload)
    }

    suspend fun postWebRemixPlayer(
        videoId: String,
        cpn: String,
        playlistId: String? = null,
        hl: String = "vi",
        gl: String = "VN",
    ): JsonObject = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("context", buildWebRemixContext(hl, gl))
            put("videoId", videoId)
            put("cpn", cpn)
            put("contentCheckOk", true)
            put("racyCheckOk", true)
            putJsonObject("playbackContext") {
                putJsonObject("contentPlaybackContext") {
                    put("html5Preference", "HTML5_PREF_WANTS")
                }
            }
            if (!playlistId.isNullOrBlank()) {
                put("playlistId", playlistId)
            }
        }
        executePost("$BASE_URL/player?prettyPrint=false", payload)
    }

    suspend fun postAndroidVrPlayer(videoId: String): JsonObject = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("videoId", videoId)
            putJsonObject("context") {
                putJsonObject("client") {
                    put("clientName", "ANDROID_VR")
                    put("clientVersion", "1.60.19")
                    put("androidSdkVersion", 32)
                    put("hl", "en")
                    put("gl", "US")
                }
            }
        }
        val body = payload.toString().toRequestBody(JSON_MEDIA_TYPE)
        val req = Request.Builder()
            .url("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
            .post(body)
            .header("Content-Type", "application/json")
            .build()
        okHttpClient.newCall(req).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful || raw.isBlank()) {
                throw IllegalStateException("VR player HTTP ${response.code}")
            }
            json.parseToJsonElement(raw) as JsonObject
        }
    }

    suspend fun postAccountMenu(hl: String = "vi", gl: String = "VN"): JsonObject =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                put("context", buildWebRemixContext(hl, gl))
            }
            executePost("$BASE_URL/account/account_menu?prettyPrint=false", payload)
        }

    suspend fun getWithAuth(url: String): Boolean = withContext(Dispatchers.IO) {
        val cookies = cookieStore.loadCookies()?.takeIf { it.isNotBlank() } ?: return@withContext false
        val builder = Request.Builder()
            .url(url)
            .get()
            .header("User-Agent", WEB_USER_AGENT)
            .header("Origin", SapisidHashSigner.YTM_ORIGIN)
            .header("Referer", "https://music.youtube.com/")
            .header("Cookie", cookies)
            .header("X-Goog-AuthUser", "0")
        SapisidHashSigner.compute(cookies)?.let { auth ->
            builder.header("Authorization", auth)
        }
        runCatching {
            okHttpClient.newCall(builder.build()).execute().use { it.isSuccessful }
        }.getOrDefault(false)
    }

    suspend fun getYouTubeOEmbed(videoUrl: String): JsonObject? = withContext(Dispatchers.IO) {
        val reqUrl = "https://www.youtube.com/oembed".toHttpUrl().newBuilder()
            .addQueryParameter("url", videoUrl)
            .addQueryParameter("format", "json")
            .build()
        val req = Request.Builder()
            .url(reqUrl)
            .get()
            .header("User-Agent", WEB_USER_AGENT)
            .build()
        runCatching {
            okHttpClient.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful || raw.isBlank()) return@use null
                json.parseToJsonElement(raw) as? JsonObject
            }
        }.getOrNull()
    }

    private fun executePost(url: String, payload: JsonObject): JsonObject {
        val body = payload.toString().toRequestBody(JSON_MEDIA_TYPE)
        val builder = Request.Builder()
            .url(url)
            .post(body)
            .header("User-Agent", WEB_USER_AGENT)
            .header("Content-Type", "application/json")
            .header("Origin", SapisidHashSigner.YTM_ORIGIN)
            .header("Referer", "https://music.youtube.com/")
            .header("X-Origin", SapisidHashSigner.YTM_ORIGIN)
            .header("X-YouTube-Client-Name", "67")
            .header("X-YouTube-Client-Version", WEB_REMIX_VERSION)

        val cookies = cookieStore.loadCookies()
        if (!cookies.isNullOrBlank()) {
            builder.header("Cookie", cookies)
            builder.header("X-Goog-AuthUser", "0")
            SapisidHashSigner.compute(cookies)?.let { auth ->
                builder.header("Authorization", auth)
            }
        }

        okHttpClient.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful || raw.isBlank()) {
                throw IllegalStateException("InnerTube HTTP ${response.code} for $url")
            }
            return json.parseToJsonElement(raw) as JsonObject
        }
    }

    private fun buildWebRemixContext(hl: String, gl: String): JsonObject = buildJsonObject {
        putJsonObject("client") {
            put("clientName", "WEB_REMIX")
            put("clientVersion", WEB_REMIX_VERSION)
            put("hl", hl)
            put("gl", gl)
            put("platform", "DESKTOP")
        }
    }

    companion object {
        private const val BASE_URL = "https://music.youtube.com/youtubei/v1"
        private const val WEB_REMIX_VERSION = "1.20250301.03.00"
        private const val WEB_USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        const val SEARCH_SONGS_PARAMS = "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D"
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
    }
}
