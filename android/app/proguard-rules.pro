# ==============================================================================
# Mussy Android v1.0.0 — Production R8 / ProGuard Rules
# ==============================================================================

-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod

# 1. Kotlinx Serialization (core:model, core:sync, core:ytmusic, core:lyrics)
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.nguyentaiphat.mussy.**$$serializer { *; }
-keepclassmembers class com.nguyentaiphat.mussy.core.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.nguyentaiphat.mussy.core.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclassmembers class com.nguyentaiphat.mussy.core.sync.** {
    *** Companion;
}
-keepclasseswithmembers class com.nguyentaiphat.mussy.core.sync.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclassmembers class com.nguyentaiphat.mussy.core.lyrics.** {
    *** Companion;
}
-keepclasseswithmembers class com.nguyentaiphat.mussy.core.lyrics.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclassmembers class com.nguyentaiphat.mussy.core.ytmusic.** {
    *** Companion;
}
-keepclasseswithmembers class com.nguyentaiphat.mussy.core.ytmusic.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# 2. Chromium WebView BotGuard WebPO @JavascriptInterface bridge (CRITICAL for streaming!)
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.nguyentaiphat.mussy.core.ytmusic.WebPoStreamResolver$* { *; }

# 3. Media3 ExoPlayer, Playback Service, Android Auto & PCM DSP AudioProcessor
-keep class com.nguyentaiphat.mussy.core.audio.MussyPlaybackService { *; }
-keep class com.nguyentaiphat.mussy.core.audio.AndroidAutoLibraryCallback { *; }
-keep class com.nguyentaiphat.mussy.core.audio.dsp.** { *; }

# 4. Jetpack Glance Home Screen Widgets, BroadcastReceiver & WorkManager OTA Worker
-keep class com.nguyentaiphat.mussy.widget.** { *; }
-keep class com.nguyentaiphat.mussy.core.sync.MussyUpdateCheckWorker { *; }

# 5. Room Database & Entities
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class com.nguyentaiphat.mussy.core.database.entity.** { *; }

# 6. OkHttp / Conscrypt / Tink / Coroutines optional reflection warnings
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
