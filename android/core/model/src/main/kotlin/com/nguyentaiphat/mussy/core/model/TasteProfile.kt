package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable
import java.util.Locale

@Serializable
data class UserTasteProfile(
    val completed: Boolean = false,
    val favoriteArtistIds: List<String> = emptyList(),
    val favoriteArtistNames: List<String> = emptyList(),
    val favoriteGenreSlugs: List<String> = emptyList(),
    val favoriteTrackIds: List<String> = emptyList(),
    val favoriteTracks: List<Track> = emptyList(),
    val updatedAtMs: Long = 0L,
) {
    fun hasPreferences(): Boolean =
        favoriteArtistIds.isNotEmpty() ||
            favoriteArtistNames.isNotEmpty() ||
            favoriteGenreSlugs.isNotEmpty() ||
            favoriteTracks.isNotEmpty()
}

object TasteQuickPicksRanker {
    const val MIN_FAVORITE_TRACKS = 3
    const val MAX_FAVORITE_TRACKS = 5

    private val genreKeywordMap: Map<String, List<String>> = mapOf(
        "vpop" to listOf("son tung", "soobin", "hieuthuhai", "wren", "phuong ly", "grey d", "v-pop", "viet", "hoa minzy"),
        "rap_hiphop" to listOf("hieuthuhai", "mck", "tlinh", "wxrdie", "den", "low g", "kendrick", "rap", "hip-hop", "hip hop", "osad", "dangrangto"),
        "rnb_soul" to listOf("soobin", "the weeknd", "bruno mars", "mck", "tlinh", "wren", "r&b", "soul", "chill"),
        "global_pop" to listOf("billie eilish", "taylor swift", "sabrina", "bruno mars", "lady gaga", "the weeknd", "pop", "espresso", "blinding"),
        "synthwave" to listOf("vu.", "vu ", "indie", "wren", "grey d", "la lung", "v-pop", "ngot", "ca hoi hoang"),
        "downtempo" to listOf("ballad", "buon", "vu.", "soobin", "gia nhu", "nhe buong", "tam trang", "quoc thien", "bolero"),
        "lofi" to listOf("lofi", "lo-fi", "chill", "thu gian", "nhe", "acoustic", "mua"),
        "electronic" to listOf("edm", "remix", "house", "vinahouse", "electro", "dance", "wren", "club"),
        "acoustic" to listOf("acoustic", "guitar", "vu.", "moc", "cover", "live", "unplugged"),
        "ambient" to listOf("ambient", "thu gian", "chill", "piano", "sleep", "ngu", "tinh lang"),
        "instrumental" to listOf("piano", "instrumental", "khong loi", "hoa tau", "violin", "orchestra"),
        "focus" to listOf("focus", "tap trung", "study", "lofi", "hoc bai", "piano", "work"),
    )

    fun buildQuickPicks(
        profile: UserTasteProfile,
        candidateTracks: List<Track>,
        limit: Int = 8,
    ): List<Track> {
        if (limit <= 0) return emptyList()

        val deduped = LinkedHashMap<String, Track>()
        fun addIfAbsent(t: Track) {
            val key = t.videoId?.takeIf { it.isNotBlank() } ?: t.id
            if (!deduped.containsKey(key)) {
                deduped[key] = t
            }
        }
        // Preserve favoriteTracks first so their metadata & coverUrls stay intact
        profile.favoriteTracks.forEach(::addIfAbsent)
        candidateTracks.forEach(::addIfAbsent)

        val all = deduped.values.toList()
        if (all.isEmpty()) return emptyList()
        if (!profile.hasPreferences()) {
            return all.take(limit)
        }

        val favTrackOrder = HashMap<String, Int>()
        profile.favoriteTracks.forEachIndexed { idx, t ->
            favTrackOrder[t.id] = idx
            t.videoId?.takeIf { it.isNotBlank() }?.let { favTrackOrder["ytm:$it"] = idx }
        }
        profile.favoriteTrackIds.forEachIndexed { idx, id ->
            favTrackOrder.putIfAbsent(id, idx)
        }

        val favArtistIds = profile.favoriteArtistIds.filter { it.isNotBlank() }.toSet()
        val favArtistNorms = profile.favoriteArtistNames
            .map { ArtistTrackFilters.normalizeVietnamese(it) }
            .filter { it.length >= 2 }
            .toSet()

        val seedArtistNorms = profile.favoriteTracks
            .map { ArtistTrackFilters.normalizeVietnamese(it.artistName) }
            .filter { it.length >= 2 }
            .toSet()

        val activeGenreKeywords = profile.favoriteGenreSlugs
            .flatMap { slug -> genreKeywordMap[slug.lowercase(Locale.ROOT)].orEmpty() }
            .toSet()

        data class ScoredTrack(
            val track: Track,
            val score: Int,
            val isFavoritePick: Boolean,
            val originalIndex: Int,
            val normArtist: String,
        )

        val scored = all.mapIndexed { idx, track ->
            val pickIdx = favTrackOrder[track.id]
                ?: track.videoId?.let { favTrackOrder["ytm:$it"] }
            val normArtist = ArtistTrackFilters.normalizeVietnamese(track.artistName)
            val normSearchBlob = ArtistTrackFilters.normalizeVietnamese(
                "${track.title} ${track.artistName} ${track.albumTitle.orEmpty()}",
            )

            var score = 0
            if (pickIdx != null) {
                score += 125 - (pickIdx * 4)
            }
            val matchesFavArtist = (!track.artistId.isNullOrBlank() && track.artistId in favArtistIds) ||
                favArtistNorms.any { fav -> normArtist == fav || normArtist.contains(fav) || fav.contains(normArtist) }
            if (matchesFavArtist) {
                score += 82
            } else if (seedArtistNorms.any { seed -> normArtist == seed || normArtist.contains(seed) }) {
                score += 42
            }

            if (activeGenreKeywords.isNotEmpty() && activeGenreKeywords.any { kw -> normSearchBlob.contains(kw) }) {
                score += 34
            }

            // Slight preference for tracks with valid cover art and duration
            if (!track.coverUrl.isNullOrBlank()) score += 4
            if (track.durationSec > 0) score += 2

            ScoredTrack(
                track = track,
                score = score,
                isFavoritePick = pickIdx != null,
                originalIndex = idx,
                normArtist = normArtist,
            )
        }.sortedWith(
            compareByDescending<ScoredTrack> { it.score }
                .thenBy { it.originalIndex },
        )

        // Diversity-aware greedy arrangement so the 2-column Quick Picks grid feels thoughtfully sequenced:
        // avoids placing two songs by the exact same artist back-to-back whenever another matched track exists.
        val pool = scored.toMutableList()
        val arranged = ArrayList<Track>(limit)
        val artistUsage = HashMap<String, Int>()
        var lastArtist = ""

        while (arranged.size < limit && pool.isNotEmpty()) {
            val bestIdx = pool.indices.maxByOrNull { i ->
                val cand = pool[i]
                var adjusted = cand.score
                if (cand.normArtist.isNotEmpty() && cand.normArtist == lastArtist) {
                    adjusted -= 55
                }
                val usedCount = artistUsage[cand.normArtist] ?: 0
                if (usedCount >= 2 && !cand.isFavoritePick) {
                    adjusted -= usedCount * 28
                }
                // Interleave top recommendation neatly after first 2 favorite picks
                if (arranged.size in setOf(2, 4) && !cand.isFavoritePick && cand.score >= 70) {
                    adjusted += 26
                }
                adjusted
            } ?: break

            val chosen = pool.removeAt(bestIdx)
            arranged += chosen.track
            lastArtist = chosen.normArtist
            if (chosen.normArtist.isNotEmpty()) {
                artistUsage[chosen.normArtist] = (artistUsage[chosen.normArtist] ?: 0) + 1
            }
        }

        return arranged
    }

    fun <T> rankArtistsForProfile(
        profile: UserTasteProfile,
        artists: List<T>,
        getId: (T) -> String,
        getName: (T) -> String,
    ): List<T> {
        if (!profile.hasPreferences() || artists.isEmpty()) return artists
        val favIds = profile.favoriteArtistIds.toSet()
        val favNorms = profile.favoriteArtistNames
            .map { ArtistTrackFilters.normalizeVietnamese(it) }
            .filter { it.length >= 2 }
            .toSet()
        val seedNorms = profile.favoriteTracks
            .map { ArtistTrackFilters.normalizeVietnamese(it.artistName) }
            .filter { it.length >= 2 }
            .toSet()

        return artists.withIndex().sortedWith(
            compareByDescending<IndexedValue<T>> { (_, item) ->
                val id = getId(item)
                val norm = ArtistTrackFilters.normalizeVietnamese(getName(item))
                when {
                    id in favIds || norm in favNorms -> 2
                    seedNorms.any { s -> norm == s || s.contains(norm) } -> 1
                    else -> 0
                }
            }.thenBy { it.index },
        ).map { it.value }
    }

    fun rankHomeSections(
        profile: UserTasteProfile,
        sections: List<YtmHomeSection>,
    ): List<YtmHomeSection> {
        if (!profile.hasPreferences() || sections.size <= 1) return sections
        val favIds = profile.favoriteArtistIds.toSet()
        val favNorms = profile.favoriteArtistNames
            .map { ArtistTrackFilters.normalizeVietnamese(it) }
            .filter { it.length >= 2 }
            .toSet()
        val activeGenreKeywords = profile.favoriteGenreSlugs
            .flatMap { slug -> genreKeywordMap[slug.lowercase(Locale.ROOT)].orEmpty() }
            .toSet()

        return sections.withIndex().sortedWith(
            compareByDescending<IndexedValue<YtmHomeSection>> { (_, sec) ->
                val titleNorm = ArtistTrackFilters.normalizeVietnamese(sec.title)
                var score = 0
                if (activeGenreKeywords.any { kw -> titleNorm.contains(kw) }) score += 25
                for (t in sec.tracks.take(10)) {
                    val normArtist = ArtistTrackFilters.normalizeVietnamese(t.artistName)
                    if ((!t.artistId.isNullOrBlank() && t.artistId in favIds) ||
                        favNorms.any { fav -> normArtist.contains(fav) }
                    ) {
                        score += 14
                    }
                }
                score
            }.thenBy { it.index },
        ).map { it.value }
    }
}
