package com.nguyentaiphat.mussy.core.audio

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.FileDataSource
import androidx.media3.datasource.cache.CacheDataSink
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import com.nguyentaiphat.mussy.core.database.dao.DownloadDao
import com.nguyentaiphat.mussy.core.database.entity.DownloadedTrackEntity
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.ActiveDownloadProgress
import com.nguyentaiphat.mussy.core.model.DownloadStatus
import com.nguyentaiphat.mussy.core.model.DownloadedTrackInfo
import com.nguyentaiphat.mussy.core.model.OfflineCacheStats
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.ytmusic.AudioStreamResolver
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

data class LocalOfflineFile(
    val file: File,
    val qualityLabel: String,
    val mimeType: String,
)

@OptIn(UnstableApi::class)
@Singleton
class OfflineDownloadManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
    private val audioStreamResolver: AudioStreamResolver,
    private val userPreferencesStore: UserPreferencesStore,
    private val downloadDao: DownloadDao,
    private val json: Json,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val offlineDir: File by lazy {
        File(context.filesDir, "offline_audio").apply { mkdirs() }
    }
    private val streamCacheDir: File by lazy {
        File(context.cacheDir, "mussy_stream_cache").apply { mkdirs() }
    }

    private val activeJobs = ConcurrentHashMap<String, Job>()
    private val offlineLookupByTrackId = ConcurrentHashMap<String, LocalOfflineFile>()
    private val offlineLookupByVideoId = ConcurrentHashMap<String, LocalOfflineFile>()

    private val _activeDownloads = MutableStateFlow<Map<String, ActiveDownloadProgress>>(emptyMap())
    val activeDownloads: StateFlow<Map<String, ActiveDownloadProgress>> = _activeDownloads.asStateFlow()

    val downloadedTracks: Flow<List<DownloadedTrackInfo>> = downloadDao.observeAll().map { entities ->
        entities.mapNotNull { entity ->
            val file = File(entity.filePath)
            if (!file.exists()) return@mapNotNull null
            val track = runCatching { json.decodeFromString<Track>(entity.trackJson) }.getOrNull()
                ?: return@mapNotNull null
            DownloadedTrackInfo(
                trackId = entity.trackId,
                videoId = entity.videoId,
                track = track,
                filePath = entity.filePath,
                mimeType = entity.mimeType,
                fileSizeBytes = entity.fileSizeBytes,
                qualityLabel = entity.qualityLabel,
                downloadedAtMs = entity.downloadedAtMs,
            )
        }
    }

    val downloadedTrackIds: Flow<Set<String>> = downloadDao.observeDownloadedIds().map { it.toSet() }

    private val cacheLock = Any()
    @Volatile
    private var streamCache: SimpleCache? = null

    init {
        scope.launch {
            refreshOfflineIndex()
        }
    }

    private suspend fun refreshOfflineIndex() {
        val all = runCatching { downloadDao.getAll() }.getOrDefault(emptyList())
        offlineLookupByTrackId.clear()
        offlineLookupByVideoId.clear()
        for (item in all) {
            val f = File(item.filePath)
            if (f.exists() && f.length() > 0L) {
                val entry = LocalOfflineFile(f, item.qualityLabel, item.mimeType)
                offlineLookupByTrackId[item.trackId] = entry
                item.videoId?.takeIf { it.isNotBlank() }?.let { offlineLookupByVideoId[it] = entry }
            }
        }
    }

    fun findCompletedOfflineFile(videoIdOrTrackId: String): LocalOfflineFile? {
        val direct = offlineLookupByVideoId[videoIdOrTrackId] ?: offlineLookupByTrackId[videoIdOrTrackId]
        if (direct != null && direct.file.exists() && direct.file.length() > 0L) {
            return direct
        }
        return null
    }

    fun isDownloaded(trackId: String): Boolean =
        offlineLookupByTrackId[trackId]?.file?.exists() == true

    fun getOrCreateStreamCache(): SimpleCache {
        streamCache?.let { return it }
        synchronized(cacheLock) {
            streamCache?.let { return it }
            val limitMb = runCatching {
                runBlocking { userPreferencesStore.streamCacheLimitMb.first() }
            }.getOrDefault(512).coerceIn(128, 4096)
            val maxBytes = limitMb.toLong() * 1024L * 1024L
            val dbProvider = StandaloneDatabaseProvider(context)
            val created = SimpleCache(
                streamCacheDir,
                LeastRecentlyUsedCacheEvictor(maxBytes),
                dbProvider,
            )
            streamCache = created
            return created
        }
    }

    fun buildCachedUpstreamFactory(upstream: DataSource.Factory): DataSource.Factory {
        val cache = getOrCreateStreamCache()
        return CacheDataSource.Factory()
            .setCache(cache)
            .setUpstreamDataSourceFactory(upstream)
            .setCacheReadDataSourceFactory(FileDataSource.Factory())
            .setCacheWriteDataSinkFactory(
                CacheDataSink.Factory()
                    .setCache(cache)
                    .setFragmentSize(2L * 1024L * 1024L),
            )
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
    }

    fun downloadTrack(track: Track) {
        val videoId = track.videoId?.takeIf { it.isNotBlank() } ?: return
        if (isDownloaded(track.id)) return
        if (activeJobs[track.id]?.isActive == true) return

        val job = scope.launch {
            updateProgress(
                ActiveDownloadProgress(
                    trackId = track.id,
                    title = track.title,
                    artistName = track.artistName,
                    coverUrl = track.coverUrl,
                    progressFraction = 0f,
                    status = DownloadStatus.QUEUED,
                ),
            )

            var partFile: File? = null
            try {
                val preferred = runCatching { userPreferencesStore.streamQuality.first() }
                    .getOrDefault(StreamQuality.HIGH_OPUS)
                val order = linkedSetOf(preferred, StreamQuality.HIGH_OPUS, StreamQuality.HIGH_AAC, StreamQuality.MEDIUM, StreamQuality.LOW)

                // Prefer the already-preflighted working cached stream first; fallback to forceRefresh on 403/410
                var resolved = order.firstNotNullOfOrNull { q ->
                    audioStreamResolver.resolve(videoId, quality = q, forceRefresh = false)
                } ?: order.firstNotNullOfOrNull { q ->
                    audioStreamResolver.resolve(videoId, quality = q, forceRefresh = true)
                } ?: throw IOException("Không tìm thấy luồng âm thanh để tải xuống")

                if (!AudioStreamResolver.isAllowedStreamUrl(resolved.streamUrl)) {
                    throw IOException("Nguồn tải không hợp lệ")
                }

                val ext = extensionForMime(resolved.mimeType)
                val safeName = sanitizeFilename(track.id)
                val targetFile = File(offlineDir, "$safeName.$ext")
                partFile = File(offlineDir, "$safeName.$ext.part")
                if (partFile.exists()) partFile.delete()

                var totalLen = resolved.contentLength ?: -1L
                var downloaded = 0L
                var refreshedOnce = false

                updateProgress(
                    ActiveDownloadProgress(
                        trackId = track.id,
                        title = track.title,
                        artistName = track.artistName,
                        coverUrl = track.coverUrl,
                        progressFraction = 0.02f,
                        bytesDownloaded = 0L,
                        totalBytes = totalLen,
                        status = DownloadStatus.DOWNLOADING,
                    ),
                )

                FileOutputStream(partFile).use { fos ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        var endByte = downloaded + CHUNK_BYTES - 1L
                        if (totalLen > 0L) {
                            if (downloaded >= totalLen) break
                            endByte = minOf(endByte, totalLen - 1L)
                        }

                        val req = Request.Builder()
                            .url(resolved.streamUrl)
                            .header("User-Agent", resolved.userAgent)
                            .header("Range", "bytes=$downloaded-$endByte")
                            .header("Accept", "*/*")
                            .build()

                        var needRetryAfterRefresh = false
                        val chunkResult = okHttpClient.newCall(req).execute().use { resp ->
                            if (resp.code == 416) {
                                return@use -1L
                            }
                            if ((resp.code == 403 || resp.code == 410) && !refreshedOnce) {
                                needRetryAfterRefresh = true
                                return@use 0L
                            }
                            if (resp.code !in 200..299) {
                                throw IOException("HTTP ${resp.code} khi tải ngoại tuyến")
                            }
                            AudioStreamResolver.parseTotalFromContentRange(resp.header("Content-Range"))
                                ?.takeIf { it > 0L }
                                ?.let { totalLen = it }
                            val body = resp.body ?: throw IOException("Empty download body")
                            var chunkWritten = 0L
                            body.byteStream().use { input ->
                                while (true) {
                                    val n = input.read(buffer)
                                    if (n == -1) break
                                    fos.write(buffer, 0, n)
                                    chunkWritten += n
                                    downloaded += n
                                }
                            }
                            chunkWritten
                        }

                        if (needRetryAfterRefresh) {
                            refreshedOnce = true
                            audioStreamResolver.reportDirectStreamForbidden(videoId)
                            val nextStream = order.firstNotNullOfOrNull { q ->
                                audioStreamResolver.resolve(videoId, quality = q, forceRefresh = true)
                            } ?: throw IOException("Không thể làm mới luồng tải (403)")
                            resolved = nextStream
                            totalLen = nextStream.contentLength ?: totalLen
                            continue
                        }

                        if (chunkResult <= 0L) break

                        val fraction = if (totalLen > 0L) {
                            (downloaded.toFloat() / totalLen.toFloat()).coerceIn(0.02f, 0.99f)
                        } else {
                            0.5f
                        }
                        updateProgress(
                            ActiveDownloadProgress(
                                trackId = track.id,
                                title = track.title,
                                artistName = track.artistName,
                                coverUrl = track.coverUrl,
                                progressFraction = fraction,
                                bytesDownloaded = downloaded,
                                totalBytes = totalLen,
                                status = DownloadStatus.DOWNLOADING,
                            ),
                        )

                        if (totalLen > 0L && downloaded >= totalLen) break
                        if (chunkResult < CHUNK_BYTES && totalLen <= 0L) break
                    }
                    fos.fd.sync()
                }

                if (downloaded <= 0L) {
                    throw IOException("Tệp tải về rỗng")
                }

                if (targetFile.exists()) targetFile.delete()
                if (!partFile.renameTo(targetFile)) {
                    partFile.copyTo(targetFile, overwrite = true)
                    partFile.delete()
                }

                val qualityLabel = if (resolved.bitrateKbps > 0) {
                    "${resolved.codec.ifBlank { "OPUS" }} ${resolved.bitrateKbps}k"
                } else {
                    resolved.codec.ifBlank { "OPUS" }
                }
                val entity = DownloadedTrackEntity(
                    trackId = track.id,
                    videoId = videoId,
                    trackJson = json.encodeToString(track),
                    filePath = targetFile.absolutePath,
                    mimeType = resolved.mimeType,
                    fileSizeBytes = targetFile.length(),
                    qualityLabel = qualityLabel,
                    downloadedAtMs = System.currentTimeMillis(),
                )
                downloadDao.upsert(entity)

                val entry = LocalOfflineFile(targetFile, qualityLabel, resolved.mimeType)
                offlineLookupByTrackId[track.id] = entry
                offlineLookupByVideoId[videoId] = entry

                removeProgress(track.id)
            } catch (ce: CancellationException) {
                runCatching { partFile?.delete() }
                removeProgress(track.id)
                throw ce
            } catch (e: Exception) {
                runCatching { partFile?.delete() }
                updateProgress(
                    ActiveDownloadProgress(
                        trackId = track.id,
                        title = track.title,
                        artistName = track.artistName,
                        coverUrl = track.coverUrl,
                        progressFraction = 0f,
                        status = DownloadStatus.FAILED,
                        errorMessage = e.message ?: "Tải xuống thất bại",
                    ),
                )
            } finally {
                activeJobs.remove(track.id)
            }
        }
        activeJobs[track.id] = job
    }

    fun cancelDownload(trackId: String) {
        activeJobs.remove(trackId)?.cancel()
        removeProgress(trackId)
    }

    fun dismissFailedDownload(trackId: String) {
        removeProgress(trackId)
    }

    suspend fun deleteDownload(trackId: String) = withContext(Dispatchers.IO) {
        val existing = downloadDao.getByTrackId(trackId)
        if (existing != null) {
            runCatching { File(existing.filePath).delete() }
            offlineLookupByTrackId.remove(existing.trackId)
            existing.videoId?.let { offlineLookupByVideoId.remove(it) }
            downloadDao.deleteByTrackId(trackId)
        }
    }

    suspend fun clearAllDownloads() = withContext(Dispatchers.IO) {
        activeJobs.values.forEach { it.cancel() }
        activeJobs.clear()
        _activeDownloads.value = emptyMap()
        val all = downloadDao.getAll()
        for (item in all) {
            runCatching { File(item.filePath).delete() }
        }
        offlineDir.listFiles()?.forEach { runCatching { it.delete() } }
        offlineLookupByTrackId.clear()
        offlineLookupByVideoId.clear()
        downloadDao.deleteAll()
    }

    suspend fun clearStreamCache() = withContext(Dispatchers.IO) {
        synchronized(cacheLock) {
            val active = streamCache
            if (active != null) {
                for (key in active.keys.toList()) {
                    runCatching { active.removeResource(key) }
                }
            } else {
                streamCacheDir.listFiles()?.forEach { runCatching { it.deleteRecursively() } }
            }
        }
    }

    suspend fun getCacheStats(): OfflineCacheStats = withContext(Dispatchers.IO) {
        val all = downloadDao.getAll().filter { File(it.filePath).exists() }
        val dlBytes = all.sumOf { File(it.filePath).length() }
        val cacheBytes = synchronized(cacheLock) {
            streamCache?.cacheSpace ?: directorySizeBytes(streamCacheDir)
        }
        val limitMb = runCatching { userPreferencesStore.streamCacheLimitMb.first() }.getOrDefault(512)
        OfflineCacheStats(
            downloadedCount = all.size,
            downloadedBytes = dlBytes,
            streamCacheBytes = cacheBytes,
            streamCacheLimitMb = limitMb,
        )
    }

    private fun updateProgress(item: ActiveDownloadProgress) {
        _activeDownloads.update { it + (item.trackId to item) }
    }

    private fun removeProgress(trackId: String) {
        _activeDownloads.update { it - trackId }
    }

    companion object {
        private const val CHUNK_BYTES = 512L * 1024L

        fun sanitizeFilename(raw: String): String =
            raw.replace(Regex("""[^a-zA-Z0-9._-]"""), "_").take(80).ifEmpty { "track" }

        fun extensionForMime(mimeType: String): String = when {
            mimeType.contains("webm", ignoreCase = true) || mimeType.contains("opus", ignoreCase = true) -> "webm"
            mimeType.contains("mp4", ignoreCase = true) || mimeType.contains("aac", ignoreCase = true) -> "m4a"
            mimeType.contains("mpeg", ignoreCase = true) -> "mp3"
            else -> "m4a"
        }

        fun formatBytes(bytes: Long): String {
            if (bytes <= 0L) return "0 MB"
            val mb = bytes / (1024.0 * 1024.0)
            return when {
                mb >= 1024.0 -> String.format(Locale.US, "%.2f GB", mb / 1024.0)
                mb >= 10.0 -> String.format(Locale.US, "%.1f MB", mb)
                else -> String.format(Locale.US, "%.2f MB", mb)
            }
        }

        private fun directorySizeBytes(dir: File): Long {
            if (!dir.exists()) return 0L
            return dir.walkTopDown().filter { it.isFile }.sumOf { it.length() }
        }
    }
}
