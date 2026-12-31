package com.nguyentaiphat.mussy.core.sync

import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.SmartAudioSettings
import com.nguyentaiphat.mussy.core.model.Track
import kotlinx.serialization.Serializable

@Serializable
data class MussySyncBundle(
    val schemaVersion: Int = CURRENT_SCHEMA_VERSION,
    val app: String = "mussy-android",
    val exportedAtMs: Long = System.currentTimeMillis(),
    val deviceName: String = "Android",
    val languageCode: String = "vi",
    val appearance: SyncAppearanceSnapshot? = null,
    val dspSettings: DspSettings? = null,
    val smartAudioSettings: SmartAudioSettings? = null,
    val likedTracks: List<SyncLikedTrack> = emptyList(),
    val playlists: List<SyncPlaylist> = emptyList(),
    val savedAlbums: List<SyncSavedAlbum> = emptyList(),
    val followedArtists: List<SyncFollowedArtist> = emptyList(),
    val recentlyPlayed: List<SyncRecentTrack> = emptyList(),
    val importedTracks: List<SyncImportedTrack> = emptyList(),
    val customLyrics: List<SyncCustomLyric> = emptyList(),
) {
    companion object {
        const val CURRENT_SCHEMA_VERSION = 1
    }
}

@Serializable
data class SyncAppearanceSnapshot(
    val themeMode: String = "SYSTEM",
    val backgroundMode: String = "DYNAMIC",
    val backgroundIntensity: String = "BALANCED",
    val surfaceStyle: String = "GLASS",
    val surfaceOpacity: Int = 56,
    val surfaceBlur: Int = 16,
    val auroraShaderEnabled: Boolean = true,
)

@Serializable
data class SyncLikedTrack(
    val track: Track,
    val likedAtMs: Long,
)

@Serializable
data class SyncPlaylist(
    val id: String,
    val name: String,
    val description: String? = null,
    val coverUrl: String? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long,
    val tracks: List<Track> = emptyList(),
)

@Serializable
data class SyncSavedAlbum(
    val albumId: String,
    val title: String,
    val artistName: String,
    val artistId: String? = null,
    val year: String? = null,
    val coverUrl: String? = null,
    val releaseType: String = "Album",
    val savedAtMs: Long,
)

@Serializable
data class SyncFollowedArtist(
    val artistId: String,
    val name: String,
    val avatarUrl: String? = null,
    val subtitle: String? = null,
    val followedAtMs: Long,
)

@Serializable
data class SyncRecentTrack(
    val track: Track,
    val playedAtMs: Long,
    val playCount: Int = 1,
)

@Serializable
data class SyncImportedTrack(
    val track: Track,
    val sourceUrl: String,
    val importedAtMs: Long,
)

@Serializable
data class SyncCustomLyric(
    val trackId: String,
    val payloadJson: String,
    val offsetSec: Float = 0f,
    val updatedAtMs: Long,
)

data class SyncImportReport(
    val likedImported: Int,
    val playlistsImported: Int,
    val albumsImported: Int,
    val artistsImported: Int,
    val recentImported: Int,
    val customLyricsImported: Int,
    val settingsRestored: Boolean,
) {
    val totalItems: Int
        get() = likedImported + playlistsImported + albumsImported + artistsImported + recentImported + customLyricsImported
}
