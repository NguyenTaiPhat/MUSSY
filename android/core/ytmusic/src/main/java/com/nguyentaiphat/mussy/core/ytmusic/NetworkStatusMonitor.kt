package com.nguyentaiphat.mussy.core.ytmusic

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

enum class NetworkTransport {
    WIFI,
    CELLULAR,
    ETHERNET,
    OTHER,
    NONE,
}

data class NetworkStatus(
    val isOnline: Boolean = true,
    val transport: NetworkTransport = NetworkTransport.WIFI,
)

@Singleton
class NetworkStatusMonitor @Inject constructor(
    @ApplicationContext context: Context,
) {
    private val connectivityManager: ConnectivityManager? =
        context.applicationContext.getSystemService(ConnectivityManager::class.java)

    private val _status = MutableStateFlow(computeCurrentStatus())
    val status: StateFlow<NetworkStatus> = _status.asStateFlow()

    val isOnline: Boolean
        get() = _status.value.isOnline

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            refreshNow()
        }

        override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
            _status.value = evaluateCapabilities(networkCapabilities)
        }

        override fun onLost(network: Network) {
            // Re-evaluate active network so seamless Wi-Fi <-> 4G handoff never flashes false offline
            refreshNow()
        }

        override fun onUnavailable() {
            _status.value = NetworkStatus(isOnline = false, transport = NetworkTransport.NONE)
        }
    }

    init {
        runCatching {
            connectivityManager?.registerDefaultNetworkCallback(callback)
        }
    }

    fun refreshNow(): NetworkStatus {
        val next = computeCurrentStatus()
        _status.value = next
        return next
    }

    private fun computeCurrentStatus(): NetworkStatus {
        val cm = connectivityManager ?: return NetworkStatus(isOnline = true, transport = NetworkTransport.OTHER)
        val active = runCatching { cm.activeNetwork }.getOrNull()
            ?: return NetworkStatus(isOnline = false, transport = NetworkTransport.NONE)
        val caps = runCatching { cm.getNetworkCapabilities(active) }.getOrNull()
            ?: return NetworkStatus(isOnline = false, transport = NetworkTransport.NONE)
        return evaluateCapabilities(caps)
    }

    private fun evaluateCapabilities(caps: NetworkCapabilities): NetworkStatus {
        val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        val validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        val transport = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> NetworkTransport.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetworkTransport.CELLULAR
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> NetworkTransport.ETHERNET
            hasInternet -> NetworkTransport.OTHER
            else -> NetworkTransport.NONE
        }
        return NetworkStatus(
            isOnline = hasInternet && validated,
            transport = if (hasInternet && validated) transport else NetworkTransport.NONE,
        )
    }
}
