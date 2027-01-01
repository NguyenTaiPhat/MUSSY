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
import com.nguyentaiphat.mussy.core.sync.MussyUpdateCheckWorker
import dagger.hilt.android.HiltAndroidApp
import okhttp3.OkHttpClient
import javax.inject.Inject

@HiltAndroidApp
class MussyApplication : Application(), SingletonImageLoader.Factory {

    @Inject lateinit var okHttpClient: OkHttpClient

    override fun onCreate() {
        super.onCreate()
        MussyUpdateCheckWorker.schedulePeriodic(this)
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
