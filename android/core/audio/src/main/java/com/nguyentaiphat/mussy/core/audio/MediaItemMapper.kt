package com.nguyentaiphat.mussy.core.audio

import android.net.Uri
import android.os.Bundle
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.Track

object MediaItemMapper {
    const val SCHEME_MUSSY = "mussy"
    const val HOST_YTM = "ytm"

    private const val EXTRA_TRACK_ID = "mussy.track_id"
    private const val EXTRA_VIDEO_ID = "mussy.video_id"
    private const val EXTRA_ARTIST_ID = "mussy.artist_id"
    private const val EXTRA_ALBUM_ID = "mussy.album_id"
    private const val EXTRA_DURATION_SEC = "mussy.duration_sec"
    private const val EXTRA_COVER_URL = "mussy.cover_url"
    private const val EXTRA_SOURCE_TYPE = "mussy.source_type"
    private const val EXTRA_LOCAL_URI = "mussy.local_uri"

    fun toMediaItem(track: Track): MediaItem {
        val uri = when {
            !track.localUri.isNullOrBlank() -> Uri.parse(track.localUri)
            !track.videoId.isNullOrBlank() -> Uri.parse("$SCHEME_MUSSY://$HOST_YTM/${track.videoId}")
            else -> Uri.EMPTY
        }
        val extras = Bundle().apply {
            putString(EXTRA_TRACK_ID, track.id)
            track.videoId?.let { putString(EXTRA_VIDEO_ID, it) }
            track.artistId?.let { putString(EXTRA_ARTIST_ID, it) }
            track.albumId?.let { putString(EXTRA_ALBUM_ID, it) }
            putInt(EXTRA_DURATION_SEC, track.durationSec)
            track.coverUrl?.let { putString(EXTRA_COVER_URL, it) }
            putString(EXTRA_SOURCE_TYPE, track.sourceType.name)
            track.localUri?.let { putString(EXTRA_LOCAL_URI, it) }
        }
        val metadata = MediaMetadata.Builder()
            .setTitle(track.title)
            .setArtist(track.artistName)
            .setAlbumTitle(track.albumTitle)
            .setArtworkUri(track.coverUrl?.let { Uri.parse(it) })
            .setIsBrowsable(false)
            .setIsPlayable(true)
            .setExtras(extras)
            .build()

        return MediaItem.Builder()
            .setMediaId(track.id)
            .setUri(uri)
            .setMediaMetadata(metadata)
            .build()
    }

    fun fromMediaItem(item: MediaItem): Track {
        val meta = item.mediaMetadata
        val extras = meta.extras
        val trackId = extras?.getString(EXTRA_TRACK_ID) ?: item.mediaId
        val videoId = extras?.getString(EXTRA_VIDEO_ID)
            ?: item.localConfiguration?.uri?.takeIf { it.scheme == SCHEME_MUSSY && it.host == HOST_YTM }
                ?.lastPathSegment
        val sourceType = extras?.getString(EXTRA_SOURCE_TYPE)
            ?.let { raw -> runCatching { AudioSourceType.valueOf(raw) }.getOrNull() }
            ?: AudioSourceType.YOUTUBE

        return Track(
            id = trackId.ifBlank { "ytm:${videoId.orEmpty()}" },
            videoId = videoId,
            title = meta.title?.toString().orEmpty().ifBlank { "Unknown Track" },
            artistName = meta.artist?.toString().orEmpty().ifBlank { "Unknown Artist" },
            artistId = extras?.getString(EXTRA_ARTIST_ID),
            albumTitle = meta.albumTitle?.toString(),
            albumId = extras?.getString(EXTRA_ALBUM_ID),
            durationSec = extras?.getInt(EXTRA_DURATION_SEC, 0) ?: 0,
            coverUrl = extras?.getString(EXTRA_COVER_URL) ?: meta.artworkUri?.toString(),
            sourceType = sourceType,
            localUri = extras?.getString(EXTRA_LOCAL_URI),
        )
    }
}
