package com.nguyentaiphat.mussy.core.lyrics

import com.nguyentaiphat.mussy.core.database.dao.LyricsDao
import com.nguyentaiphat.mussy.core.database.entity.LyricsCacheEntity
import com.nguyentaiphat.mussy.core.model.LyricsCandidate
import com.nguyentaiphat.mussy.core.model.LyricsFormat
import com.nguyentaiphat.mussy.core.model.LyricsPayload
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.ytmusic.InnerTubeClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.net.URLEncoder
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Multi-source Lyrics cascade matching Mussy Desktop (`ytmusic.rs` + `multi-source-lyrics.ts`):
 * 1. Room `lyrics_cache` (offline instant + preserves custom lyrics & per-track sync offset)
 * 2. NetEase Cloud Music (`music.163.com` YRC word-by-word karaoke preferred, then LRC)
 * 3. LRCLIB (`/api/get` -> `/api/search` -> relaxed `?q=` with `lrcQualityScore` & strict match)
 * 4. YouTube Music InnerTube (`next` -> `MPLYt*` `browse` -> `musicDescriptionShelfRenderer`)
 * 5. Lyrics.ovh (`/v1/{artist}/{title}` plain fallback)
 */
@Singleton
class LyricsRepository @Inject constructor(
    private val okHttpClient: OkHttpClient,
    private val innerTubeClient: InnerTubeClient,
    private val lyricsDao: LyricsDao,
    private val json: Json,
) {
    private val fastHttp: OkHttpClient by lazy {
        okHttpClient.newBuilder()
            .connectTimeout(4, TimeUnit.SECONDS)
            .readTimeout(5, TimeUnit.SECONDS)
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
            if (decoded != null && !hasStaleMetadataTags && (cached.isCustom || System.currentTimeMillis() - cached.updatedAtMs < CACHE_TTL_MS)) {
                return@withContext enrichPayload(
                    decoded.copy(offsetSec = cached.offsetSec, isCustom = cached.isCustom),
                    track.durationSec,
                )
            }
        }

        val preservedOffset = cached?.offsetSec ?: 0f
        val fetched = fetchCascade(
            trackId = track.id,
            title = track.title,
            artist = track.artistName,
            album = track.albumTitle,
            durationSec = track.durationSec.takeIf { it > 0 },
            videoId = track.videoId,
        )

        val finalPayload = enrichPayload(
            (fetched ?: LyricsPayload(trackId = track.id, found = false))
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
        val clamped = offsetSec.coerceIn(-15f, 15f)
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
    ): List<LyricsCandidate> = withContext(Dispatchers.IO) {
        val cleanTitle = LyricsQueryNormalizer.cleanMetadataString(title).ifBlank { title.trim() }
        val cleanArtist = LyricsQueryNormalizer.cleanArtistName(artist).ifBlank { artist.trim() }
        val freeQ = listOf(cleanTitle, cleanArtist).filter { it.isNotBlank() }.joinToString(" ")
        if (freeQ.isBlank()) return@withContext emptyList()

        val results = mutableListOf<LyricsCandidate>()

        // 1. NetEase YRC & LRC matches
        val neteaseMatches = fetchNetEaseMatches(
            freeQuery = freeQ,
            expectedTitle = cleanTitle,
            expectedArtist = cleanArtist,
            targetDurationSec = durationSec,
            maxSongs = 4,
        )
        for (m in neteaseMatches) {
            results += LyricsCandidate(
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

        // 2. LRCLIB search candidates
        val lrclibItems = fetchLrclibSearchRaw(cleanTitle, cleanArtist, freeQ)
        for (item in lrclibItems.take(8)) {
            val obj = item as? JsonObject ?: continue
            val synced = (obj["syncedLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            val plain = (obj["plainLyrics"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            val content = when {
                synced.isNotEmpty() && LrcParser.hasLrcTimestamps(synced) -> synced
                plain.isNotEmpty() -> plain
                else -> continue
            }
            val isLrc = content == synced
            val id = (obj["id"] as? JsonPrimitive)?.longOrNull ?: content.hashCode().toLong()
            val itemTitle = (obj["trackName"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty().ifEmpty { cleanTitle }
            val itemArtist = (obj["artistName"] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty().ifEmpty { cleanArtist }
            val itemAlbum = (obj["albumName"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
            val itemDur = (obj["duration"] as? JsonPrimitive)?.doubleOrNull?.roundToInt() ?: 0
            results += LyricsCandidate(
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

        // Prioritize exact word-timed YRC/ELRC -> synced LRC -> plain
        results.sortedWith(
            compareByDescending<LyricsCandidate> { it.hasWordTiming }
                .thenByDescending { it.format == LyricsFormat.LRC }
                .thenBy { cand ->
                    if (durationSec != null && durationSec > 0 && cand.durationSec > 0) {
                        abs(cand.durationSec - durationSec)
                    } else {
                        50
                    }
                },
        )
    }

    private suspend fun fetchCascade(
        trackId: String,
        title: String,
        artist: String,
        album: String?,
        durationSec: Int?,
        videoId: String?,
    ): LyricsPayload? {
        val candidates = LyricsQueryNormalizer.buildLyricsCandidates(title, artist)
        val expectedTitles = (listOf(title) + candidates.map { it.trackName }).distinct()
        val expectedArtists = (listOf(artist) + candidates.map { it.artistName }).distinct()
        val cleanTitle = LyricsQueryNormalizer.cleanMetadataString(title).ifBlank { title.trim() }
        val cleanArtist = LyricsQueryNormalizer.cleanArtistName(artist).ifBlank { artist.trim() }
        val freeQ = listOf(cleanTitle, cleanArtist).filter { it.isNotBlank() }.joinToString(" ")

        // Tier 1: NetEase Cloud Music — exact word-by-word YRC preferred when strictly matched
        val neteaseHits = fetchNetEaseMatches(
            freeQuery = freeQ,
            expectedTitle = cleanTitle,
            expectedArtist = cleanArtist,
            targetDurationSec = durationSec,
            maxSongs = 3,
        )
        val strictYrc = neteaseHits.firstOrNull { it.hasWordTiming && it.strictMatch && (durationSec == null || it.durationDiff <= 15) }
        if (strictYrc != null) {
            val lines = LrcParser.parseLrc(strictYrc.content)
            if (lines.isNotEmpty()) {
                return LyricsPayload(
                    trackId = trackId,
                    found = true,
                    format = LyricsFormat.LRC,
                    plainText = lines.joinToString("\n") { it.text },
                    syncedLines = lines,
                    language = "vi",
                    sourceProvider = "netease_yrc",
                    rightsAttribution = attributionFor("netease_yrc"),
                )
            }
        }

        // Tier 2: LRCLIB (/api/get + /api/search + relaxed ?q=)
        for ((idx, cand) in candidates.withIndex()) {
            val lrclibHit = fetchLrclibForCandidate(
                trackId = trackId,
                trackName = cand.trackName,
                artistName = cand.artistName,
                albumName = if (idx == 0) album else null,
                durationSec = durationSec,
            )
            if (lrclibHit != null) return lrclibHit
        }
        if (freeQ.isNotBlank()) {
            val relaxed = fetchLrclibRelaxed(
                trackId = trackId,
                query = freeQ,
                expectedTitles = expectedTitles,
                expectedArtists = expectedArtists,
                durationSec = durationSec,
            )
            if (relaxed != null) return relaxed
        }

        // Tier 2b: Non-YRC NetEase LRC if strict metadata matched
        val neteaseLrc = neteaseHits.firstOrNull { it.strictMatch && (durationSec == null || it.durationDiff <= 20) }
        if (neteaseLrc != null) {
            val lines = LrcParser.parseLrc(neteaseLrc.content)
            if (lines.isNotEmpty()) {
                return LyricsPayload(
                    trackId = trackId,
                    found = true,
                    format = LyricsFormat.LRC,
                    plainText = lines.joinToString("\n") { it.text },
                    syncedLines = lines,
                    language = "vi",
                    sourceProvider = if (neteaseLrc.hasWordTiming) "netease_yrc" else "netease_lrc",
                    rightsAttribution = attributionFor("netease_lrc"),
                )
            }
        }

        // Tier 3: YouTube Music InnerTube official lyrics tab (MPLYt*)
        if (!videoId.isNullOrBlank()) {
            val ytmText = fetchYtmOfficialLyrics(videoId)
            if (!ytmText.isNullOrBlank()) {
                return LyricsPayload(
                    trackId = trackId,
                    found = true,
                    format = LyricsFormat.PLAIN,
                    plainText = ytmText,
                    syncedLines = emptyList(),
                    language = "vi",
                    sourceProvider = "ytmusic",
                    rightsAttribution = "Lyrics provided via YouTube Music",
                )
            }
        }

        // Tier 4: Lyrics.ovh plain fallback
        for (cand in candidates) {
            val ovh = fetchLyricsOvh(trackId, cand.trackName, cand.artistName)
            if (ovh != null) return ovh
        }

        return null
    }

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

    private fun fetchLrclibForCandidate(
        trackId: String,
        trackName: String,
        artistName: String,
        albumName: String?,
        durationSec: Int?,
    ): LyricsPayload? {
        val getBuilder = "https://lrclib.net/api/get".toHttpUrl().newBuilder()
            .addQueryParameter("track_name", trackName)
            .addQueryParameter("artist_name", artistName)
        if (!albumName.isNullOrBlank()) {
            getBuilder.addQueryParameter("album_name", albumName.trim())
        }
        if (durationSec != null && durationSec > 0) {
            getBuilder.addQueryParameter("duration", durationSec.toString())
        }
        val getEl = executeGetJson(getBuilder.build().toString())
        if (getEl is JsonObject) {
            val normalized = normalizeLrclibRecord(trackId, getEl)
            if (normalized != null && recordMatches(normalized, listOf(trackName), listOf(artistName), strict = false)) {
                return normalized.payload
            }
        }

        val searchUrl = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
            .addQueryParameter("track_name", trackName)
            .addQueryParameter("artist_name", artistName)
            .build()
        val searchArr = executeGetJson(searchUrl.toString()) as? JsonArray ?: return null
        return selectBestLrclibCandidate(
            trackId = trackId,
            items = searchArr,
            expectedTitles = listOf(trackName),
            expectedArtists = listOf(artistName),
            durationSec = durationSec,
            maxDiffSec = 15,
            strictMetadata = false,
        )
    }

    private fun fetchLrclibRelaxed(
        trackId: String,
        query: String,
        expectedTitles: List<String>,
        expectedArtists: List<String>,
        durationSec: Int?,
    ): LyricsPayload? {
        val url = "https://lrclib.net/api/search".toHttpUrl().newBuilder()
            .addQueryParameter("q", query)
            .build()
        val arr = executeGetJson(url.toString()) as? JsonArray ?: return null
        return selectBestLrclibCandidate(
            trackId = trackId,
            items = arr,
            expectedTitles = expectedTitles,
            expectedArtists = expectedArtists,
            durationSec = durationSec,
            maxDiffSec = 25,
            strictMetadata = true,
        )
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

    private data class NormalizedLrclib(
        val payload: LyricsPayload,
        val durationSec: Int?,
        val trackName: String?,
        val artistName: String?,
        val qualityScore: Int,
    )

    private fun normalizeLrclibRecord(trackId: String, obj: JsonObject): NormalizedLrclib? {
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

    private fun selectBestLrclibCandidate(
        trackId: String,
        items: JsonArray,
        expectedTitles: List<String>,
        expectedArtists: List<String>,
        durationSec: Int?,
        maxDiffSec: Int,
        strictMetadata: Boolean,
    ): LyricsPayload? {
        val candidates = items.mapNotNull { el ->
            (el as? JsonObject)?.let { normalizeLrclibRecord(trackId, it) }
        }.filter { recordMatches(it, expectedTitles, expectedArtists, strictMetadata) }
        if (candidates.isEmpty()) return null

        val ranked = candidates.sortedWith(
            compareBy<NormalizedLrclib> { cand ->
                val isSynced = cand.payload.format == LyricsFormat.LRC
                val diff = if (durationSec != null && durationSec > 0 && cand.durationSec != null) {
                    abs(cand.durationSec - durationSec)
                } else {
                    0
                }
                when {
                    isSynced && durationSec != null && diff <= 3 -> 0
                    isSynced && durationSec != null && diff <= 10 -> 1
                    isSynced && durationSec != null && diff <= maxDiffSec -> 2
                    isSynced -> 3
                    durationSec != null && diff <= 15 -> 4
                    else -> 5
                }
            }
                .thenByDescending { it.qualityScore }
                .thenBy { cand ->
                    if (durationSec != null && durationSec > 0 && cand.durationSec != null) {
                        abs(cand.durationSec - durationSec)
                    } else {
                        0
                    }
                },
        )

        val best = ranked.first()
        if (strictMetadata && durationSec != null && durationSec > 0) {
            val anyReasonable = candidates.any { it.durationSec == null || abs(it.durationSec - durationSec) <= 35 }
            if (!anyReasonable) return null
        }
        return best.payload
    }

    private suspend fun fetchYtmOfficialLyrics(videoId: String): String? = runCatching {
        val nextObj = innerTubeClient.postNext(videoId = videoId)
        val browseId = findYtmLyricsBrowseId(nextObj) ?: return@runCatching null
        val browseObj = innerTubeClient.postBrowse(browseId = browseId)
        extractYtmLyricsText(browseObj)?.trim()?.takeIf { it.isNotEmpty() }
    }.getOrNull()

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
        "netease_yrc" -> "Word-synced via NetEase YRC"
        "netease_lrc" -> "Synced via NetEase Cloud Music"
        "lrclib" -> "Lyrics provided via LRCLIB"
        "ytmusic" -> "Lyrics provided via YouTube Music"
        "lyrics_ovh" -> "Lyrics provided via Lyrics.ovh"
        else -> ""
    }

    companion object {
        private const val USER_AGENT = "MussyAndroid/0.4.0 (https://github.com/nguyentaiphat/Mussy)"
        private const val CACHE_TTL_MS = 14L * 24L * 3_600_000L
    }
}
