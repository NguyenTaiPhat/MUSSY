package com.nguyentaiphat.mussy.core.sync

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.pm.PackageInfoCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

/**
 * Battery-friendly periodic background worker (every 12h when online) that checks `android-latest.json`
 * and posts a one-time Android system notification whenever a newer Mussy Android release drops.
 * Tapping the notification opens MainActivity directly into the 1-Tap Update Bottom Sheet.
 */
class MussyUpdateCheckWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val prefs = UserPreferencesStore(applicationContext)
        val enabled = runCatching { prefs.autoUpdateCheckEnabled.first() }.getOrDefault(true)
        if (!enabled) return@withContext Result.success()

        val pkgInfo = runCatching {
            applicationContext.packageManager.getPackageInfo(applicationContext.packageName, 0)
        }.getOrNull()
        val curVer = pkgInfo?.versionName?.takeIf { it.isNotBlank() } ?: MussyChangelog.CURRENT_VERSION
        val curCode = pkgInfo?.let { PackageInfoCompat.getLongVersionCode(it).toInt() } ?: 0

        val client = OkHttpClient.Builder()
            .connectTimeout(6, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .build()
        val json = Json { ignoreUnknownKeys = true }

        val release = runCatching {
            val req = Request.Builder()
                .url(MussyApkUpdater.STATIC_MANIFEST_URL)
                .header("Accept", "application/json")
                .header("Cache-Control", "no-cache")
                .header("User-Agent", "Mussy-Android/$curVer")
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                val body = resp.body?.string().orEmpty()
                if (body.isBlank()) return@use null
                val dto = json.decodeFromString<StaticUpdateManifestDto>(body)
                MussyApkUpdater.parseStaticManifest(dto, curVer, curCode)
            }
        }.getOrNull()

        if (release != null && release.isNewerThanCurrent) {
            val lastNotified = runCatching { prefs.lastNotifiedUpdateTag.first() }.getOrDefault("")
            if (lastNotified != release.tagName) {
                val lang = runCatching { prefs.languageCode.first() }.getOrDefault("vi")
                postUpdateNotification(release, isEn = lang == "en")
                runCatching { prefs.setLastNotifiedUpdateTag(release.tagName) }
            }
        }
        Result.success()
    }

    private fun postUpdateNotification(release: UpdateReleaseInfo, isEn: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                if (isEn) "Mussy App Updates" else "Cập nhật Mussy",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = if (isEn) {
                    "Notifies when a new Mussy Android release is ready to install."
                } else {
                    "Thông báo khi có phiên bản Mussy Android mới sẵn sàng cài đặt."
                }
            }
            manager.createNotificationChannel(channel)
        }

        val launchIntent = applicationContext.packageManager
            .getLaunchIntentForPackage(applicationContext.packageName)
            ?.apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(MussyApkUpdater.EXTRA_OPEN_UPDATE_SHEET, true)
            }
        val pendingIntent = launchIntent?.let {
            PendingIntent.getActivity(
                applicationContext,
                NOTIFICATION_ID,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        val title = if (isEn) {
            "Mussy v${release.versionName} is ready"
        } else {
            "Đã có Mussy v${release.versionName} mới"
        }
        val body = if (isEn) {
            "Tap to download & install directly inside Mussy."
        } else {
            "Chạm để tải và cập nhật 1 chạm ngay trong ứng dụng."
        }

        val smallIcon = applicationContext.applicationInfo.icon
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(smallIcon)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .apply { if (pendingIntent != null) setContentIntent(pendingIntent) }
            .build()

        runCatching {
            NotificationManagerCompat.from(applicationContext).notify(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        private const val WORK_NAME = "mussy_periodic_update_check"
        private const val CHANNEL_ID = "mussy_updates"
        private const val NOTIFICATION_ID = 9041

        fun schedulePeriodic(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<MussyUpdateCheckWorker>(12, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()
            runCatching {
                WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                    WORK_NAME,
                    ExistingPeriodicWorkPolicy.KEEP,
                    req,
                )
            }
        }
    }
}
