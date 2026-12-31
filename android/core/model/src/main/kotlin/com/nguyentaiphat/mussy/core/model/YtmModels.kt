package com.nguyentaiphat.mussy.core.model

import kotlinx.serialization.Serializable

@Serializable
data class YtmAccountStatus(
    val authenticated: Boolean = false,
    val name: String? = null,
    val email: String? = null,
    val avatarUrl: String? = null,
    val channelHandle: String? = null,
)

@Serializable
data class YtmHomeSection(
    val title: String,
    val tracks: List<Track>,
)

@Serializable
data class YtmSearchPage(
    val tracks: List<Track>,
    val continuation: String? = null,
    val artists: List<YtmRelatedArtist> = emptyList(),
)

@Serializable
data class ResolvedAudioStream(
    val streamUrl: String,
    val userAgent: String,
    val mimeType: String,
    val bitrateKbps: Int,
    val itag: Int,
    val codec: String,
    val durationSec: Long,
    val contentLength: Long? = null,
    val expiresAtMs: Long? = null,
)

@Serializable
data class YtmPlaylistSummary(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val coverUrl: String? = null,
    val trackCount: Int? = null,
    val isYtmSynced: Boolean = true,
)

@Serializable
data class YtmArtistRelease(
    val id: String,
    val title: String,
    val releaseType: String = "album", // "album" | "single" | "ep"
    val year: String? = null,
    val subtitle: String? = null,
    val coverUrl: String? = null,
    val browseId: String? = null,
)

@Serializable
data class YtmRelatedArtist(
    val id: String,
    val name: String,
    val subtitle: String? = null,
    val avatarUrl: String? = null,
    val browseId: String? = null,
)

@Serializable
data class YtmArtistDetail(
    val browseId: String,
    val name: String,
    val avatarUrl: String? = null,
    val bannerUrl: String? = null,
    val subscriberCount: String? = null,
    val heroVideoId: String? = null,
    val bio: String? = null,
    val tracks: List<Track> = emptyList(),
    val videos: List<Track> = emptyList(),
    val albums: List<YtmArtistRelease> = emptyList(),
    val singles: List<YtmArtistRelease> = emptyList(),
    val relatedArtists: List<YtmRelatedArtist> = emptyList(),
)

@Serializable
data class YtmAlbumDetail(
    val browseId: String,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val year: String? = null,
    val releaseType: String = "album",
    val coverUrl: String? = null,
    val tracks: List<Track> = emptyList(),
)

@Serializable
data class YtmPlaylistDetail(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val coverUrl: String? = null,
    val isLocal: Boolean = false,
    val tracks: List<Track> = emptyList(),
)

@Serializable
data class YtmPlaybackSession(
    val videoId: String,
    val cpn: String,
    val watchtimeUrl: String? = null,
    val playbackReported: Boolean = false,
)

@Serializable
data class GenreItem(
    val id: String,
    val slug: String,
    val name: String,
    val tagline: String = "",
    val searchQuery: String,
    val gradientStartHex: Long,
    val gradientMidHex: Long,
    val gradientEndHex: Long,
    val coverUrls: List<String> = emptyList(),
    val sortOrder: Int,
)

@Serializable
data class UserPlaylist(
    val id: String,
    val name: String,
    val description: String? = null,
    val coverUrls: List<String> = emptyList(),
    val trackCount: Int = 0,
    val isYtmSynced: Boolean = false,
    val ytmPlaylistId: String? = null,
    val updatedAtMs: Long = 0L,
)

@Serializable
data class SavedAlbum(
    val albumId: String,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val year: String? = null,
    val coverUrl: String? = null,
    val releaseType: String = "album",
    val savedAtMs: Long = 0L,
)

@Serializable
data class FollowedArtist(
    val artistId: String,
    val name: String,
    val avatarUrl: String? = null,
    val subtitle: String? = null,
    val followedAtMs: Long = 0L,
)

@Serializable
data class LocalFolderSummary(
    val bucketPath: String,
    val displayName: String,
    val trackCount: Int,
    val enabled: Boolean,
)
