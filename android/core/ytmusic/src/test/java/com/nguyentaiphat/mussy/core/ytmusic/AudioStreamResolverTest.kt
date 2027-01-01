package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.model.StreamQuality
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.test.runTest
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AudioStreamResolverTest {
    private val fakeCookieStore = object : CookieStore {
        override fun loadCookies(): String? = null
        override fun saveCookies(rawCookieHeader: String) = Unit
        override fun clearCookies() = Unit
    }

    @Test
    fun enforcesStrictGooglevideoAllowlist() {
        assertTrue(
            AudioStreamResolver.isAllowedStreamUrl(
                "https://rr1---sn-4g5e6nzz.googlevideo.com/videoplayback?expire=9999999999",
            ),
        )
        assertFalse(AudioStreamResolver.isAllowedStreamUrl("http://rr1.googlevideo.com/videoplayback"))
        assertFalse(AudioStreamResolver.isAllowedStreamUrl("https://evil.example.com/videoplayback"))
        assertFalse(AudioStreamResolver.isAllowedStreamUrl("https://user:pass@rr1.googlevideo.com/videoplayback"))
    }

    @Test
    fun selectsBestItagPerQualityTier() {
        val candidates = listOf(
            AudioCandidate(250, "https://a.googlevideo.com/250", "audio/webm; codecs=\"opus\"", "opus", 70_000, 1_000, 200),
            AudioCandidate(251, "https://a.googlevideo.com/251", "audio/webm; codecs=\"opus\"", "opus", 160_000, 2_000, 200),
            AudioCandidate(140, "https://a.googlevideo.com/140", "audio/mp4; codecs=\"mp4a.40.2\"", "aac", 128_000, 2_000, 200),
            AudioCandidate(141, "https://a.googlevideo.com/141", "audio/mp4; codecs=\"mp4a.40.2\"", "aac", 256_000, 4_000, 200),
        )
        assertEquals(251, AudioStreamResolver.pickBestCandidate(candidates, StreamQuality.HIGH_OPUS)?.itag)
        assertEquals(141, AudioStreamResolver.pickBestCandidate(candidates, StreamQuality.HIGH_AAC)?.itag)
        assertEquals(250, AudioStreamResolver.pickBestCandidate(candidates, StreamQuality.LOW)?.itag)
    }

    @Test
    fun cascadesProfilesAndValidatesRangePreflight() = runTest {
        val server = MockWebServer()
        try {
            server.start()
            val audioUrl = server.url("/videoplayback?expire=4102444800").toString()
            server.dispatcher = object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse {
                    return when (request.path) {
                        "/visitor" -> MockResponse().setBody("""{"visitorData":"CgtTEST_VD"}""")
                        "/player_fail" -> MockResponse().setBody("""{"playabilityStatus":{"status":"LOGIN_REQUIRED"}}""")
                        "/player_ok" -> MockResponse().setBody(
                            """
                            {
                              "videoDetails": { "lengthSeconds": "210" },
                              "streamingData": {
                                "adaptiveFormats": [{
                                  "itag": 251,
                                  "url": "$audioUrl",
                                  "mimeType": "audio/webm; codecs=\"opus\"",
                                  "averageBitrate": 160000,
                                  "contentLength": "2048000",
                                  "approxDurationMs": "210000"
                                }]
                              }
                            }
                            """.trimIndent(),
                        )
                        "/videoplayback?expire=4102444800" -> MockResponse()
                            .setResponseCode(206)
                            .addHeader("Content-Range", "bytes 0-1/2048000")
                            .setBody("OK")
                        else -> MockResponse().setResponseCode(404)
                    }
                }
            }

            val resolver = AudioStreamResolver(
                okHttpClient = OkHttpClient(),
                cookieStore = fakeCookieStore,
                json = Json { ignoreUnknownKeys = true },
                allowLoopbackForTest = true,
                visitorDataUrl = server.url("/visitor").toString(),
                customProfiles = listOf(
                    PlayerClientProfile("FAIL_CLIENT", "UA-1", server.url("/player_fail").toString(), false, mapOf("clientName" to "IOS")),
                    PlayerClientProfile("OK_CLIENT", "UA-2", server.url("/player_ok").toString(), false, mapOf("clientName" to "ANDROID")),
                ),
            )

            val resolved = resolver.resolve("dQw4w9WgXcQ", StreamQuality.HIGH_OPUS)
            assertNotNull(resolved)
            assertEquals(251, resolved!!.itag)
            assertEquals("opus", resolved.codec)
            assertEquals(160, resolved.bitrateKbps)
            assertEquals("UA-2", resolved.userAgent)
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun rejectsClientThat403sPastOneMegabyteAndFallsBackToCleanClient() = runTest {
        val server = MockWebServer()
        try {
            server.start()
            val badUrl = server.url("/bad?expire=4102444800").toString()
            val goodUrl = server.url("/good?expire=4102444800").toString()
            server.dispatcher = object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse {
                    val range = request.getHeader("Range").orEmpty()
                    return when (request.path) {
                        "/visitor" -> MockResponse().setBody("""{"visitorData":"CgtTEST_VD"}""")
                        "/p_bad" -> MockResponse().setBody(
                            """{"videoDetails":{"lengthSeconds":"200"},"streamingData":{"adaptiveFormats":[{"itag":251,"url":"$badUrl","mimeType":"audio/webm; codecs=\"opus\"","averageBitrate":160000,"contentLength":"3000000"}]}}""",
                        )
                        "/p_good" -> MockResponse().setBody(
                            """{"videoDetails":{"lengthSeconds":"200"},"streamingData":{"adaptiveFormats":[{"itag":251,"url":"$goodUrl","mimeType":"audio/webm; codecs=\"opus\"","averageBitrate":160000,"contentLength":"3000000"}]}}""",
                        )
                        "/bad?expire=4102444800" -> if (range.startsWith("bytes=1048576")) {
                            MockResponse().setResponseCode(403)
                        } else {
                            MockResponse().setResponseCode(206).addHeader("Content-Range", "bytes 0-1/3000000").setBody("OK")
                        }
                        "/good?expire=4102444800" -> MockResponse()
                            .setResponseCode(206)
                            .addHeader("Content-Range", "bytes 0-1/3000000")
                            .setBody("OK")
                        else -> MockResponse().setResponseCode(404)
                    }
                }
            }

            val resolver = AudioStreamResolver(
                okHttpClient = OkHttpClient(),
                cookieStore = fakeCookieStore,
                json = Json { ignoreUnknownKeys = true },
                allowLoopbackForTest = true,
                visitorDataUrl = server.url("/visitor").toString(),
                customProfiles = listOf(
                    PlayerClientProfile("BAD_1MB", "UA-BAD", server.url("/p_bad").toString(), false, mapOf("clientName" to "ANDROID_MUSIC")),
                    PlayerClientProfile("GOOD_VR", "UA-GOOD", server.url("/p_good").toString(), false, mapOf("clientName" to "ANDROID_VR")),
                ),
            )
            val resolved = resolver.resolve("dQw4w9WgXcQ", StreamQuality.HIGH_OPUS)
            assertNotNull(resolved)
            assertEquals("UA-GOOD", resolved!!.userAgent)
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun failsFastOnEof403InSingleProbeAndSkipsRemainingItagsOnBlockedProfile() = runTest {
        val server = MockWebServer()
        val badProbeCount = AtomicInteger(0)
        val firstBadRange = mutableListOf<String>()
        try {
            server.start()
            val bad251 = server.url("/bad251?expire=4102444800").toString()
            val bad140 = server.url("/bad140?expire=4102444800").toString()
            val goodUrl = server.url("/good?expire=4102444800").toString()
            server.dispatcher = object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse {
                    val range = request.getHeader("Range").orEmpty()
                    return when (request.path) {
                        "/visitor" -> MockResponse().setBody("""{"visitorData":"CgtTEST_VD"}""")
                        "/p_blocked" -> MockResponse().setBody(
                            """{"videoDetails":{"lengthSeconds":"200"},"streamingData":{"adaptiveFormats":[
                                {"itag":251,"url":"$bad251","mimeType":"audio/webm; codecs=\"opus\"","averageBitrate":160000,"contentLength":"3200000"},
                                {"itag":140,"url":"$bad140","mimeType":"audio/mp4; codecs=\"mp4a.40.2\"","averageBitrate":128000,"contentLength":"2800000"}
                            ]}}""",
                        )
                        "/p_clean" -> MockResponse().setBody(
                            """{"videoDetails":{"lengthSeconds":"200"},"streamingData":{"adaptiveFormats":[
                                {"itag":251,"url":"$goodUrl","mimeType":"audio/webm; codecs=\"opus\"","averageBitrate":160000,"contentLength":"3200000"}
                            ]}}""",
                        )
                        "/bad251?expire=4102444800", "/bad140?expire=4102444800" -> {
                            badProbeCount.incrementAndGet()
                            synchronized(firstBadRange) { firstBadRange += range }
                            MockResponse().setResponseCode(403)
                        }
                        "/good?expire=4102444800" -> MockResponse()
                            .setResponseCode(206)
                            .addHeader("Content-Range", "bytes 0-1/3200000")
                            .setBody("OK")
                        else -> MockResponse().setResponseCode(404)
                    }
                }
            }

            val resolver = AudioStreamResolver(
                okHttpClient = OkHttpClient(),
                cookieStore = fakeCookieStore,
                json = Json { ignoreUnknownKeys = true },
                allowLoopbackForTest = true,
                visitorDataUrl = server.url("/visitor").toString(),
                customProfiles = listOf(
                    PlayerClientProfile("BLOCKED_CLIENT", "UA-BLOCKED", server.url("/p_blocked").toString(), false, mapOf("clientName" to "IOS")),
                    PlayerClientProfile("CLEAN_CLIENT", "UA-CLEAN", server.url("/p_clean").toString(), false, mapOf("clientName" to "ANDROID_VR")),
                ),
            )

            val resolved = resolver.resolve("dQw4w9WgXcQ", StreamQuality.HIGH_OPUS)
            assertNotNull(resolved)
            assertEquals("UA-CLEAN", resolved!!.userAgent)
            // Must probe EOF FIRST (bytes=3199998-3199999) and abort profile after 1 single 403 (never probing bad140)
            assertEquals(1, badProbeCount.get())
            assertEquals("bytes=3199998-3199999", firstBadRange.first())
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun deduplicatesConcurrentResolvesViaSingleflight() = runTest {
        val server = MockWebServer()
        val playerHits = AtomicInteger(0)
        try {
            server.start()
            val goodUrl = server.url("/good?expire=4102444800").toString()
            server.dispatcher = object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse {
                    return when (request.path) {
                        "/visitor" -> MockResponse().setBody("""{"visitorData":"CgtTEST_VD"}""")
                        "/p_ok" -> {
                            playerHits.incrementAndGet()
                            Thread.sleep(120L)
                            MockResponse().setBody(
                                """{"videoDetails":{"lengthSeconds":"200"},"streamingData":{"adaptiveFormats":[
                                    {"itag":251,"url":"$goodUrl","mimeType":"audio/webm; codecs=\"opus\"","averageBitrate":160000,"contentLength":"2048000"}
                                ]}}""",
                            )
                        }
                        "/good?expire=4102444800" -> MockResponse()
                            .setResponseCode(206)
                            .addHeader("Content-Range", "bytes 0-1/2048000")
                            .setBody("OK")
                        else -> MockResponse().setResponseCode(404)
                    }
                }
            }

            val resolver = AudioStreamResolver(
                okHttpClient = OkHttpClient(),
                cookieStore = fakeCookieStore,
                json = Json { ignoreUnknownKeys = true },
                allowLoopbackForTest = true,
                visitorDataUrl = server.url("/visitor").toString(),
                customProfiles = listOf(
                    PlayerClientProfile("OK_CLIENT", "UA-OK", server.url("/p_ok").toString(), false, mapOf("clientName" to "ANDROID_VR")),
                ),
            )

            val results = (1..4).map {
                async { resolver.resolve("dQw4w9WgXcQ", StreamQuality.HIGH_OPUS) }
            }.awaitAll()

            assertTrue(results.all { it != null && it.userAgent == "UA-OK" })
            assertEquals(1, playerHits.get())
        } finally {
            server.shutdown()
        }
    }
}
