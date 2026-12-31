package com.nguyentaiphat.mussy.core.audio

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import com.nguyentaiphat.mussy.core.database.dao.LocalMusicDao
import com.nguyentaiphat.mussy.core.database.entity.LocalFolderAllowlistEntity
import com.nguyentaiphat.mussy.core.database.entity.LocalTrackEntity
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

data class LocalScanResult(
    val trackCount: Int,
    val folderCount: Int,
    val permissionMissing: Boolean = false,
)

@Singleton
class LocalMusicScanner @Inject constructor(
    @ApplicationContext private val context: Context,
    private val localMusicDao: LocalMusicDao,
) {
    fun requiredPermission(): String =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }

    fun hasReadPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, requiredPermission()) == PackageManager.PERMISSION_GRANTED

    suspend fun scanDeviceMusic(): LocalScanResult = withContext(Dispatchers.IO) {
        if (!hasReadPermission()) {
            return@withContext LocalScanResult(trackCount = 0, folderCount = 0, permissionMissing = true)
        }

        val tracks = mutableListOf<LocalTrackEntity>()
        val discoveredFolders = LinkedHashMap<String, String>()

        val projection = buildList {
            add(MediaStore.Audio.Media._ID)
            add(MediaStore.Audio.Media.TITLE)
            add(MediaStore.Audio.Media.ARTIST)
            add(MediaStore.Audio.Media.ALBUM)
            add(MediaStore.Audio.Media.ALBUM_ID)
            add(MediaStore.Audio.Media.DURATION)
            add(MediaStore.Audio.Media.MIME_TYPE)
            add(MediaStore.Audio.Media.DATE_ADDED)
            add(MediaStore.Audio.Media.SIZE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                add(MediaStore.Audio.Media.RELATIVE_PATH)
            } else {
                @Suppress("DEPRECATION")
                add(MediaStore.Audio.Media.DATA)
            }
        }.toTypedArray()

        val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} >= 10000"
        val sortOrder = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

        val albumArtBase = Uri.parse("content://media/external/audio/albumart")

        context.contentResolver.query(
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            projection,
            selection,
            null,
            sortOrder,
        )?.use { cursor ->
            val idIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
            val titleIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
            val artistIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
            val albumIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
            val albumIdIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
            val durationIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
            val mimeIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
            val dateIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED)
            val sizeIdx = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE)
            val pathIdx = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
            } else {
                @Suppress("DEPRECATION")
                cursor.getColumnIndex(MediaStore.Audio.Media.DATA)
            }

            while (cursor.moveToNext()) {
                val id = cursor.getLong(idIdx)
                val rawTitle = cursor.getString(titleIdx)?.trim().orEmpty()
                if (rawTitle.isEmpty()) continue
                val rawArtist = cursor.getString(artistIdx)?.trim().orEmpty()
                val artist = if (rawArtist.isEmpty() || rawArtist == "<unknown>") "Nghệ sĩ chưa rõ" else rawArtist
                val rawAlbum = cursor.getString(albumIdx)?.trim()?.takeIf { it.isNotEmpty() && it != "<unknown>" }
                val albumId = cursor.getLong(albumIdIdx)
                val durationSec = (cursor.getLong(durationIdx) / 1000L).toInt().coerceAtLeast(0)
                val mime = cursor.getString(mimeIdx)
                val dateAdded = cursor.getLong(dateIdx)
                val sizeBytes = cursor.getLong(sizeIdx)

                val bucketPath = extractBucketPath(if (pathIdx >= 0) cursor.getString(pathIdx) else null)
                val bucketName = bucketPath.trimEnd('/').substringAfterLast('/').ifBlank { "Bộ nhớ thiết bị" }
                discoveredFolders.putIfAbsent(bucketPath, bucketName)

                val contentUri = ContentUris.withAppendedId(
                    MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                    id,
                ).toString()

                val albumArtUri = if (albumId > 0L) {
                    ContentUris.withAppendedId(albumArtBase, albumId).toString()
                } else {
                    null
                }

                tracks += LocalTrackEntity(
                    mediaStoreId = id,
                    trackId = "local:$id",
                    bucketPath = bucketPath,
                    bucketName = bucketName,
                    title = rawTitle,
                    artistName = artist,
                    albumTitle = rawAlbum,
                    durationSec = durationSec,
                    contentUri = contentUri,
                    albumArtUri = albumArtUri,
                    mimeType = mime,
                    dateAddedSec = dateAdded,
                    sizeBytes = sizeBytes,
                )
            }
        }

        val folderEntities = discoveredFolders.map { (path, display) ->
            LocalFolderAllowlistEntity(
                bucketPath = path,
                displayName = display,
                enabled = true,
            )
        }
        localMusicDao.replaceScanResults(tracks, folderEntities)

        LocalScanResult(
            trackCount = tracks.size,
            folderCount = folderEntities.size,
            permissionMissing = false,
        )
    }

    private fun extractBucketPath(rawPath: String?): String {
        val cleaned = rawPath?.trim().orEmpty()
        if (cleaned.isEmpty()) return "Music/"
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            cleaned.trimStart('/').ifEmpty { "Music/" }
        } else {
            val parent = File(cleaned).parent.orEmpty()
            parent.substringAfter("0/").ifBlank { parent }.trimEnd('/') + "/"
        }
    }
}
