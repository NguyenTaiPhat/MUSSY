package com.nguyentaiphat.mussy

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.nguyentaiphat.mussy.core.audio.PlaybackController
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.designsystem.theme.MussyTheme
import com.nguyentaiphat.mussy.core.designsystem.theme.rememberDynamicAccentColor
import com.nguyentaiphat.mussy.core.model.AppearanceSettings
import com.nguyentaiphat.mussy.core.model.BackgroundMode
import com.nguyentaiphat.mussy.core.model.MussyThemeMode
import com.nguyentaiphat.mussy.core.sync.MussyApkUpdater
import com.nguyentaiphat.mussy.core.ytmusic.NetworkStatusMonitor
import com.nguyentaiphat.mussy.navigation.MussyRootShell
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject lateinit var playbackController: PlaybackController
    @Inject lateinit var userPreferencesStore: UserPreferencesStore
    @Inject lateinit var apkUpdater: MussyApkUpdater
    @Inject lateinit var networkStatusMonitor: NetworkStatusMonitor

    private val openUpdateSheetSignal = mutableIntStateOf(0)

    @Volatile
    private var volumeKeySkipEnabled: Boolean = false
    private var volumeHoldJob: Job? = null
    private var volumeHoldConsumed: Boolean = false
    private var activeVolumeKeyCode: Int = KeyEvent.KEYCODE_UNKNOWN

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        requestNotificationPermissionIfNeeded()
        handleUpdateIntent(intent)
        playbackController.restoreLastSession()
        lifecycleScope.launch {
            userPreferencesStore.volumeKeySkipEnabled.collect { enabled ->
                volumeKeySkipEnabled = enabled
            }
        }

        setContent {
            val appearance by userPreferencesStore.appearanceSettings
                .collectAsStateWithLifecycle(initialValue = AppearanceSettings())
            val languageCode by userPreferencesStore.languageCode
                .collectAsStateWithLifecycle(initialValue = "vi")
            val activeCoverUrlFlow = remember(playbackController) {
                playbackController.state
                    .map { it.currentTrack?.coverUrl }
                    .distinctUntilChanged()
            }
            val activeCoverUrl by activeCoverUrlFlow.collectAsStateWithLifecycle(
                initialValue = playbackController.state.value.currentTrack?.coverUrl,
            )
            val systemDark = isSystemInDarkTheme()
            val isDark = when (appearance.themeMode) {
                MussyThemeMode.DARK, MussyThemeMode.OLED -> true
                MussyThemeMode.LIGHT -> false
                MussyThemeMode.SYSTEM -> systemDark
            }
            val hasAmbientBackdrop = appearance.backgroundMode != BackgroundMode.SOLID &&
                (appearance.auroraShaderEnabled || !activeCoverUrl.isNullOrBlank())
            val dynamicAccent = rememberDynamicAccentColor(
                coverUrl = activeCoverUrl,
                enabled = appearance.dynamicAccentEnabled,
                isDark = isDark,
            )

            LaunchedEffect(isDark) {
                val barStyle = if (isDark) {
                    SystemBarStyle.dark(Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                }
                enableEdgeToEdge(
                    statusBarStyle = barStyle,
                    navigationBarStyle = barStyle,
                )
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.isNavigationBarContrastEnforced = false
                    window.isStatusBarContrastEnforced = false
                }
                val insetsController = WindowCompat.getInsetsController(window, window.decorView)
                insetsController.isAppearanceLightStatusBars = !isDark
                insetsController.isAppearanceLightNavigationBars = !isDark
            }

            MussyTheme(
                appearance = appearance,
                hasAmbientBackdrop = hasAmbientBackdrop,
                accentOverride = if (appearance.dynamicAccentEnabled) dynamicAccent else null,
                languageCode = languageCode,
            ) {
                MussyRootShell(
                    playbackController = playbackController,
                    userPreferencesStore = userPreferencesStore,
                    apkUpdater = apkUpdater,
                    networkStatusMonitor = networkStatusMonitor,
                    openUpdateSignal = openUpdateSheetSignal.intValue,
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleUpdateIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        apkUpdater.resumePendingInstallIfPermitted()
    }

    private fun handleUpdateIntent(incoming: Intent?) {
        if (incoming?.getBooleanExtra(MussyApkUpdater.EXTRA_OPEN_UPDATE_SHEET, false) == true) {
            incoming.removeExtra(MussyApkUpdater.EXTRA_OPEN_UPDATE_SHEET)
            openUpdateSheetSignal.intValue += 1
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (volumeKeySkipEnabled &&
            (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN)
        ) {
            when (event.action) {
                KeyEvent.ACTION_DOWN -> {
                    if (event.repeatCount == 0) {
                        activeVolumeKeyCode = code
                        volumeHoldConsumed = false
                        volumeHoldJob?.cancel()
                        volumeHoldJob = lifecycleScope.launch {
                            delay(VOLUME_LONG_PRESS_MS)
                            volumeHoldConsumed = true
                            if (code == KeyEvent.KEYCODE_VOLUME_UP) {
                                playbackController.skipNext()
                                playbackController.emitStatusToast("Chuyển bài tiếp theo")
                            } else {
                                playbackController.skipPrevious()
                                playbackController.emitStatusToast("Quay lại bài trước")
                            }
                        }
                    }
                    return true
                }
                KeyEvent.ACTION_UP -> {
                    volumeHoldJob?.cancel()
                    volumeHoldJob = null
                    val wasLong = volumeHoldConsumed
                    volumeHoldConsumed = false
                    activeVolumeKeyCode = KeyEvent.KEYCODE_UNKNOWN
                    if (!wasLong) {
                        val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                        val dir = if (code == KeyEvent.KEYCODE_VOLUME_UP) {
                            AudioManager.ADJUST_RAISE
                        } else {
                            AudioManager.ADJUST_LOWER
                        }
                        audioManager?.adjustStreamVolume(
                            AudioManager.STREAM_MUSIC,
                            dir,
                            AudioManager.FLAG_SHOW_UI,
                        )
                    }
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    companion object {
        private const val VOLUME_LONG_PRESS_MS = 450L
    }
}
