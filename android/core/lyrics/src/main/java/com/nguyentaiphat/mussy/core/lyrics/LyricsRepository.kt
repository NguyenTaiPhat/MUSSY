package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.database.dao.LyricsDao
import com.nguyentaiphat.mussy.core.database.entity.LyricsCacheEntity
import com.nguyentaiphat.mussy.core.model.LyricsCandidate
import com.nguyentaiphat.mussy.core.model.LyricsFormat
import com.nguyentaiphat.mussy.core.model.LyricsPayload
import com.nguyentaiphat.mussy.core.model.LyricsSyncBadge
import com.nguyentaiphat.mussy.core.model.SponsorBlockSegment
import com.nguyentaiphat.mussy.core.model.SyncedLyricLine
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.ytmusic.InnerTubeClient
import com.nguyentaiphat.mussy.core.ytmusic.SponsorBlockClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Parallel Multi-Source Lyrics & Auto-Sync Repository:
 * Races 5 live providers + SponsorBlock MV intro detection concurrently inside a tight timeout window
 * and selects the globally highest-sync candidate via [LyricsSyncEngine]:
 *  1. YouTube Music `ANDROID_MUSIC` Timed Lyrics (`timedLyricsData`, locked 1:1 to `videoId`)
 *  2. SimpMusic Lyrics API (`v1/{videoId}`, community YTM `videoId` database strong on V-Pop & MVs)
 *  3. LRCLIB (`/api/get` + `/api/search` + Vietnamese/primary-artist variants)
 *  4. NetEase Cloud Music (`YRC` exact word timing + `LRC`)
 *  5. YouTube TimedText Captions (`json3` via `ANDROID_VR` player — lifesaver for MVs, live, indie, rap)
 *  6. Lyrics.ovh plain fallback (only when all 5 above miss)
 * Plus automatic SponsorBlock `music_offtopic`/`intro` MV offset compensation and Slowed/Sped-Up `timeScale`.
 */
@Singleton
class LyricsRepository @Inject constructor(
    private val okHttpClient: OkHttpClient,
    private val innerTubeClient: InnerTubeClient,
    private val sponsorBlockClient: SponsorBlockClient,
    private val lyricsDao: LyricsDao,
    private val json: Json,
) {
    private val fastHttp: OkHttpClient by lazy {
        okHttpClient.newBuilder()
            .connectTimeout(3_500, TimeUnit.MILLISECONDS)
            .readTimeout(4_500, TimeUnit.MILLISECONDS)
            .build()
    }

    suspend fun getLyricsForTrack(
        track: Track,
        forceRefresh: Boolean = false,
    ): LyricsPayload = withContext(Dispatchers.IO) {
        val cached = lyricsDao.getByTrackId(track.id)
        if (!forceRefresh && cached != null) {
            val decoded = runCatching {
                json.decodeFromString<LyricsPayload>(cached.payloadJson)
            }.getOrNull()
            val hasStaleMetadataTags = decoded?.syncedLines?.any { it.text.contains("{agent:") } == true
            val isPlainAutoCache = decoded != null && !cached.isCustom &&
                decoded.format == LyricsFormat.PLAIN &&
                System.currentTimeMillis() - cached.updatedAtMs > PLAIN_CACHE_TTL_MS
            if (decoded != null &&
                !hasStaleMetadataTags &&
                !isPlainAutoCache &&
                (cached.isCustom || System.currentTimeMillis() - cached.updatedAtMs < CACHE_TTL_MS)
            ) {
                return@withContext enrichPayload(
                    decoded.copy(offsetSec = cached.offsetSec, isCustom = cached.isCustom),
                    track.durationSec,
                )
            }
        }

        val preservedOffset = cached?.offsetSec ?: 0f
        val fetched = fetchBestLyricsParallel(
            trackId = track.id,
            title = track.title,
            artist = track.artistName,
            album = track.albumTitle,
            durationSec = track.durationSec.takeIf { it > 0 },
            videoId = track.videoId,
        )

        val finalPayload = enrichPayload(
            (fetched ?: LyricsPayload(trackId = track.id, found = false, syncBadge = LyricsSyncBadge.PLAIN))
                .copy(offsetSec = preservedOffset, isCustom = false),
            track.durationSec,
        )

        if (finalPayload.found) {
            lyricsDao.upsert(
                LyricsCacheEntity(
                    trackId = track.id,
                    payloadJson = json.encodeToString(finalPayload),
                    offsetSec = preservedOffset,
                    isCustom = false,
                    updatedAtMs = System.currentTimeMillis(),
                ),
            )
        }
        finalPayload
    }

    suspend fun setOffsetSec(trackId: String, offsetSec: Float) = withContext(Dispatchers.IO) {
        val clamped = offsetSec.coerceIn(-45f, 45f)
        val existing = lyricsDao.getByTrackId(trackId)
        if (existing != null) {
            val updatedPayload = runCatching {
                json.decodeFromString<LyricsPayload>(existing.payloadJson).copy(offsetSec = clamped)
            }.getOrNull()
            if (updatedPayload != null) {
                lyricsDao.upsert(
                    existing.copy(
                        payloadJson = json.encodeToString(updatedPayload),
                        offsetSec = clamped,
                        updatedAtMs = System.currentTimeMillis(),
                    ),
                )
            } else {
                lyricsDao.updateOffset(trackId, clamped, System.currentTimeMillis())
            }
        }
    }

    suspend fun saveCustomLyrics(
        trackId: String,
        rawText: String,
        durationSec: Int = 0,
    ): LyricsPayload = withContext(Dispatchers.IO) {
        val trimmed = rawText.trim()
        val existingOffset = lyricsDao.getByTrackId(trackId)?.offsetSec ?: 0f
        val synced = LrcParser.parseLrc(trimmed)
        val isLrc = synced.isNotEmpty()
        val payload = enrichPayload(
            LyricsPayload(
                trackId = trackId,
                found = trimmed.isNotEmpty(),
                format = if (isLrc) LyricsFormat.LRC else LyricsFormat.PLAIN,
                plainText = if (isLrc) synced.joinToString("\n") { it.text } else trimmed,
                syncedLines = synced,
                language = "vi",
                isInstrumental = false,
                sourceProvider = "custom",
                rightsAttribution = null,
                offsetSec = existingOffset,
                autoOffsetSec = 0f,
                timeScale = 1f,
                syncBadge = LyricsSyncBadge.CUSTOM,
                isCustom = true,
            ),
            durationSec,
        )
        lyricsDao.upsert(
            LyricsCacheEntity(
                trackId = trackId,
                payloadJson = json.encodeToString(payload),
                offsetSec = existingOffset,
                isCustom = true,
                updatedAtMs = System.currentTimeMillis(),
            ),
        )
        payload
    }

    suspend fun clearCustomLyrics(track: Track): LyricsPayload = withContext(Dispatchers.IO) {
        lyricsDao.deleteByTrackId(track.id)
        getLyricsForTrack(track, forceRefresh = true)
    }

    suspend fun applyCandidate(
        trackId: String,
        candidate: LyricsCandidate,
        durationSec: Int = 0,
    ): LyricsPayload = withContext(Dispatchers.IO) {
        val existingOffset = lyricsDao.getByTrackId(trackId)?.offsetSec ?: 0f
        val synced = if (candidate.format == LyricsFormat.LRC) LrcParser.parseLrc(candidate.content) else emptyList()
        val payload = enrichPayload(
            LyricsPayload(
                trackId = trackId,
                found = true,
                format = if (synced.isNotEmpty()) LyricsFormat.LRC else LyricsFormat.PLAIN,
                plainText = if (synced.isNotEmpty()) synced.joinToString("\n") { it.text } else candidate.content,
                syncedLines = synced,
                language = "vi",
                isInstrumental = false,
                sourceProvider = candidate.source,
                rightsAttribution = attributionFor(candidate.source),
                offsetSec = existingOffset,
                autoOffsetSec = 0f,
                timeScale = 1f,
                syncBadge = LyricsSyncBadge.CUSTOM,
                isCustom = true,
            ),
            durationSec,
        )
        lyricsDao.upsert(
            LyricsCacheEntity(
                trackId = trackId,
                payloadJson = json.encodeToString(payload),
                offsetSec = existingOffset,
                isCustom = true,
                updatedAtMs = System.currentTimeMillis(),
            ),
        )
        payload
    }

    suspend fun searchCandidates(
        title: String,
        artist: String,
        durationSec: Int? = null,
        videoId: String? = null,
    ): List<LyricsCandidate> = withContext(Dispatchers.IO) {
        val cleanTitle = LyricsQueryNormalizer.cleanMetadataString(title).ifBlank { title.trim() }
        val cleanArtist = LyricsQueryNormalizer.cleanArtistName(artist).ifBlank { artist.trim() }
        val freeQ = listOf(cleanTitle, cleanArtist).filter { it.isNotBlank() }.joinToString(" ")
        if (freeQ.isBlank() && videoId.isNullOrBlank()) return@withContext emptyList()

        coroutineScope {
            val simpJob = async {
                if (videoId.isNullOrBlank()) emptyList()
                else withTimeoutOrNull(3_200L) { fetchSimpMusicCandidates(videoId, cleanTitle, cleanArtist, durationSec) }.orEmpty()
            }
            val captionJob = async {
                if (videoId.isNullOrBlank()) emptyList()
                else withTimeoutOrNull(3_200L) { fetchYouTubeCaptionCandidates(videoId, cleanTitle, cleanArtist, durationSec) }.orEmpty()
            }
            val neteaseJob = async {
                withTimeoutOrNull(3_500L) {
                    fetchNetEaseMatches(
                        freeQuery = freeQ,
                        expectedTitle = cleanTitle,
                        expectedArtist = cleanArtist,
                        targetDurationSec = durationSec,
                        maxSongs = 4,
                    ).map { m ->
                        LyricsCandidate(
                            id = "netease_${m.songId}",
                            title = m.title,
                            artist = m.artist,
                            album = m.album,
                            durationSec = m.durationSec,
                            format = LyricsFormat.LRC,
                            content = m.content,
                            preview = LrcParser.buildLyricsPreview(m.content),
                            source = if (m.hasWordTiming) "netease_yrc" else "netease_lrc",
                            hasWordTiming = m.hasWordTiming,
                        )
                    }
                }.orEmpty()
            }
            val lrclibJob = async {
                withTimeoutOrNull(3_500L) {
                    fetchLrclibSearchRaw(cleanTitle, cleanArtist, freeQ).take(8).mapNotNull { item ->
                        val obj = item as? JsonObject ?: return@mapNotNull null
                        val synced = (obj["syncedLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
                        val plain = (obj["plainLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
                        val content = when {
                            synced.isNotEmpty() && LrcParser.hasLrcTimestamps(synced) -> synced
                            plain.isNotEmpty() -> plain
                            else -> return@mapNotNull null
                        }
                        val isLrc = content == synced
                        val id = (obj["id"] as? JsonPrimitive)?.longOrNull ?: content.hashCode().toLong()
                        val itemTitle = (obj["trackName"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty().ifEmpty { cleanTitle }
                        val itemArtist = (obj["artistName"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty().ifEmpty { cleanArtist }
                        val itemAlbum = (obj["albumName"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
                        val itemDur = (obj["duration"] as? JsonPrimitive)?.doubleOrNull?.roundToInt() ?: 0
                        LyricsCandidate(
                            id = "lrclib_$id",
                            title = itemTitle,
                            artist = itemArtist,
                            album = itemAlbum,
                            durationSec = itemDur,
                            format = if (isLrc) LyricsFormat.LRC else LyricsFormat.PLAIN,
                            content = content,
                            preview = LrcParser.buildLyricsPreview(content),
                            source = "lrclib",
                            hasWordTiming = isLrc && LrcParser.hasExactWordTimingTags(content),
                        )
                    }
                }.orEmpty()
            }

            val combined = simpJob.await() + captionJob.await() + neteaseJob.await() + lrclibJob.await()
            combined.sortedWith(
                compareByDescending<LyricsCandidate> { it.source == "simpmusic" || it.source == "youtube_cc" }
                    .thenByDescending { it.format == LyricsFormat.LRC }
                    .thenBy { cand ->
                        if (durationSec != null && durationSec > 0 && cand.durationSec > 0) {
                            abs(cand.durationSec - durationSec)
                        } else {
                            50
                        }
                    }
                    .thenByDescending { it.hasWordTiming },
            )
        }
    }

    private data class ScoredCandidate(
        val payload: LyricsPayload,
        val score: Int,
    )

    private suspend fun fetchBestLyricsParallel(
        trackId: String,
        title: String,
        artist: String,
        album: String?,
        durationSec: Int?,
        videoId: String?,
    ): LyricsPayload? = coroutineScope {
        val speedTag = LyricsQueryNormalizer.detectSpeedTag(title)
        val queryCandidates = LyricsQueryNormalizer.buildLyricsCandidates(title, artist)
        val expectedTitles = (listOf(title) + queryCandidates.map { it.trackName }).distinct()
        val expectedArtists = (listOf(artist) + queryCandidates.map { it.artistName }).distinct()
        val cleanTitle = LyricsQueryNormalizer.cleanMetadataString(title).ifBlank { title.trim() }
        val cleanArtist = LyricsQueryNormalizer.cleanArtistName(artist).ifBlank { artist.trim() }
        val primaryArtist = LyricsQueryNormalizer.primaryArtistName(cleanArtist)
        val freeQ = listOf(cleanTitle, primaryArtist.ifBlank { cleanArtist }).filter { it.isNotBlank() }.joinToString(" ")

        // Race all 5 lyric providers + SponsorBlock MV intro lookup concurrently!
        val sponsorJob = async {
            if (videoId.isNullOrBlank()) emptyList()
            else withTimeoutOrNull(2_400L) {
                sponsorBlockClient.fetchSegments(videoId, listOf("music_offtopic", "intro"))
            }.orEmpty()
        }
        val ytmJob = async {
            if (videoId.isNullOrBlank()) null
            else withTimeoutOrNull(4_000L) { fetchYtmLyrics(trackId, videoId) }
        }
        val simpJob = async {
            if (videoId.isNullOrBlank()) null
            else withTimeoutOrNull(3_800L) { fetchSimpMusicLyrics(trackId, videoId) }
        }
        val lrclibJob = async {
            withTimeoutOrNull(4_200L) {
                fetchAllLrclibCandidates(
                    trackId = trackId,
                    queryCandidates = queryCandidates,
                    expectedTitles = expectedTitles,
                    expectedArtists = expectedArtists,
                    album = album,
                    freeQ = freeQ,
                    durationSec = durationSec,
                )
            }.orEmpty()
        }
        val neteaseJob = async {
            withTimeoutOrNull(4_200L) {
                fetchNetEaseMatches(
                    freeQuery = freeQ,
                    expectedTitle = cleanTitle,
                    expectedArtist = primaryArtist.ifBlank { cleanArtist },
                    targetDurationSec = durationSec,
                    maxSongs = 4,
                )
            }.orEmpty()
        }
        val captionsJob = async {
            if (videoId.isNullOrBlank()) null
            else withTimeoutOrNull(4_000L) { fetchBestYouTubeCaptionLyrics(trackId, videoId) }
        }

        val sponsorSegments = sponsorJob.await()
        val scoredPool = mutableListOf<ScoredCandidate>()

        // 1. YouTube Music official (timedLyricsData or plain)
        ytmJob.await()?.let { ytm ->
            val eval = LyricsSyncEngine.SyncedCandidateEval(
                sourceId = ytm.sourceProvider,
                format = ytm.format,
                isVideoIdExact = true,
                isCaptionTrack = false,
                isAutoCaption = false,
                hasWordTiming = false,
                strictMetadataMatch = true,
                trackDurationSec = durationSec,
                lyricDurationSec = durationSec,
                autoOffsetSec = 0f,
                timeScale = 1f,
                qualityScore = if (ytm.syncedLines.isNotEmpty()) 200 else 0,
                lineCount = ytm.syncedLines.size,
            )
            scoredPool += ScoredCandidate(
                payload = ytm.copy(syncBadge = LyricsSyncEngine.resolveBadge(eval)),
                score = LyricsSyncEngine.scoreCandidate(eval),
            )
        }

        // 2. SimpMusic videoId lyrics
        simpJob.await()?.let { simp ->
            val eval = LyricsSyncEngine.SyncedCandidateEval(
                sourceId = "simpmusic",
                format = simp.format,
                isVideoIdExact = true,
                isCaptionTrack = false,
                isAutoCaption = false,
                hasWordTiming = simp.hasExactWordTiming,
                strictMetadataMatch = true,
                trackDurationSec = durationSec,
                lyricDurationSec = durationSec,
                autoOffsetSec = 0f,
                timeScale = 1f,
                qualityScore = if (simp.syncedLines.isNotEmpty()) 220 else 0,
                lineCount = simp.syncedLines.size,
            )
            scoredPool += ScoredCandidate(
                payload = simp.copy(syncBadge = LyricsSyncEngine.resolveBadge(eval)),
                score = LyricsSyncEngine.scoreCandidate(eval),
            )
        }

        // 3. LRCLIB candidates (with MV SponsorBlock Auto-Offset & Slowed/Sped-Up TimeScale!)
        for (item in lrclibJob.await()) {
            scoredPool += evaluateStudioCandidate(
                payload = item.payload,
                lyricDurationSec = item.durationSec,
                trackDurationSec = durationSec,
                strictMetadata = item.strictMatch,
                hasWordTiming = item.payload.hasExactWordTiming,
                qualityScore = item.qualityScore,
                speedTag = speedTag,
                sponsorSegments = sponsorSegments,
            )
        }

        // 4. NetEase candidates (with MV SponsorBlock Auto-Offset & Slowed/Sped-Up TimeScale!)
        for (m in neteaseJob.await()) {
            val lines = LrcParser.parseLrc(m.content)
            if (lines.isEmpty()) continue
            val payload = LyricsPayload(
                trackId = trackId,
                found = true,
                format = LyricsFormat.LRC,
                plainText = lines.joinToString("\n") { it.text },
                syncedLines = lines,
                language = "vi",
                sourceProvider = if (m.hasWordTiming) "netease_yrc" else "netease_lrc",
                rightsAttribution = attributionFor(if (m.hasWordTiming) "netease_yrc" else "netease_lrc"),
            )
            scoredPool += evaluateStudioCandidate(
                payload = payload,
                lyricDurationSec = m.durationSec.takeIf { it > 0 },
                trackDurationSec = durationSec,
                strictMetadata = m.strictMatch,
                hasWordTiming = m.hasWordTiming,
                qualityScore = LrcParser.lrcQualityScore(m.content),
                speedTag = speedTag,
                sponsorSegments = sponsorSegments,
            )
        }

        // 5. YouTube Video Captions (`json3`, locked 100% to videoId)
        captionsJob.await()?.let { cap ->
            val eval = LyricsSyncEngine.SyncedCandidateEval(
                sourceId = "youtube_cc",
                format = LyricsFormat.LRC,
                isVideoIdExact = true,
                isCaptionTrack = true,
                isAutoCaption = cap.isAutoGenerated,
                hasWordTiming = false,
                strictMetadataMatch = true,
                trackDurationSec = durationSec,
                lyricDurationSec = durationSec,
                autoOffsetSec = 0f,
                timeScale = 1f,
                qualityScore = 100,
                lineCount = cap.payload.syncedLines.size,
            )
            scoredPool += ScoredCandidate(
                payload = cap.payload.copy(syncBadge = LyricsSyncEngine.resolveBadge(eval)),
                score = LyricsSyncEngine.scoreCandidate(eval),
            )
        }

        val winner = scoredPool.maxByOrNull { it.score }
        if (winner != null && winner.score >= 150) {
            return@coroutineScope winner.payload
        }

        // 6. Last-resort plain lyrics fallback via Lyrics.ovh (only invoked when all 5 parallel sources missed)
        for (cand in queryCandidates.take(3)) {
            val ovh = fetchLyricsOvh(trackId, cand.trackName, cand.artistName)
            if (ovh != null) return@coroutineScope ovh
        }
        null
    }

    private fun evaluateStudioCandidate(
        payload: LyricsPayload,
        lyricDurationSec: Int?,
        trackDurationSec: Int?,
        strictMetadata: Boolean,
        hasWordTiming: Boolean,
        qualityScore: Int,
        speedTag: TrackSpeedTag,
        sponsorSegments: List<SponsorBlockSegment>,
    ): ScoredCandidate {
        val isSynced = payload.format == LyricsFormat.LRC && payload.syncedLines.isNotEmpty()
        val timeScale = if (isSynced && trackDurationSec != null) {
            LyricsSyncEngine.computeSpeedTimeScale(speedTag, trackDurationSec, lyricDurationSec)
        } else {
            1f
        }
        val autoOffsetSec = if (isSynced && trackDurationSec != null && abs(timeScale - 1f) < 0.02f) {
            LyricsSyncEngine.computeMvAutoOffsetSec(trackDurationSec, lyricDurationSec, sponsorSegments)
        } else {
            0f
        }

        val adjustedLines = if (isSynced && abs(timeScale - 1f) >= 0.015f) {
            LyricsSyncEngine.scaleLines(payload.syncedLines, timeScale)
        } else {
            payload.syncedLines
        }

        val eval = LyricsSyncEngine.SyncedCandidateEval(
            sourceId = payload.sourceProvider,
            format = payload.format,
            isVideoIdExact = false,
            isCaptionTrack = false,
            isAutoCaption = false,
            hasWordTiming = hasWordTiming,
            strictMetadataMatch = strictMetadata,
            trackDurationSec = trackDurationSec,
            lyricDurationSec = lyricDurationSec,
            autoOffsetSec = autoOffsetSec,
            timeScale = timeScale,
            qualityScore = qualityScore,
            lineCount = adjustedLines.size,
        )
        val badge = LyricsSyncEngine.resolveBadge(eval)
        return ScoredCandidate(
            payload = payload.copy(
                syncedLines = adjustedLines,
                autoOffsetSec = autoOffsetSec,
                timeScale = timeScale,
                syncBadge = badge,
            ),
            score = LyricsSyncEngine.scoreCandidate(eval),
        )
    }

    // ==================== SOURCE 1: YouTube Music ANDROID_MUSIC Timed Lyrics ====================

    private suspend fun fetchYtmLyrics(trackId: String, videoId: String): LyricsPayload? = runCatching {
        val nextObj = innerTubeClient.postNext(videoId = videoId)
        val browseId = findYtmLyricsBrowseId(nextObj) ?: return@runCatching null

        // Prefer ANDROID_MUSIC browse first because it returns millisecond-accurate `timedLyricsData`
        val androidBrowse = runCatching { innerTubeClient.postAndroidMusicBrowse(browseId = browseId) }.getOrNull()
        if (androidBrowse != null) {
            val timedLines = LyricsSyncEngine.parseYtmTimedLyrics(androidBrowse)
            if (timedLines.size >= 3) {
                return@runCatching LyricsPayload(
                    trackId = trackId,
                    found = true,
                    format = LyricsFormat.LRC,
                    plainText = timedLines.joinToString("\n") { it.text },
                    syncedLines = timedLines,
                    language = "vi",
                    sourceProvider = "ytm_timed",
                    rightsAttribution = attributionFor("ytm_timed"),
                    syncBadge = LyricsSyncBadge.VIDEO_EXACT,
                )
            }
            val androidPlain = extractYtmLyricsText(androidBrowse)?.trim()?.takeIf { it.isNotEmpty() }
            if (androidPlain != null) {
                return@runCatching LyricsPayload(
                    trackId = trackId,
                    found = true,
                    format = LyricsFormat.PLAIN,
                    plainText = androidPlain,
                    syncedLines = emptyList(),
                    language = "vi",
                    sourceProvider = "ytmusic",
                    rightsAttribution = attributionFor("ytmusic"),
                    syncBadge = LyricsSyncBadge.PLAIN,
                )
            }
        }

        // Fallback to WEB_REMIX browse plain text
        val webBrowse = innerTubeClient.postBrowse(browseId = browseId)
        val plain = extractYtmLyricsText(webBrowse)?.trim()?.takeIf { it.isNotEmpty() } ?: return@runCatching null
        LyricsPayload(
            trackId = trackId,
            found = true,
            format = LyricsFormat.PLAIN,
            plainText = plain,
            syncedLines = emptyList(),
            language = "vi",
            sourceProvider = "ytmusic",
            rightsAttribution = attributionFor("ytmusic"),
            syncBadge = LyricsSyncBadge.PLAIN,
        )
    }.getOrNull()

    // ==================== SOURCE 2: SimpMusic Video-ID Lyrics API ====================

    private fun fetchSimpMusicLyrics(trackId: String, videoId: String): LyricsPayload? {
        val url = "https://api-lyrics.simpmusic.org/v1/$videoId"
        val el = executeGetJson(url) ?: return null
        val record = extractSimpMusicRecord(el) ?: return null

        val richSync = (record["richSyncLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        val syncedRaw = (record["syncedLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        val plainRaw = (record["plainLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()

        val lrcSource = when {
            richSync.isNotEmpty() && LrcParser.hasLrcTimestamps(richSync) -> richSync
            syncedRaw.isNotEmpty() && LrcParser.hasLrcTimestamps(syncedRaw) -> syncedRaw
            else -> ""
        }
        val lines = if (lrcSource.isNotEmpty()) LrcParser.parseLrc(lrcSource) else emptyList()
        if (lines.size >= 3) {
            return LyricsPayload(
                trackId = trackId,
                found = true,
                format = LyricsFormat.LRC,
                plainText = plainRaw.ifEmpty { lines.joinToString("\n") { it.text } },
                syncedLines = lines,
                language = "vi",
                sourceProvider = "simpmusic",
                rightsAttribution = attributionFor("simpmusic"),
                syncBadge = LyricsSyncBadge.VIDEO_EXACT,
            )
        }
        if (plainRaw.isNotEmpty()) {
            return LyricsPayload(
                trackId = trackId,
                found = true,
                format = LyricsFormat.PLAIN,
                plainText = plainRaw,
                syncedLines = emptyList(),
                language = "vi",
                sourceProvider = "simpmusic",
                rightsAttribution = attributionFor("simpmusic"),
                syncBadge = LyricsSyncBadge.PLAIN,
            )
        }
        return null
    }

    private fun fetchSimpMusicCandidates(
        videoId: String,
        fallbackTitle: String,
        fallbackArtist: String,
        fallbackDurSec: Int?,
    ): List<LyricsCandidate> {
        val el = executeGetJson("https://api-lyrics.simpmusic.org/v1/$videoId") ?: return emptyList()
        val record = extractSimpMusicRecord(el) ?: return emptyList()
        val synced = (record["syncedLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        val plain = (record["plainLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        val content = when {
            synced.isNotEmpty() && LrcParser.hasLrcTimestamps(synced) -> synced
            plain.isNotEmpty() -> plain
            else -> return emptyList()
        }
        val isLrc = content == synced
        return listOf(
            LyricsCandidate(
                id = "simpmusic_$videoId",
                title = (record["title"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() } ?: fallbackTitle,
                artist = (record["artist"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() } ?: fallbackArtist,
                durationSec = (record["duration"] as? JsonPrimitive)?.doubleOrNull?.roundToInt() ?: (fallbackDurSec ?: 0),
                format = if (isLrc) LyricsFormat.LRC else LyricsFormat.PLAIN,
                content = content,
                preview = LrcParser.buildLyricsPreview(content),
                source = "simpmusic",
                hasWordTiming = isLrc && LrcParser.hasExactWordTimingTags(content),
            ),
        )
    }

    private fun extractSimpMusicRecord(el: JsonElement): JsonObject? {
        if (el is JsonObject) {
            val data = el["data"]
            if (data is JsonArray) {
                return data.firstOrNull { it is JsonObject } as? JsonObject
            }
            if (data is JsonObject) return data
            if (el.containsKey("syncedLyrics") || el.containsKey("plainLyrics") || el.containsKey("richSyncLyrics")) {
                return el
            }
        } else if (el is JsonArray) {
            return el.firstOrNull { it is JsonObject } as? JsonObject
        }
        return null
    }

    // ==================== SOURCE 5: YouTube Video TimedText Captions (json3) ====================

    private data class CaptionLyricsHit(
        val payload: LyricsPayload,
        val isAutoGenerated: Boolean,
        val langCode: String,
    )

    private suspend fun fetchBestYouTubeCaptionLyrics(trackId: String, videoId: String): CaptionLyricsHit? {
        val tracks = innerTubeClient.fetchYouTubeCaptionTracks(videoId)
        if (tracks.isEmpty()) return null

        // Strongly prefer human-authored captions (vi -> en -> any manual) over ASR auto-captions
        val prioritized = tracks.sortedWith(
            compareBy<com.nguyentaiphat.mussy.core.ytmusic.YouTubeCaptionTrack> { it.isAutoGenerated }
                .thenBy { tr ->
                    val lang = tr.languageCode.lowercase(Locale.ROOT)
                    when {
                        lang.startsWith("vi") -> 0
                        lang.startsWith("en") -> 1
                        else -> 2
                    }
                },
        )

        for (capTrack in prioritized.take(2)) {
            val json3Url = if (capTrack.baseUrl.contains("fmt=")) {
                capTrack.baseUrl.replace(Regex("fmt=[^&]+"), "fmt=json3")
            } else {
                "${capTrack.baseUrl}&fmt=json3"
            }
            val root = executeGetJson(json3Url) as? JsonObject ?: continue
            val lines = LyricsSyncEngine.parseYouTubeJson3Captions(root)
            if (lines.size >= 4) {
                return CaptionLyricsHit(
                    payload = LyricsPayload(
                        trackId = trackId,
                        found = true,
                        format = LyricsFormat.LRC,
                        plainText = lines.joinToString("\n") { it.text },
                        syncedLines = lines,
                        language = capTrack.languageCode.ifBlank { "vi" },
                        sourceProvider = "youtube_cc",
                        rightsAttribution = attributionFor("youtube_cc"),
                        syncBadge = LyricsSyncBadge.CAPTIONS,
                    ),
                    isAutoGenerated = capTrack.isAutoGenerated,
                    langCode = capTrack.languageCode,
                )
            }
        }
        return null
    }

    private suspend fun fetchYouTubeCaptionCandidates(
        videoId: String,
        title: String,
        artist: String,
        durationSec: Int?,
    ): List<LyricsCandidate> {
        val hit = fetchBestYouTubeCaptionLyrics("cand_$videoId", videoId) ?: return emptyList()
        val lrcText = hit.payload.syncedLines.joinToString("\n") { line ->
            val min = line.timeMs / 60_000L
            val sec = (line.timeMs % 60_000L) / 1000L
            val cs = (line.timeMs % 1000L) / 10L
            String.format(Locale.US, "[%02d:%02d.%02d]%s", min, sec, cs, line.text)
        }
        return listOf(
            LyricsCandidate(
                id = "ytcc_${videoId}_${hit.langCode}",
                title = "$title (${if (hit.isAutoGenerated) "CC Auto" else "CC ${hit.langCode.uppercase(Locale.ROOT)}"})",
                artist = artist,
                durationSec = durationSec ?: 0,
                format = LyricsFormat.LRC,
                content = lrcText,
                preview = LrcParser.buildLyricsPreview(lrcText),
                source = "youtube_cc",
                hasWordTiming = false,
            ),
        )
    }

    // ==================== SOURCE 4: NetEase Cloud Music (YRC & LRC) ====================

    private data class NetEaseMatch(
        val songId: Long,
        val title: String,
        val artist: String,
        val album: String?,
        val durationSec: Int,
        val durationDiff: Int,
        val strictMatch: Boolean,
        val hasWordTiming: Boolean,
        val content: String,
    )

    private fun fetchNetEaseMatches(
        freeQuery: String,
        expectedTitle: String,
        expectedArtist: String,
        targetDurationSec: Int?,
        maxSongs: Int,
    ): List<NetEaseMatch> {
        if (freeQuery.isBlank() || maxSongs <= 0) return emptyList()
        val searchUrl = "https://music.163.com/api/search/get/web".toHttpUrl().newBuilder()
            .addQueryParameter("s", freeQuery)
            .addQueryParameter("type", "1")
            .addQueryParameter("limit", "6")
            .build()

        val root = executeGetJson(searchUrl.toString(), mapOf("Referer" to "https://music.163.com/")) as? JsonObject
            ?: return emptyList()
        val songs = (root["result"] as? JsonObject)?.get("songs") as? JsonArray ?: return emptyList()

        val expTitleKey = LyricsQueryNormalizer.normalizeCompareText(expectedTitle)
        val expArtistKey = LyricsQueryNormalizer.normalizeCompareText(expectedArtist)

        data class RankedSong(
            val tier: Int,
            val diff: Int,
            val id: Long,
            val title: String,
            val artist: String,
            val album: String?,
            val durationSec: Int,
            val strictMatch: Boolean,
        )

        val ranked = mutableListOf<RankedSong>()
        for (el in songs) {
            val s = el as? JsonObject ?: continue
            val id = (s["id"] as? JsonPrimitive)?.longOrNull ?: continue
            val songTitle = (s["name"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty().ifEmpty { expectedTitle }
            val artistsArr = (s["artists"] ?: s["ar"]) as? JsonArray
            val artistNames = artistsArr?.mapNotNull {
                ((it as? JsonObject)?.get("name") as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { n -> n.isNotEmpty() }
            }.orEmpty()
            val artistJoined = if (artistNames.isEmpty()) expectedArtist else artistNames.joinToString(", ")
            val albumName = (((s["album"] ?: s["al"]) as? JsonObject)?.get("name") as? JsonPrimitive)?.contentOrNull?.trim()
                ?.takeIf { it.isNotEmpty() }
            val durMs = ((s["duration"] ?: s["dt"]) as? JsonPrimitive)?.longOrNull ?: 0L
            val durSec = (durMs / 1000L).toInt()
            val diff = if (targetDurationSec != null && targetDurationSec > 0 && durSec > 0) {
                abs(targetDurationSec - durSec)
            } else {
                0
            }

            val candTitleKey = LyricsQueryNormalizer.normalizeCompareText(songTitle)
            val titleMatches = expTitleKey.isNotEmpty() && candTitleKey.isNotEmpty() && (
                candTitleKey == expTitleKey ||
                    candTitleKey.contains(expTitleKey) ||
                    expTitleKey.contains(candTitleKey)
                )
            val artistMatches = expArtistKey.isEmpty() || artistNames.any { name ->
                val ak = LyricsQueryNormalizer.normalizeCompareText(name)
                ak.isNotEmpty() && (ak == expArtistKey || ak.contains(expArtistKey) || expArtistKey.contains(ak))
            }
            val strict = titleMatches && artistMatches
            val tier = when {
                strict -> 0
                titleMatches -> 1
                else -> 2
            }
            ranked += RankedSong(tier, diff, id, songTitle, artistJoined, albumName, durSec, strict)
        }

        ranked.sortWith(compareBy<RankedSong> { it.tier }.thenBy { it.diff })

        val out = mutableListOf<NetEaseMatch>()
        for (song in ranked.take(maxSongs)) {
            val lyricUrl = "https://music.163.com/api/song/lyric".toHttpUrl().newBuilder()
                .addQueryParameter("id", song.id.toString())
                .addQueryParameter("lv", "1")
                .addQueryParameter("yv", "1")
                .addQueryParameter("tv", "-1")
                .build()
            val lrcObj = executeGetJson(lyricUrl.toString(), mapOf("Referer" to "https://music.163.com/")) as? JsonObject
                ?: continue

            val yrc = ((lrcObj["yrc"] as? JsonObject)?.get("lyric") as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            if (yrc.isNotEmpty() && LrcParser.hasExactWordTimingTags(yrc)) {
                out += NetEaseMatch(
                    songId = song.id,
                    title = song.title,
                    artist = song.artist,
                    album = song.album,
                    durationSec = song.durationSec,
                    durationDiff = song.diff,
                    strictMatch = song.strictMatch,
                    hasWordTiming = true,
                    content = yrc,
                )
                continue
            }
            val lrc = ((lrcObj["lrc"] as? JsonObject)?.get("lyric") as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            if (lrc.isNotEmpty() && LrcParser.hasLrcTimestamps(lrc)) {
                out += NetEaseMatch(
                    songId = song.id,
                    title = song.title,
                    artist = song.artist,
                    album = song.album,
                    durationSec = song.durationSec,
                    durationDiff = song.diff,
                    strictMatch = song.strictMatch,
                    hasWordTiming = LrcParser.hasExactWordTimingTags(lrc),
                    content = lrc,
                )
            }
        }
        return out
    }

    // ==================== SOURCE 3: LRCLIB ====================

    private data class NormalizedLrclib(
        val payload: LyricsPayload,
        val durationSec: Int?,
        val trackName: String?,
        val artistName: String?,
        val qualityScore: Int,
        val strictMatch: Boolean,
    )

    private fun fetchAllLrclibCandidates(
        trackId: String,
        queryCandidates: List<LyricsSearchCandidate>,
        expectedTitles: List<String>,
        expectedArtists: List<String>,
        album: String?,
        freeQ: String,
        durationSec: Int?,
    ): List<NormalizedLrclib> {
        val collected = mutableListOf<NormalizedLrclib>()
        val seenKeys = HashSet<String>()

        fun addIfValid(obj: JsonObject, titles: List<String>, artists: List<String>, requireStrict: Boolean) {
            val norm = normalizeLrclibRecord(trackId, obj, titles, artists) ?: return
            if (requireStrict && !norm.strictMatch) return
            if (!recordMatches(norm, titles, artists, strict = requireStrict)) return
            val dedupKey = "${norm.payload.format}_${norm.durationSec}_${norm.payload.plainText?.take(48)}"
            if (seenKeys.add(dedupKey)) {
                collected += norm
            }
        }

        // 1. Exact `/api/get` on primary candidate
        queryCandidates.firstOrNull()?.let { primary ->
            val getBuilder = "https://lrclib.net/api/get".toHttpUrl().newBuilder()
                .addQueryParameter("track_name", primary.trackName)
                .addQueryParameter("artist_name", primary.artistName)
            if (!album.isNullOrBlank()) {
                getBuilder.addQueryParameter("album_name", album.trim())
            }
            if (durationSec != null && durationSec > 0) {
                getBuilder.addQueryParameter("duration", durationSec.toString())
            }
            (executeGetJson(getBuilder.build().toString()) as? JsonObject)?.let {
                addIfValid(it, expectedTitles, expectedArtists, requireStrict = false)
            }
        }

        // 2. Structured `/api/search` across top 2 normalized query variants
        for (cand in queryCandidates.take(2)) {
            val searchUrl = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
                .addQueryParameter("track_name", cand.trackName)
                .addQueryParameter("artist_name", cand.artistName)
                .build()
            val arr = executeGetJson(searchUrl.toString()) as? JsonArray ?: continue
            for (el in arr) {
                (el as? JsonObject)?.let { addIfValid(it, expectedTitles, expectedArtists, requireStrict = false) }
            }
            if (collected.any { it.payload.format == LyricsFormat.LRC && (durationSec == null || it.durationSec == null || abs(it.durationSec - durationSec) <= 3) }) {
                break
            }
        }

        // 3. Relaxed `?q=` fallback when no close-duration synced hit was found
        val hasCloseHit = collected.any {
            it.payload.format == LyricsFormat.LRC &&
                (durationSec == null || it.durationSec == null || abs(it.durationSec - durationSec) <= 6)
        }
        if (!hasCloseHit && freeQ.isNotBlank()) {
            val qUrl = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
                .addQueryParameter("q", freeQ)
                .build()
            val arr = executeGetJson(qUrl.toString()) as? JsonArray
            if (arr != null) {
                for (el in arr) {
                    (el as? JsonObject)?.let { addIfValid(it, expectedTitles, expectedArtists, requireStrict = true) }
                }
            }
        }

        return collected
    }

    private fun fetchLrclibSearchRaw(
        cleanTitle: String,
        cleanArtist: String,
        freeQ: String,
    ): List<JsonElement> {
        val exactUrl = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
            .addQueryParameter("track_name", cleanTitle)
            .addQueryParameter("artist_name", cleanArtist)
            .build()
        val exact = (executeGetJson(exactUrl.toString()) as? JsonArray)?.toList().orEmpty()
        if (exact.isNotEmpty()) return exact

        val qUrl = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
            .addQueryParameter("q", freeQ)
            .build()
        return (executeGetJson(qUrl.toString()) as? JsonArray)?.toList().orEmpty()
    }

    private fun normalizeLrclibRecord(
        trackId: String,
        obj: JsonObject,
        expectedTitles: List<String>,
        expectedArtists: List<String>,
    ): NormalizedLrclib? {
        val syncedRaw = (obj["syncedLyrics"] as? JsonPrimitive)?.contentOrNull.orEmpty()
        val syncedLines = if (syncedRaw.isNotBlank()) LrcParser.parseLrc(syncedRaw) else emptyList()
        val plainRaw = (obj["plainLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        val isInstrumental = (obj["instrumental"] as? JsonPrimitive)?.booleanOrNull == true

        if (syncedLines.isEmpty() && plainRaw.isEmpty() && !isInstrumental) return null

        val format = if (syncedLines.isNotEmpty()) LyricsFormat.LRC else LyricsFormat.PLAIN
        val plainText = plainRaw.ifEmpty {
            if (syncedLines.isNotEmpty()) syncedLines.joinToString("\n") { it.text } else null
        }
        val lang = (obj["lang"] as? JsonPrimitive)?.contentOrNull?.trim()?.ifEmpty { "en" } ?: "en"
        val duration = (obj["duration"] as? JsonPrimitive)?.doubleOrNull?.roundToInt()
        val trackName = (obj["trackName"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
        val artistName = (obj["artistName"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
        val strict = trackName != null &&
            artistName != null &&
            LyricsQueryNormalizer.isTitleMatch(expectedTitles, trackName) &&
            LyricsQueryNormalizer.isArtistMatch(expectedArtists, artistName)

        return NormalizedLrclib(
            payload = LyricsPayload(
                trackId = trackId,
                found = true,
                format = format,
                plainText = plainText,
                syncedLines = syncedLines,
                language = lang,
                isInstrumental = isInstrumental,
                sourceProvider = "lrclib",
                rightsAttribution = attributionFor("lrclib"),
            ),
            durationSec = duration,
            trackName = trackName,
            artistName = artistName,
            qualityScore = if (syncedLines.isNotEmpty()) LrcParser.lrcQualityScore(syncedRaw) else 0,
            strictMatch = strict,
        )
    }

    private fun recordMatches(
        entry: NormalizedLrclib,
        expectedTitles: List<String>,
        expectedArtists: List<String>,
        strict: Boolean,
    ): Boolean {
        if (strict && (entry.artistName == null || entry.trackName == null)) return false
        if (entry.artistName != null && !LyricsQueryNormalizer.isArtistMatch(expectedArtists, entry.artistName)) {
            return false
        }
        if (entry.trackName != null && !LyricsQueryNormalizer.isTitleMatch(expectedTitles, entry.trackName)) {
            return false
        }
        return true
    }

    private fun findYtmLyricsBrowseId(node: JsonElement): String? = when (node) {
        is JsonObject -> {
            val bid = (node["browseId"] as? JsonPrimitive)?.contentOrNull
            if (bid != null && bid.startsWith("MPLYt")) {
                bid
            } else {
                node.values.firstNotNullOfOrNull { findYtmLyricsBrowseId(it) }
            }
        }
        is JsonArray -> node.firstNotNullOfOrNull { findYtmLyricsBrowseId(it) }
        else -> null
    }

    private fun extractYtmLyricsText(node: JsonElement): String? {
        return when (node) {
            is JsonObject -> {
                val shelf = node["musicDescriptionShelfRenderer"] as? JsonObject
                val desc = shelf?.get("description") as? JsonObject
                val runs = desc?.get("runs") as? JsonArray
                if (runs != null) {
                    val text = runs.mapNotNull {
                        ((it as? JsonObject)?.get("text") as? JsonPrimitive)?.contentOrNull
                    }.joinToString("")
                    if (text.isNotBlank()) return text
                }
                node.values.firstNotNullOfOrNull { extractYtmLyricsText(it) }
            }
            is JsonArray -> node.firstNotNullOfOrNull { extractYtmLyricsText(it) }
            else -> null
        }
    }

    private fun fetchLyricsOvh(trackId: String, trackName: String, artistName: String): LyricsPayload? {
        val encArtist = URLEncoder.encode(artistName.trim(), "UTF-8").replace("+", "%20")
        val encTrack = URLEncoder.encode(trackName.trim(), "UTF-8").replace("+", "%20")
        val url = "https://api.lyrics.ovh/v1/$encArtist/$encTrack"
        val obj = executeGetJson(url) as? JsonObject ?: return null
        val raw = (obj["lyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
        if (raw.isEmpty()) return null
        val normalized = raw
            .replace(Regex("""^Paroles de la chanson .+?\r?\n""", RegexOption.IGNORE_CASE), "")
            .replace("\r\n", "\n")
            .trim()
        if (normalized.isEmpty()) return null
        return LyricsPayload(
            trackId = trackId,
            found = true,
            format = LyricsFormat.PLAIN,
            plainText = normalized,
            syncedLines = emptyList(),
            language = "en",
            sourceProvider = "lyrics_ovh",
            rightsAttribution = attributionFor("lyrics_ovh"),
            syncBadge = LyricsSyncBadge.PLAIN,
        )
    }

    private fun executeGetJson(url: String, extraHeaders: Map<String, String> = emptyMap()): JsonElement? =
        runCatching {
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/json")
                .apply {
                    extraHeaders.forEach { (k, v) -> header(k, v) }
                }
                .build()
            fastHttp.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return@use null
                json.parseToJsonElement(body)
            }
        }.getOrNull()

    private fun enrichPayload(payload: LyricsPayload, durationSec: Int): LyricsPayload {
        if (!payload.found || payload.syncedLines.isEmpty()) return payload
        return payload.copy(
            syncedLines = LrcParser.ensureKaraokeLines(
                payload.syncedLines,
                trackDurationSec = durationSec.takeIf { it > 0 },
            ),
        )
    }

    private fun attributionFor(source: String): String = when (source) {
        "ytm_timed" -> "Timed lyrics synced via YouTube Music"
        "simpmusic" -> "Video-synced via SimpMusic Lyrics"
        "youtube_cc" -> "Timed subtitles via YouTube Captions"
        "netease_yrc" -> "Word-synced via NetEase YRC"
        "netease_lrc" -> "Synced via NetEase Cloud Music"
        "lrclib" -> "Lyrics provided via LRCLIB"
        "ytmusic" -> "Lyrics provided via YouTube Music"
        "lyrics_ovh" -> "Lyrics provided via Lyrics.ovh"
        else -> ""
    }

    companion object {
        private const val USER_AGENT = "MussyAndroid/1.1.0 (https://github.com/NguyenTaiPhat/MUSSY)"
        private const val CACHE_TTL_MS = 14L * 24L * 3_600_000L
        private const val PLAIN_CACHE_TTL_MS = 2L * 24L * 3_600_000L
    }
}
