package com.nguyentaiphat.mussy.core.model

import java.net.URI

sealed class ParsedImportLink {
    data class YouTubeVideo(val videoId: String, val canonicalUrl: String) : ParsedImportLink()
    data class YouTubePlaylist(val playlistId: String, val canonicalUrl: String) : ParsedImportLink()
    data class DirectAudio(val audioUrl: String, val suggestedTitle: String) : ParsedImportLink()
}

object YouTubeLinkParser {
    private val videoIdRegex = Regex("""^[A-Za-z0-9_-]{11}$""")
    private val playlistIdRegex = Regex("""^[A-Za-z0-9_-]{10,64}$""")
    private val audioExtensions = listOf(".mp3", ".m4a", ".wav", ".flac", ".ogg", ".opus", ".aac")

    fun parse(rawInput: String): ParsedImportLink? {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return null

        // Allow bare 11-char YouTube video IDs
        if (videoIdRegex.matches(trimmed)) {
            return ParsedImportLink.YouTubeVideo(
                videoId = trimmed,
                canonicalUrl = "https://music.youtube.com/watch?v=$trimmed",
            )
        }

        val withScheme = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "https://$trimmed"
        }

        val uri = runCatching { URI(withScheme) }.getOrNull() ?: return null
        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "https" && scheme != "http") return null
        val host = uri.host?.lowercase() ?: return null
        val path = uri.path.orEmpty()
        val queryMap = parseQuery(uri.rawQuery)

        val isYouTubeHost = host == "youtu.be" ||
            host == "youtube.com" ||
            host.endsWith(".youtube.com")

        if (isYouTubeHost) {
            val vParam = queryMap["v"]
            if (vParam != null && videoIdRegex.matches(vParam)) {
                return ParsedImportLink.YouTubeVideo(
                    videoId = vParam,
                    canonicalUrl = "https://music.youtube.com/watch?v=$vParam",
                )
            }

            if (host == "youtu.be") {
                val seg = path.trim('/').substringBefore('/')
                if (videoIdRegex.matches(seg)) {
                    return ParsedImportLink.YouTubeVideo(
                        videoId = seg,
                        canonicalUrl = "https://music.youtube.com/watch?v=$seg",
                    )
                }
            }

            val segments = path.trim('/').split('/').filter { it.isNotEmpty() }
            if (segments.size >= 2 && segments[0] in setOf("shorts", "embed", "live", "v")) {
                val seg = segments[1]
                if (videoIdRegex.matches(seg)) {
                    return ParsedImportLink.YouTubeVideo(
                        videoId = seg,
                        canonicalUrl = "https://music.youtube.com/watch?v=$seg",
                    )
                }
            }

            val listParam = queryMap["list"]
            if (listParam != null && playlistIdRegex.matches(listParam)) {
                return ParsedImportLink.YouTubePlaylist(
                    playlistId = listParam,
                    canonicalUrl = "https://music.youtube.com/playlist?list=$listParam",
                )
            }
            return null
        }

        // Direct audio file HTTPS URL (.mp3, .wav, .m4a, .flac, .ogg, .opus, .aac)
        val lowerPath = path.lowercase()
        if (scheme == "https" && audioExtensions.any { lowerPath.endsWith(it) }) {
            val fileName = path.substringAfterLast('/').substringBeforeLast('.').ifBlank { "Imported Audio" }
            val cleanTitle = fileName.replace('_', ' ').replace('-', ' ').trim()
            return ParsedImportLink.DirectAudio(
                audioUrl = withScheme,
                suggestedTitle = cleanTitle.ifBlank { "Imported Audio" },
            )
        }

        return null
    }

    private fun parseQuery(rawQuery: String?): Map<String, String> {
        if (rawQuery.isNullOrBlank()) return emptyMap()
        val out = LinkedHashMap<String, String>()
        for (pair in rawQuery.split('&')) {
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val key = pair.substring(0, idx)
                val value = pair.substring(idx + 1)
                if (key.isNotEmpty() && value.isNotEmpty()) {
                    out[key] = value
                }
            }
        }
        return out
    }
}
