package com.nguyentaiphat.mussy.core.lyrics

import java.text.Normalizer
import java.util.Locale

data class LyricsSearchCandidate(
    val trackName: String,
    val artistName: String,
)

/**
 * 1:1 Kotlin port of Mussy Desktop `normalize-query.ts` with Vietnamese diacritic folding (`đ -> d`).
 */
object LyricsQueryNormalizer {

    private val NOISE_BRACKETS_RE = Regex(
        """[\(\[][^)\]]*(?:official|video|audio|lyrics|lyric|mv|visualizer|hd|4k|remaster|live|version|sample|explicit|clean|prod\.|feat\.|ft\.|mix|radio\s*edit|slowed|reverb)[^)\]]*[\)\]]""",
        RegexOption.IGNORE_CASE,
    )
    private val TRAILING_FEAT_RE = Regex("""\s+(?:feat\.?|ft\.?|featuring)\s+.+$""", RegexOption.IGNORE_CASE)
    private val ARTIST_TOPIC_RE = Regex("""\s+-\s*Topic$""", RegexOption.IGNORE_CASE)
    private val VEVO_RE = Regex("""VEVO$""", RegexOption.IGNORE_CASE)
    private val EXTRA_SPACES_RE = Regex("""\s{2,}""")
    private val ARTIST_SPLIT_RE = Regex(
        """\s*(?:,|&|/|\bx\b|\bft\.?\b|\bfeat\.?\b|\bfeaturing\b|cùng với|và)\s*""",
        RegexOption.IGNORE_CASE,
    )
    private val COMBINING_MARKS_RE = Regex("""[\u0300-\u036f]""")
    private val NON_ALNUM_RE = Regex("""[^\p{L}\p{N}]+""")
    private val DASH_SPLIT_RE = Regex("""\s+[-–—]\s+""")

    fun normalizeCompareText(raw: String): String {
        val lowered = raw.lowercase(Locale.ROOT).replace('đ', 'd')
        val decomposed = Normalizer.normalize(lowered, Normalizer.Form.NFD)
        val noMarks = COMBINING_MARKS_RE.replace(decomposed, "")
        return EXTRA_SPACES_RE.replace(NON_ALNUM_RE.replace(noMarks, " "), " ").trim()
    }

    fun cleanMetadataString(raw: String): String =
        EXTRA_SPACES_RE.replace(
            TRAILING_FEAT_RE.replace(NOISE_BRACKETS_RE.replace(raw, " "), ""),
            " ",
        ).trim()

    fun cleanArtistName(raw: String): String =
        EXTRA_SPACES_RE.replace(
            TRAILING_FEAT_RE.replace(VEVO_RE.replace(ARTIST_TOPIC_RE.replace(raw, ""), ""), ""),
            " ",
        ).trim()

    private fun hasWholePhraseMatch(haystack: String, needle: String): Boolean {
        if (haystack.isEmpty() || needle.isEmpty()) return false
        if (haystack == needle) return true
        if (needle.length < 4) return false
        return haystack.startsWith("$needle ") ||
            haystack.endsWith(" $needle") ||
            haystack.contains(" $needle ")
    }

    private fun expandArtistTokens(rawArtist: String): Set<String> {
        val tokens = LinkedHashSet<String>()
        val cleaned = cleanArtistName(rawArtist)
        for (source in listOf(rawArtist, cleaned)) {
            val full = normalizeCompareText(source)
            if (full.isNotEmpty()) tokens += full
            for (part in source.split(ARTIST_SPLIT_RE)) {
                val norm = normalizeCompareText(part)
                if (norm.isNotEmpty()) tokens += norm
            }
        }
        return tokens
    }

    fun isArtistMatch(expectedArtists: List<String>, candidateArtist: String): Boolean {
        val actualTokens = expandArtistTokens(candidateArtist)
        if (actualTokens.isEmpty()) return false
        for (expectedRaw in expectedArtists) {
            val expectedTokens = expandArtistTokens(expectedRaw)
            for (expected in expectedTokens) {
                for (actual in actualTokens) {
                    if (hasWholePhraseMatch(actual, expected) || hasWholePhraseMatch(expected, actual)) {
                        return true
                    }
                }
            }
        }
        return false
    }

    fun isTitleMatch(expectedTitles: List<String>, candidateTitle: String): Boolean {
        val actuals = listOf(
            normalizeCompareText(cleanMetadataString(candidateTitle)),
            normalizeCompareText(candidateTitle),
        ).filter { it.isNotEmpty() }
        if (actuals.isEmpty()) return false

        for (expectedRaw in expectedTitles) {
            val expectedVariants = listOf(
                normalizeCompareText(cleanMetadataString(expectedRaw)),
                normalizeCompareText(expectedRaw),
            ).filter { it.isNotEmpty() }
            for (expected in expectedVariants) {
                for (actual in actuals) {
                    if (actual == expected ||
                        hasWholePhraseMatch(actual, expected) ||
                        hasWholePhraseMatch(expected, actual)
                    ) {
                        return true
                    }
                }
            }
        }
        return false
    }

    fun buildLyricsCandidates(rawTitle: String, rawArtist: String): List<LyricsSearchCandidate> {
        val out = mutableListOf<LyricsSearchCandidate>()
        val seen = HashSet<String>()

        fun push(trackName: String, artistName: String) {
            val t = trackName.trim()
            val a = artistName.trim()
            if (t.isEmpty() || a.isEmpty()) return
            val key = "${t.lowercase(Locale.ROOT)}::${a.lowercase(Locale.ROOT)}"
            if (seen.add(key)) {
                out += LyricsSearchCandidate(t, a)
            }
        }

        val cleanedTitle = cleanMetadataString(rawTitle)
        val cleanedArtist = cleanArtistName(rawArtist).ifEmpty { rawArtist.trim() }

        push(rawTitle, rawArtist)
        push(cleanedTitle, cleanedArtist)

        val dashSplit = cleanedTitle.split(DASH_SPLIT_RE)
        if (dashSplit.size >= 2) {
            val left = dashSplit[0].trim()
            val right = dashSplit.drop(1).joinToString(" - ").trim()
            if (left.isNotEmpty() && right.isNotEmpty()) {
                push(right, cleanArtistName(left))
                push(left, cleanArtistName(right))
            }
        }
        return out
    }
}
