package com.nguyentaiphat.mussy.core.model

import java.text.Normalizer
import java.util.Locale

data class ParsedArtistCredits(
    val artists: List<String>,
    val albumIsArtistCredits: Boolean,
)

data class ParsedTitleFeat(
    val mainTitle: String,
    val featuredArtists: List<String>,
    val wrappedInParens: Boolean,
    val trailingText: String,
)

/**
 * Pure JVM-testable parser for Vietnamese & English multi-artist collaboration credits
 * ("ft.", "feat.", "featuring", "cùng với", "với", "và", "with", "&", "x", ",").
 * 1:1 parity with Desktop's `src/lib/utils/artist-credits.ts`.
 */
object ArtistCreditsParser {

    private val collabSplitRegex = Regex(
        """\s*(?:,\s*(?:và|and)\s+|\s+(?:cùng với|cùng|và|with|featuring|feat\.?|ft\.?|&|x)\s+|\s*,\s*|\s*\(\s*(?:cùng với|featuring|feat\.?|ft\.?)\s+|\s*\)\s*)""",
        RegexOption.IGNORE_CASE,
    )

    private val hasCollabConnectorRegex = Regex(
        """(?:\s+(?:cùng với|và|with|featuring|feat\.?|ft\.?|&|x)\s+|,|\(\s*(?:cùng với|feat\.?|ft\.?)\s+)""",
        RegexOption.IGNORE_CASE,
    )

    private val standaloneConnectorRegex = Regex(
        """^(?:và|cùng với|cùng|với|and|with|ft\.?|feat\.?|featuring|&|,|x)$""",
        RegexOption.IGNORE_CASE,
    )

    private val leadingPunctRegex = Regex("""^[\s()\[\]•·\-–—:,]+""")
    private val trailingPunctRegex = Regex("""[\s()\[\]•·\-–—:,]+$""")
    private val leadingConnectorRegex = Regex("""^(?:cùng với|với|và|ft\.?|feat\.?|featuring)\s+""", RegexOption.IGNORE_CASE)

    private val titleParenFeatRegex = Regex(
        """\s*([(\[])\s*(?:cùng với|với|with|featuring|feat\.?|ft\.?)\s+([^()\[\]]+?)\s*[)\]]""",
        RegexOption.IGNORE_CASE,
    )

    private val titleInlineFeatRegex = Regex(
        """\s+(?:cùng với|featuring|feat\.?|ft\.?)\s+([^()\[\]]+)$""",
        RegexOption.IGNORE_CASE,
    )

    private val diacriticsRegex = Regex("""[\u0300-\u036f]+""")
    private val multiSpaceRegex = Regex("""\s+""")

    fun normalizeKey(raw: String): String {
        val lowered = raw.lowercase(Locale.ROOT).replace('đ', 'd')
        val decomposed = Normalizer.normalize(lowered, Normalizer.Form.NFD)
        return multiSpaceRegex.replace(diacriticsRegex.replace(decomposed, ""), " ").trim()
    }

    private fun cleanArtistToken(raw: String): String =
        raw
            .replace(leadingPunctRegex, "")
            .replace(trailingPunctRegex, "")
            .replace(leadingConnectorRegex, "")
            .trim()

    fun splitArtistString(raw: String?): List<String> {
        if (raw.isNullOrBlank()) return emptyList()
        return raw.split(collabSplitRegex)
            .map(::cleanArtistToken)
            .filter { it.isNotEmpty() && it.length <= 60 }
    }

    fun parseTrackTitleWithFeat(title: String): ParsedTitleFeat {
        val trimmed = title.trim()
        if (trimmed.isEmpty()) {
            return ParsedTitleFeat("", emptyList(), false, "")
        }

        val parenMatch = titleParenFeatRegex.find(trimmed)
        if (parenMatch != null && parenMatch.range.first > 0) {
            val inner = parenMatch.groupValues.getOrNull(2).orEmpty()
            val names = splitArtistString(inner)
            if (names.isNotEmpty()) {
                val mainTitle = trimmed.substring(0, parenMatch.range.first).trim()
                val trailingText = trimmed.substring(parenMatch.range.last + 1)
                return ParsedTitleFeat(
                    mainTitle = mainTitle,
                    featuredArtists = names,
                    wrappedInParens = true,
                    trailingText = trailingText,
                )
            }
        }

        val inlineMatch = titleInlineFeatRegex.find(trimmed)
        if (inlineMatch != null && inlineMatch.range.first > 0) {
            val inner = inlineMatch.groupValues.getOrNull(1).orEmpty()
            val names = splitArtistString(inner)
            if (names.isNotEmpty()) {
                val mainTitle = trimmed.substring(0, inlineMatch.range.first).trim()
                return ParsedTitleFeat(
                    mainTitle = mainTitle,
                    featuredArtists = names,
                    wrappedInParens = false,
                    trailingText = "",
                )
            }
        }

        return ParsedTitleFeat(
            mainTitle = trimmed,
            featuredArtists = emptyList(),
            wrappedInParens = false,
            trailingText = "",
        )
    }

    fun parseTrackArtistCredits(
        artistName: String,
        albumTitle: String? = null,
        trackTitle: String? = null,
    ): ParsedArtistCredits {
        val ordered = mutableListOf<String>()
        val seen = HashSet<String>()

        fun pushArtist(name: String) {
            val cleaned = cleanArtistToken(name)
            if (cleaned.isEmpty()) return
            val key = normalizeKey(cleaned)
            if (key.isEmpty() || !seen.add(key)) return
            ordered += cleaned
        }

        val baseArtistNorm = normalizeKey(artistName)
        val albumRaw = albumTitle?.trim().orEmpty()
        val albumNorm = normalizeKey(albumRaw)

        var albumIsArtistCredits = false
        val isStandaloneConnector = albumRaw.isNotEmpty() && standaloneConnectorRegex.matches(albumRaw)
        if (isStandaloneConnector) {
            albumIsArtistCredits = true
        } else if (albumRaw.isNotEmpty() && baseArtistNorm.isNotEmpty()) {
            if (albumNorm == baseArtistNorm) {
                albumIsArtistCredits = true
            } else if (hasCollabConnectorRegex.containsMatchIn(albumRaw) && albumNorm.contains(baseArtistNorm)) {
                albumIsArtistCredits = true
            }
        }

        if (albumIsArtistCredits && !isStandaloneConnector && albumRaw.isNotEmpty() && albumNorm != baseArtistNorm) {
            splitArtistString(albumRaw).forEach(::pushArtist)
        }

        splitArtistString(artistName).forEach(::pushArtist)

        if (!trackTitle.isNullOrBlank()) {
            parseTrackTitleWithFeat(trackTitle).featuredArtists.forEach(::pushArtist)
        }

        if (ordered.isEmpty() && artistName.isNotBlank()) {
            ordered += artistName.trim()
        }

        return ParsedArtistCredits(
            artists = ordered,
            albumIsArtistCredits = albumIsArtistCredits,
        )
    }

    fun parseTrackArtistCredits(track: Track): ParsedArtistCredits =
        parseTrackArtistCredits(
            artistName = track.artistName,
            albumTitle = track.albumTitle,
            trackTitle = track.title,
        )
}
