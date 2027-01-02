package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.YtmAccountStatus
import com.nguyentaiphat.mussy.core.model.YtmAlbumDetail
import com.nguyentaiphat.mussy.core.model.YtmArtistRelease
import com.nguyentaiphat.mussy.core.model.YtmHomeSection
import com.nguyentaiphat.mussy.core.model.YtmPlaylistDetail
import com.nguyentaiphat.mussy.core.model.YtmPlaylistSummary
import com.nguyentaiphat.mussy.core.model.YtmRelatedArtist
import com.nguyentaiphat.mussy.core.model.YtmSearchPage
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.util.Locale

enum class ReleaseShelfKind { AUTO, ALBUMS, SINGLES }

data class BrowseTarget(val browseId: String, val params: String? = null)

data class ArtistHeaderParsed(
    val name: String,
    val bio: String?,
    val subscriberCount: String?,
    val avatarUrl: String?,
    val bannerUrl: String?,
)

object YtmParsers {
    private val safeVideoIdRegex = Regex("^[A-Za-z0-9_-]{8,15}$")
    private val durationRegex = Regex("^(\\d{1,2}:)?\\d{1,2}:\\d{2}$")
    private val yearRegex = Regex("^(19|20)\\d{2}$")
    private val yearTokenRegex = Regex("""\b((?:19|20)\d{2})\b""")
    private val isoDateTokenRegex = Regex("""\b((?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))\b""")
    private val nonAlphaNumRegex = Regex("""[^\p{L}\p{N}]+""")
    private val digitRegex = Regex("""\d""")

    private val metaNoiseSet = setOf(
        "song", "video", "bài hát", "single", "ep", "album", "podcast", "playlist", "đĩa đơn",
    )

    fun isSafeVideoId(raw: String?): Boolean =
        !raw.isNullOrBlank() && safeVideoIdRegex.matches(raw.trim())

    fun parseDurationSec(raw: String?): Int {
        val text = raw?.trim() ?: return 0
        if (!durationRegex.matches(text)) return 0
        val parts = text.split(':').mapNotNull { it.toIntOrNull() }
        return when (parts.size) {
            2 -> parts[0] * 60 + parts[1]
            3 -> parts[0] * 3600 + parts[1] * 60 + parts[2]
            else -> 0
        }
    }

    fun extractYearToken(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        return yearTokenRegex.find(raw)?.groupValues?.getOrNull(1)
    }

    fun extractIsoDateToken(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        return isoDateTokenRegex.find(raw)?.groupValues?.getOrNull(1)
    }

    fun normalizeCoverUrl(raw: String?, isBanner: Boolean = false): String? {
        val trimmed = raw?.trim()?.takeIf { it.startsWith("https://") || it.startsWith("http://") }
            ?: return null
        val https = if (trimmed.startsWith("http://")) "https://${trimmed.removePrefix("http://")}" else trimmed
        if (https.contains("lh3.googleusercontent.com") || https.contains("yt3.googleusercontent.com")) {
            val eqIdx = https.indexOf('=')
            if (eqIdx > 0) {
                val suffix = if (isBanner) "=w1280-h720-l90-rj" else "=w544-h544-l90-rj"
                return "${https.substring(0, eqIdx)}$suffix"
            }
        }
        return https
    }

    fun parseAccountMenu(root: JsonObject): YtmAccountStatus {
        val header = findFirstObjectByKey(root, "activeAccountHeaderRenderer")
            ?: return YtmAccountStatus(authenticated = false)
        val name = extractRunsText(header["accountName"])
        val email = extractRunsText(header["email"])
        val handle = extractRunsText(header["channelHandle"])
        val avatar = extractBestThumbnail(header["accountPhoto"])
        val authed = !name.isNullOrBlank() || !email.isNullOrBlank()
        return YtmAccountStatus(
            authenticated = authed,
            name = name,
            email = email,
            avatarUrl = normalizeCoverUrl(avatar),
            channelHandle = handle,
        )
    }

    fun parseHomeSections(root: JsonObject): List<YtmHomeSection> {
        val sections = mutableListOf<YtmHomeSection>()
        val seenTitles = HashSet<String>()

        fun collectShelves(node: JsonElement) {
            when (node) {
                is JsonObject -> {
                    val carousel = node["musicCarouselShelfRenderer"] as? JsonObject
                    if (carousel != null) {
                        val title = extractShelfTitle(carousel) ?: "Đề xuất cho bạn"
                        val tracks = extractTracksFromContents(carousel["contents"] as? JsonArray)
                        if (tracks.isNotEmpty() && seenTitles.add(title.lowercase(Locale.ROOT))) {
                            sections += YtmHomeSection(title = title, tracks = tracks)
                        }
                    }
                    val shelf = node["musicShelfRenderer"] as? JsonObject
                    if (shelf != null) {
                        val title = extractShelfTitle(shelf) ?: "Bài hát nổi bật"
                        val tracks = extractTracksFromContents(shelf["contents"] as? JsonArray)
                        if (tracks.isNotEmpty() && seenTitles.add(title.lowercase(Locale.ROOT))) {
                            sections += YtmHomeSection(title = title, tracks = tracks)
                        }
                    }
                    node.values.forEach(::collectShelves)
                }
                is JsonArray -> node.forEach(::collectShelves)
                is JsonPrimitive -> Unit
            }
        }

        collectShelves(root)
        return sections
    }

    fun parseSearchPage(root: JsonObject): YtmSearchPage {
        val tracks = mutableListOf<Track>()
        val seenIds = HashSet<String>()
        var continuation: String? = null

        fun addUnique(items: List<Track>) {
            for (t in items) {
                val key = t.videoId ?: t.id
                if (seenIds.add(key)) {
                    tracks += t
                }
            }
        }

        val shelfContinuation = findFirstObjectByKey(root, "musicShelfContinuation")
        if (shelfContinuation != null) {
            addUnique(extractTracksFromContents(shelfContinuation["contents"] as? JsonArray))
            continuation = extractContinuationToken(shelfContinuation["continuations"] as? JsonArray)
            return YtmSearchPage(tracks = tracks, continuation = continuation)
        }

        val shelves = findAllObjectsByKey(root, "musicShelfRenderer")
        for (shelf in shelves) {
            val extracted = extractTracksFromContents(shelf["contents"] as? JsonArray)
            if (extracted.isNotEmpty()) {
                addUnique(extracted)
                if (continuation == null) {
                    continuation = extractContinuationToken(shelf["continuations"] as? JsonArray)
                }
            }
        }

        if (tracks.isEmpty()) {
            val responsiveItems = findAllObjectsByKey(root, "musicResponsiveListItemRenderer")
            addUnique(responsiveItems.mapNotNull(::parseResponsiveListItem))
        }

        val artists = parseSearchArtists(generalRoot = root, songsRoot = null, query = "", limit = 12)
        return YtmSearchPage(tracks = tracks, continuation = continuation, artists = artists)
    }

    fun normalizeArtistMatchKey(raw: String): String =
        nonAlphaNumRegex.replace(ArtistTrackFilters.normalizeVietnamese(raw), " ").trim()

    fun scoreArtistNameMatch(artistName: String, query: String): Int {
        val normName = normalizeArtistMatchKey(artistName)
        val normQuery = normalizeArtistMatchKey(query)
        if (normName.isEmpty() || normQuery.isEmpty()) return 0
        val compactName = normName.replace(" ", "")
        val compactQuery = normQuery.replace(" ", "")
        if (normName == normQuery || compactName == compactQuery) return 100
        if (normName.startsWith(normQuery) || compactName.startsWith(compactQuery)) return 80
        val queryTokens = normQuery.split(' ').filter { it.isNotEmpty() }
        if (queryTokens.size > 1 && queryTokens.all { tok -> normName.contains(tok) }) return 70
        if (normName.contains(normQuery) || compactName.contains(compactQuery)) return 55
        if (normQuery.startsWith(normName) || (normName.length >= 2 && normQuery.contains(normName))) return 45
        return 0
    }

    fun parseSearchArtists(
        generalRoot: JsonObject?,
        songsRoot: JsonObject? = null,
        query: String = "",
        limit: Int = 12,
    ): List<YtmRelatedArtist> {
        data class Candidate(
            val artist: YtmRelatedArtist,
            val tier: Int, // 0 = Top Result card, 1 = Direct Artists shelf row, 2 = Matching credit inside song row
            val nameScore: Int,
            val order: Int,
        )

        val byId = LinkedHashMap<String, Candidate>()
        var seq = 0

        fun isArtistPageType(pageType: String?): Boolean =
            pageType == null || pageType == "MUSIC_PAGE_TYPE_ARTIST"

        fun isUserProfileSubtitle(subtitle: String?): Boolean {
            val lower = subtitle?.trim()?.lowercase(Locale.ROOT).orEmpty()
            if (lower.isEmpty()) return false
            return lower.startsWith("hồ sơ") ||
                lower.startsWith("profile") ||
                (lower.contains("@") && !lower.contains("nghệ sĩ") && !lower.contains("artist"))
        }

        fun upsertCandidate(
            browseId: String,
            name: String,
            subtitle: String?,
            avatarUrl: String?,
            tier: Int,
        ) {
            if (!browseId.startsWith("UC")) return
            val cleanName = name.trim()
            if (cleanName.isEmpty()) return
            val cleanSubtitle = subtitle?.trim()?.takeIf { it.isNotEmpty() }
            if (isUserProfileSubtitle(cleanSubtitle)) return
            val matchScore = scoreArtistNameMatch(cleanName, query)
            if (tier >= 2 && matchScore < 45) return

            val existing = byId[browseId]
            if (existing == null) {
                byId[browseId] = Candidate(
                    artist = YtmRelatedArtist(
                        id = browseId,
                        name = cleanName,
                        subtitle = cleanSubtitle,
                        avatarUrl = avatarUrl,
                        browseId = browseId,
                    ),
                    tier = tier,
                    nameScore = matchScore,
                    order = seq++,
                )
            } else if (tier < existing.tier) {
                byId[browseId] = existing.copy(
                    artist = YtmRelatedArtist(
                        id = browseId,
                        name = cleanName,
                        subtitle = cleanSubtitle ?: existing.artist.subtitle,
                        avatarUrl = avatarUrl ?: existing.artist.avatarUrl,
                        browseId = browseId,
                    ),
                    tier = tier,
                    nameScore = maxOf(existing.nameScore, matchScore),
                )
            } else if (existing.artist.avatarUrl == null && avatarUrl != null) {
                byId[browseId] = existing.copy(
                    artist = existing.artist.copy(
                        avatarUrl = avatarUrl,
                        subtitle = existing.artist.subtitle ?: cleanSubtitle,
                    ),
                )
            }
        }

        if (generalRoot != null) {
            // Tier 0: Top Result card (musicCardShelfRenderer)
            for (card in findAllObjectsByKey(generalRoot, "musicCardShelfRenderer")) {
                val bid = extractPathString(card, "title", "runs", "0", "navigationEndpoint", "browseEndpoint", "browseId")
                    ?: extractPathString(card, "onTap", "browseEndpoint", "browseId")
                val pageType = extractPathString(
                    card,
                    "title",
                    "runs",
                    "0",
                    "navigationEndpoint",
                    "browseEndpoint",
                    "browseEndpointContextSupportedConfigs",
                    "browseEndpointContextMusicConfig",
                    "pageType",
                ) ?: extractPathString(
                    card,
                    "onTap",
                    "browseEndpoint",
                    "browseEndpointContextSupportedConfigs",
                    "browseEndpointContextMusicConfig",
                    "pageType",
                )
                if (bid != null && bid.startsWith("UC") && isArtistPageType(pageType)) {
                    val name = extractRunsText(card["title"]).orEmpty()
                    val subtitle = extractRunsText(card["subtitle"])
                    val avatar = normalizeCoverUrl(
                        extractBestThumbnail(card["thumbnail"]) ?: extractBestThumbnail(card),
                    )
                    upsertCandidate(bid, name, subtitle, avatar, tier = 0)
                }
            }

            // Tier 1: Direct Artist rows (musicResponsiveListItemRenderer linking directly to UC* channel)
            for (item in findAllObjectsByKey(generalRoot, "musicResponsiveListItemRenderer")) {
                val bid = extractPathString(item, "navigationEndpoint", "browseEndpoint", "browseId")
                val pageType = extractPathString(
                    item,
                    "navigationEndpoint",
                    "browseEndpoint",
                    "browseEndpointContextSupportedConfigs",
                    "browseEndpointContextMusicConfig",
                    "pageType",
                )
                if (bid != null && bid.startsWith("UC") && isArtistPageType(pageType) && extractVideoId(item) == null) {
                    val cols = item["flexColumns"] as? JsonArray
                    val name = extractFlexColumnRuns(cols?.getOrNull(0)).joinToString("") { it.text }.trim()
                    val subtitle = extractFlexColumnRuns(cols?.getOrNull(1)).joinToString("") { it.text }.trim()
                    val avatar = normalizeCoverUrl(
                        extractBestThumbnail(item["thumbnail"]) ?: extractBestThumbnail(item),
                    )
                    upsertCandidate(bid, name, subtitle, avatar, tier = 1)
                }
            }
        }

        // Tier 2: Artist credit runs inside song rows (catches emerging/indie artists without a Top Result card)
        if (query.isNotBlank()) {
            for (root in listOfNotNull(generalRoot, songsRoot)) {
                for (item in findAllObjectsByKey(root, "musicResponsiveListItemRenderer")) {
                    val cols = item["flexColumns"] as? JsonArray ?: continue
                    val col1Runs = extractFlexColumnRuns(cols.getOrNull(1))
                    val fallbackThumb by lazy { normalizeCoverUrl(extractBestThumbnail(item["thumbnail"])) }
                    for (run in col1Runs) {
                        val bid = run.browseId ?: continue
                        if (!bid.startsWith("UC")) continue
                        val runName = run.text.trim()
                        if (runName.isEmpty() || scoreArtistNameMatch(runName, query) < 45) continue
                        upsertCandidate(bid, runName, subtitle = null, avatarUrl = fallbackThumb, tier = 2)
                    }
                }
            }
        }

        val ranked = byId.values.sortedWith(
            compareByDescending<Candidate> { cand ->
                val tierBonus = when (cand.tier) {
                    0 -> 140
                    1 -> 60
                    else -> 0
                }
                val hasSubCount = cand.artist.subtitle?.let { digitRegex.containsMatchIn(it) } == true
                tierBonus + cand.nameScore + (if (hasSubCount) 20 else 0)
            }.thenBy { it.order },
        )

        val deduped = mutableListOf<YtmRelatedArtist>()
        val seenNormNames = HashSet<String>()
        for (cand in ranked) {
            if (deduped.size >= limit) break
            val normKey = normalizeArtistMatchKey(cand.artist.name)
            if ((normKey.isEmpty() || seenNormNames.add(normKey)) && deduped.none { it.id == cand.artist.id }) {
                deduped += cand.artist
            }
        }
        return deduped
    }

    fun collectTracksRecursive(root: JsonElement, out: MutableList<Track>, limit: Int = 100) {
        fun visit(node: JsonElement) {
            if (out.size >= limit) return
            when (node) {
                is JsonObject -> {
                    (node["musicResponsiveListItemRenderer"] as? JsonObject)?.let { item ->
                        parseResponsiveListItem(item)?.let { upsertTrack(out, it, limit) }
                        return
                    }
                    (node["musicTwoRowItemRenderer"] as? JsonObject)?.let { item ->
                        parseTwoRowItem(item)?.let { upsertTrack(out, it, limit) }
                        return
                    }
                    for (value in node.values) {
                        visit(value)
                        if (out.size >= limit) return
                    }
                }
                is JsonArray -> {
                    for (el in node) {
                        visit(el)
                        if (out.size >= limit) return
                    }
                }
                is JsonPrimitive -> Unit
            }
        }
        visit(root)
    }

    fun parsePlaylists(root: JsonElement, limit: Int = 50): List<YtmPlaylistSummary> {
        val out = mutableListOf<YtmPlaylistSummary>()
        val seen = HashSet<String>()

        fun visit(node: JsonElement) {
            if (out.size >= limit) return
            when (node) {
                is JsonObject -> {
                    (node["musicTwoRowItemRenderer"] as? JsonObject)?.let { r ->
                        val bid = extractPathString(r, "navigationEndpoint", "browseEndpoint", "browseId")
                        if (bid != null && (bid.startsWith("VL") || bid.startsWith("PL") || bid == "FEmusic_liked_videos")) {
                            val title = extractRunsText(r["title"]).orEmpty().trim()
                            if (title.isNotEmpty() && seen.add(bid)) {
                                val subtitle = extractRunsText(r["subtitle"])
                                val cover = normalizeCoverUrl(extractBestThumbnail(r["thumbnailRenderer"]))
                                out += YtmPlaylistSummary(
                                    id = bid.removePrefix("VL"),
                                    title = title,
                                    subtitle = subtitle,
                                    coverUrl = cover,
                                    isYtmSynced = true,
                                )
                            }
                        }
                        return
                    }
                    for (v in node.values) {
                        visit(v)
                        if (out.size >= limit) return
                    }
                }
                is JsonArray -> {
                    for (el in node) {
                        visit(el)
                        if (out.size >= limit) return
                    }
                }
                is JsonPrimitive -> Unit
            }
        }
        visit(root)
        return out
    }

    fun parseAlbumDetail(
        root: JsonObject,
        browseId: String,
        fallbackTitle: String? = null,
        fallbackArtist: String? = null,
        fallbackCover: String? = null,
    ): YtmAlbumDetail {
        val header = findFirstObjectByKey(root, "musicResponsiveHeaderRenderer")
            ?: findFirstObjectByKey(root, "musicDetailHeaderRenderer")

        val title = extractRunsText(header?.get("title")) ?: fallbackTitle ?: "Album"
        val subtitleText = extractRunsText(header?.get("subtitle"))
        val secondSubtitleText = extractRunsText(header?.get("secondSubtitle"))
        val straplineRuns = extractRunsList(header?.get("straplineTextOne"))
        val subtitleRuns = extractRunsList(header?.get("subtitle"))

        val artistRun = (straplineRuns + subtitleRuns).firstOrNull { r ->
            val bid = r.browseId
            bid != null && bid.startsWith("UC")
        } ?: straplineRuns.firstOrNull { it.text.trim().isNotEmpty() }

        val artistName = artistRun?.text?.trim()?.takeIf { it.isNotEmpty() }
            ?: fallbackArtist?.takeIf { it.isNotBlank() }
            ?: "YouTube Music"
        val artistId = artistRun?.browseId?.takeIf { it.startsWith("UC") }

        val year = extractYearToken(subtitleText) ?: extractYearToken(secondSubtitleText)
        val releaseType = when {
            subtitleText?.contains("EP", ignoreCase = true) == true -> "ep"
            subtitleText?.contains("Single", ignoreCase = true) == true ||
                subtitleText?.contains("Đĩa đơn", ignoreCase = true) == true -> "single"
            else -> "album"
        }
        val headerCover = normalizeCoverUrl(extractBestThumbnail(header?.get("thumbnail")))
            ?: normalizeCoverUrl(fallbackCover)

        val rawTracks = mutableListOf<Track>()
        collectTracksRecursive(root, rawTracks, 80)

        val tracks = rawTracks.map { t ->
            t.copy(
                artistName = if (t.artistName.isBlank() || t.artistName == "Unknown Artist" || t.artistName == "YouTube Music") {
                    artistName
                } else {
                    t.artistName
                },
                artistId = t.artistId ?: artistId,
                albumTitle = t.albumTitle ?: title,
                albumId = t.albumId ?: browseId,
                coverUrl = t.coverUrl ?: headerCover,
                releaseYear = t.releaseYear ?: year,
            )
        }

        return YtmAlbumDetail(
            browseId = browseId,
            title = title,
            artistName = artistName,
            artistId = artistId,
            year = year,
            releaseType = releaseType,
            coverUrl = headerCover ?: tracks.firstOrNull()?.coverUrl,
            tracks = tracks,
        )
    }

    fun parsePlaylistDetail(
        root: JsonObject,
        playlistId: String,
        fallbackTitle: String? = null,
        fallbackCover: String? = null,
    ): YtmPlaylistDetail {
        val header = findFirstObjectByKey(root, "musicResponsiveHeaderRenderer")
            ?: findFirstObjectByKey(root, "musicDetailHeaderRenderer")
            ?: findFirstObjectByKey(root, "musicEditablePlaylistDetailHeaderRenderer")
                ?.let { findFirstObjectByKey(it, "musicResponsiveHeaderRenderer") ?: findFirstObjectByKey(it, "musicDetailHeaderRenderer") }

        val title = extractRunsText(header?.get("title")) ?: fallbackTitle ?: "Playlist"
        val subtitle = extractRunsText(header?.get("subtitle"))
            ?: extractRunsText(header?.get("secondSubtitle"))
        val cover = normalizeCoverUrl(extractBestThumbnail(header?.get("thumbnail")))
            ?: normalizeCoverUrl(fallbackCover)

        val tracks = mutableListOf<Track>()
        collectTracksRecursive(root, tracks, 100)

        return YtmPlaylistDetail(
            id = playlistId.removePrefix("VL"),
            title = title,
            subtitle = subtitle,
            coverUrl = cover ?: tracks.firstOrNull()?.coverUrl,
            isLocal = false,
            tracks = tracks,
        )
    }

    fun parseArtistHeader(root: JsonObject, fallbackName: String): ArtistHeaderParsed {
        val header = findFirstObjectByKey(root, "musicImmersiveHeaderRenderer")
            ?: findFirstObjectByKey(root, "musicVisualHeaderRenderer")
            ?: findFirstObjectByKey(root, "musicHeaderRenderer")

        val name = extractRunsText(header?.get("title")) ?: fallbackName
        val bio = extractRunsText(header?.get("description"))

        val subBtn = (header?.get("subscriptionButton") as? JsonObject)
            ?.get("subscribeButtonRenderer") as? JsonObject
        val subscriberCount = extractRunsText(subBtn?.get("subscriberCountText"))
            ?: extractRunsText(subBtn?.get("longSubscriberCountText"))

        val bannerRaw = extractBestThumbnail(header?.get("thumbnail"))
            ?: extractBestThumbnail(header?.get("foregroundThumbnail"))
        val avatarRaw = extractBestThumbnail(header?.get("foregroundThumbnail")) ?: bannerRaw

        val bannerUrl = normalizeCoverUrl(bannerRaw, isBanner = true)
        val avatarUrl = normalizeCoverUrl(avatarRaw, isBanner = false) ?: bannerUrl

        return ArtistHeaderParsed(
            name = name,
            bio = bio,
            subscriberCount = subscriberCount,
            avatarUrl = avatarUrl,
            bannerUrl = bannerUrl,
        )
    }

    fun collectArtistReleases(
        root: JsonElement,
        albums: MutableList<YtmArtistRelease>,
        singles: MutableList<YtmArtistRelease>,
        shelfKind: ReleaseShelfKind,
    ) {
        fun visit(node: JsonElement) {
            when (node) {
                is JsonObject -> {
                    val r = node["musicTwoRowItemRenderer"] as? JsonObject
                    if (r != null) {
                        val bid = extractPathString(r, "navigationEndpoint", "browseEndpoint", "browseId")
                            ?: extractPathString(
                                r,
                                "thumbnailOverlay",
                                "musicItemThumbnailOverlayRenderer",
                                "content",
                                "musicPlayButtonRenderer",
                                "playNavigationEndpoint",
                                "watchPlaylistEndpoint",
                                "playlistId",
                            )
                            ?: extractPathString(r, "navigationEndpoint", "watchPlaylistEndpoint", "playlistId")
                        if (bid != null &&
                            (bid.startsWith("MPREb_") || bid.startsWith("OLAK") || bid.startsWith("VL") || bid.startsWith("PL"))
                        ) {
                            val title = extractRunsText(r["title"]).orEmpty().trim()
                            if (title.isNotEmpty()) {
                                val subtitle = extractRunsText(r["subtitle"])
                                val cover = normalizeCoverUrl(extractBestThumbnail(r["thumbnailRenderer"]))
                                val subLower = subtitle.orEmpty().lowercase(Locale.ROOT)
                                val explicitSingle = subLower.contains("single") ||
                                    subLower.contains("đĩa đơn") ||
                                    subLower.contains("nhạc lẻ") ||
                                    subLower.contains("ep")
                                val explicitAlbum = subLower.contains("album")
                                val isEp = subLower.contains("ep")
                                val isSingle = explicitSingle || (shelfKind == ReleaseShelfKind.SINGLES && !explicitAlbum)
                                val releaseType = when {
                                    isEp -> "ep"
                                    isSingle -> "single"
                                    else -> "album"
                                }
                                val entry = YtmArtistRelease(
                                    id = bid,
                                    title = title,
                                    releaseType = releaseType,
                                    year = extractYearToken(subtitle),
                                    subtitle = subtitle,
                                    coverUrl = cover,
                                    browseId = bid,
                                )
                                val target = if (isSingle) singles else albums
                                if (target.none { it.id == entry.id } && target.size < 60) {
                                    target += entry
                                }
                            }
                        }
                        return
                    }
                    node.values.forEach(::visit)
                }
                is JsonArray -> node.forEach(::visit)
                is JsonPrimitive -> Unit
            }
        }
        visit(root)
    }

    fun collectVideosFromShelf(
        root: JsonElement,
        artistName: String,
        out: MutableList<Track>,
        limit: Int = 30,
    ) {
        fun visit(node: JsonElement) {
            if (out.size >= limit) return
            when (node) {
                is JsonObject -> {
                    val twoRow = node["musicTwoRowItemRenderer"] as? JsonObject
                    if (twoRow != null) {
                        if (extractMusicVideoType(twoRow) != "MUSIC_VIDEO_TYPE_ATV") {
                            parseTwoRowItem(twoRow)?.let { item ->
                                val fixed = if (item.artistName == "Unknown Artist" && artistName.isNotBlank()) {
                                    item.copy(artistName = artistName)
                                } else item
                                upsertTrack(out, fixed, limit)
                            }
                        }
                        return
                    }
                    val resp = node["musicResponsiveListItemRenderer"] as? JsonObject
                    if (resp != null) {
                        if (extractMusicVideoType(resp) != "MUSIC_VIDEO_TYPE_ATV") {
                            parseResponsiveListItem(resp)?.let { item ->
                                val fixed = if (item.artistName == "Unknown Artist" && artistName.isNotBlank()) {
                                    item.copy(artistName = artistName)
                                } else item
                                upsertTrack(out, fixed, limit)
                            }
                        }
                        return
                    }
                    for (v in node.values) {
                        visit(v)
                        if (out.size >= limit) return
                    }
                }
                is JsonArray -> {
                    for (el in node) {
                        visit(el)
                        if (out.size >= limit) return
                    }
                }
                is JsonPrimitive -> Unit
            }
        }
        visit(root)
    }

    fun collectRelatedArtists(
        root: JsonElement,
        out: MutableList<YtmRelatedArtist>,
        limit: Int = 12,
    ) {
        val seenKeys = HashSet<String>()
        out.forEach {
            seenKeys += it.id
            seenKeys += normalizeArtistMatchKey(it.name)
        }

        fun addCandidate(rawBrowseId: String?, rawName: String, subtitle: String?, avatar: String?) {
            val name = rawName.trim()
            if (name.isEmpty()) return
            val cleanedBid = rawBrowseId?.trim()?.removePrefix("MPLA")
                ?.takeIf { it.startsWith("UC") && it.length >= 16 }
            val normName = normalizeArtistMatchKey(name)
            val id = cleanedBid ?: "artist:$normName"
            if (!seenKeys.add(id)) return
            if (normName.isNotEmpty() && !seenKeys.add(normName)) return
            out += YtmRelatedArtist(
                id = id,
                name = name,
                subtitle = subtitle,
                avatarUrl = avatar,
                browseId = cleanedBid,
            )
        }

        fun visit(node: JsonElement) {
            if (out.size >= limit) return
            when (node) {
                is JsonObject -> {
                    val twoRow = node["musicTwoRowItemRenderer"] as? JsonObject
                    if (twoRow != null) {
                        val bid = extractPathString(twoRow, "navigationEndpoint", "browseEndpoint", "browseId")
                            ?: extractRunsList(twoRow["title"]).firstNotNullOfOrNull { it.browseId }
                        val name = extractRunsText(twoRow["title"]).orEmpty()
                        addCandidate(
                            rawBrowseId = bid,
                            rawName = name,
                            subtitle = extractRunsText(twoRow["subtitle"]),
                            avatar = normalizeCoverUrl(extractBestThumbnail(twoRow["thumbnailRenderer"])),
                        )
                        return
                    }
                    val resp = node["musicResponsiveListItemRenderer"] as? JsonObject
                    if (resp != null) {
                        val bid = extractPathString(resp, "navigationEndpoint", "browseEndpoint", "browseId")
                        val cols = resp["flexColumns"] as? JsonArray
                        val firstCol = (cols?.getOrNull(0) as? JsonObject)
                            ?.get("musicResponsiveListItemFlexColumnRenderer") as? JsonObject
                        val secondCol = (cols?.getOrNull(1) as? JsonObject)
                            ?.get("musicResponsiveListItemFlexColumnRenderer") as? JsonObject
                        val name = extractRunsText(firstCol?.get("text")).orEmpty()
                        val colBid = bid ?: extractRunsList(firstCol?.get("text")).firstNotNullOfOrNull { it.browseId }
                        addCandidate(
                            rawBrowseId = colBid,
                            rawName = name,
                            subtitle = extractRunsText(secondCol?.get("text")),
                            avatar = normalizeCoverUrl(extractBestThumbnail(resp["thumbnail"])),
                        )
                        return
                    }
                    for (v in node.values) {
                        visit(v)
                        if (out.size >= limit) return
                    }
                }
                is JsonArray -> {
                    for (el in node) {
                        visit(el)
                        if (out.size >= limit) return
                    }
                }
                is JsonPrimitive -> Unit
            }
        }
        visit(root)
    }

    fun findBestArtistBrowseId(searchRoot: JsonObject, query: String): String? {
        val candidates = parseSearchArtists(generalRoot = searchRoot, songsRoot = null, query = query, limit = 1)
        return candidates.firstOrNull()?.browseId
    }

    fun collectTracksForExactArtist(
        root: JsonElement,
        browseId: String,
        artistName: String,
        out: MutableList<Track>,
        limit: Int = 100,
    ) {
        val normArtist = ArtistTrackFilters.normalizeVietnamese(artistName)
        fun matchesArtist(track: Track, rawNode: JsonObject): Boolean {
            if (track.artistId == browseId) return true
            if (containsStringValue(rawNode, browseId)) return true
            val normTrackArtist = ArtistTrackFilters.normalizeVietnamese(track.artistName)
            return normArtist.isNotEmpty() &&
                (normTrackArtist == normArtist || normTrackArtist.contains(normArtist))
        }

        for (item in findAllObjectsByKey(root, "musicResponsiveListItemRenderer")) {
            if (out.size >= limit) break
            val track = parseResponsiveListItem(item) ?: continue
            if (matchesArtist(track, item)) {
                upsertTrack(out, track, limit)
            }
        }
    }

    fun parseRadioTracks(root: JsonObject, seedVideoId: String, limit: Int = 15): List<Track> {
        val panelVideos = findAllObjectsByKey(root, "playlistPanelVideoRenderer")
        val seen = HashSet<String>().apply { add(seedVideoId) }
        val out = mutableListOf<Track>()

        for (item in panelVideos) {
            if (out.size >= limit) break
            val vid = (item["videoId"] as? JsonPrimitive)?.contentOrNull?.trim()
            if (vid.isNullOrEmpty() || !isSafeVideoId(vid) || !seen.add(vid)) continue

            val title = extractRunsText(item["title"]).orEmpty().ifBlank { "Unknown Track" }
            var durationSec = parseDurationSec(extractRunsText(item["lengthText"]))
            var albumTitle: String? = null
            var albumId: String? = null
            var releaseYear: String? = null
            var releaseDate: String? = null
            var playCount: Long? = null
            var playCountText: String? = null
            val artistParts = mutableListOf<String>()
            var artistId: String? = null

            val bylineRuns = extractRunsList(item["longBylineText"]).ifEmpty {
                extractRunsList(item["shortBylineText"])
            }
            for (run in bylineRuns) {
                val text = run.text.trim()
                if (text.isEmpty() || text in setOf("•", "·", ",", "&", "và")) continue
                val bid = run.browseId
                when {
                    bid != null && bid.startsWith("MPREb_") -> {
                        if (albumTitle == null) {
                            albumTitle = text
                            albumId = bid
                        }
                    }
                    durationSec == 0 && durationRegex.matches(text) -> durationSec = parseDurationSec(text)
                    playCount == null && ArtistTrackFilters.parsePlayCountText(text) != null -> {
                        playCount = ArtistTrackFilters.parsePlayCountText(text)
                        playCountText = text
                    }
                    releaseDate == null && extractIsoDateToken(text) != null -> {
                        val d = extractIsoDateToken(text)!!
                        releaseDate = d
                        if (releaseYear == null) releaseYear = d.substring(0, 4)
                    }
                    releaseYear == null && yearRegex.matches(text) -> releaseYear = text
                    bid != null && bid.startsWith("UC") -> {
                        if (artistId == null) artistId = bid
                        artistParts += text
                    }
                    artistParts.isEmpty() && text.lowercase(Locale.ROOT) !in metaNoiseSet -> {
                        artistParts += text
                    }
                }
            }

            val artistName = artistParts.joinToString(" ft. ").ifBlank {
                extractRunsText(item["shortBylineText"]).orEmpty().ifBlank { "YouTube Music" }
            }
            val coverUrl = normalizeCoverUrl(extractBestThumbnail(item["thumbnail"]))
                ?: "https://i.ytimg.com/vi/$vid/hqdefault.jpg"

            out += Track(
                id = "ytm:$vid",
                videoId = vid,
                title = title,
                artistName = artistName,
                artistId = artistId,
                albumTitle = albumTitle,
                albumId = albumId,
                durationSec = if (durationSec > 0) durationSec else 210,
                coverUrl = coverUrl,
                sourceType = AudioSourceType.YOUTUBE,
                releaseYear = releaseYear,
                playCount = playCount,
                playCountText = playCountText,
                releaseDate = releaseDate,
            )
        }
        return out
    }

    fun extractHeroVideoMp4Url(playerRoot: JsonObject): String? {
        val streamingData = playerRoot["streamingData"] as? JsonObject ?: return null
        data class Candidate(val isAvc1: Boolean, val height: Int, val url: String)
        val candidates = mutableListOf<Candidate>()

        for (key in listOf("adaptiveFormats", "formats")) {
            val arr = streamingData[key] as? JsonArray ?: continue
            for (el in arr) {
                val obj = el as? JsonObject ?: continue
                val url = (obj["url"] as? JsonPrimitive)?.contentOrNull?.trim()
                    ?.takeIf { it.startsWith("https://") } ?: continue
                val mime = (obj["mimeType"] as? JsonPrimitive)?.contentOrNull.orEmpty()
                if (!mime.startsWith("video/mp4")) continue
                val height = (obj["height"] as? JsonPrimitive)?.contentOrNull?.toIntOrNull() ?: 0
                candidates += Candidate(isAvc1 = mime.contains("avc1"), height = height, url = url)
            }
        }
        if (candidates.isEmpty()) return null
        val best = candidates.firstOrNull { it.isAvc1 && it.height == 720 }
            ?: candidates.filter { it.isAvc1 && it.height in 720..1080 }.minByOrNull { it.height }
            ?: candidates.filter { it.isAvc1 && it.height <= 1080 }.maxByOrNull { it.height }
            ?: candidates.filter { it.height <= 1080 }.maxByOrNull { it.height }
            ?: candidates.first()
        return best.url
    }

    fun scoreMvCandidate(track: Track): Int {
        val lower = track.title.lowercase(Locale.ROOT)
        var score = 0
        if (lower.contains("official mv") ||
            lower.contains("official music video") ||
            lower.contains("m/v") ||
            lower.contains("(mv)") ||
            lower.contains("| mv")
        ) {
            score += 30
        }
        if (lower.contains("trailer") ||
            lower.contains("teaser") ||
            lower.contains("audio") ||
            lower.contains("lyric") ||
            lower.contains("behind the scenes") ||
            lower.contains("making")
        ) {
            score -= 25
        }
        return score
    }

    fun mergeTrackMetadata(existing: Track, incoming: Track): Track = existing.copy(
        artistId = existing.artistId ?: incoming.artistId,
        albumTitle = existing.albumTitle ?: incoming.albumTitle,
        albumId = existing.albumId ?: incoming.albumId,
        durationSec = if (existing.durationSec > 0) existing.durationSec else incoming.durationSec,
        coverUrl = existing.coverUrl ?: incoming.coverUrl,
        releaseYear = existing.releaseYear ?: incoming.releaseYear,
        playCount = existing.playCount ?: incoming.playCount,
        playCountText = existing.playCountText ?: incoming.playCountText,
        releaseDate = existing.releaseDate ?: incoming.releaseDate,
    )

    fun upsertTrack(out: MutableList<Track>, incoming: Track, limit: Int) {
        val idx = out.indexOfFirst { (it.videoId != null && it.videoId == incoming.videoId) || it.id == incoming.id }
        if (idx >= 0) {
            out[idx] = mergeTrackMetadata(out[idx], incoming)
        } else if (out.size < limit) {
            out += incoming
        }
    }

    fun extractBrowseTarget(node: JsonElement?): BrowseTarget? {
        val obj = node as? JsonObject ?: return null
        val bid = (obj["browseId"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
            ?: return null
        val params = (obj["params"] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
        return BrowseTarget(bid, params)
    }

    fun extractContinuationTokenRecursive(root: JsonElement): String? {
        findFirstObjectByKey(root, "nextContinuationData")?.let { next ->
            val tok = (next["continuation"] as? JsonPrimitive)?.contentOrNull?.trim()
            if (!tok.isNullOrEmpty()) return tok
        }
        findFirstObjectByKey(root, "continuationCommand")?.let { cmd ->
            val tok = (cmd["token"] as? JsonPrimitive)?.contentOrNull?.trim()
            if (!tok.isNullOrEmpty()) return tok
        }
        return null
    }

    fun extractShelfTitle(shelf: JsonObject): String? {
        val header = shelf["header"] as? JsonObject
        val basic = header?.get("musicCarouselShelfBasicHeaderRenderer") as? JsonObject
        return extractRunsText(basic?.get("title"))
            ?: extractRunsText(shelf["title"])
    }

    fun extractArtistSections(root: JsonObject): List<JsonObject> {
        val tabs = (((root["contents"] as? JsonObject)
            ?.get("singleColumnBrowseResultsRenderer") as? JsonObject)
            ?.get("tabs") as? JsonArray) ?: return emptyList()
        val firstTab = (tabs.firstOrNull() as? JsonObject)?.get("tabRenderer") as? JsonObject ?: return emptyList()
        val sectionList = (firstTab["content"] as? JsonObject)?.get("sectionListRenderer") as? JsonObject
            ?: return emptyList()
        val contents = sectionList["contents"] as? JsonArray ?: return emptyList()
        return contents.mapNotNull { it as? JsonObject }
    }

    private fun extractContinuationToken(continuations: JsonArray?): String? {
        continuations ?: return null
        for (el in continuations) {
            val obj = el as? JsonObject ?: continue
            val next = obj["nextContinuationData"] as? JsonObject
            val token = next?.get("continuation")?.jsonPrimitive?.contentOrNull
            if (!token.isNullOrBlank()) return token
        }
        return null
    }

    private fun extractTracksFromContents(contents: JsonArray?): List<Track> {
        contents ?: return emptyList()
        val out = mutableListOf<Track>()
        for (el in contents) {
            val obj = el as? JsonObject ?: continue
            val track = (obj["musicResponsiveListItemRenderer"] as? JsonObject)?.let(::parseResponsiveListItem)
                ?: (obj["musicTwoRowItemRenderer"] as? JsonObject)?.let(::parseTwoRowItem)
            if (track != null) {
                upsertTrack(out, track, Int.MAX_VALUE)
            }
        }
        return out
    }

    internal fun parseResponsiveListItem(item: JsonObject): Track? {
        val videoId = extractVideoId(item) ?: return null
        val columns = item["flexColumns"] as? JsonArray ?: return null

        val col0Runs = extractFlexColumnRuns(columns.getOrNull(0))
        val col1Runs = extractFlexColumnRuns(columns.getOrNull(1))
        val col2Runs = extractFlexColumnRuns(columns.getOrNull(2))
        val fixedRuns = (item["fixedColumns"] as? JsonArray)
            ?.firstOrNull()
            ?.let { (it as? JsonObject)?.get("musicResponsiveListItemFixedColumnRenderer") as? JsonObject }
            ?.let { extractRunsList(it["text"]) }
            ?: emptyList()

        val title = col0Runs.joinToString("") { it.text }.trim().ifBlank { return null }

        val metaRuns = col1Runs + col2Runs + fixedRuns
        var durationSec = 0
        var releaseYear: String? = null
        var releaseDate: String? = null
        var playCount: Long? = null
        var playCountText: String? = null
        var artistName: String? = null
        var artistId: String? = null
        var albumTitle: String? = null
        var albumId: String? = null

        val nonSepTokens = mutableListOf<String>()

        for (run in metaRuns) {
            val text = run.text.trim()
            if (text.isEmpty() || text in setOf("•", "·", "–", "-")) continue
            val browseId = run.browseId
            val parsedCount = ArtistTrackFilters.parsePlayCountText(text)
            val parsedIso = extractIsoDateToken(text)

            when {
                durationSec == 0 && durationRegex.matches(text) -> durationSec = parseDurationSec(text)
                parsedCount != null -> {
                    if (playCount == null) {
                        playCount = parsedCount
                        playCountText = text
                    }
                }
                parsedIso != null -> {
                    if (releaseDate == null) releaseDate = parsedIso
                    if (releaseYear == null) releaseYear = parsedIso.substring(0, 4)
                }
                releaseYear == null && yearRegex.matches(text) -> releaseYear = text
                browseId != null && (browseId.startsWith("UC") || browseId.startsWith("FEmusic_library_privately_owned_artist")) -> {
                    if (artistName == null) {
                        artistName = text
                        artistId = browseId
                    }
                }
                browseId != null && browseId.startsWith("MPREb_") -> {
                    if (albumTitle == null) {
                        albumTitle = text
                        albumId = browseId
                    }
                }
                else -> nonSepTokens += text
            }
        }

        if (artistName == null) {
            artistName = nonSepTokens.firstOrNull { token ->
                token.lowercase(Locale.ROOT) !in metaNoiseSet &&
                    !durationRegex.matches(token) &&
                    !yearRegex.matches(token) &&
                    ArtistTrackFilters.parsePlayCountText(token) == null
            } ?: "Unknown Artist"
        }

        val coverUrl = normalizeCoverUrl(extractBestThumbnail(item["thumbnail"]))
            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

        return Track(
            id = "ytm:$videoId",
            videoId = videoId,
            title = title,
            artistName = artistName,
            artistId = artistId,
            albumTitle = albumTitle,
            albumId = albumId,
            durationSec = durationSec,
            coverUrl = coverUrl,
            sourceType = AudioSourceType.YOUTUBE,
            releaseYear = releaseYear,
            playCount = playCount,
            playCountText = playCountText,
            releaseDate = releaseDate,
        )
    }

    internal fun parseTwoRowItem(item: JsonObject): Track? {
        val videoId = extractVideoId(item) ?: return null
        val title = extractRunsText(item["title"])?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val subtitleRuns = extractRunsList(item["subtitle"])

        var artistName: String? = null
        var artistId: String? = null
        var playCount: Long? = null
        var playCountText: String? = null
        var releaseYear: String? = null

        for (run in subtitleRuns) {
            val t = run.text.trim()
            if (t.isEmpty() || t in setOf("•", "·", "–", "-")) continue
            val parsedCount = ArtistTrackFilters.parsePlayCountText(t)
            when {
                parsedCount != null -> {
                    if (playCount == null) {
                        playCount = parsedCount
                        playCountText = t
                    }
                }
                releaseYear == null && yearRegex.matches(t) -> releaseYear = t
                run.browseId?.startsWith("UC") == true -> {
                    if (artistName == null) {
                        artistName = t
                        artistId = run.browseId
                    }
                }
                artistName == null && t.lowercase(Locale.ROOT) !in metaNoiseSet -> {
                    artistName = t
                }
            }
        }

        val coverUrl = normalizeCoverUrl(extractBestThumbnail(item["thumbnailRenderer"]))
            ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

        return Track(
            id = "ytm:$videoId",
            videoId = videoId,
            title = title,
            artistName = artistName ?: "Unknown Artist",
            artistId = artistId,
            durationSec = 0,
            coverUrl = coverUrl,
            sourceType = AudioSourceType.YOUTUBE,
            releaseYear = releaseYear,
            playCount = playCount,
            playCountText = playCountText,
        )
    }

    private fun extractMusicVideoType(node: JsonObject): String? =
        extractPathString(
            node,
            "navigationEndpoint",
            "watchEndpoint",
            "watchEndpointMusicSupportedConfigs",
            "watchEndpointMusicConfig",
            "musicVideoType",
        ) ?: extractPathString(
            node,
            "overlay",
            "musicItemThumbnailOverlayRenderer",
            "content",
            "musicPlayButtonRenderer",
            "playNavigationEndpoint",
            "watchEndpoint",
            "watchEndpointMusicSupportedConfigs",
            "watchEndpointMusicConfig",
            "musicVideoType",
        ) ?: extractPathString(
            node,
            "thumbnailOverlay",
            "musicItemThumbnailOverlayRenderer",
            "content",
            "musicPlayButtonRenderer",
            "playNavigationEndpoint",
            "watchEndpoint",
            "watchEndpointMusicSupportedConfigs",
            "watchEndpointMusicConfig",
            "musicVideoType",
        )

    private data class RunItem(val text: String, val browseId: String?)

    private fun extractFlexColumnRuns(element: JsonElement?): List<RunItem> {
        val renderer = (element as? JsonObject)
            ?.get("musicResponsiveListItemFlexColumnRenderer") as? JsonObject
            ?: return emptyList()
        return extractRunsList(renderer["text"])
    }

    private fun extractRunsList(node: JsonElement?): List<RunItem> {
        val obj = node as? JsonObject ?: return emptyList()
        val runs = obj["runs"] as? JsonArray
        if (runs != null) {
            return runs.mapNotNull { runEl ->
                val runObj = runEl as? JsonObject ?: return@mapNotNull null
                val text = runObj["text"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                val browseId = (((runObj["navigationEndpoint"] as? JsonObject)
                    ?.get("browseEndpoint") as? JsonObject)
                    ?.get("browseId") as? JsonPrimitive)
                    ?.contentOrNull
                RunItem(text = text, browseId = browseId)
            }
        }
        val simple = obj["simpleText"]?.jsonPrimitive?.contentOrNull
        return if (simple != null) listOf(RunItem(simple, null)) else emptyList()
    }

    fun extractRunsText(node: JsonElement?): String? {
        val joined = extractRunsList(node).joinToString("") { it.text }.trim()
        return joined.ifEmpty { null }
    }

    private fun extractVideoId(node: JsonObject): String? {
        val direct = findFirstPrimitiveByKey(node, "videoId")
        if (isSafeVideoId(direct)) return direct!!.trim()
        return null
    }

    private fun extractBestThumbnail(node: JsonElement?): String? {
        node ?: return null
        val thumbs = findFirstArrayByKey(node, "thumbnails") ?: return null
        var bestUrl: String? = null
        var bestWidth = -1
        for (el in thumbs) {
            val obj = el as? JsonObject ?: continue
            val url = obj["url"]?.jsonPrimitive?.contentOrNull ?: continue
            val w = obj["width"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 0
            if (w >= bestWidth) {
                bestWidth = w
                bestUrl = url
            }
        }
        return bestUrl
    }

    fun extractPathElement(root: JsonElement?, vararg keys: String): JsonElement? {
        var cur: JsonElement? = root
        for (key in keys) {
            cur = when (cur) {
                is JsonObject -> cur[key]
                is JsonArray -> key.toIntOrNull()?.let { cur.getOrNull(it) }
                else -> null
            } ?: return null
        }
        return cur
    }

    fun extractPathString(root: JsonElement?, vararg keys: String): String? =
        (extractPathElement(root, *keys) as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }

    private fun containsStringValue(node: JsonElement, needle: String): Boolean = when (node) {
        is JsonPrimitive -> node.contentOrNull == needle
        is JsonObject -> node.values.any { containsStringValue(it, needle) }
        is JsonArray -> node.any { containsStringValue(it, needle) }
    }

    private fun findFirstPrimitiveByKey(node: JsonElement, key: String): String? {
        when (node) {
            is JsonObject -> {
                (node[key] as? JsonPrimitive)?.contentOrNull?.let { return it }
                for (value in node.values) {
                    findFirstPrimitiveByKey(value, key)?.let { return it }
                }
            }
            is JsonArray -> {
                for (el in node) {
                    findFirstPrimitiveByKey(el, key)?.let { return it }
                }
            }
            is JsonPrimitive -> Unit
        }
        return null
    }

    private fun findFirstArrayByKey(node: JsonElement, key: String): JsonArray? {
        when (node) {
            is JsonObject -> {
                (node[key] as? JsonArray)?.let { return it }
                for (value in node.values) {
                    findFirstArrayByKey(value, key)?.let { return it }
                }
            }
            is JsonArray -> {
                for (el in node) {
                    findFirstArrayByKey(el, key)?.let { return it }
                }
            }
            is JsonPrimitive -> Unit
        }
        return null
    }

    fun findFirstObjectByKey(node: JsonElement, key: String): JsonObject? {
        when (node) {
            is JsonObject -> {
                (node[key] as? JsonObject)?.let { return it }
                for (value in node.values) {
                    findFirstObjectByKey(value, key)?.let { return it }
                }
            }
            is JsonArray -> {
                for (el in node) {
                    findFirstObjectByKey(el, key)?.let { return it }
                }
            }
            is JsonPrimitive -> Unit
        }
        return null
    }

    fun parseSearchSuggestions(root: JsonObject, limit: Int = 8): List<String> {
        val out = mutableListOf<String>()
        val seen = HashSet<String>()
        for (renderer in findAllObjectsByKey(root, "searchSuggestionRenderer")) {
            val query = extractPathString(renderer, "navigationEndpoint", "searchEndpoint", "query")
                ?: extractRunsText(renderer["suggestion"])
                ?: continue
            val clean = query.trim()
            if (clean.isNotEmpty() && seen.add(clean.lowercase(Locale.ROOT))) {
                out += clean
                if (out.size >= limit) break
            }
        }
        return out
    }

    fun findAllObjectsByKey(node: JsonElement, key: String): List<JsonObject> {
        val out = mutableListOf<JsonObject>()
        fun visit(el: JsonElement) {
            when (el) {
                is JsonObject -> {
                    (el[key] as? JsonObject)?.let { out += it }
                    el.values.forEach(::visit)
                }
                is JsonArray -> el.forEach(::visit)
                is JsonPrimitive -> Unit
            }
        }
        visit(node)
        return out
    }
}
