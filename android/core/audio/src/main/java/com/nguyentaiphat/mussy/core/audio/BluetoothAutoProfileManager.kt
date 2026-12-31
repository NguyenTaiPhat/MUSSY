package com.nguyentaiphat.mussy.core.audio

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.nguyentaiphat.mussy.core.database.prefs.DspPreferencesStore
import com.nguyentaiphat.mussy.core.database.prefs.UserPreferencesStore
import com.nguyentaiphat.mussy.core.model.ConnectedAudioDevice
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Monitors active audio output hardware via Android's permission-free [AudioDeviceCallback]
 * and auto-applies bound AutoEQ/EQ profiles whenever a paired Bluetooth or wired headset connects.
 */
@Singleton
class BluetoothAutoProfileManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val dspPreferencesStore: DspPreferencesStore,
    private val userPreferencesStore: UserPreferencesStore,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val _activeDevice = MutableStateFlow<ConnectedAudioDevice?>(null)
    val activeDevice: StateFlow<ConnectedAudioDevice?> = _activeDevice.asStateFlow()

    private var registered = false
    private var lastAppliedKey: String? = null
    private var onProfileApplied: ((String) -> Unit)? = null
    private var onBluetoothAutoPlay: ((String) -> Unit)? = null

    private val callback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>) {
            val prevKey = _activeDevice.value?.deviceKey
            refreshActiveDevice(autoApplyProfile = true)
            val current = _activeDevice.value
            if (current != null && current.isBluetooth && current.deviceKey != prevKey) {
                scope.launch {
                    val autoPlay = runCatching { userPreferencesStore.btAutoPlayEnabled.first() }.getOrDefault(false)
                    if (autoPlay) {
                        onBluetoothAutoPlay?.invoke(current.displayName)
                    }
                }
            }
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) {
            refreshActiveDevice(autoApplyProfile = true)
        }
    }

    fun start(
        onProfileSwitched: (String) -> Unit,
        onAutoPlayTriggered: ((String) -> Unit)? = null,
    ) {
        onProfileApplied = onProfileSwitched
        onBluetoothAutoPlay = onAutoPlayTriggered
        if (registered) {
            refreshActiveDevice(autoApplyProfile = false)
            return
        }
        registered = true
        audioManager?.registerAudioDeviceCallback(callback, Handler(Looper.getMainLooper()))
        refreshActiveDevice(autoApplyProfile = false)
    }

    fun stop() {
        if (!registered) return
        registered = false
        audioManager?.unregisterAudioDeviceCallback(callback)
        onProfileApplied = null
        onBluetoothAutoPlay = null
    }

    fun refreshActiveDevice(autoApplyProfile: Boolean = false) {
        val outputs = audioManager?.getDevices(AudioManager.GET_DEVICES_OUTPUTS).orEmpty()
        val best = pickPreferredOutput(outputs)
        val prevKey = _activeDevice.value?.deviceKey
        _activeDevice.value = best

        if (autoApplyProfile && best != null && best.deviceKey != prevKey) {
            scope.launch {
                val smart = dspPreferencesStore.smartAudioSettings.first()
                if (!smart.btAutoProfileEnabled) return@launch
                val profiles = dspPreferencesStore.bluetoothProfiles.first()
                val bound = profiles[best.deviceKey] ?: return@launch
                if (lastAppliedKey == best.deviceKey) return@launch
                lastAppliedKey = best.deviceKey
                dspPreferencesStore.setDspSettings(bound.dspSettings)
                onProfileApplied?.invoke("Auto-Profile: ${bound.profileLabel} (${best.displayName})")
            }
        }
    }

    private fun pickPreferredOutput(devices: Array<out AudioDeviceInfo>): ConnectedAudioDevice? {
        val priorityTypes = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(AudioDeviceInfo.TYPE_BLE_HEADSET)
                add(AudioDeviceInfo.TYPE_BLE_SPEAKER)
            }
            add(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP)
            add(AudioDeviceInfo.TYPE_USB_HEADSET)
            add(AudioDeviceInfo.TYPE_WIRED_HEADSET)
            add(AudioDeviceInfo.TYPE_WIRED_HEADPHONES)
        }

        for (type in priorityTypes) {
            val match = devices.firstOrNull { it.type == type } ?: continue
            val isBt = type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                    (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER))
            val isWired = type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                type == AudioDeviceInfo.TYPE_USB_HEADSET
            val product = match.productName?.toString()?.trim()?.takeIf { it.isNotEmpty() }
                ?: if (isBt) "Tai nghe Bluetooth" else "Tai nghe có dây"
            val addr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                match.address.takeIf { it.isNotBlank() && it != "00:00:00:00:00:00" }
            } else null
            val key = if (addr != null) "dev:${type}_$addr" else "dev:${type}_${product.lowercase()}"
            return ConnectedAudioDevice(
                deviceKey = key,
                displayName = product,
                isBluetooth = isBt,
                isWired = isWired,
            )
        }
        return null
    }
}
