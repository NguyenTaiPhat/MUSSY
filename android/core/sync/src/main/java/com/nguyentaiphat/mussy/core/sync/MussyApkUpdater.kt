package com.nguyentaiphat.mussy.core.sync

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

data class UpdateReleaseInfo(
    val tagName: String,
    val versionName: String,
    val versionCode: Int = 0,
    val releaseName: String,
    val notes: String,
    val notesEn: String = "",
    val htmlUrl: String,
    val apkDownloadUrl: String?,
    val fallbackApkDownloadUrl: String? = null,
    val apkSizeBytes: Long,
    val sha256: String? = null,
    val isNewerThanCurrent: Boolean,
)

sealed interface ApkUpdateState {
    data object Idle : ApkUpdateState
    data object Checking : ApkUpdateState
    data class UpToDate(val currentVersion: String) : ApkUpdateState
    data class Available(val release: UpdateReleaseInfo) : ApkUpdateState
    data class Downloading(val release: UpdateReleaseInfo, val progressFraction: Float) : ApkUpdateState
    data class ReadyToInstall(val release: UpdateReleaseInfo, val apkFile: File) : ApkUpdateState
    data class Error(val message: String) : ApkUpdateState
}

@Serializable
data class StaticUpdateManifestDto(
    val version: String = "",
    val versionCode: Int = 0,
    val tag: String = "",
    val publishedAt: String = "",
    val titleVi: String = "",
    val titleEn: String = "",
    val notesVi: String = "",
    val notesEn: String = "",
    val apkUrl: String = "",
    val fallbackApkUrl: String = "",
    val releasePageUrl: String = "",
    val sizeBytes: Long = 0L,
    val sha256: String = "",
)

@Serializable
private data class GitHubReleaseDto(
    @SerialName("tag_name") val tagName: String = "",
    val name: String? = null,
    val body: String? = null,
    val draft: Boolean = false,
    @SerialName("html_url") val htmlUrl: String = "",
    val assets: List<GitHubAssetDto> = emptyList(),
)

@Serializable
private data class GitHubAssetDto(
    val name: String = "",
    val size: Long = 0L,
    @SerialName("browser_download_url") val downloadUrl: String = "",
)

/**
 * In-app OTA APK Auto-Updater for Mussy Android:
 * 1. Checks fast rate-limit-free Vercel manifest (`android-latest.json`) first, falling back to GitHub Releases API (`android-v*`).
 * 2. Compares against the real installed `PackageManager` versionCode & versionName.
 * 3. Downloads with automatic CDN fallback (Vercel -> GitHub), verifies SHA-256 checksum, and launches Android installer directly.
 * 4. Remembers a pending APK install if the user was redirected to "Allow from this source", resuming cleanly in `MainActivity.onResume`.
 */
@Singleton
class MussyApkUpdater @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
    private val userPreferencesStore: UserPreferencesStore,
) {
    private val json = Json { ignoreUnknownKeys = true }

    private val _state = MutableStateFlow<ApkUpdateState>(ApkUpdateState.Idle)
    val state: StateFlow<ApkUpdateState> = _state.asStateFlow()

    private val _autoPromptRelease = MutableStateFlow<UpdateReleaseInfo?>(null)
    val autoPromptRelease: StateFlow<UpdateReleaseInfo?> = _autoPromptRelease.asStateFlow()

    @Volatile
    private var pendingInstallAfterPermissionFile: File? = null

    fun installedVersionInfo(): Pair<String, Int> {
        val pkgInfo = runCatching {
            context.packageManager.getPackageInfo(context.packageName, 0)
        }.getOrNull()
        val verName = pkgInfo?.versionName?.takeIf { it.isNotBlank() } ?: MussyChangelog.CURRENT_VERSION
        val verCode = pkgInfo?.let { PackageInfoCompat.getLongVersionCode(it).toInt() } ?: 0
        return verName to verCode
    }

    /**
     * Silent startup check (throttled every 4h unless [force] is true).
     * Surfaces the in-app 1-tap update sheet automatically if a newer release is available and not dismissed.
     */
    suspend fun checkForUpdatesOnLaunch(force: Boolean = false) = withContext(Dispatchers.IO) {
        if (!force) {
            val enabled = runCatching { userPreferencesStore.autoUpdateCheckEnabled.first() }.getOrDefault(true)
            if (!enabled) return@withContext
            val lastCheck = runCatching { userPreferencesStore.lastUpdateCheckMs.first() }.getOrDefault(0L)
            if (System.currentTimeMillis() - lastCheck < AUTO_CHECK_INTERVAL_MS) {
                // If an update was already discovered earlier in this session and not dismissed, still show on forced open
                return@withContext
            }
        }
        val (curVer, curCode) = installedVersionInfo()
        val latest = fetchLatestRelease(curVer, curCode) ?: return@withContext
        runCatching { userPreferencesStore.setLastUpdateCheckMs(System.currentTimeMillis()) }

        if (latest.isNewerThanCurrent) {
            _state.value = ApkUpdateState.Available(latest)
            val dismissed = runCatching { userPreferencesStore.dismissedUpdateTag.first() }.getOrDefault("")
            if (force || dismissed != latest.tagName) {
                _autoPromptRelease.value = latest
            }
        } else if (force) {
            _state.value = ApkUpdateState.UpToDate(curVer)
        }
    }

    fun dismissAutoPrompt(rememberDismissForTag: Boolean) {
        val release = _autoPromptRelease.value
        _autoPromptRelease.value = null
        if (rememberDismissForTag && release != null) {
            // Persisted asynchronously by caller or inside suspend helper
        }
    }

    suspend fun dismissUpdateTag(tagName: String) {
        _autoPromptRelease.value = null
        runCatching { userPreferencesStore.setDismissedUpdateTag(tagName) }
    }

    fun clearAutoPromptOnly() {
        _autoPromptRelease.value = null
    }

    suspend fun checkForUpdates(
        currentVersion: String? = null,
        currentVersionCode: Int? = null,
    ): ApkUpdateState = withContext(Dispatchers.IO) {
        val (pkgVer, pkgCode) = installedVersionInfo()
        val effectiveVer = currentVersion?.takeIf { it.isNotBlank() } ?: pkgVer
        val effectiveCode = currentVersionCode ?: pkgCode

        _state.value = ApkUpdateState.Checking
        val result = runCatching {
            fetchLatestRelease(effectiveVer, effectiveCode)
                ?: error("Không thể kết nối máy chủ cập nhật")
        }
        runCatching { userPreferencesStore.setLastUpdateCheckMs(System.currentTimeMillis()) }
        val next = result.fold(
            onSuccess = { info ->
                if (info.isNewerThanCurrent) {
                    ApkUpdateState.Available(info)
                } else {
                    ApkUpdateState.UpToDate(effectiveVer)
                }
            },
            onFailure = { err ->
                ApkUpdateState.Error(err.localizedMessage ?: "Không kiểm tra được bản cập nhật")
            },
        )
        _state.value = next
        next
    }

    /**
     * Downloads the APK (with automatic Vercel -> GitHub CDN fallback), validates SHA-256 if provided,
     * and optionally auto-launches the Android package installer immediately upon completion.
     */
    suspend fun downloadApk(
        release: UpdateReleaseInfo,
        autoLaunchInstaller: Boolean = true,
    ): Result<File> = withContext(Dispatchers.IO) {
        val urls = listOfNotNull(
            release.apkDownloadUrl?.takeIf { it.isNotBlank() },
            release.fallbackApkDownloadUrl?.takeIf { it.isNotBlank() },
        ).distinct()
        if (urls.isEmpty()) {
            val err = IllegalStateException("Bản phát hành chưa có tệp .apk Android")
            _state.value = ApkUpdateState.Error(err.message ?: "Lỗi")
            return@withContext Result.failure(err)
        }

        _state.value = ApkUpdateState.Downloading(release, 0f)
        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
        val safeVer = release.versionName.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val target = File(dir, "mussy-$safeVer.apk")
        val part = File(dir, "mussy-$safeVer.apk.part")

        var lastError: Throwable? = null
        for (url in urls) {
            val attempt = runCatching {
                val digest = MessageDigest.getInstance("SHA-256")
                val req = Request.Builder()
                    .url(url)
                    .header("User-Agent", "Mussy-Android")
                    .build()
                okHttpClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) error("Tải APK thất bại (HTTP ${resp.code})")
                    val body = resp.body ?: error("Phản hồi rỗng")
                    val total = body.contentLength().takeIf { it > 0L } ?: release.apkSizeBytes
                    var downloaded = 0L
                    val buf = ByteArray(64 * 1024)
                    body.byteStream().use { input ->
                        FileOutputStream(part).use { out ->
                            while (true) {
                                val n = input.read(buf)
                                if (n <= 0) break
                                out.write(buf, 0, n)
                                digest.update(buf, 0, n)
                                downloaded += n
                                if (total > 0L) {
                                    _state.value = ApkUpdateState.Downloading(
                                        release = release,
                                        progressFraction = (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f),
                                    )
                                }
                            }
                            out.flush()
                        }
                    }
                }
                val expectedSha = release.sha256?.trim()?.lowercase(Locale.ROOT).orEmpty()
                if (expectedSha.length == 64) {
                    val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
                    check(actualSha == expectedSha) {
                        "Tệp APK không khớp mã kiểm tra SHA-256, vui lòng thử lại"
                    }
                }
                if (target.exists()) target.delete()
                check(part.renameTo(target)) { "Không thể lưu tệp APK" }
                target
            }
            if (attempt.isSuccess) {
                val savedFile = attempt.getOrThrow()
                _state.value = ApkUpdateState.ReadyToInstall(release, savedFile)
                if (autoLaunchInstaller) {
                    withContext(Dispatchers.Main) {
                        launchApkInstaller(savedFile)
                    }
                }
                return@withContext Result.success(savedFile)
            } else {
                part.delete()
                lastError = attempt.exceptionOrNull()
            }
        }

        val err = lastError ?: IllegalStateException("Tải bản cập nhật thất bại")
        _state.value = ApkUpdateState.Error(err.localizedMessage ?: "Tải bản cập nhật thất bại")
        Result.failure(err)
    }

    fun launchApkInstaller(apkFile: File): Result<Unit> = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            pendingInstallAfterPermissionFile = apkFile
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(permIntent)
            return@runCatching
        }
        pendingInstallAfterPermissionFile = null
        val authority = "${context.packageName}.fileprovider"
        val apkUri = FileProvider.getUriForFile(context, authority, apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
    }

    /**
     * Called from `MainActivity.onResume()`: if the user just granted "Allow from this source",
     * immediately resumes installing the already-downloaded APK without requiring another tap.
     */
    fun resumePendingInstallIfPermitted() {
        val pending = pendingInstallAfterPermissionFile ?: return
        if (!pending.exists()) {
            pendingInstallAfterPermissionFile = null
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()) {
            pendingInstallAfterPermissionFile = null
            launchApkInstaller(pending)
        }
    }

    private fun fetchLatestRelease(currentVersion: String, currentVersionCode: Int): UpdateReleaseInfo? {
        // 1. Primary: Rate-limit-free Vercel static manifest (<1 KB, ~50ms)
        fetchFromStaticManifest(currentVersion, currentVersionCode)?.let { return it }
        // 2. Fallback: GitHub Releases API filtered for `android-v*` / `.apk`
        return fetchFromGitHubApi(currentVersion, currentVersionCode)
    }

    private fun fetchFromStaticManifest(currentVersion: String, currentVersionCode: Int): UpdateReleaseInfo? =
        runCatching {
            val req = Request.Builder()
                .url(STATIC_MANIFEST_URL)
                .header("Accept", "application/json")
                .header("Cache-Control", "no-cache")
                .header("User-Agent", "Mussy-Android/$currentVersion")
                .build()
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return@use null
                val dto = json.decodeFromString<StaticUpdateManifestDto>(body)
                parseStaticManifest(dto, currentVersion, currentVersionCode)
            }
        }.getOrNull()

    private fun fetchFromGitHubApi(currentVersion: String, currentVersionCode: Int): UpdateReleaseInfo? =
        runCatching {
            val req = Request.Builder()
                .url(RELEASES_LIST_URL)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "Mussy-Android/$currentVersion")
                .build()
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return@use null
                val releases = json.decodeFromString<List<GitHubReleaseDto>>(body)
                val androidRelease = releases.firstOrNull { rel ->
                    !rel.draft &&
                        (rel.tagName.startsWith("android-", ignoreCase = true) ||
                            rel.assets.any { it.name.endsWith(".apk", ignoreCase = true) }) &&
                        rel.assets.any { it.name.endsWith(".apk", ignoreCase = true) }
                } ?: return@use UpdateReleaseInfo(
                    tagName = "android-v$currentVersion",
                    versionName = currentVersion,
                    versionCode = currentVersionCode,
                    releaseName = "Mussy Android v$currentVersion",
                    notes = "",
                    htmlUrl = REPO_RELEASES_WEB_URL,
                    apkDownloadUrl = null,
                    apkSizeBytes = 0L,
                    isNewerThanCurrent = false,
                )
                val apkAsset = androidRelease.assets.firstOrNull { asset ->
                    asset.name.endsWith(".apk", ignoreCase = true)
                }
                val cleanRemoteVer = stripVersionPrefix(androidRelease.tagName)
                val newer = compareSemVer(cleanRemoteVer, currentVersion) > 0 && apkAsset != null
                UpdateReleaseInfo(
                    tagName = androidRelease.tagName.ifBlank { "android-v$cleanRemoteVer" },
                    versionName = cleanRemoteVer.ifBlank { androidRelease.tagName },
                    versionCode = 0,
                    releaseName = androidRelease.name?.takeIf { it.isNotBlank() } ?: androidRelease.tagName,
                    notes = androidRelease.body.orEmpty().trim(),
                    htmlUrl = androidRelease.htmlUrl.ifBlank { REPO_RELEASES_WEB_URL },
                    apkDownloadUrl = apkAsset?.downloadUrl,
                    apkSizeBytes = apkAsset?.size ?: 0L,
                    isNewerThanCurrent = newer,
                )
            }
        }.getOrNull()

    companion object {
        const val STATIC_MANIFEST_URL = "https://mussy-vn.vercel.app/android-latest.json"
        const val REPO_RELEASES_WEB_URL = "https://github.com/NguyenTaiPhat/MUSSY/releases"
        const val RELEASES_LIST_URL = "https://api.github.com/repos/NguyenTaiPhat/MUSSY/releases?per_page=20"
        const val EXTRA_OPEN_UPDATE_SHEET = "com.nguyentaiphat.mussy.extra.OPEN_UPDATE_SHEET"
        private const val AUTO_CHECK_INTERVAL_MS = 4L * 60L * 60L * 1000L // 4 hours

        fun parseStaticManifest(
            dto: StaticUpdateManifestDto,
            currentVersion: String,
            currentVersionCode: Int,
        ): UpdateReleaseInfo? {
            val cleanVer = stripVersionPrefix(dto.version.ifBlank { dto.tag })
            if (cleanVer.isBlank()) return null
            val primaryUrl = dto.apkUrl.trim().takeIf { it.startsWith("http") }
            val fallbackUrl = dto.fallbackApkUrl.trim().takeIf { it.startsWith("http") }
            val hasApk = primaryUrl != null || fallbackUrl != null
            val newerByCode = dto.versionCode > 0 && currentVersionCode > 0 && dto.versionCode > currentVersionCode
            val newerBySemVer = compareSemVer(cleanVer, currentVersion) > 0
            val isNewer = hasApk && (newerByCode || (dto.versionCode <= 0 && newerBySemVer) || (currentVersionCode <= 0 && newerBySemVer))
            return UpdateReleaseInfo(
                tagName = dto.tag.ifBlank { "android-v$cleanVer" },
                versionName = cleanVer,
                versionCode = dto.versionCode,
                releaseName = dto.titleVi.ifBlank { "Mussy Android v$cleanVer" },
                notes = dto.notesVi.trim(),
                notesEn = dto.notesEn.trim(),
                htmlUrl = dto.releasePageUrl.ifBlank { REPO_RELEASES_WEB_URL },
                apkDownloadUrl = primaryUrl ?: fallbackUrl,
                fallbackApkDownloadUrl = if (primaryUrl != null) fallbackUrl else null,
                apkSizeBytes = dto.sizeBytes.coerceAtLeast(0L),
                sha256 = dto.sha256.trim().takeIf { it.length == 64 },
                isNewerThanCurrent = isNewer,
            )
        }

        fun stripVersionPrefix(raw: String): String =
            raw.trim()
                .removePrefix("android-")
                .removePrefix("ANDROID-")
                .removePrefix("v")
                .removePrefix("V")

        /**
         * Compares two SemVer strings (e.g. "android-v1.0.0" vs "0.9.0-beta" or "v1.10.0" vs "1.2.0").
         * Returns >0 if [a] > [b], <0 if [a] < [b], 0 if equal.
         */
        fun compareSemVer(a: String, b: String): Int {
            fun parse(raw: String): Pair<List<Int>, Boolean> {
                val clean = stripVersionPrefix(raw)
                val hasPre = clean.contains('-')
                val core = clean.substringBefore('-').substringBefore('+')
                val nums = core.split('.').map { it.toIntOrNull() ?: 0 }
                return nums to hasPre
            }
            val (na, preA) = parse(a)
            val (nb, preB) = parse(b)
            val len = maxOf(na.size, nb.size)
            for (i in 0 until len) {
                val va = na.getOrElse(i) { 0 }
                val vb = nb.getOrElse(i) { 0 }
                if (va != vb) return va.compareTo(vb)
            }
            return when {
                !preA && preB -> 1
                preA && !preB -> -1
                else -> 0
            }
        }
    }
}
