package com.nguyentaiphat.mussy.core.sync

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import javax.inject.Inject
import javax.inject.Singleton

data class UpdateReleaseInfo(
    val tagName: String,
    val versionName: String,
    val releaseName: String,
    val notes: String,
    val htmlUrl: String,
    val apkDownloadUrl: String?,
    val apkSizeBytes: Long,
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
 * In-app GitHub Releases APK Auto-Updater for `NguyenTaiPhat/MUSSY`.
 * Downloads verified `.apk` release asset to `cacheDir/updates/` and launches system package installer via FileProvider.
 */
@Singleton
class MussyApkUpdater @Inject constructor(
    @ApplicationContext private val context: Context,
    private val okHttpClient: OkHttpClient,
) {
    private val json = Json { ignoreUnknownKeys = true }

    private val _state = MutableStateFlow<ApkUpdateState>(ApkUpdateState.Idle)
    val state: StateFlow<ApkUpdateState> = _state.asStateFlow()

    suspend fun checkForUpdates(currentVersion: String): ApkUpdateState = withContext(Dispatchers.IO) {
        _state.value = ApkUpdateState.Checking
        val result = runCatching {
            val req = Request.Builder()
                .url(RELEASES_LIST_URL)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "Mussy-Android/$currentVersion")
                .build()
            okHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    error("GitHub API HTTP ${resp.code}")
                }
                val body = resp.body?.string().orEmpty()
                val releases = json.decodeFromString<List<GitHubReleaseDto>>(body)
                val androidRelease = releases.firstOrNull { rel ->
                    !rel.draft &&
                        (rel.tagName.startsWith("android-", ignoreCase = true) ||
                            rel.assets.any { it.name.endsWith(".apk", ignoreCase = true) }) &&
                        rel.assets.any { it.name.endsWith(".apk", ignoreCase = true) }
                } ?: return@use UpdateReleaseInfo(
                    tagName = "android-v$currentVersion",
                    versionName = currentVersion,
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
                    releaseName = androidRelease.name?.takeIf { it.isNotBlank() } ?: androidRelease.tagName,
                    notes = androidRelease.body.orEmpty().trim(),
                    htmlUrl = androidRelease.htmlUrl.ifBlank { REPO_RELEASES_WEB_URL },
                    apkDownloadUrl = apkAsset?.downloadUrl,
                    apkSizeBytes = apkAsset?.size ?: 0L,
                    isNewerThanCurrent = newer,
                )
            }
        }
        val next = result.fold(
            onSuccess = { info ->
                if (info.isNewerThanCurrent) {
                    ApkUpdateState.Available(info)
                } else {
                    ApkUpdateState.UpToDate(currentVersion)
                }
            },
            onFailure = { err ->
                ApkUpdateState.Error(err.localizedMessage ?: "Không kiểm tra được bản cập nhật")
            },
        )
        _state.value = next
        next
    }

    suspend fun downloadApk(release: UpdateReleaseInfo): Result<File> = withContext(Dispatchers.IO) {
        val url = release.apkDownloadUrl ?: return@withContext Result.failure(
            IllegalStateException("Bản phát hành chưa có tệp .apk Android"),
        )
        _state.value = ApkUpdateState.Downloading(release, 0f)
        runCatching {
            val dir = File(context.cacheDir, "updates").apply { mkdirs() }
            val safeVer = release.versionName.replace(Regex("[^A-Za-z0-9._-]"), "_")
            val target = File(dir, "mussy-$safeVer.apk")
            val part = File(dir, "mussy-$safeVer.apk.part")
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
            if (target.exists()) target.delete()
            check(part.renameTo(target)) { "Không thể lưu tệp APK" }
            _state.value = ApkUpdateState.ReadyToInstall(release, target)
            target
        }.onFailure { err ->
            _state.value = ApkUpdateState.Error(err.localizedMessage ?: "Tải bản cập nhật thất bại")
        }
    }

    fun launchApkInstaller(apkFile: File): Result<Unit> = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(permIntent)
            return@runCatching
        }
        val authority = "${context.packageName}.fileprovider"
        val apkUri = FileProvider.getUriForFile(context, authority, apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
    }

    companion object {
        const val REPO_RELEASES_WEB_URL = "https://github.com/NguyenTaiPhat/MUSSY/releases"
        const val RELEASES_LIST_URL = "https://api.github.com/repos/NguyenTaiPhat/MUSSY/releases?per_page=20"

        fun stripVersionPrefix(raw: String): String =
            raw.trim()
                .removePrefix("android-")
                .removePrefix("ANDROID-")
                .removePrefix("v")
                .removePrefix("V")

        /**
         * Compares two SemVer strings (e.g. "android-v1.1.0" vs "1.0.0" or "v1.10.0" vs "1.2.0").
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
            // Stable release (no -rc/-beta) ranks newer than pre-release of the same version
            return when {
                !preA && preB -> 1
                preA && !preB -> -1
                else -> 0
            }
        }
    }
}
