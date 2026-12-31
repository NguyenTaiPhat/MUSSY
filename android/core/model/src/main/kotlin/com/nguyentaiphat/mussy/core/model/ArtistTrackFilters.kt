package com.nguyentaiphat.mussy.core.model

import java.text.Collator
import java.text.Normalizer
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale
import kotlin.math.roundToLong

enum class ArtistTrackCategory { ALL, SOLO, COLLABS }

enum class ArtistTrackSortBy {
    POPULAR,
    VIEWS_DESC,
    VIEWS_ASC,
    RELEASE_DESC,
    RELEASE_ASC,
    DURATION_DESC,
    DURATION_ASC,
    TITLE_ASC,
}

enum class ArtistDurationBucket { ALL, SHORT, MEDIUM, LONG }

data class ArtistTrackFilterState(
    val category: ArtistTrackCategory = ArtistTrackCategory.ALL,
    val sortBy: ArtistTrackSortBy = ArtistTrackSortBy.POPULAR,
    val year: String = "all", // "all" | "unknown" | "YYYY"
    val durationBucket: ArtistDurationBucket = ArtistDurationBucket.ALL,
    val likedOnly: Boolean = false,
    val query: String = "",
)

object ArtistTrackFilters {
    private val safeYearRegex = Regex("""\b((?:19|20)\d{2})\b""")
    private val isoDateRegex = Regex("""^((?:19|20)\d{2})(?:-(\d{2})(?:-(\d{2}))?)?""")
    private val featRegex = Regex("""\b(ft\.?|feat\.?|featuring)\b""", RegexOption.IGNORE_CASE)
    private val xCollabRegex = Regex("""\s+x\s+""", RegexOption.IGNORE_CASE)
    private val creditSepRegex = Regex("""\s+(và|and|with|&|x)\s+""", RegexOption.IGNORE_CASE)
    private val playContextRegex = Regex(
        """(\b(plays?|views?|streams?|listens?)\b|lượt\s*(?:phát|xem|nghe))""",
        RegexOption.IGNORE_CASE,
    )
    private val playNumberRegex = Regex(
        """(\d[\d.,]*)\s*(tỷ|ty|tỉ|ti|triệu|trieu|nghìn|nghin|ngàn|ngan|tr|b|m|k|n|t)?(?=\s|$|\b|lượt)""",
        RegexOption.IGNORE_CASE,
    )
    private val bareYearRegex = Regex("""^(?:19|20)\d{2}$""")
    private val pureNumPunctRegex = Regex("""^[\d.,]+$""")
    private val combiningMarksRegex = Regex("""\p{InCombiningDiacriticalMarks}+""")

    fun normalizeVietnamese(raw: String): String {
        val lowered = raw.lowercase(Locale.ROOT).replace('đ', 'd')
        val decomposed = Normalizer.normalize(lowered, Normalizer.Form.NFD)
        return combiningMarksRegex.replace(decomposed, "").trim()
    }

    fun isCollaborationTrack(track: Track, artistName: String): Boolean {
        val titleLower = track.title.lowercase(Locale.ROOT)
        if (featRegex.containsMatchIn(titleLower) ||
            titleLower.contains("cùng với") ||
            xCollabRegex.containsMatchIn(titleLower)
        ) {
            return true
        }

        val normalizedArtist = normalizeVietnamese(artistName)
        fun checkCredit(value: String?): Boolean {
            val trimmed = value?.trim().orEmpty()
            if (trimmed.isEmpty()) return false
            val normalizedVal = normalizeVietnamese(trimmed)
            if (normalizedArtist.isNotEmpty() && normalizedVal == normalizedArtist) return false
            return featRegex.containsMatchIn(trimmed) ||
                trimmed.lowercase(Locale.ROOT).contains("cùng với") ||
                creditSepRegex.containsMatchIn(trimmed) ||
                trimmed.contains(',')
        }

        return checkCredit(track.artistName) || checkCredit(track.albumTitle)
    }

    private fun parseLocaleDecimalNumber(rawNum: String, hasUnitSuffix: Boolean): Double? {
        val cleaned = rawNum.trim().replace(" ", "")
        if (cleaned.isEmpty()) return null
        val hasComma = cleaned.contains(',')
        val hasDot = cleaned.contains('.')

        return when {
            hasComma && hasDot -> {
                val lastComma = cleaned.lastIndexOf(',')
                val lastDot = cleaned.lastIndexOf('.')
                val normalized = if (lastComma > lastDot) {
                    cleaned.replace(".", "").replace(",", ".")
                } else {
                    cleaned.replace(",", "")
                }
                normalized.toDoubleOrNull()?.takeIf { it.isFinite() }
            }
            hasComma -> {
                val parts = cleaned.split(',')
                if (parts.size > 2) {
                    parts.joinToString("").toDoubleOrNull()?.takeIf { it.isFinite() }
                } else {
                    val (whole, frac) = parts[0] to parts[1]
                    val str = if (!hasUnitSuffix && frac.length == 3 && whole.isNotEmpty()) {
                        "$whole$frac"
                    } else {
                        "$whole.$frac"
                    }
                    str.toDoubleOrNull()?.takeIf { it.isFinite() }
                }
            }
            hasDot -> {
                val parts = cleaned.split('.')
                if (parts.size > 2) {
                    parts.joinToString("").toDoubleOrNull()?.takeIf { it.isFinite() }
                } else {
                    val (whole, frac) = parts[0] to parts[1]
                    val str = if (!hasUnitSuffix && frac.length == 3 && whole.isNotEmpty()) {
                        "$whole$frac"
                    } else {
                        "$whole.$frac"
                    }
                    str.toDoubleOrNull()?.takeIf { it.isFinite() }
                }
            }
            else -> cleaned.toDoubleOrNull()?.takeIf { it.isFinite() }
        }
    }

    /**
     * Parses EN & VI play/view counts:
     * "1.2B plays", "45M views", "820K plays", "12,345 views",
     * "1,2 Tr lượt phát", "450 N lượt xem", "1,5 T lượt xem", "12.345 lượt phát".
     */
    fun parsePlayCountText(text: String?): Long? {
        val trimmed = text?.replace('\u00A0', ' ')?.trim() ?: return null
        if (trimmed.isEmpty()) return null
        val lower = trimmed.lowercase(Locale.ROOT)
        val hasPlayContext = playContextRegex.containsMatchIn(lower)
        val match = playNumberRegex.find(lower) ?: return null
        val rawNum = match.groupValues[1]
        if (rawNum.isEmpty()) return null
        val suffix = match.groupValues[2].lowercase(Locale.ROOT)

        if (suffix.isEmpty() && !hasPlayContext) {
            if (bareYearRegex.matches(rawNum)) return null
            if (!pureNumPunctRegex.matches(trimmed)) return null
        }

        val multiplier = when (suffix) {
            "k", "n", "nghìn", "nghin", "ngàn", "ngan" -> 1_000.0
            "m", "tr", "triệu", "trieu" -> 1_000_000.0
            "b", "t", "tỷ", "ty", "tỉ", "ti" -> 1_000_000_000.0
            else -> 1.0
        }

        val base = parseLocaleDecimalNumber(rawNum, suffix.isNotEmpty()) ?: return null
        if (base < 0.0) return null
        val scaled = base * multiplier
        if (!scaled.isFinite() || scaled < 0.0 || scaled > Long.MAX_VALUE.toDouble()) return null
        return scaled.roundToLong()
    }

    fun getTrackPlayCount(track: Track): Long? {
        track.playCount?.takeIf { it >= 0L }?.let { return it }
        return parsePlayCountText(track.playCountText)
    }

    private fun formatCompactDecimal(value: Double, vi: Boolean): String {
        val raw = if (value >= 100.0) {
            value.roundToLong().toString()
        } else {
            String.format(Locale.US, "%.1f", value).removeSuffix(".0")
        }
        return if (vi) raw.replace('.', ',') else raw
    }

    fun formatPlayCount(count: Long?, rawText: String?, vi: Boolean = true): String? {
        val resolved = count?.takeIf { it >= 0L } ?: parsePlayCountText(rawText)
        if (resolved != null) {
            return when {
                resolved >= 1_000_000_000L -> {
                    val s = formatCompactDecimal(resolved / 1_000_000_000.0, vi)
                    if (vi) "$s T" else "${s}B"
                }
                resolved >= 1_000_000L -> {
                    val s = formatCompactDecimal(resolved / 1_000_000.0, vi)
                    if (vi) "$s Tr" else "${s}M"
                }
                resolved >= 1_000L -> {
                    val s = formatCompactDecimal(resolved / 1_000.0, vi)
                    if (vi) "$s N" else "${s}K"
                }
                else -> resolved.toString()
            }
        }
        return rawText?.trim()?.takeIf { it.isNotEmpty() }
    }

    fun getTrackReleaseYear(track: Track): String? {
        track.releaseDate?.trim()?.takeIf { it.isNotEmpty() }?.let { date ->
            isoDateRegex.find(date)?.groupValues?.getOrNull(1)?.takeIf { it.isNotEmpty() }?.let { return it }
        }
        track.releaseYear?.trim()?.takeIf { it.isNotEmpty() }?.let { year ->
            safeYearRegex.find(year)?.groupValues?.getOrNull(1)?.takeIf { it.isNotEmpty() }?.let { return it }
        }
        return null
    }

    fun getTrackReleaseTimestamp(track: Track): Long? {
        track.releaseDate?.trim()?.takeIf { it.isNotEmpty() }?.let { date ->
            val match = isoDateRegex.find(date)
            if (match != null) {
                val y = match.groupValues[1].toIntOrNull()
                val m = match.groupValues[2].toIntOrNull() ?: 1
                val d = match.groupValues[3].toIntOrNull() ?: 1
                if (y != null && y in 1900..2099 && m in 1..12 && d in 1..31) {
                    return runCatching {
                        LocalDate.of(y, m, d).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
                    }.getOrNull()
                }
            }
        }
        track.releaseYear?.trim()?.takeIf { it.isNotEmpty() }?.let { yr ->
            val y = safeYearRegex.find(yr)?.groupValues?.getOrNull(1)?.toIntOrNull()
            if (y != null && y in 1900..2099) {
                return LocalDate.of(y, 1, 1).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
            }
        }
        return null
    }

    fun extractAvailableYears(tracks: List<Track>): List<String> =
        tracks.mapNotNull(::getTrackReleaseYear)
            .distinct()
            .sortedByDescending { it.toIntOrNull() ?: 0 }

    fun countActiveFilters(state: ArtistTrackFilterState): Int {
        var count = 0
        if (state.sortBy != ArtistTrackSortBy.POPULAR) count++
        if (state.year != "all") count++
        if (state.durationBucket != ArtistDurationBucket.ALL) count++
        if (state.likedOnly) count++
        return count
    }

    private fun matchesDurationBucket(durationSec: Int, bucket: ArtistDurationBucket): Boolean = when (bucket) {
        ArtistDurationBucket.ALL -> true
        ArtistDurationBucket.SHORT -> durationSec in 1 until 180
        ArtistDurationBucket.MEDIUM -> durationSec in 180..300
        ArtistDurationBucket.LONG -> durationSec > 300
    }

    fun filterAndSort(
        tracks: List<Track>,
        artistName: String,
        state: ArtistTrackFilterState,
        likedIds: Set<String> = emptySet(),
    ): List<Track> {
        val normalizedQuery = normalizeVietnamese(state.query)
        data class Indexed(val track: Track, val origIdx: Int)

        val filtered = ArrayList<Indexed>(tracks.size)
        for (i in tracks.indices) {
            val track = tracks[i]

            if (state.category != ArtistTrackCategory.ALL) {
                val isCollab = isCollaborationTrack(track, artistName)
                if (state.category == ArtistTrackCategory.SOLO && isCollab) continue
                if (state.category == ArtistTrackCategory.COLLABS && !isCollab) continue
            }

            if (state.year != "all") {
                val yr = getTrackReleaseYear(track)
                if (state.year == "unknown") {
                    if (yr != null) continue
                } else if (yr != state.year) {
                    continue
                }
            }

            if (!matchesDurationBucket(track.durationSec, state.durationBucket)) continue

            if (state.likedOnly && track.id !in likedIds) continue

            if (normalizedQuery.isNotEmpty()) {
                val haystack = normalizeVietnamese(
                    "${track.title} ${track.albumTitle.orEmpty()} ${track.artistName} ${track.releaseYear.orEmpty()}",
                )
                if (!haystack.contains(normalizedQuery)) continue
            }

            filtered += Indexed(track, i)
        }

        if (state.sortBy == ArtistTrackSortBy.POPULAR) {
            return filtered.map { it.track }
        }

        fun compareNullableLongs(
            a: Long?,
            b: Long?,
            descending: Boolean,
            origA: Int,
            origB: Int,
        ): Int {
            if (a == null && b == null) return origA.compareTo(origB)
            if (a == null) return 1 // missing always sorts to bottom
            if (b == null) return -1
            if (a != b) return if (descending) b.compareTo(a) else a.compareTo(b)
            return origA.compareTo(origB)
        }

        val viCollator = Collator.getInstance(Locale("vi", "VN")).apply {
            strength = Collator.PRIMARY
        }

        filtered.sortWith { left, right ->
            when (state.sortBy) {
                ArtistTrackSortBy.VIEWS_DESC -> compareNullableLongs(
                    getTrackPlayCount(left.track),
                    getTrackPlayCount(right.track),
                    descending = true,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.VIEWS_ASC -> compareNullableLongs(
                    getTrackPlayCount(left.track),
                    getTrackPlayCount(right.track),
                    descending = false,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.RELEASE_DESC -> compareNullableLongs(
                    getTrackReleaseTimestamp(left.track),
                    getTrackReleaseTimestamp(right.track),
                    descending = true,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.RELEASE_ASC -> compareNullableLongs(
                    getTrackReleaseTimestamp(left.track),
                    getTrackReleaseTimestamp(right.track),
                    descending = false,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.DURATION_DESC -> compareNullableLongs(
                    left.track.durationSec.takeIf { it > 0 }?.toLong(),
                    right.track.durationSec.takeIf { it > 0 }?.toLong(),
                    descending = true,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.DURATION_ASC -> compareNullableLongs(
                    left.track.durationSec.takeIf { it > 0 }?.toLong(),
                    right.track.durationSec.takeIf { it > 0 }?.toLong(),
                    descending = false,
                    left.origIdx,
                    right.origIdx,
                )
                ArtistTrackSortBy.TITLE_ASC -> {
                    val cmp = viCollator.compare(left.track.title, right.track.title)
                    if (cmp != 0) cmp else left.origIdx.compareTo(right.origIdx)
                }
                ArtistTrackSortBy.POPULAR -> left.origIdx.compareTo(right.origIdx)
            }
        }

        return filtered.map { it.track }
    }
}
