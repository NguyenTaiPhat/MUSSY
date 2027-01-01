package com.nguyentaiphat.mussy.core.audio

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.FileDataSource
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.ResolvedAudioStream
import com.nguyentaiphat.mussy.core.model.StreamQuality
import com.nguyentaiphat.mussy.core.ytmusic.AudioStreamResolver
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.IOException
import java.io.InputStream
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class StreamCodecRegistry @Inject constructor() {
    private val _activeStream = MutableStateFlow<Pair<String, ResolvedAudioStream>?>(null)
    val activeStream: StateFlow<Pair<String, ResolvedAudioStream>?> = _activeStream.asStateFlow()

    fun record(videoId: String, resolved: ResolvedAudioStream) {
        _activeStream.value = videoId to resolved
    }
}

@OptIn(UnstableApi::class)
class StreamResolvingDataSourceFactory @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
    private val audioStreamResolver: AudioStreamResolver,
    private val userPreferencesStore: UserPreferencesStore,
    private val streamCodecRegistry: StreamCodecRegistry,
    private val offlineDownloadManager: OfflineDownloadManager,
) : DataSource.Factory {

    private val localFactory = DefaultDataSource.Factory(context)

    private val cachedOnlineFactory: DataSource.Factory by lazy {
        offlineDownloadManager.buildCachedUpstreamFactory(
            DataSource.Factory {
                MussyChunkedDataSource(
                    fallbackLocalSource = localFactory.createDataSource(),
                    okHttpClient = okHttpClient,
                    audioStreamResolver = audioStreamResolver,
                    userPreferencesStore = userPreferencesStore,
                    streamCodecRegistry = streamCodecRegistry,
                )
            },
        )
    }

    override fun createDataSource(): DataSource = OfflineFirstDispatchDataSource(
        localSource = localFactory.createDataSource(),
        offlineFileSource = FileDataSource(),
        cachedOnlineSource = cachedOnlineFactory.createDataSource(),
        offlineDownloadManager = offlineDownloadManager,
        streamCodecRegistry = streamCodecRegistry,
    )
}

/**
 * Routes playback with strict zero-duplication priority:
 * 1. Non-`mussy://ytm/` URIs (local MediaStore `content://` or `file://`) -> DefaultDataSource
 * 2. Permanently downloaded offline tracks -> direct `FileDataSource` (zero network, zero cache duplication)
 * 3. Online YouTube Music tracks -> bounded LRU `CacheDataSource` over 512 KB chunked `MussyChunkedDataSource`
 */
@OptIn(UnstableApi::class)
private class OfflineFirstDispatchDataSource(
    private val localSource: DataSource,
    private val offlineFileSource: FileDataSource,
    private val cachedOnlineSource: DataSource,
    private val offlineDownloadManager: OfflineDownloadManager,
    private val streamCodecRegistry: StreamCodecRegistry,
) : DataSource {

    private var activeDelegate: DataSource? = null

    override fun addTransferListener(transferListener: androidx.media3.datasource.TransferListener) {
        localSource.addTransferListener(transferListener)
        offlineFileSource.addTransferListener(transferListener)
        cachedOnlineSource.addTransferListener(transferListener)
    }

    override fun open(dataSpec: DataSpec): Long {
        val uri = dataSpec.uri
        if (uri.scheme != MediaItemMapper.SCHEME_MUSSY || uri.host != MediaItemMapper.HOST_YTM) {
            activeDelegate = localSource
            return localSource.open(dataSpec)
        }

        val videoId = uri.lastPathSegment?.trim().orEmpty()
        val offline = if (videoId.isNotEmpty()) {
            offlineDownloadManager.findCompletedOfflineFile(videoId)
        } else {
            null
        }
        if (offline != null) {
            streamCodecRegistry.record(
                videoId,
                ResolvedAudioStream(
                    streamUrl = Uri.fromFile(offline.file).toString(),
                    userAgent = "MussyOffline",
                    mimeType = offline.mimeType,
                    bitrateKbps = 0,
                    itag = 0,
                    codec = "OFFLINE · ${offline.qualityLabel}",
                    durationSec = 0L,
                    contentLength = offline.file.length(),
                    expiresAtMs = Long.MAX_VALUE,
                ),
            )
            activeDelegate = offlineFileSource
            val fileSpec = dataSpec.buildUpon()
                .setUri(Uri.fromFile(offline.file))
                .build()
            return offlineFileSource.open(fileSpec)
        }

        activeDelegate = cachedOnlineSource
        return cachedOnlineSource.open(dataSpec)
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int =
        activeDelegate?.read(buffer, offset, length) ?: C.RESULT_END_OF_INPUT

    override fun getUri(): Uri? = activeDelegate?.uri

    override fun close() {
        activeDelegate?.close()
        activeDelegate = null
    }
}

/**
 * Streams YouTube Music `mussy://ytm/<videoId>` items in bounded 512 KB HTTP Range chunks
 * with the exact InnerTube client User-Agent, preventing GoogleVideo HTTP 403 rejections and
 * mid-stream throttling while delegating local `content://`/`file://` URIs to DefaultDataSource.
 */
@OptIn(UnstableApi::class)
private class MussyChunkedDataSource(
    private val fallbackLocalSource: DataSource,
    private val okHttpClient: OkHttpClient,
    private val audioStreamResolver: AudioStreamResolver,
    private val userPreferencesStore: UserPreferencesStore,
    private val streamCodecRegistry: StreamCodecRegistry,
) : BaseDataSource(/* isNetwork = */ true) {

    private var usingLocalFallback = false
    private var activeUri: Uri? = null
    private var activeVideoId: String? = null
    private var resolvedStream: ResolvedAudioStream? = null

    private var currentPosition: Long = 0L
    private var bytesRemaining: Long = C.LENGTH_UNSET.toLong()
    private var totalContentLength: Long = C.LENGTH_UNSET.toLong()

    private var activeResponse: Response? = null
    private var activeInputStream: InputStream? = null
    private var chunkBytesRemaining: Long = 0L
    private var midStreamRefreshes: Int = 0
    private var opened = false

    override fun open(dataSpec: DataSpec): Long {
        val uri = dataSpec.uri
        if (uri.scheme != MediaItemMapper.SCHEME_MUSSY || uri.host != MediaItemMapper.HOST_YTM) {
            usingLocalFallback = true
            return fallbackLocalSource.open(dataSpec)
        }

        usingLocalFallback = false
        transferInitializing(dataSpec)

        val videoId = uri.lastPathSegment?.trim().orEmpty()
        if (videoId.isEmpty()) {
            throw IOException("Missing YouTube videoId in media URI")
        }

        activeUri = uri
        activeVideoId = videoId
        currentPosition = dataSpec.position.coerceAtLeast(0L)
        midStreamRefreshes = 0

        var stream = resolveWithFallback(videoId, forceRefresh = false)
            ?: throw IOException("Unable to resolve YouTube audio stream for $videoId")

        resolvedStream = stream
        totalContentLength = stream.contentLength ?: C.LENGTH_UNSET.toLong()

        // Open the first bounded chunk; if GoogleVideo rejects cached URL with 403/410, switch to WebPO & refresh
        val firstChunkStatus = openChunkAt(currentPosition, dataSpec.length)
        if (firstChunkStatus == 403 || firstChunkStatus == 410) {
            closeCurrentChunk()
            audioStreamResolver.reportDirectStreamForbidden(videoId)
            stream = resolveWithFallback(videoId, forceRefresh = true)
                ?: throw IOException("Stream expired and refresh failed for $videoId")
            resolvedStream = stream
            totalContentLength = stream.contentLength ?: C.LENGTH_UNSET.toLong()
            val retryStatus = openChunkAt(currentPosition, dataSpec.length)
            if (retryStatus !in 200..299) {
                closeCurrentChunk()
                throw IOException("YouTube stream HTTP $retryStatus for $videoId after refresh")
            }
        } else if (firstChunkStatus !in 200..299) {
            closeCurrentChunk()
            throw IOException("YouTube stream HTTP $firstChunkStatus for $videoId")
        }

        bytesRemaining = when {
            dataSpec.length != C.LENGTH_UNSET.toLong() -> dataSpec.length
            totalContentLength > 0L -> (totalContentLength - currentPosition).coerceAtLeast(0L)
            else -> C.LENGTH_UNSET.toLong()
        }

        opened = true
        transferStarted(dataSpec)
        return bytesRemaining
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (usingLocalFallback) {
            return fallbackLocalSource.read(buffer, offset, length)
        }
        if (length == 0) return 0
        if (bytesRemaining == 0L) return C.RESULT_END_OF_INPUT

        var transientRetries = 0
        while (true) {
            if (activeInputStream == null || chunkBytesRemaining == 0L) {
                closeCurrentChunk()
                if (totalContentLength > 0L && currentPosition >= totalContentLength) {
                    return C.RESULT_END_OF_INPUT
                }
                val status = try {
                    openChunkAt(currentPosition, bytesRemaining)
                } catch (ioe: IOException) {
                    closeCurrentChunk()
                    if (transientRetries < MAX_CHUNK_TRANSIENT_RETRIES) {
                        transientRetries += 1
                        runCatching { Thread.sleep(150L) }
                        continue
                    }
                    throw ioe
                }
                if (status == 416) {
                    closeCurrentChunk()
                    return C.RESULT_END_OF_INPUT
                }
                if ((status == 403 || status == 410) && midStreamRefreshes < MAX_MID_STREAM_REFRESHES) {
                    val vid = activeVideoId
                    if (!vid.isNullOrBlank()) {
                        midStreamRefreshes += 1
                        closeCurrentChunk()
                        audioStreamResolver.reportDirectStreamForbidden(vid)
                        val refreshed = resolveWithFallback(vid, forceRefresh = true)
                        if (refreshed != null) {
                            resolvedStream = refreshed
                            refreshed.contentLength?.takeIf { it > 0L }?.let { totalContentLength = it }
                            continue
                        }
                    }
                }
                if (status in 500..599 && transientRetries < MAX_CHUNK_TRANSIENT_RETRIES) {
                    transientRetries += 1
                    closeCurrentChunk()
                    runCatching { Thread.sleep(150L) }
                    continue
                }
                if (status !in 200..299) {
                    closeCurrentChunk()
                    throw IOException("Chunk HTTP $status at offset $currentPosition for $activeVideoId")
                }
            }

            val toRead = if (bytesRemaining != C.LENGTH_UNSET.toLong()) {
                minOf(length.toLong(), bytesRemaining).toInt()
            } else {
                length
            }

            val read = try {
                activeInputStream?.read(buffer, offset, toRead) ?: -1
            } catch (ioe: IOException) {
                closeCurrentChunk()
                if (transientRetries < MAX_CHUNK_TRANSIENT_RETRIES) {
                    transientRetries += 1
                    runCatching { Thread.sleep(150L) }
                    continue
                }
                throw ioe
            }
            if (read == -1) {
                closeCurrentChunk()
                if (totalContentLength > 0L && currentPosition >= totalContentLength) {
                    return C.RESULT_END_OF_INPUT
                }
                // Advance cleanly to next 512KB chunk
                continue
            }

            currentPosition += read
            if (chunkBytesRemaining > 0L) {
                chunkBytesRemaining = (chunkBytesRemaining - read).coerceAtLeast(0L)
            }
            if (bytesRemaining != C.LENGTH_UNSET.toLong()) {
                bytesRemaining = (bytesRemaining - read).coerceAtLeast(0L)
            }
            bytesTransferred(read)
            return read
        }
    }

    override fun getUri(): Uri? = if (usingLocalFallback) fallbackLocalSource.uri else activeUri

    override fun close() {
        if (usingLocalFallback) {
            fallbackLocalSource.close()
            usingLocalFallback = false
            return
        }
        closeCurrentChunk()
        activeUri = null
        activeVideoId = null
        resolvedStream = null
        if (opened) {
            opened = false
            transferEnded()
        }
    }

    private fun resolveWithFallback(videoId: String, forceRefresh: Boolean): ResolvedAudioStream? {
        val preferred = runCatching {
            runBlocking { userPreferencesStore.streamQuality.first() }
        }.getOrDefault(StreamQuality.HIGH_OPUS)

        // AudioStreamResolver.resolve() already cascades across all candidate itags and WebPO
        // internally — never repeat the full resolve waterfall across multiple quality tiers here.
        val hit = runBlocking {
            audioStreamResolver.resolve(
                videoId = videoId,
                quality = preferred,
                forceRefresh = forceRefresh,
            )
        }
        if (hit != null) {
            if (!AudioStreamResolver.isAllowedStreamUrl(hit.streamUrl)) {
                throw IOException("Blocked non-allowlisted stream host for $videoId")
            }
            streamCodecRegistry.record(videoId, hit)
        }
        return hit
    }

    private fun openChunkAt(startByte: Long, remainingLimit: Long): Int {
        val stream = resolvedStream ?: throw IOException("No resolved stream available")
        val maxSpan = if (remainingLimit != C.LENGTH_UNSET.toLong()) {
            minOf(CHUNK_BYTES, remainingLimit)
        } else {
            CHUNK_BYTES
        }
        var endByte = startByte + maxSpan - 1L
        if (totalContentLength > 0L) {
            endByte = minOf(endByte, totalContentLength - 1L)
            if (startByte > endByte) return 416
        }

        val req = Request.Builder()
            .url(stream.streamUrl)
            .header("User-Agent", stream.userAgent)
            .header("Range", "bytes=$startByte-$endByte")
            .header("Accept", "*/*")
            .build()

        val resp = okHttpClient.newCall(req).execute()
        val code = resp.code
        if (code !in 200..299) {
            resp.close()
            return code
        }

        AudioStreamResolver.parseTotalFromContentRange(resp.header("Content-Range"))
            ?.takeIf { it > 0L }
            ?.let { totalContentLength = it }

        val body = resp.body ?: run {
            resp.close()
            return 500
        }
        val bodyLen = body.contentLength()
        chunkBytesRemaining = if (bodyLen >= 0L) bodyLen else (endByte - startByte + 1L)
        activeResponse = resp
        activeInputStream = body.byteStream()
        return code
    }

    private fun closeCurrentChunk() {
        runCatching { activeInputStream?.close() }
        runCatching { activeResponse?.close() }
        activeInputStream = null
        activeResponse = null
        chunkBytesRemaining = 0L
    }

    companion object {
        private const val CHUNK_BYTES = 512L * 1024L
        private const val MAX_MID_STREAM_REFRESHES = 2
        private const val MAX_CHUNK_TRANSIENT_RETRIES = 1
    }
}
