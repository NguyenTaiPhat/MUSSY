package com.nguyentaiphat.mussy.core.sync

import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.DspSettings
import com.nguyentaiphat.mussy.core.model.Track
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class M6CoreSyncTest {

    @Test
    fun `VietQR generates exact NAPAS EMVCo payload with valid CRC16`() {
        val payload = VietQrGenerator.buildVietQrPayload(
            bankBin = VietQrGenerator.TPBANK_BIN,
            accountNumber = VietQrGenerator.ACCOUNT_NUMBER,
            amount = 50_000L,
            description = "Ủng hộ Mussy!",
        )

        assertTrue(payload.startsWith("00020101021238"))
        assertTrue(payload.contains("970423"))
        assertTrue(payload.contains("10005025333"))
        assertTrue(payload.contains("5303704"))
        assertTrue(payload.contains("540550000"))
        assertTrue(payload.contains("5802VN"))
        assertTrue(payload.contains("Ung ho Mussy"))
        assertTrue(payload.contains("6304"))

        val bodyWithoutCrc = payload.dropLast(4)
        val crc = payload.takeLast(4)
        assertEquals(VietQrGenerator.crc16CcittFalse(bodyWithoutCrc), crc)

        val qr = VietQrGenerator.encodeQrMatrix(payload, highErrorCorrection = true)
        assertTrue(qr.size >= 29)
        assertTrue(qr.get(0, 0)) // top-left finder eye corner is always dark
    }

    @Test
    fun `SemVer comparator ranks stable and higher versions accurately`() {
        assertTrue(MussyApkUpdater.compareSemVer("1.0.0", "0.9.0-beta") > 0)
        assertTrue(MussyApkUpdater.compareSemVer("1.0.0", "0.5.0-rc") > 0)
        assertTrue(MussyApkUpdater.compareSemVer("1.0.0", "1.0.0-beta") > 0)
        assertTrue(MussyApkUpdater.compareSemVer("v1.10.0", "1.2.0") > 0)
        assertTrue(MussyApkUpdater.compareSemVer("android-v1.0.0", "0.9.0-beta") > 0)
        assertEquals(0, MussyApkUpdater.compareSemVer("android-v1.0.0", "1.0.0"))
        assertEquals(0, MussyApkUpdater.compareSemVer("v1.0.0", "1.0.0"))
        assertTrue(MussyApkUpdater.compareSemVer("1.0.0", "1.0.1") < 0)
    }

    @Test
    fun `Static OTA manifest compares versionCode reliably across version resets and validates metadata`() {
        val sampleSha = "a".repeat(64)
        val manifest = StaticUpdateManifestDto(
            version = "1.0.0",
            versionCode = 11,
            tag = "android-v1.0.0",
            titleVi = "Mussy Android v1.0.0 — Bản Chính Thức",
            notesVi = "• Tự cập nhật OTA 1 chạm trong app",
            notesEn = "• 1-tap in-app OTA auto-updates",
            apkUrl = "https://mussy-vn.vercel.app/downloads/Mussy-v1.0.0-release.apk",
            fallbackApkUrl = "https://github.com/NguyenTaiPhat/MUSSY/releases/download/android-v1.0.0/Mussy-v1.0.0-release.apk",
            releasePageUrl = "https://github.com/NguyenTaiPhat/MUSSY/releases/tag/android-v1.0.0",
            sizeBytes = 4_500_000L,
            sha256 = sampleSha,
        )

        // Upgrading from prior test build (versionCode 10) to official v1.0.0 (versionCode 11) must trigger update
        val upgradeFromBeta = MussyApkUpdater.parseStaticManifest(manifest, currentVersion = "1.1.1", currentVersionCode = 10)
        assertTrue(upgradeFromBeta != null && upgradeFromBeta.isNewerThanCurrent)
        assertEquals("android-v1.0.0", upgradeFromBeta?.tagName)
        assertEquals(sampleSha, upgradeFromBeta?.sha256)
        assertEquals(manifest.fallbackApkUrl, upgradeFromBeta?.fallbackApkDownloadUrl)
        assertEquals(manifest.notesEn, upgradeFromBeta?.notesEn)

        // Same official v1.0.0 (versionCode 11) must report up to date
        val alreadyOnOfficial = MussyApkUpdater.parseStaticManifest(manifest, currentVersion = "1.0.0", currentVersionCode = 11)
        assertTrue(alreadyOnOfficial != null && !alreadyOnOfficial.isNewerThanCurrent)

        // Future v1.0.1 (versionCode 12) must trigger update on v1.0.0 (versionCode 11)
        val futureManifest = manifest.copy(version = "1.0.1", versionCode = 12, tag = "android-v1.0.1")
        val upgradeToNext = MussyApkUpdater.parseStaticManifest(futureManifest, currentVersion = "1.0.0", currentVersionCode = 11)
        assertTrue(upgradeToNext != null && upgradeToNext.isNewerThanCurrent)
    }

    @Test
    fun `Sync bundle round-trips cleanly through JSON`() {
        val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
        val original = MussySyncBundle(
            deviceName = "Samsung SM-M536B",
            languageCode = "vi",
            dspSettings = DspSettings(eqEnabled = true, presetId = "bass_boost"),
            likedTracks = listOf(
                SyncLikedTrack(
                    track = Track(
                        id = "yt_abc12345678",
                        title = "Lạ Lùng",
                        artistName = "Vũ.",
                        durationSec = 261,
                        videoId = "abc12345678",
                        sourceType = AudioSourceType.YOUTUBE,
                    ),
                    likedAtMs = 1_700_000_000_000L,
                ),
            ),
        )
        val encoded = json.encodeToString(original)
        val decoded = json.decodeFromString<MussySyncBundle>(encoded)
        assertEquals(original.deviceName, decoded.deviceName)
        assertEquals(1, decoded.likedTracks.size)
        assertEquals("Lạ Lùng", decoded.likedTracks.first().track.title)
        assertEquals("bass_boost", decoded.dspSettings?.presetId)
    }

    @Test
    fun `LAN sync guard allows private RFC-1918 IPs and rejects public internet hosts`() {
        assertTrue(MussyLanSyncBridge.isPrivateLanHost("192.168.1.42"))
        assertTrue(MussyLanSyncBridge.isPrivateLanHost("10.0.0.5"))
        assertTrue(MussyLanSyncBridge.isPrivateLanHost("172.16.4.12"))
        assertTrue(MussyLanSyncBridge.isPrivateLanHost("127.0.0.1"))
        assertFalse(MussyLanSyncBridge.isPrivateLanHost("8.8.8.8"))
        assertFalse(MussyLanSyncBridge.isPrivateLanHost("172.32.0.1"))
        assertFalse(MussyLanSyncBridge.isPrivateLanHost("example.com"))
    }

    @Test
    fun `LAN peer target parser supports QR HTTP URLs, mussy URIs, and host-port`() {
        val (h1, p1, t1) = MussyLanSyncBridge.parsePeerTarget("http://192.168.1.17:64101/?token=202094", "")
        assertEquals("192.168.1.17", h1)
        assertEquals(64101, p1)
        assertEquals("202094", t1)

        val (h2, p2, t2) = MussyLanSyncBridge.parsePeerTarget("mussy://pair?ip=192.168.1.17&port=64101&pin=654321", "")
        assertEquals("192.168.1.17", h2)
        assertEquals(64101, p2)
        assertEquals("654321", t2)

        val (h3, p3, t3) = MussyLanSyncBridge.parsePeerTarget("192.168.1.25:43210", "112233")
        assertEquals("192.168.1.25", h3)
        assertEquals(43210, p3)
        assertEquals("112233", t3)
    }

    @Test
    fun `LAN playback sync payload round-trips cleanly between Android and Desktop JSON format`() {
        val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
        val payload = LanPlaybackSyncPayload(
            eventId = "adr-999",
            originDeviceId = "mussy-android-1",
            originName = "Samsung SM-M536B",
            sentAtMs = 1_798_800_000_000L,
            action = "handoff",
            track = LanPlaybackTrackPayload(
                id = "ytm-abPmZCZZrFA",
                videoId = "abPmZCZZrFA",
                title = "nếu lúc đó",
                artistName = "tlinh",
                durationSec = 264,
            ),
            queue = listOf(
                LanPlaybackTrackPayload(
                    id = "ytm-abPmZCZZrFA",
                    videoId = "abPmZCZZrFA",
                    title = "nếu lúc đó",
                    artistName = "tlinh",
                    durationSec = 264,
                ),
            ),
            queueIndex = 0,
            positionMs = 84_200L,
            isPlaying = true,
            autoPlay = true,
        )
        val encoded = json.encodeToString(payload)
        val decoded = json.decodeFromString<LanPlaybackSyncPayload>(encoded)
        assertEquals("handoff", decoded.action)
        assertEquals("abPmZCZZrFA", decoded.track?.videoId)
        assertEquals(84_200L, decoded.positionMs)
        assertTrue(decoded.isPlaying)
    }
}
