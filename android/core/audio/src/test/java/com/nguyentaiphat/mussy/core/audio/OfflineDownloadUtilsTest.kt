package com.nguyentaiphat.mussy.core.audio

import org.junit.Assert.assertEquals
import org.junit.Test

class OfflineDownloadUtilsTest {

    @Test
    fun sanitizesTrackIdsAndFormatsCacheSizes() {
        assertEquals("ytm_abc-123_45", OfflineDownloadManager.sanitizeFilename("ytm:abc-123/45"))
        assertEquals("webm", OfflineDownloadManager.extensionForMime("audio/webm; codecs=\"opus\""))
        assertEquals("m4a", OfflineDownloadManager.extensionForMime("audio/mp4; codecs=\"mp4a.40.2\""))
        assertEquals("0 MB", OfflineDownloadManager.formatBytes(0L))
        assertEquals("5.00 MB", OfflineDownloadManager.formatBytes(5L * 1024L * 1024L))
        assertEquals("1.50 GB", OfflineDownloadManager.formatBytes(1536L * 1024L * 1024L))
    }
}
