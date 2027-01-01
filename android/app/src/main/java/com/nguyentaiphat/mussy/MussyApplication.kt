package com.nguyentaiphat.mussy

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import com.nguyentaiphat.mussy.connect.MussyConnectCoordinator
import com.nguyentaiphat.mussy.core.sync.MussyUpdateCheckWorker
import com.nguyentaiphat.mussy.core.ytmusic.AudioStreamResolver
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import javax.inject.Inject

@HiltAndroidApp
class MussyApplication : Application(), SingletonImageLoader.Factory {

    @Inject lateinit var okHttpClient: OkHttpClient
    @Inject lateinit var audioStreamResolver: AudioStreamResolver
    @Inject lateinit var connectCoordinator: MussyConnectCoordinator

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        MussyUpdateCheckWorker.schedulePeriodic(this)
        if (::connectCoordinator.isInitialized) {
            connectCoordinator.start()
        }
        // Warm Chromium WebView + BotGuard WebPO + Innertube JS player shortly after first paint
        // so the user's first track tap plays immediately without a 8-15s cold-init pause.
        appScope.launch {
            delay(1_200L)
            if (::audioStreamResolver.isInitialized) {
                audioStreamResolver.warmUpAsync()
            }
        }
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        val builder = ImageLoader.Builder(context)
            .memoryCache {
                MemoryCache.Builder()
                    .maxSizePercent(context, 0.25)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(cacheDir.resolve("mussy_image_cache"))
                    .maxSizeBytes(128L * 1024L * 1024L)
                    .build()
            }
            .crossfade(160)

        if (::okHttpClient.isInitialized) {
            builder.components {
                add(OkHttpNetworkFetcherFactory(callFactory = { okHttpClient }))
            }
        }
        return builder.build()
    }
}
