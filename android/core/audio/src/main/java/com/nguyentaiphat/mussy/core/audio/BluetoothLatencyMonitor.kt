package com.nguyentaiphat.mussy.core.audio

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Observes live Android audio output routing via [AudioManager.AudioDeviceCallback] (API 26+, zero extra permissions)
 * so synced lyrics can automatically compensate for Bluetooth A2DP / BLE wireless audio latency (~150-250ms).
 */
@Singleton
class BluetoothLatencyMonitor @Inject constructor(
    @ApplicationContext context: Context,
) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val _isBluetoothAudioActive = MutableStateFlow(detectBluetoothOutput())
    val isBluetoothAudioActive: StateFlow<Boolean> = _isBluetoothAudioActive.asStateFlow()

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            _isBluetoothAudioActive.value = detectBluetoothOutput()
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            _isBluetoothAudioActive.value = detectBluetoothOutput()
        }
    }

    init {
        runCatching {
            audioManager?.registerAudioDeviceCallback(deviceCallback, null)
        }
    }

    private fun detectBluetoothOutput(): Boolean {
        val devices = runCatching {
            audioManager?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        }.getOrNull() ?: return false
        return devices.any(::isWirelessBluetoothDevice)
    }

    private fun isWirelessBluetoothDevice(info: AudioDeviceInfo): Boolean {
        val type = info.type
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
            return true
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                type == AudioDeviceInfo.TYPE_BLE_SPEAKER ||
                type == AudioDeviceInfo.TYPE_BLE_BROADCAST ||
                type == AudioDeviceInfo.TYPE_HEARING_AID
            ) {
                return true
            }
        }
        return false
    }
}
