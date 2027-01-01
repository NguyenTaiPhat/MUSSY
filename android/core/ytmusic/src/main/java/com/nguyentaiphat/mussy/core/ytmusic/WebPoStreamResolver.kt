package com.nguyentaiphat.mussy.core.ytmusic

import android.annotation.SuppressLint
import android.content.Context
import android.util.Base64
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.model.ResolvedAudioStream
import com.nguyentaiphat.mussy.core.model.StreamQuality
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayInputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import javax.inject.Inject
import javax.inject.Singleton

data class WebPoResolveResult(
    val stream: ResolvedAudioStream,
    val altStreamUrl: String? = null,
)

/**
 * Native Android Chromium WebView BotGuard WebPO + Innertube resolver.
 * 1:1 architectural port of Mussy Desktop `ytm-webpo-resolver.ts` so streams past YouTube's
 * 1 MB PoToken cliff play cleanly and download 100% offline.
 */
@Singleton
class WebPoStreamResolver @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
    private val cookieStore: CookieStore,
    private val json: Json,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val initMutex = Mutex()
    private val callSeq = AtomicInteger(1)
    private val warmUpTriggered = AtomicBoolean(false)
    private val pendingCalls = ConcurrentHashMap<String, CompletableDeferred<WebPoResolveResult?>>()

    @Volatile
    private var webView: WebView? = null
    @Volatile
    private var readyDeferred: CompletableDeferred<Boolean>? = null

    /**
     * Pre-warms Chromium WebView + BotGuard WebPO minter + YouTube base.js in the background
     * at app startup so the user's very first song tap plays in <1s instead of waiting 8-15s.
     */
    fun warmUpAsync() {
        if (!warmUpTriggered.compareAndSet(false, true)) return
        scope.launch {
            val ready = runCatching { ensureWebViewReady() }.getOrDefault(false)
            if (!ready) {
                warmUpTriggered.set(false)
                return@launch
            }
            withContext(Dispatchers.Main) {
                webView?.evaluateJavascript(
                    "window.mussyWarmUpWebPo && window.mussyWarmUpWebPo();",
                    null,
                )
            }
        }
    }

    suspend fun resolve(
        videoId: String,
        quality: StreamQuality,
        forceRefresh: Boolean = false,
    ): ResolvedAudioStream? = resolveWithFallback(videoId, quality, forceRefresh)?.stream

    suspend fun resolveWithFallback(
        videoId: String,
        quality: StreamQuality,
        forceRefresh: Boolean = false,
    ): WebPoResolveResult? {
        Log.i("MussyWebPO", "resolve start videoId=$videoId quality=${quality.wireKey} force=$forceRefresh")
        val ready = ensureWebViewReady()
        Log.i("MussyWebPO", "webview ready=$ready")
        if (!ready) return null

        val callId = "call_${callSeq.getAndIncrement()}"
        val deferred = CompletableDeferred<WebPoResolveResult?>()
        pendingCalls[callId] = deferred

        val jsVid = quoteJs(videoId)
        val jsQuality = quoteJs(quality.wireKey)
        val jsCallId = quoteJs(callId)
        val jsForce = if (forceRefresh) "true" else "false"

        withContext(Dispatchers.Main) {
            webView?.evaluateJavascript(
                "window.mussyResolveWebPo && window.mussyResolveWebPo($jsCallId, $jsVid, $jsQuality, $jsForce);",
                null,
            ) ?: deferred.complete(null)
        }

        val result = withTimeoutOrNull(RESOLVE_TIMEOUT_MS) { deferred.await() }
        pendingCalls.remove(callId)
        return result
    }

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun ensureWebViewReady(): Boolean {
        val existingReady = readyDeferred
        if (webView != null && existingReady != null && existingReady.isCompleted) {
            if (existingReady.await()) return true
        }
        return initMutex.withLock {
            val recheck = readyDeferred
            if (webView != null && recheck != null && recheck.isCompleted) {
                if (recheck.await()) return@withLock true
            }
            // Reset broken state if a previous WebView init failed or timed out
            withContext(Dispatchers.Main) {
                runCatching { webView?.destroy() }
                webView = null
            }
            readyDeferred = null

            val ready = CompletableDeferred<Boolean>()
            readyDeferred = ready

            withContext(Dispatchers.Main) {
                try {
                    val wv = WebView(context).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.cacheMode = WebSettings.LOAD_NO_CACHE
                        settings.userAgentString = DESKTOP_RELAY_UA
                        addJavascriptInterface(NativeBridge(ready), "MussyNativeBridge")
                        webChromeClient = object : WebChromeClient() {
                            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                                Log.d("MussyWebPO", "JS[${consoleMessage?.messageLevel()}]: ${consoleMessage?.message()}")
                                return true
                            }
                        }
                        webViewClient = object : WebViewClient() {
                            override fun shouldInterceptRequest(
                                view: WebView?,
                                request: WebResourceRequest?,
                            ): WebResourceResponse? {
                                val u = request?.url?.toString().orEmpty()
                                if (u == INTERNAL_BUNDLE_URL) {
                                    return runCatching {
                                        val stream = context.assets.open("mussy_webpo.js")
                                        WebResourceResponse("application/javascript", "UTF-8", stream)
                                    }.getOrNull()
                                }
                                return super.shouldInterceptRequest(view, request)
                            }
                        }
                    }
                    webView = wv
                    val html = """
                        <!DOCTYPE html>
                        <html>
                          <head>
                            <meta charset="utf-8" />
                            <script src="$INTERNAL_BUNDLE_URL"></script>
                          </head>
                          <body></body>
                        </html>
                    """.trimIndent()
                    wv.loadDataWithBaseURL(
                        "https://www.youtube.com/",
                        html,
                        "text/html",
                        "UTF-8",
                        null,
                    )
                } catch (_: Exception) {
                    ready.complete(false)
                }
            }
            val ok = withTimeoutOrNull(INIT_TIMEOUT_MS) { ready.await() } ?: false
            if (!ok) {
                readyDeferred = null
                withContext(Dispatchers.Main) {
                    runCatching { webView?.destroy() }
                    webView = null
                }
            }
            ok
        }
    }

    private inner class NativeBridge(
        private val readySignal: CompletableDeferred<Boolean>,
    ) {
        @JavascriptInterface
        fun onReady() {
            readySignal.complete(true)
        }

        @JavascriptInterface
        fun onResolveResult(callId: String, payloadJson: String) {
            val deferred = pendingCalls.remove(callId) ?: return
            val parsed = runCatching {
                val obj = json.parseToJsonElement(payloadJson) as? JsonObject ?: return@runCatching null
                val err = (obj["error"] as? JsonPrimitive)?.contentOrNull
                if (!err.isNullOrBlank()) {
                    Log.w("MussyWebPO", "resolve error ($callId): $err")
                    return@runCatching null
                }
                val url = (obj["streamUrl"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
                if (url.isEmpty() || !AudioStreamResolver.isAllowedStreamUrl(url)) {
                    return@runCatching null
                }
                Log.i("MussyWebPO", "resolved OK ($callId) itag=${obj["itag"]} len=${obj["contentLength"]}")
                val rawAltUrl = (obj["altStreamUrl"] as? JsonPrimitive)?.contentOrNull?.trim()
                val safeAltUrl = rawAltUrl?.takeIf {
                    it.isNotEmpty() && AudioStreamResolver.isAllowedStreamUrl(it)
                }
                WebPoResolveResult(
                    stream = ResolvedAudioStream(
                        streamUrl = url,
                        userAgent = (obj["userAgent"] as? JsonPrimitive)?.contentOrNull ?: DESKTOP_RELAY_UA,
                        mimeType = (obj["mimeType"] as? JsonPrimitive)?.contentOrNull ?: "audio/webm; codecs=\"opus\"",
                        bitrateKbps = ((obj["bitrateKbps"] as? JsonPrimitive)?.intOrNull ?: 128).coerceAtLeast(32),
                        itag = (obj["itag"] as? JsonPrimitive)?.intOrNull ?: 0,
                        codec = (obj["codec"] as? JsonPrimitive)?.contentOrNull ?: "opus",
                        durationSec = (obj["durationSec"] as? JsonPrimitive)?.longOrNull ?: 0L,
                        contentLength = (obj["contentLength"] as? JsonPrimitive)?.longOrNull,
                        expiresAtMs = AudioStreamResolver.parseExpireMsFromUrl(url),
                    ),
                    altStreamUrl = safeAltUrl,
                )
            }.getOrNull()
            deferred.complete(parsed)
        }

        @JavascriptInterface
        fun relayHttp(
            reqId: String,
            url: String,
            method: String,
            headersJson: String,
            bodyBase64: String,
        ) {
            scope.launch {
                val responseJson = executeRelay(url, method, headersJson, bodyBase64)
                val jsReqId = quoteJs(reqId)
                val jsPayload = quoteJs(responseJson)
                withContext(Dispatchers.Main) {
                    webView?.evaluateJavascript(
                        "window.__mussyRelayDone && window.__mussyRelayDone($jsReqId, $jsPayload);",
                        null,
                    )
                }
            }
        }
    }

    private fun executeRelay(
        url: String,
        method: String,
        headersJson: String,
        bodyBase64: String,
    ): String {
        val parsedUrl = url.toHttpUrlOrNull()
            ?: return """{"error":"invalid_url"}"""
        val host = parsedUrl.host.lowercase()
        if (parsedUrl.scheme != "https" || host !in ALLOWED_RELAY_HOSTS) {
            return """{"error":"blocked_host"}"""
        }

        return try {
            val reqHeaders = runCatching {
                json.parseToJsonElement(headersJson) as? JsonObject
            }.getOrNull()

            var contentType: String? = null
            val builder = Request.Builder().url(parsedUrl)
            reqHeaders?.forEach { (k, v) ->
                val lower = k.lowercase()
                val strVal = (v as? JsonPrimitive)?.contentOrNull ?: return@forEach
                if (lower == "content-type") {
                    contentType = strVal
                }
                if (lower in ALLOWED_RELAY_HEADERS) {
                    builder.header(k, strVal)
                }
            }

            if (host == "music.youtube.com" || host == "www.youtube.com" || host == "youtubei.googleapis.com") {
                val cookies = cookieStore.loadCookies()
                if (!cookies.isNullOrBlank()) {
                    builder.header("Cookie", cookies)
                    if (host == "music.youtube.com") {
                        SapisidHashSigner.compute(cookies)?.let { auth ->
                            builder.header("Authorization", auth)
                        }
                    }
                }
            }

            val upperMethod = method.uppercase()
            if (upperMethod == "POST") {
                val bodyBytes = if (bodyBase64.isNotEmpty()) {
                    Base64.decode(bodyBase64, Base64.DEFAULT)
                } else {
                    ByteArray(0)
                }
                if (bodyBytes.size > MAX_RELAY_BODY_BYTES) {
                    return """{"error":"body_too_large"}"""
                }
                val mediaType = (contentType ?: "application/json; charset=utf-8").toMediaTypeOrNull()
                builder.post(bodyBytes.toRequestBody(mediaType))
            } else {
                builder.get()
            }

            okHttpClient.newCall(builder.build()).execute().use { resp ->
                val bytes = resp.body?.bytes() ?: ByteArray(0)
                if (bytes.size > MAX_RELAY_RESPONSE_BYTES) {
                    return """{"error":"response_too_large"}"""
                }
                val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                buildJsonObject {
                    put("status", resp.code)
                    put("statusText", resp.message)
                    putJsonObject("headers") {
                        for (i in 0 until resp.headers.size) {
                            put(resp.headers.name(i), resp.headers.value(i))
                        }
                    }
                    put("bodyBase64", b64)
                }.toString()
            }
        } catch (e: Exception) {
            buildJsonObject {
                put("error", e.message ?: "relay_failed")
            }.toString()
        }
    }

    private fun quoteJs(raw: String): String {
        val sb = StringBuilder(raw.length + 2)
        sb.append('"')
        for (ch in raw) {
            when (ch) {
                '\\' -> sb.append("\\\\")
                '"' -> sb.append("\\\"")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                '\u2028' -> sb.append("\\u2028")
                '\u2029' -> sb.append("\\u2029")
                else -> sb.append(ch)
            }
        }
        sb.append('"')
        return sb.toString()
    }

    companion object {
        private const val INTERNAL_BUNDLE_URL = "https://www.youtube.com/__mussy_internal/webpo.js"
        private const val DESKTOP_RELAY_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"
        private const val INIT_TIMEOUT_MS = 10_000L
        private const val RESOLVE_TIMEOUT_MS = 15_000L
        private const val MAX_RELAY_BODY_BYTES = 512 * 1024
        private const val MAX_RELAY_RESPONSE_BYTES = 8 * 1024 * 1024

        private val ALLOWED_RELAY_HOSTS = setOf(
            "jnn-pa.googleapis.com",
            "www.youtube.com",
            "music.youtube.com",
            "youtubei.googleapis.com",
            "www.gstatic.com",
        )

        private val ALLOWED_RELAY_HEADERS = setOf(
            "accept",
            "accept-language",
            "content-type",
            "origin",
            "referer",
            "user-agent",
            "x-goog-api-key",
            "x-goog-visitor-id",
            "x-origin",
            "x-user-agent",
            "x-youtube-client-name",
            "x-youtube-client-version",
        )
    }
}
