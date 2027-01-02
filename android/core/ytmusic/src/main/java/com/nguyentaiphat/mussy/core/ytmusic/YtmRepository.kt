package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.dao.SearchHistoryDao
import com.nguyentaiphat.mussy.core.database.entity.SearchHistoryEntity
import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.model.ArtistTrackFilters
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.ParsedImportLink
import com.nguyentaiphat.mussy.core.model.ResolvedAudioStream
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.TasteQuickPicksRanker
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.UserTasteProfile
import com.nguyentaiphat.mussy.core.model.YtmAccountStatus
import com.nguyentaiphat.mussy.core.model.YtmAlbumDetail
import com.nguyentaiphat.mussy.core.model.YtmArtistDetail
import com.nguyentaiphat.mussy.core.model.YtmArtistRelease
import com.nguyentaiphat.mussy.core.model.YtmHomeSection
import com.nguyentaiphat.mussy.core.model.YtmPlaylistDetail
import com.nguyentaiphat.mussy.core.model.YtmPlaylistSummary
import com.nguyentaiphat.mussy.core.model.YtmRelatedArtist
import com.nguyentaiphat.mussy.core.model.YtmSearchPage
import com.nguyentaiphat.mussy.core.model.YouTubeLinkParser
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

data class ExploreCatalogData(
    val genres: List<GenreItem>,
    val trendingTracks: List<Track>,
    val featuredSections: List<YtmHomeSection>,
)

@Singleton
class YtmRepository @Inject constructor(
    private val innerTubeClient: InnerTubeClient,
    private val audioStreamResolver: AudioStreamResolver,
    private val cookieStore: CookieStore,
    private val searchHistoryDao: SearchHistoryDao,
) {
    private val _authRevision = MutableStateFlow(0)
    val authRevision: StateFlow<Int> = _authRevision.asStateFlow()

    fun hasSavedSession(): Boolean = CookieSanitizer.hasAuthSession(cookieStore.loadCookies())

    fun saveAuthCookies(rawCookieHeader: String): Boolean {
        if (!CookieSanitizer.hasAuthSession(rawCookieHeader)) return false
        cookieStore.saveCookies(rawCookieHeader)
        _authRevision.value += 1
        return true
    }

    fun logout() {
        cookieStore.clearCookies()
        _authRevision.value += 1
    }

    suspend fun getAccountStatus(): YtmAccountStatus {
        if (!hasSavedSession()) return YtmAccountStatus(authenticated = false)
        return runCatching {
            val root = innerTubeClient.postAccountMenu()
            YtmParsers.parseAccountMenu(root)
        }.getOrElse {
            YtmAccountStatus(authenticated = hasSavedSession())
        }
    }

    suspend fun getHomeSections(): List<YtmHomeSection> {
        val remote = runCatching {
            val root = innerTubeClient.postBrowse(browseId = "FEmusic_home")
            YtmParsers.parseHomeSections(root)
        }.getOrDefault(emptyList())

        val combined = mutableListOf<YtmHomeSection>()
        val seenTitles = HashSet<String>()
        for (section in remote) {
            if (section.tracks.isNotEmpty() && seenTitles.add(section.title.lowercase(Locale.ROOT))) {
                combined += section
            }
        }
        if (combined.size < 3) {
            for (fallback in CuratedFallbackCatalog.defaultHomeSections) {
                if (seenTitles.add(fallback.title.lowercase(Locale.ROOT))) {
                    combined += fallback
                }
            }
        }
        return combined
    }

    suspend fun getExploreCatalog(): ExploreCatalogData {
        val remoteExplore = runCatching {
            val root = innerTubeClient.postBrowse(browseId = "FEmusic_explore")
            YtmParsers.parseHomeSections(root)
        }.getOrDefault(emptyList())

        val trending = mutableListOf<Track>()
        for (sec in remoteExplore) {
            for (t in sec.tracks) {
                YtmParsers.upsertTrack(trending, t, 20)
            }
        }
        if (trending.size < 10) {
            for (t in CuratedFallbackCatalog.vietnameseSection.tracks) {
                YtmParsers.upsertTrack(trending, t, 20)
            }
        }

        val sections = mutableListOf<YtmHomeSection>()
        val seen = HashSet<String>()
        for (sec in remoteExplore) {
            if (sec.tracks.isNotEmpty() && seen.add(sec.title.lowercase(Locale.ROOT))) {
                sections += sec
            }
        }
        for (fallback in CuratedFallbackCatalog.defaultHomeSections) {
            if (seen.add(fallback.title.lowercase(Locale.ROOT))) {
                sections += fallback
            }
        }

        return ExploreCatalogData(
            genres = CuratedFallbackCatalog.seedGenres,
            trendingTracks = trending,
            featuredSections = sections,
        )
    }

    suspend fun searchTracks(
        query: String,
        continuation: String? = null,
        saveHistory: Boolean = false,
    ): YtmSearchPage {
        val trimmed = query.trim()
        if (continuation.isNullOrBlank() && trimmed.isEmpty()) {
            return YtmSearchPage(emptyList(), null, emptyList())
        }
        if (saveHistory && continuation.isNullOrBlank()) {
            searchHistoryDao.upsert(
                SearchHistoryEntity(query = trimmed, updatedAtMs = System.currentTimeMillis()),
            )
            searchHistoryDao.trimToLimit()
        }
        if (!continuation.isNullOrBlank()) {
            val root = innerTubeClient.postSearch(
                query = trimmed,
                params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                continuation = continuation,
            )
            return YtmParsers.parseSearchPage(root)
        }
        return coroutineScope {
            val songsDeferred = async {
                runCatching {
                    innerTubeClient.postSearch(
                        query = trimmed,
                        params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                        continuation = null,
                    )
                }
            }
            val generalDeferred = async {
                runCatching {
                    innerTubeClient.postSearch(
                        query = trimmed,
                        params = null,
                        continuation = null,
                    )
                }
            }
            val songsResult = songsDeferred.await()
            val generalResult = generalDeferred.await()
            val songsRoot = songsResult.getOrNull()
            val generalRoot = generalResult.getOrNull()
            if (songsRoot == null && generalRoot == null) {
                throw (songsResult.exceptionOrNull()
                    ?: generalResult.exceptionOrNull()
                    ?: IllegalStateException("Search failed"))
            }
            val songsPage = songsRoot?.let { YtmParsers.parseSearchPage(it) }
                ?: YtmSearchPage(emptyList(), null, emptyList())
            val tracks = if (songsPage.tracks.isNotEmpty() || generalRoot == null) {
                songsPage.tracks
            } else {
                YtmParsers.parseSearchPage(generalRoot).tracks
            }
            val artists = YtmParsers.parseSearchArtists(
                generalRoot = generalRoot,
                songsRoot = songsRoot,
                query = trimmed,
                limit = 12,
            )
            YtmSearchPage(
                tracks = tracks,
                continuation = songsPage.continuation,
                artists = artists,
            )
        }
    }

    private suspend fun resolveArtistBrowseIdBySearch(query: String): Pair<String?, YtmRelatedArtist?> {
        val clean = query.trim()
        if (clean.isEmpty()) return null to null
        val generalRoot = runCatching {
            innerTubeClient.postSearch(query = clean, params = null)
        }.getOrNull()
        val bestFromGeneral = generalRoot?.let {
            YtmParsers.parseSearchArtists(generalRoot = it, songsRoot = null, query = clean, limit = 1).firstOrNull()
        }
        if (bestFromGeneral?.browseId != null) {
            return bestFromGeneral.browseId to bestFromGeneral
        }
        val songsRoot = runCatching {
            innerTubeClient.postSearch(query = clean, params = InnerTubeClient.SEARCH_SONGS_PARAMS)
        }.getOrNull()
        val bestFromSongs = songsRoot?.let {
            YtmParsers.parseSearchArtists(generalRoot = generalRoot, songsRoot = it, query = clean, limit = 1).firstOrNull()
        }
        return bestFromSongs?.browseId to (bestFromSongs ?: bestFromGeneral)
    }

    private suspend fun buildFallbackArtistDetailFromSearch(
        displayName: String,
        preferredId: String?,
        avatarHint: String?,
        subtitleHint: String?,
    ): YtmArtistDetail? {
        val cleanName = displayName.trim()
        if (cleanName.isEmpty()) return null
        val songSearch = runCatching {
            innerTubeClient.postSearch(query = cleanName, params = InnerTubeClient.SEARCH_SONGS_PARAMS)
        }.getOrNull() ?: return null

        val tracks = mutableListOf<Track>()
        YtmParsers.collectTracksForExactArtist(
            root = songSearch,
            browseId = preferredId.orEmpty(),
            artistName = cleanName,
            out = tracks,
            limit = 45,
        )
        if (tracks.isEmpty()) {
            YtmParsers.collectTracksRecursive(songSearch, tracks, 25)
        }
        if (tracks.isEmpty()) return null

        val cover = avatarHint ?: tracks.firstOrNull { !it.coverUrl.isNullOrBlank() }?.coverUrl
        val resolvedId = preferredId?.takeIf { it.isNotBlank() }
            ?: tracks.firstOrNull { !it.artistId.isNullOrBlank() }?.artistId
            ?: "artist:${ArtistTrackFilters.normalizeVietnamese(cleanName)}"

        return YtmArtistDetail(
            browseId = resolvedId,
            name = cleanName,
            avatarUrl = cover,
            bannerUrl = cover,
            subscriberCount = subtitleHint,
            heroVideoId = null,
            bio = null,
            tracks = tracks,
            videos = emptyList(),
            albums = emptyList(),
            singles = emptyList(),
            relatedArtists = emptyList(),
        )
    }

    suspend fun getArtistDetail(
        idOrName: String,
        fallbackName: String? = null,
    ): YtmArtistDetail? {
        val trimmed = idOrName.trim().removePrefix("MPLA")
        val cleanFallbackName = fallbackName?.trim()
            ?.takeIf { it.isNotEmpty() && !(it.startsWith("UC") && it.length >= 16) }
        if (trimmed.isEmpty() && cleanFallbackName == null) return null

        val isChannelId = trimmed.startsWith("UC") && trimmed.length >= 16
        var browseId: String? = if (isChannelId) trimmed else null
        var searchArtistHint: YtmRelatedArtist? = null

        if (browseId == null) {
            val (foundId, hint) = resolveArtistBrowseIdBySearch(cleanFallbackName ?: trimmed)
            browseId = foundId
            searchArtistHint = hint
        }

        var data: JsonObject? = browseId?.let { bid ->
            runCatching { innerTubeClient.postBrowse(browseId = bid) }.getOrNull()
        }

        // If direct UC browseId failed or returned no artist sections (common on some topic / related channels),
        // retry cleanly by resolving the artist's official channel via their display name.
        if (data == null || YtmParsers.extractArtistSections(data).isEmpty()) {
            val retryName = cleanFallbackName ?: searchArtistHint?.name ?: trimmed.takeIf { !isChannelId }
            if (!retryName.isNullOrBlank()) {
                val (altId, altHint) = resolveArtistBrowseIdBySearch(retryName)
                if (altHint != null) searchArtistHint = altHint
                if (!altId.isNullOrBlank() && altId != browseId) {
                    val altData = runCatching { innerTubeClient.postBrowse(browseId = altId) }.getOrNull()
                    if (altData != null && YtmParsers.extractArtistSections(altData).isNotEmpty()) {
                        browseId = altId
                        data = altData
                    }
                }
            }
        }

        if (data == null || browseId.isNullOrBlank()) {
            val fallbackTitle = cleanFallbackName ?: searchArtistHint?.name ?: trimmed.takeIf { !isChannelId } ?: return null
            return buildFallbackArtistDetailFromSearch(
                displayName = fallbackTitle,
                preferredId = browseId,
                avatarHint = searchArtistHint?.avatarUrl,
                subtitleHint = searchArtistHint?.subtitle,
            )
        }

        val resolvedBrowseId = browseId
        val header = YtmParsers.parseArtistHeader(
            data,
            fallbackName = cleanFallbackName ?: searchArtistHint?.name ?: trimmed,
        )
        val tracks = mutableListOf<Track>()
        val videos = mutableListOf<Track>()
        val albums = mutableListOf<YtmArtistRelease>()
        val singles = mutableListOf<YtmArtistRelease>()
        val relatedArtists = mutableListOf<YtmRelatedArtist>()

        var songsSeeAll: BrowseTarget? = null
        val releaseMoreTargets = mutableListOf<Pair<BrowseTarget, ReleaseShelfKind>>()

        for (sec in YtmParsers.extractArtistSections(data)) {
            val shelf = sec["musicShelfRenderer"] as? JsonObject
            if (shelf != null) {
                YtmParsers.collectTracksRecursive(shelf, tracks, 120)
                if (songsSeeAll == null) {
                    songsSeeAll = YtmParsers.extractBrowseTarget(
                        YtmParsers.extractPathElement(shelf, "bottomEndpoint", "browseEndpoint"),
                    )
                }
                continue
            }
            val carousel = sec["musicCarouselShelfRenderer"] as? JsonObject ?: continue
            val shelfTitle = YtmParsers.extractShelfTitle(carousel).orEmpty().lowercase(Locale.ROOT)
            when {
                shelfTitle.contains("video") -> {
                    YtmParsers.collectVideosFromShelf(carousel, header.name, videos, 30)
                }
                shelfTitle.contains("fans") ||
                    shelfTitle.contains("người hâm mộ") ||
                    shelfTitle.contains("nghệ sĩ") ||
                    shelfTitle.contains("related") ||
                    shelfTitle.contains("tương tự") ||
                    shelfTitle.contains("might also like") -> {
                    YtmParsers.collectRelatedArtists(carousel, relatedArtists, 12)
                }
                else -> {
                    val shelfKind = when {
                        shelfTitle.contains("single") ||
                            shelfTitle.contains("đĩa đơn") ||
                            shelfTitle.contains("nhạc lẻ") ||
                            shelfTitle.contains("ep") -> ReleaseShelfKind.SINGLES
                        shelfTitle.contains("album") -> ReleaseShelfKind.ALBUMS
                        else -> ReleaseShelfKind.AUTO
                    }
                    YtmParsers.collectArtistReleases(carousel, albums, singles, shelfKind)
                    val moreTarget = YtmParsers.extractBrowseTarget(
                        YtmParsers.extractPathElement(
                            carousel,
                            "header",
                            "musicCarouselShelfBasicHeaderRenderer",
                            "moreContentButton",
                            "buttonRenderer",
                            "navigationEndpoint",
                            "browseEndpoint",
                        ) ?: YtmParsers.extractPathElement(
                            carousel,
                            "header",
                            "musicCarouselShelfBasicHeaderRenderer",
                            "title",
                            "runs",
                            "0",
                            "navigationEndpoint",
                            "browseEndpoint",
                        ) ?: YtmParsers.extractPathElement(carousel, "bottomEndpoint", "browseEndpoint"),
                    )
                    if (moreTarget != null) {
                        releaseMoreTargets += moreTarget to shelfKind
                    }
                }
            }
        }

        // Follow "See all" Songs playlist + up to 2 continuation pages
        if (songsSeeAll != null) {
            val fullSongs = runCatching {
                innerTubeClient.postBrowse(browseId = songsSeeAll.browseId, params = songsSeeAll.params)
            }.getOrNull()
            if (fullSongs != null) {
                YtmParsers.collectTracksRecursive(fullSongs, tracks, 120)
                var tok = YtmParsers.extractContinuationTokenRecursive(fullSongs)
                var pages = 0
                while (tracks.size < 120 && pages < 2 && !tok.isNullOrBlank()) {
                    pages++
                    val next = runCatching { innerTubeClient.postBrowse(continuation = tok) }.getOrNull() ?: break
                    val prev = tracks.size
                    YtmParsers.collectTracksRecursive(next, tracks, 120)
                    if (tracks.size == prev) break
                    tok = YtmParsers.extractContinuationTokenRecursive(next)
                }
            }
        }

        // Follow "More" Albums & Singles discography pages
        for ((target, kind) in releaseMoreTargets.take(3)) {
            val relData = runCatching {
                innerTubeClient.postBrowse(browseId = target.browseId, params = target.params)
            }.getOrNull() ?: continue
            YtmParsers.collectArtistReleases(relData, albums, singles, kind)
        }

        // Enrich via exact artist song search when artist shelf returns few items
        if (tracks.size < 45) {
            val songSearch = runCatching {
                innerTubeClient.postSearch(
                    query = header.name,
                    params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                )
            }.getOrNull()
            if (songSearch != null) {
                YtmParsers.collectTracksForExactArtist(songSearch, resolvedBrowseId, header.name, tracks, 90)
            }
        }

        // Merge MV metadata (play count / year) into tracks or use videos as fallback tracks
        if (tracks.isEmpty() && videos.isNotEmpty()) {
            tracks.addAll(videos)
        } else if (videos.isNotEmpty()) {
            for (v in videos) {
                val idx = tracks.indexOfFirst { it.videoId == v.videoId }
                if (idx >= 0) {
                    tracks[idx] = YtmParsers.mergeTrackMetadata(tracks[idx], v)
                } else if (tracks.size < 15) {
                    tracks += v
                }
            }
        }

        // Backfill missing releaseYear / albumTitle from discovered artist releases
        val releaseLookup = (albums + singles)
            .filter { !it.year.isNullOrBlank() }
            .map { Triple(ArtistTrackFilters.normalizeVietnamese(it.title), it.title, it.year) }
        if (releaseLookup.isNotEmpty()) {
            for (i in tracks.indices) {
                val t = tracks[i]
                if (!t.releaseYear.isNullOrBlank()) continue
                val albKey = t.albumTitle?.let(ArtistTrackFilters::normalizeVietnamese).orEmpty()
                val titleKey = ArtistTrackFilters.normalizeVietnamese(t.title)
                val byAlbum = releaseLookup.firstOrNull { it.first.isNotEmpty() && it.first == albKey }
                if (byAlbum != null) {
                    tracks[i] = t.copy(releaseYear = byAlbum.third)
                    continue
                }
                val byTitle = releaseLookup.firstOrNull { it.first.isNotEmpty() && it.first == titleKey }
                if (byTitle != null) {
                    tracks[i] = t.copy(
                        releaseYear = byTitle.third,
                        albumTitle = t.albumTitle ?: byTitle.second,
                    )
                }
            }
        }

        // Prioritize Official MVs over trailers/teasers/lyric videos for Hero Video banner
        videos.sortByDescending(YtmParsers::scoreMvCandidate)
        val heroVideoId = videos.firstOrNull()?.videoId

        val normalizedTracks = tracks.map { t ->
            if (t.artistId == null && ArtistTrackFilters.normalizeVietnamese(t.artistName)
                    .contains(ArtistTrackFilters.normalizeVietnamese(header.name))
            ) {
                t.copy(artistId = resolvedBrowseId)
            } else {
                t
            }
        }

        return YtmArtistDetail(
            browseId = resolvedBrowseId,
            name = header.name,
            avatarUrl = header.avatarUrl ?: searchArtistHint?.avatarUrl,
            bannerUrl = header.bannerUrl ?: searchArtistHint?.avatarUrl,
            subscriberCount = header.subscriberCount ?: searchArtistHint?.subtitle,
            heroVideoId = heroVideoId,
            bio = header.bio,
            tracks = normalizedTracks,
            videos = videos,
            albums = albums,
            singles = singles,
            relatedArtists = relatedArtists,
        )
    }

    suspend fun getHeroVideoStream(videoId: String): String? {
        val clean = videoId.trim()
        if (!YtmParsers.isSafeVideoId(clean)) return null
        return runCatching {
            val root = innerTubeClient.postAndroidVrPlayer(clean)
            YtmParsers.extractHeroVideoMp4Url(root)
        }.getOrNull()
    }

    suspend fun getAlbumDetail(
        browseId: String,
        fallbackTitle: String? = null,
        fallbackArtist: String? = null,
        fallbackCover: String? = null,
    ): YtmAlbumDetail? {
        val targetBrowse = browseId.trim().ifEmpty { return null }
        val normalizedBrowse = if (targetBrowse.startsWith("OLAK") || targetBrowse.startsWith("PL")) {
            "VL$targetBrowse"
        } else {
            targetBrowse
        }

        val detail = runCatching {
            val root = innerTubeClient.postBrowse(browseId = normalizedBrowse)
            YtmParsers.parseAlbumDetail(
                root = root,
                browseId = targetBrowse,
                fallbackTitle = fallbackTitle,
                fallbackArtist = fallbackArtist,
                fallbackCover = fallbackCover,
            )
        }.getOrNull()

        if (detail != null && detail.tracks.isNotEmpty()) {
            return detail
        }

        // Fallback search when browse returns empty
        val fallbackQuery = listOfNotNull(fallbackTitle, fallbackArtist).joinToString(" ").trim()
        if (fallbackQuery.isNotEmpty()) {
            val searchTracks = runCatching {
                searchTracks(fallbackQuery, saveHistory = false).tracks
            }.getOrDefault(emptyList())
            if (searchTracks.isNotEmpty()) {
                return YtmAlbumDetail(
                    browseId = targetBrowse,
                    title = fallbackTitle ?: detail?.title ?: "Album",
                    artistName = fallbackArtist ?: detail?.artistName ?: searchTracks.first().artistName,
                    artistId = detail?.artistId ?: searchTracks.first().artistId,
                    year = detail?.year,
                    coverUrl = fallbackCover ?: detail?.coverUrl ?: searchTracks.first().coverUrl,
                    tracks = searchTracks.take(15),
                )
            }
        }
        return detail
    }

    suspend fun getPlaylistDetail(
        playlistId: String,
        fallbackTitle: String? = null,
        fallbackCover: String? = null,
    ): YtmPlaylistDetail? {
        val clean = playlistId.trim().ifEmpty { return null }
        val browseId = when {
            clean == "LM" || clean == "FEmusic_liked_videos" -> "FEmusic_liked_videos"
            clean.startsWith("VL") || clean.startsWith("FE") -> clean
            else -> "VL$clean"
        }
        return runCatching {
            val root = innerTubeClient.postBrowse(browseId = browseId)
            YtmParsers.parsePlaylistDetail(root, clean, fallbackTitle, fallbackCover)
        }.getOrNull()
    }

    suspend fun getYtmLikedSongs(): List<Track> {
        if (!hasSavedSession()) return emptyList()
        return runCatching {
            val root = innerTubeClient.postBrowse(browseId = "FEmusic_liked_videos")
            val tracks = mutableListOf<Track>()
            YtmParsers.collectTracksRecursive(root, tracks, 100)
            tracks
        }.getOrDefault(emptyList())
    }

    suspend fun getYtmPlaylists(): List<YtmPlaylistSummary> {
        if (!hasSavedSession()) return emptyList()
        return runCatching {
            val root = innerTubeClient.postBrowse(browseId = "FEmusic_liked_playlists")
            YtmParsers.parsePlaylists(root, 50)
        }.getOrDefault(emptyList())
    }

    suspend fun getYtmHistory(): List<Track> {
        if (!hasSavedSession()) return emptyList()
        return runCatching {
            val root = innerTubeClient.postBrowse(browseId = "FEmusic_history")
            val tracks = mutableListOf<Track>()
            YtmParsers.collectTracksRecursive(root, tracks, 60)
            tracks
        }.getOrDefault(emptyList())
    }

    suspend fun setYtmLike(videoId: String, liked: Boolean): Boolean {
        if (!hasSavedSession() || !YtmParsers.isSafeVideoId(videoId)) return false
        return runCatching {
            innerTubeClient.postLike(videoId = videoId, liked = liked)
            true
        }.getOrDefault(false)
    }

    suspend fun getRadioTracks(videoId: String, limit: Int = 15): List<Track> {
        val clean = videoId.trim()
        if (!YtmParsers.isSafeVideoId(clean)) return emptyList()
        return runCatching {
            val root = innerTubeClient.postNext(videoId = clean)
            YtmParsers.parseRadioTracks(root, clean, limit.coerceIn(1, 30))
        }.getOrDefault(emptyList())
    }

    /**
     * Fetches candidate songs for the first-run Onboarding song picker (3–5 favorite tracks)
     * based on the user's selected trending artists & music genres.
     */
    suspend fun fetchOnboardingSongCandidates(
        artistNames: List<String>,
        genreSlugs: List<String>,
    ): List<Track> = coroutineScope {
        val artistJobs = artistNames.take(3).map { name ->
            async {
                runCatching {
                    val root = innerTubeClient.postSearch(
                        query = name,
                        params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                    )
                    YtmParsers.parseSearchPage(root).tracks.take(6)
                }.getOrDefault(emptyList())
            }
        }
        val genreJobs = genreSlugs
            .take(2)
            .mapNotNull { slug -> CuratedFallbackCatalog.findGenreSearchQuery(slug) }
            .map { q ->
                async {
                    runCatching {
                        val root = innerTubeClient.postSearch(
                            query = q,
                            params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                        )
                        YtmParsers.parseSearchPage(root).tracks.take(6)
                    }.getOrDefault(emptyList())
                }
            }

        val combined = mutableListOf<Track>()
        for (job in artistJobs) {
            for (t in job.await()) YtmParsers.upsertTrack(combined, t, 40)
        }
        for (job in genreJobs) {
            for (t in job.await()) YtmParsers.upsertTrack(combined, t, 40)
        }
        for (t in CuratedFallbackCatalog.allCuratedTracks) {
            YtmParsers.upsertTrack(combined, t, 50)
        }

        val previewProfile = UserTasteProfile(
            completed = false,
            favoriteArtistNames = artistNames,
            favoriteGenreSlugs = genreSlugs,
        )
        TasteQuickPicksRanker.buildQuickPicks(previewProfile, combined, limit = 30)
    }

    /**
     * Fetches live YouTube Music recommendations seeded by the user's saved onboarding taste profile
     * (Smart Radio from top picked tracks + songs from chosen artists & genres) for personalized "Nghe nhanh".
     */
    suspend fun fetchTailoredQuickPickCandidates(profile: UserTasteProfile): List<Track> {
        if (!profile.hasPreferences()) return emptyList()
        return coroutineScope {
            val radioJobs = profile.favoriteTracks
                .mapNotNull { it.videoId?.takeIf { vid -> YtmParsers.isSafeVideoId(vid) } }
                .distinct()
                .take(2)
                .map { vid ->
                    async { getRadioTracks(vid, limit = 8) }
                }

            val artistJobs = profile.favoriteArtistNames
                .distinct()
                .take(2)
                .map { name ->
                    async {
                        runCatching {
                            val root = innerTubeClient.postSearch(
                                query = name,
                                params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                            )
                            YtmParsers.parseSearchPage(root).tracks.take(5)
                        }.getOrDefault(emptyList())
                    }
                }

            val genreJobs = profile.favoriteGenreSlugs
                .distinct()
                .take(1)
                .mapNotNull { slug -> CuratedFallbackCatalog.findGenreSearchQuery(slug) }
                .map { q ->
                    async {
                        runCatching {
                            val root = innerTubeClient.postSearch(
                                query = q,
                                params = InnerTubeClient.SEARCH_SONGS_PARAMS,
                            )
                            YtmParsers.parseSearchPage(root).tracks.take(6)
                        }.getOrDefault(emptyList())
                    }
                }

            val out = mutableListOf<Track>()
            for (job in radioJobs) {
                for (t in job.await()) YtmParsers.upsertTrack(out, t, 40)
            }
            for (job in artistJobs) {
                for (t in job.await()) YtmParsers.upsertTrack(out, t, 40)
            }
            for (job in genreJobs) {
                for (t in job.await()) YtmParsers.upsertTrack(out, t, 40)
            }
            out
        }
    }

    suspend fun importLink(
        rawUrl: String,
        customTitle: String? = null,
        customArtist: String? = null,
    ): List<Track> {
        val parsed = YouTubeLinkParser.parse(rawUrl) ?: return emptyList()
        val cleanTitle = customTitle?.trim()?.takeIf { it.isNotEmpty() }
        val cleanArtist = customArtist?.trim()?.takeIf { it.isNotEmpty() }

        return when (parsed) {
            is ParsedImportLink.YouTubeVideo -> {
                val oembed = innerTubeClient.getYouTubeOEmbed(parsed.canonicalUrl)
                val title = cleanTitle
                    ?: (oembed?.get("title") as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
                    ?: "YouTube Track (${parsed.videoId})"
                val artist = cleanArtist
                    ?: (oembed?.get("author_name") as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
                    ?: "YouTube Music"
                val cover = (oembed?.get("thumbnail_url") as? JsonPrimitive)?.contentOrNull
                    ?.let { YtmParsers.normalizeCoverUrl(it) }
                    ?: "https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg"
                listOf(
                    Track(
                        id = "ytm:${parsed.videoId}",
                        videoId = parsed.videoId,
                        title = title,
                        artistName = artist,
                        durationSec = 0,
                        coverUrl = cover,
                        sourceType = AudioSourceType.IMPORTED,
                    ),
                )
            }
            is ParsedImportLink.YouTubePlaylist -> {
                val detail = getPlaylistDetail(parsed.playlistId)
                detail?.tracks?.map { it.copy(sourceType = AudioSourceType.IMPORTED) }.orEmpty()
            }
            is ParsedImportLink.DirectAudio -> {
                val idHash = parsed.audioUrl.hashCode().toUInt().toString(16)
                listOf(
                    Track(
                        id = "imported:$idHash",
                        videoId = null,
                        title = cleanTitle ?: parsed.suggestedTitle,
                        artistName = cleanArtist ?: "Imported Audio",
                        durationSec = 0,
                        coverUrl = null,
                        sourceType = AudioSourceType.IMPORTED,
                        localUri = parsed.audioUrl,
                    ),
                )
            }
        }
    }

    suspend fun getSearchSuggestions(input: String): List<String> {
        val trimmed = input.trim()
        if (trimmed.isEmpty()) return emptyList()
        return runCatching {
            val root = innerTubeClient.postSearchSuggestions(trimmed)
            YtmParsers.parseSearchSuggestions(root, limit = 8)
        }.getOrDefault(emptyList())
    }

    fun observeSearchHistory(): Flow<List<String>> =
        searchHistoryDao.observeRecent().map { list -> list.map { it.query } }

    suspend fun removeSearchHistory(query: String) {
        searchHistoryDao.deleteByQuery(query)
    }

    suspend fun clearSearchHistory() {
        searchHistoryDao.clearAll()
    }

    suspend fun resolveStream(
        videoId: String,
        quality: StreamQuality = StreamQuality.HIGH_OPUS,
        forceRefresh: Boolean = false,
    ): ResolvedAudioStream? = audioStreamResolver.resolve(videoId, quality, forceRefresh)

    fun evictStreamCache(videoId: String) {
        audioStreamResolver.evict(videoId)
    }
}
