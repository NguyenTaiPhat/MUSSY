package com.nguyentaiphat.mussy.core.sync

import android.os.Build
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import java.security.SecureRandom
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

data class LanSyncServerState(
    val running: Boolean = false,
    val localIp: String = "",
    val port: Int = 0,
    val pin: String = "",
    val deviceId: String = "",
    val deviceName: String = "",
    val lastEventMessage: String? = null,
) {
    val shareUrl: String
        get() = if (running && localIp.isNotBlank() && port > 0) {
            "http://$localIp:$port/?token=$pin"
        } else {
            ""
        }

    val syncEndpointUrl: String
        get() = if (running && localIp.isNotBlank() && port > 0) {
            "http://$localIp:$port/sync?token=$pin"
        } else {
            ""
        }
}

@Serializable
data class DiscoveredLanPeer(
    val deviceId: String,
    val deviceName: String,
    val platform: String,
    val ip: String,
    val port: Int,
)

@Serializable
data class PairedLanPeer(
    val deviceId: String,
    val deviceName: String,
    val platform: String,
    val ip: String,
    val port: Int,
    val pin: String,
    val connectedAtMs: Long,
)

@Serializable
data class LanPlaybackTrackPayload(
    val id: String,
    val videoId: String,
    val title: String,
    val artistName: String,
    val albumTitle: String? = null,
    val coverUrl: String? = null,
    val durationSec: Int = 0,
)

@Serializable
data class LanPlaybackSyncPayload(
    val eventId: String,
    val originDeviceId: String,
    val originName: String,
    val sentAtMs: Long,
    val action: String = "sync",
    val track: LanPlaybackTrackPayload? = null,
    val queue: List<LanPlaybackTrackPayload> = emptyList(),
    val queueIndex: Int = 0,
    val positionMs: Long = 0L,
    val isPlaying: Boolean = false,
    val autoPlay: Boolean = true,
)

data class LanPairResult(
    val pairedPeer: PairedLanPeer,
    val remotePlayback: LanPlaybackSyncPayload? = null,
)

@Serializable
private data class PairRequestBody(
    val deviceId: String,
    val deviceName: String,
    val platform: String,
    val ip: String,
    val port: Int,
    val pin: String,
    val playback: LanPlaybackSyncPayload? = null,
)

@Serializable
private data class PairResponseBody(
    val ok: Boolean = false,
    val deviceId: String = "",
    val deviceName: String = "",
    val platform: String = "desktop",
    val playback: LanPlaybackSyncPayload? = null,
)

/**
 * Local Wi-Fi LAN Sync & Mussy Connect bridge (1:1 protocol parity with Desktop `lan_sync.rs`):
 * - UDP 45679 auto-discovery so pairing needs ONLY a 6-digit PIN (zero IP typing) or QR scan.
 * - Mutual two-way pairing (`/pair`, `/unpair`), live playback handoff (`/playback`, `/control`),
 *   and lossless `.mussy-sync.json` bundle sync (`/sync`, `/`).
 * - Strictly restricted to RFC-1918 LAN / loopback addresses.
 */
@Singleton
class MussyLanSyncBridge @Inject constructor(
    private val syncManager: MussySyncManager,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val random = SecureRandom()
    private val wireJson = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    val deviceId: String = "mussy-android-${UUID.randomUUID().toString().take(12)}"
    val deviceName: String = buildFriendlyDeviceName()

    private var serverSocket: ServerSocket? = null
    private var acceptJob: Job? = null
    private var udpResponderJob: Job? = null
    private var udpResponderSocket: DatagramSocket? = null

    private val _state = MutableStateFlow(
        LanSyncServerState(deviceId = deviceId, deviceName = deviceName),
    )
    val state: StateFlow<LanSyncServerState> = _state.asStateFlow()

    private val _pairedPeer = MutableStateFlow<PairedLanPeer?>(null)
    val pairedPeer: StateFlow<PairedLanPeer?> = _pairedPeer.asStateFlow()

    private val _discoveredPeers = MutableStateFlow<List<DiscoveredLanPeer>>(emptyList())
    val discoveredPeers: StateFlow<List<DiscoveredLanPeer>> = _discoveredPeers.asStateFlow()

    private val _liveFollowEnabled = MutableStateFlow(true)
    val liveFollowEnabled: StateFlow<Boolean> = _liveFollowEnabled.asStateFlow()

    private val _autoPausePeerOnReceive = MutableStateFlow(false)
    val autoPausePeerOnReceive: StateFlow<Boolean> = _autoPausePeerOnReceive.asStateFlow()

    private val _incomingPlaybackEvents = MutableSharedFlow<LanPlaybackSyncPayload>(extraBufferCapacity = 16)
    val incomingPlaybackEvents: SharedFlow<LanPlaybackSyncPayload> = _incomingPlaybackEvents.asSharedFlow()

    private val _incomingControlEvents = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val incomingControlEvents: SharedFlow<String> = _incomingControlEvents.asSharedFlow()

    @Volatile
    var playbackSnapshotProvider: (() -> LanPlaybackSyncPayload?)? = null

    @Volatile
    var onPauseLocalRequested: (() -> Unit)? = null

    suspend fun handoffCurrentPlaybackToPeer(pauseLocal: Boolean = true): Boolean {
        if (_pairedPeer.value == null) return false
        val base = playbackSnapshotProvider?.invoke() ?: return false
        val handoffPayload = base.copy(
            action = "handoff",
            sentAtMs = System.currentTimeMillis(),
            isPlaying = true,
            autoPlay = true,
        )
        val ok = pushPlayback(handoffPayload)
        if (ok && pauseLocal) {
            onPauseLocalRequested?.invoke()
        }
        return ok
    }

    fun setLiveFollowEnabled(enabled: Boolean) {
        _liveFollowEnabled.value = enabled
    }

    fun setAutoPausePeerOnReceive(enabled: Boolean) {
        _autoPausePeerOnReceive.value = enabled
    }

    fun ensureServerStarted(): Result<LanSyncServerState> {
        val current = _state.value
        if (current.running && current.port > 0 && current.pin.isNotBlank() && serverSocket?.isClosed == false) {
            return Result.success(current)
        }
        return startServer()
    }

    fun startServer(): Result<LanSyncServerState> = runCatching {
        stopServerInternal(notifyPeer = false)
        val lanIp = findLocalIpv4Address() ?: "127.0.0.1"
        val pin = "%06d".format(random.nextInt(1_000_000))
        val ss = ServerSocket(0)
        ss.soTimeout = 1_500
        serverSocket = ss
        val runningState = LanSyncServerState(
            running = true,
            localIp = lanIp,
            port = ss.localPort,
            pin = pin,
            deviceId = deviceId,
            deviceName = deviceName,
            lastEventMessage = null,
        )
        _state.value = runningState

        startUdpDiscoveryResponder(lanIp, ss.localPort)

        acceptJob = scope.launch {
            while (isActive && !ss.isClosed) {
                val client = try {
                    ss.accept()
                } catch (_: Throwable) {
                    continue
                }
                launch {
                    handleClient(client, pin)
                }
            }
        }
        runningState
    }

    fun stopServer() {
        stopServerInternal(notifyPeer = true)
    }

    private fun stopServerInternal(notifyPeer: Boolean) {
        val prevPeer = _pairedPeer.value
        _pairedPeer.value = null
        if (notifyPeer && prevPeer != null) {
            scope.launch {
                runCatching {
                    rawHttpPost(prevPeer.ip, prevPeer.port, "/unpair?token=${prevPeer.pin}", "{}", timeoutMs = 3_000)
                }
            }
        }
        udpResponderJob?.cancel()
        udpResponderJob = null
        runCatching { udpResponderSocket?.close() }
        udpResponderSocket = null
        acceptJob?.cancel()
        acceptJob = null
        runCatching { serverSocket?.close() }
        serverSocket = null
        _state.value = LanSyncServerState(deviceId = deviceId, deviceName = deviceName)
    }

    suspend fun discoverPeers(listenMs: Long = 900L): List<DiscoveredLanPeer> = withContext(Dispatchers.IO) {
        val localIp = findLocalIpv4Address() ?: "127.0.0.1"
        val targets = computeBroadcastTargets(localIp)
        val probe = """{"type":"mussy_discover","version":2}""".toByteArray(Charsets.UTF_8)
        val found = LinkedHashMap<String, DiscoveredLanPeer>()

        runCatching {
            DatagramSocket().use { sock ->
                sock.broadcast = true
                sock.soTimeout = 130
                targets.forEach { addr ->
                    runCatching { sock.send(DatagramPacket(probe, probe.size, addr, LAN_DISCOVERY_UDP_PORT)) }
                }

                val clampedMs = listenMs.coerceIn(300L, 2_500L)
                val deadline = System.currentTimeMillis() + clampedMs
                var secondProbeSent = false
                val buf = ByteArray(2048)

                while (System.currentTimeMillis() < deadline) {
                    if (!secondProbeSent && deadline - System.currentTimeMillis() <= clampedMs / 2) {
                        secondProbeSent = true
                        targets.forEach { addr ->
                            runCatching { sock.send(DatagramPacket(probe, probe.size, addr, LAN_DISCOVERY_UDP_PORT)) }
                        }
                    }
                    try {
                        val packet = DatagramPacket(buf, buf.size)
                        sock.receive(packet)
                        val text = String(packet.data, packet.offset, packet.length, Charsets.UTF_8)
                        val obj = wireJson.parseToJsonElement(text) as? JsonObject ?: continue
                        if (obj["type"]?.jsonPrimitive?.contentOrNull != "mussy_lan_beacon") continue
                        val peerId = obj["deviceId"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                        if (peerId.isEmpty() || peerId == deviceId) continue
                        val port = obj["port"]?.jsonPrimitive?.intOrNull ?: 0
                        if (port <= 0) continue
                        val advIp = obj["ip"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
                        val resolvedIp = if (advIp.isNotEmpty() && advIp != "127.0.0.1" && isPrivateLanHost(advIp)) {
                            advIp
                        } else {
                            packet.address?.hostAddress.orEmpty()
                        }
                        if (!isPrivateLanHost(resolvedIp)) continue
                        found[peerId] = DiscoveredLanPeer(
                            deviceId = peerId,
                            deviceName = obj["deviceName"]?.jsonPrimitive?.contentOrNull?.trim()
                                ?.takeIf { it.isNotEmpty() } ?: "Mussy PC",
                            platform = obj["platform"]?.jsonPrimitive?.contentOrNull?.trim() ?: "desktop",
                            ip = resolvedIp,
                            port = port,
                        )
                    } catch (_: Exception) {
                        // read timeout slice
                    }
                }
            }
        }

        val list = found.values.sortedBy { it.deviceName }
        _discoveredPeers.value = list
        list
    }

    suspend fun pairByPin(
        pin: String,
        explicitHostOrUrl: String? = null,
    ): Result<LanPairResult> = withContext(Dispatchers.IO) {
        runCatching {
            val ourServer = ensureServerStarted().getOrThrow()
            val ourPlayback = playbackSnapshotProvider?.invoke()

            if (!explicitHostOrUrl.isNullOrBlank()) {
                val (host, port, token) = parsePeerTarget(explicitHostOrUrl, pin)
                require(isPrivateLanHost(host)) {
                    "Chỉ hỗ trợ kết nối trong mạng Wi-Fi nội bộ (LAN 192.168.x.x / 10.x.x.x)"
                }
                val cleanToken = token.trim()
                require(cleanToken.length >= 4) { "Vui lòng nhập đủ mã PIN 6 chữ số" }
                val res = attemptPairWithEndpoint(ourServer, host, port, cleanToken, ourPlayback).getOrThrow()
                _pairedPeer.value = res.pairedPeer
                _state.value = _state.value.copy(
                    lastEventMessage = "Đã kết nối tức thời với ${res.pairedPeer.deviceName}",
                )
                if (res.remotePlayback?.track != null && ourPlayback?.isPlaying != true) {
                    _incomingPlaybackEvents.tryEmit(res.remotePlayback.copy(action = "handoff"))
                }
                return@runCatching res
            }

            val cleanPin = pin.filter { it.isDigit() }
            require(cleanPin.length == 6) { "Vui lòng nhập đúng mã ghép đôi gồm 6 chữ số" }

            val peers = discoverPeers(listenMs = 1_000L)
            require(peers.isNotEmpty()) {
                "Không tìm thấy máy tính Mussy nào trên Wi-Fi. Hãy mở 'Kết nối ĐT' trên máy tính (hoặc quét mã QR)."
            }

            var sawForbidden = false
            for (peer in peers) {
                val attempt = attemptPairWithEndpoint(ourServer, peer.ip, peer.port, cleanPin, ourPlayback)
                if (attempt.isSuccess) {
                    val res = attempt.getOrThrow()
                    _pairedPeer.value = res.pairedPeer
                    _state.value = _state.value.copy(
                        lastEventMessage = "Đã kết nối tức thời với ${res.pairedPeer.deviceName}",
                    )
                    if (res.remotePlayback?.track != null && ourPlayback?.isPlaying != true) {
                        _incomingPlaybackEvents.tryEmit(res.remotePlayback.copy(action = "handoff"))
                    }
                    return@runCatching res
                }
                val errMsg = attempt.exceptionOrNull()?.message.orEmpty()
                if (errMsg.contains("403") || errMsg.contains("PIN")) {
                    sawForbidden = true
                }
            }

            if (sawForbidden) {
                error("Sai mã PIN 6 chữ số — hãy kiểm tra lại mã trên máy tính")
            } else {
                error("Tìm thấy máy tính nhưng không thể bắt tay (kiểm tra tường lửa Wi-Fi)")
            }
        }
    }

    suspend fun unpair() = withContext(Dispatchers.IO) {
        val peer = _pairedPeer.value
        _pairedPeer.value = null
        if (peer != null) {
            runCatching {
                rawHttpPost(peer.ip, peer.port, "/unpair?token=${peer.pin}", "{}", timeoutMs = 3_000)
            }
        }
    }

    suspend fun pushPlayback(payload: LanPlaybackSyncPayload): Boolean = withContext(Dispatchers.IO) {
        val peer = _pairedPeer.value ?: return@withContext false
        runCatching {
            val body = wireJson.encodeToString(payload)
            val (status, _) = rawHttpPost(peer.ip, peer.port, "/playback?token=${peer.pin}", body, timeoutMs = 4_000)
            status == 200
        }.getOrDefault(false)
    }

    suspend fun sendControl(command: String): Boolean = withContext(Dispatchers.IO) {
        val peer = _pairedPeer.value ?: return@withContext false
        runCatching {
            val body = buildJsonObject { put("command", command) }.toString()
            val (status, _) = rawHttpPost(peer.ip, peer.port, "/control?token=${peer.pin}", body, timeoutMs = 3_000)
            status == 200
        }.getOrDefault(false)
    }

    suspend fun twoWaySyncWithPairedPeer(): Result<SyncImportReport> = withContext(Dispatchers.IO) {
        runCatching {
            val peer = _pairedPeer.value ?: error("Chưa kết nối với thiết bị nào")
            val remoteJson = rawHttpGet(peer.ip, peer.port, "/sync?token=${peer.pin}")
            val report = syncManager.importBundleJson(remoteJson).getOrThrow()
            val mergedJson = syncManager.exportBundleJson()
            val (status, _) = rawHttpPost(peer.ip, peer.port, "/sync?token=${peer.pin}", mergedJson, timeoutMs = 12_000)
            require(status == 200) { "Thiết bị đích từ chối lưu đồng bộ (HTTP $status)" }
            report
        }
    }

    suspend fun pullFromPeer(
        hostOrUrl: String,
        pin: String,
    ): Result<SyncImportReport> = withContext(Dispatchers.IO) {
        runCatching {
            val (host, port, token) = parsePeerTarget(hostOrUrl, pin)
            require(isPrivateLanHost(host)) {
                "Chỉ hỗ trợ đồng bộ qua mạng Wi-Fi nội bộ (LAN 192.168.x.x / 10.x.x.x / 172.16–31.x.x)"
            }
            val rawJson = rawHttpGet(host, port, "/sync?token=$token")
            syncManager.importBundleJson(rawJson).getOrThrow()
        }
    }

    private fun attemptPairWithEndpoint(
        ourServer: LanSyncServerState,
        host: String,
        port: Int,
        remotePin: String,
        ourPlayback: LanPlaybackSyncPayload?,
    ): Result<LanPairResult> = runCatching {
        val reqBody = PairRequestBody(
            deviceId = deviceId,
            deviceName = deviceName,
            platform = "android",
            ip = ourServer.localIp,
            port = ourServer.port,
            pin = ourServer.pin,
            playback = ourPlayback,
        )
        val (status, respBody) = rawHttpPost(
            host = host,
            port = port,
            path = "/pair?token=$remotePin",
            bodyJson = wireJson.encodeToString(reqBody),
            timeoutMs = 5_000,
        )
        if (status == 403) error("Sai mã PIN 6 chữ số (HTTP 403)")
        require(status == 200) { "Thiết bị đích trả lỗi HTTP $status" }
        val parsed = wireJson.decodeFromString<PairResponseBody>(respBody)
        require(parsed.ok) { "Thiết bị đích từ chối ghép đôi" }
        LanPairResult(
            pairedPeer = PairedLanPeer(
                deviceId = parsed.deviceId.ifBlank { "peer-$host-$port" },
                deviceName = parsed.deviceName.ifBlank { "$host:$port" },
                platform = parsed.platform.ifBlank { "desktop" },
                ip = host,
                port = port,
                pin = remotePin,
                connectedAtMs = System.currentTimeMillis(),
            ),
            remotePlayback = parsed.playback,
        )
    }

    private fun startUdpDiscoveryResponder(localIp: String, httpPort: Int) {
        udpResponderJob?.cancel()
        runCatching { udpResponderSocket?.close() }
        val beaconBytes = buildJsonObject {
            put("type", "mussy_lan_beacon")
            put("version", 2)
            put("deviceId", deviceId)
            put("deviceName", deviceName)
            put("platform", "android")
            put("ip", localIp)
            put("port", httpPort)
        }.toString().toByteArray(Charsets.UTF_8)
        val targets = computeBroadcastTargets(localIp)

        udpResponderJob = scope.launch {
            val listener = runCatching {
                DatagramSocket(null).apply {
                    reuseAddress = true
                    broadcast = true
                    bind(InetSocketAddress(LAN_DISCOVERY_UDP_PORT))
                    soTimeout = 300
                }
            }.getOrNull()
            udpResponderSocket = listener
            val sender = if (listener == null) {
                runCatching { DatagramSocket().apply { broadcast = true } }.getOrNull()
            } else {
                null
            }

            var lastBroadcastAt = 0L
            val buf = ByteArray(1024)
            try {
                while (isActive) {
                    val now = System.currentTimeMillis()
                    if (now - lastBroadcastAt >= 2_000L) {
                        lastBroadcastAt = now
                        val outSock = listener ?: sender
                        if (outSock != null) {
                            targets.forEach { addr ->
                                runCatching {
                                    outSock.send(DatagramPacket(beaconBytes, beaconBytes.size, addr, LAN_DISCOVERY_UDP_PORT))
                                }
                            }
                        }
                    }
                    if (listener != null) {
                        try {
                            val packet = DatagramPacket(buf, buf.size)
                            listener.receive(packet)
                            val msg = String(packet.data, packet.offset, packet.length, Charsets.UTF_8)
                            if (msg.contains("mussy_discover")) {
                                runCatching {
                                    listener.send(DatagramPacket(beaconBytes, beaconBytes.size, packet.address, packet.port))
                                }
                            }
                        } catch (_: Exception) {
                            // timeout tick
                        }
                    } else {
                        kotlinx.coroutines.delay(300L)
                    }
                }
            } finally {
                runCatching { sender?.close() }
                runCatching { listener?.close() }
            }
        }
    }

    private suspend fun handleClient(socket: Socket, expectedPin: String) {
        socket.use { sock ->
            sock.soTimeout = 10_000
            val remoteIp = sock.inetAddress?.hostAddress
            val input = BufferedInputStream(sock.getInputStream())
            val output = sock.getOutputStream()

            val headerBytes = readUntilCrlfCrlf(input) ?: return
            val headerText = headerBytes.toString(Charsets.UTF_8)
            val lines = headerText.split("\r\n")
            val requestLine = lines.firstOrNull()?.split(" ") ?: return
            if (requestLine.size < 2) return
            val method = requestLine[0].uppercase()
            val rawTarget = requestLine[1]

            val contentLength = lines.drop(1)
                .firstOrNull { it.startsWith("Content-Length:", ignoreCase = true) }
                ?.substringAfter(":")
                ?.trim()
                ?.toIntOrNull()
                ?.coerceIn(0, MAX_SYNC_BODY_BYTES)
                ?: 0

            val path = rawTarget.substringBefore("?")
            val query = rawTarget.substringAfter("?", "")
            val token = query.split("&")
                .mapNotNull { kv ->
                    val idx = kv.indexOf('=')
                    if (idx > 0) kv.substring(0, idx) to kv.substring(idx + 1) else null
                }
                .firstOrNull { it.first == "token" }
                ?.second
                .orEmpty()

            if (method == "OPTIONS") {
                writeHttpResponse(output, 204, "text/plain", ByteArray(0))
                return
            }

            if (method == "GET" && (path == "/" || path == "/index.html")) {
                val html = buildWebPortalHtml(expectedPin)
                writeHttpResponse(output, 200, "text/html; charset=utf-8", html.toByteArray(Charsets.UTF_8))
                return
            }

            if (method == "GET" && path == "/info") {
                val cur = _state.value
                val info = buildJsonObject {
                    put("type", "mussy_lan_info")
                    put("version", 2)
                    put("deviceId", deviceId)
                    put("deviceName", deviceName)
                    put("platform", "android")
                    put("ip", cur.localIp)
                    put("port", cur.port)
                }.toString()
                writeHttpResponse(output, 200, "application/json; charset=utf-8", info.toByteArray(Charsets.UTF_8))
                return
            }

            if (token != expectedPin) {
                writeHttpResponse(
                    output,
                    403,
                    "application/json; charset=utf-8",
                    """{"error":"Invalid PIN token"}""".toByteArray(Charsets.UTF_8),
                )
                return
            }

            when {
                method == "GET" && path == "/sync" -> {
                    val payload = syncManager.exportBundleJson().toByteArray(Charsets.UTF_8)
                    writeHttpResponse(
                        output,
                        200,
                        "application/json; charset=utf-8",
                        payload,
                        extraHeaders = listOf("Content-Disposition: attachment; filename=\"mussy-sync.json\""),
                    )
                    _state.value = _state.value.copy(lastEventMessage = "Thiết bị LAN đã tải xuống gói đồng bộ")
                }

                method == "POST" && path == "/sync" -> {
                    val body = readExactBytes(input, contentLength)
                    val result = syncManager.importBundleJson(body.toString(Charsets.UTF_8))
                    result.onSuccess { report ->
                        val resp = """{"ok":true,"imported":${report.totalItems}}"""
                        writeHttpResponse(output, 200, "application/json; charset=utf-8", resp.toByteArray(Charsets.UTF_8))
                        _state.value = _state.value.copy(
                            lastEventMessage = "Đã nhận & gộp ${report.totalItems} mục từ thiết bị LAN",
                        )
                    }.onFailure { err ->
                        val resp = """{"ok":false,"error":"${err.message?.replace("\"", "'") ?: "Invalid JSON"}"}"""
                        writeHttpResponse(output, 400, "application/json; charset=utf-8", resp.toByteArray(Charsets.UTF_8))
                    }
                }

                method == "POST" && path == "/pair" -> {
                    val bodyText = readExactBytes(input, contentLength.coerceAtMost(MAX_PLAYBACK_BODY_BYTES))
                        .toString(Charsets.UTF_8)
                    val parsed = runCatching { wireJson.decodeFromString<PairRequestBody>(bodyText) }.getOrNull()
                    if (parsed == null) {
                        writeHttpResponse(output, 400, "application/json; charset=utf-8", """{"ok":false,"error":"Invalid pair body"}""".toByteArray())
                        return
                    }
                    val peerIp = when {
                        parsed.ip.isNotBlank() && parsed.ip != "127.0.0.1" && isPrivateLanHost(parsed.ip) -> parsed.ip.trim()
                        !remoteIp.isNullOrBlank() && isPrivateLanHost(remoteIp) -> remoteIp
                        else -> parsed.ip.trim()
                    }
                    if (!isPrivateLanHost(peerIp) || parsed.port <= 0 || parsed.pin.isBlank()) {
                        writeHttpResponse(output, 400, "application/json; charset=utf-8", """{"ok":false,"error":"Invalid peer endpoint"}""".toByteArray())
                        return
                    }

                    val paired = PairedLanPeer(
                        deviceId = parsed.deviceId,
                        deviceName = parsed.deviceName.ifBlank { "Mussy PC" },
                        platform = parsed.platform.ifBlank { "desktop" },
                        ip = peerIp,
                        port = parsed.port,
                        pin = parsed.pin.trim(),
                        connectedAtMs = System.currentTimeMillis(),
                    )
                    _pairedPeer.value = paired
                    _state.value = _state.value.copy(
                        lastEventMessage = "Đã kết nối tức thời với ${paired.deviceName}",
                    )

                    val ourPlayback = playbackSnapshotProvider?.invoke()
                    val resp = PairResponseBody(
                        ok = true,
                        deviceId = deviceId,
                        deviceName = deviceName,
                        platform = "android",
                        playback = ourPlayback,
                    )
                    writeHttpResponse(
                        output,
                        200,
                        "application/json; charset=utf-8",
                        wireJson.encodeToString(resp).toByteArray(Charsets.UTF_8),
                    )
                    parsed.playback?.let { pb ->
                        _incomingPlaybackEvents.tryEmit(pb)
                    }
                }

                method == "POST" && path == "/unpair" -> {
                    _pairedPeer.value = null
                    _state.value = _state.value.copy(lastEventMessage = "Thiết bị đã ngắt kết nối LAN")
                    writeHttpResponse(output, 200, "application/json; charset=utf-8", """{"ok":true}""".toByteArray())
                }

                method == "POST" && path == "/playback" -> {
                    val bodyText = readExactBytes(input, contentLength.coerceAtMost(MAX_PLAYBACK_BODY_BYTES))
                        .toString(Charsets.UTF_8)
                    val parsed = runCatching { wireJson.decodeFromString<LanPlaybackSyncPayload>(bodyText) }.getOrNull()
                    if (parsed == null) {
                        writeHttpResponse(output, 400, "application/json; charset=utf-8", """{"ok":false,"error":"Invalid playback payload"}""".toByteArray())
                        return
                    }
                    writeHttpResponse(output, 200, "application/json; charset=utf-8", """{"ok":true}""".toByteArray())
                    _incomingPlaybackEvents.tryEmit(parsed)
                }

                method == "POST" && path == "/control" -> {
                    val bodyText = readExactBytes(input, contentLength.coerceAtMost(8192)).toString(Charsets.UTF_8)
                    val cmd = runCatching {
                        (wireJson.parseToJsonElement(bodyText) as? JsonObject)
                            ?.get("command")?.let { it as? JsonPrimitive }?.contentOrNull
                    }.getOrNull()
                    if (cmd.isNullOrBlank()) {
                        writeHttpResponse(output, 400, "application/json; charset=utf-8", """{"ok":false,"error":"Missing command"}""".toByteArray())
                        return
                    }
                    writeHttpResponse(output, 200, "application/json; charset=utf-8", """{"ok":true}""".toByteArray())
                    _incomingControlEvents.tryEmit(cmd)
                }

                else -> {
                    writeHttpResponse(output, 404, "text/plain", "Not Found".toByteArray())
                }
            }
        }
    }

    private fun rawHttpGet(host: String, port: Int, path: String): String {
        Socket().use { sock ->
            sock.connect(InetSocketAddress(host, port), 5_000)
            sock.soTimeout = 12_000
            val req = "GET $path HTTP/1.1\r\nHost: $host:$port\r\nConnection: close\r\n\r\n"
            sock.getOutputStream().write(req.toByteArray(Charsets.UTF_8))
            sock.getOutputStream().flush()
            val all = sock.getInputStream().readBytes()
            val text = all.toString(Charsets.UTF_8)
            val sepIdx = text.indexOf("\r\n\r\n")
            require(sepIdx > 0) { "Phản hồi LAN không hợp lệ" }
            val statusLine = text.substring(0, text.indexOf("\r\n"))
            require(statusLine.contains(" 200 ")) { "Thiết bị từ chối kết nối ($statusLine)" }
            return text.substring(sepIdx + 4)
        }
    }

    private fun rawHttpPost(
        host: String,
        port: Int,
        path: String,
        bodyJson: String,
        timeoutMs: Int = 8_000,
    ): Pair<Int, String> {
        val bytes = bodyJson.toByteArray(Charsets.UTF_8)
        Socket().use { sock ->
            sock.connect(InetSocketAddress(host, port), timeoutMs.coerceAtMost(5_000))
            sock.soTimeout = timeoutMs
            val header = buildString {
                append("POST $path HTTP/1.1\r\n")
                append("Host: $host:$port\r\n")
                append("Content-Type: application/json; charset=utf-8\r\n")
                append("Content-Length: ${bytes.size}\r\n")
                append("Connection: close\r\n\r\n")
            }
            val out = sock.getOutputStream()
            out.write(header.toByteArray(Charsets.UTF_8))
            out.write(bytes)
            out.flush()
            val all = sock.getInputStream().readBytes()
            val text = all.toString(Charsets.UTF_8)
            val sepIdx = text.indexOf("\r\n\r\n")
            if (sepIdx <= 0) return 0 to ""
            val statusLine = text.substring(0, text.indexOf("\r\n"))
            val code = statusLine.split(" ").getOrNull(1)?.toIntOrNull() ?: 0
            return code to text.substring(sepIdx + 4)
        }
    }

    private fun readUntilCrlfCrlf(input: BufferedInputStream): ByteArray? {
        val buf = ByteArrayOutputStream()
        var matched = 0
        while (buf.size() < 16_384) {
            val b = input.read()
            if (b == -1) return null
            buf.write(b)
            matched = when (matched) {
                0 -> if (b == '\r'.code) 1 else 0
                1 -> if (b == '\n'.code) 2 else if (b == '\r'.code) 1 else 0
                2 -> if (b == '\r'.code) 3 else 0
                3 -> if (b == '\n'.code) 4 else if (b == '\r'.code) 1 else 0
                else -> 0
            }
            if (matched == 4) return buf.toByteArray()
        }
        return null
    }

    private fun readExactBytes(input: BufferedInputStream, length: Int): ByteArray {
        if (length <= 0) return ByteArray(0)
        val out = ByteArray(length)
        var offset = 0
        while (offset < length) {
            val n = input.read(out, offset, length - offset)
            if (n <= 0) break
            offset += n
        }
        return if (offset == length) out else out.copyOf(offset)
    }

    private fun writeHttpResponse(
        output: java.io.OutputStream,
        status: Int,
        contentType: String,
        body: ByteArray,
        extraHeaders: List<String> = emptyList(),
    ) {
        val statusText = when (status) {
            200 -> "OK"
            204 -> "No Content"
            400 -> "Bad Request"
            403 -> "Forbidden"
            else -> "Not Found"
        }
        val headers = buildString {
            append("HTTP/1.1 $status $statusText\r\n")
            append("Content-Type: $contentType\r\n")
            append("Content-Length: ${body.size}\r\n")
            append("Access-Control-Allow-Origin: *\r\n")
            append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n")
            append("Access-Control-Allow-Headers: Content-Type\r\n")
            extraHeaders.forEach { append("$it\r\n") }
            append("Connection: close\r\n\r\n")
        }
        output.write(headers.toByteArray(Charsets.UTF_8))
        if (body.isNotEmpty()) output.write(body)
        output.flush()
    }

    private fun buildWebPortalHtml(pin: String): String = """
        <!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Mussy LAN Sync</title>
        <style>
          body{margin:0;background:#111114;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px}
          .card{max-width:440px;width:100%;background:#1a1a1f;border:1px solid #2c2c34;border-radius:18px;padding:24px}
          h1{margin:0 0 6px;font-size:20px;color:#ff6b3d}p{margin:0 0 18px;color:#a1a1aa;font-size:13.5px;line-height:1.5}
          .btn{display:block;width:100%;padding:12px 16px;border-radius:11px;border:none;font-weight:600;font-size:14px;cursor:pointer;margin-bottom:10px;text-align:center;text-decoration:none;box-sizing:border-box}
          .pri{background:#ff6b3d;color:#fff}.sec{background:#26262e;color:#f5f5f7;border:1px solid #353540}
          #status{font-size:13px;color:#ff6b3d;margin-top:8px;min-height:18px}
        </style></head><body><div class="card">
        <h1>Mussy Wi-Fi LAN Sync</h1>
        <p>Đồng bộ trực tiếp Thư viện, Playlist, Sound Studio DSP và Cài đặt giữa Windows PC & Android qua Wi-Fi nội bộ.</p>
        <a class="btn pri" href="/sync?token=$pin" download="mussy-sync.json">Tải về .mussy-sync.json từ Android</a>
        <label class="btn sec">Gửi file .mussy-sync.json lên Android<input id="f" type="file" accept=".json" style="display:none"></label>
        <div id="status"></div>
        <script>
        document.getElementById('f').onchange=async(e)=>{
          const file=e.target.files[0]; if(!file)return;
          const st=document.getElementById('status'); st.textContent='Đang đồng bộ...';
          const text=await file.text();
          const res=await fetch('/sync?token=$pin',{method:'POST',headers:{'Content-Type':'application/json'},body:text});
          const data=await res.json();
          st.textContent=data.ok?('Hoàn tất! Đã đồng bộ '+data.imported+' mục vào Mussy Android.'):('Lỗi: '+(data.error||res.status));
        };
        </script></div></body></html>
    """.trimIndent()

    companion object {
        private const val MAX_SYNC_BODY_BYTES = 16 * 1024 * 1024
        private const val MAX_PLAYBACK_BODY_BYTES = 256 * 1024
        const val LAN_DISCOVERY_UDP_PORT = 45679

        private fun buildFriendlyDeviceName(): String {
            val brand = runCatching { Build.MANUFACTURER.orEmpty().trim() }.getOrDefault("")
            val model = runCatching { Build.MODEL.orEmpty().trim() }.getOrDefault("")
            if (model.isBlank()) return "Mussy Android"
            return if (brand.isNotBlank() && !model.startsWith(brand, ignoreCase = true)) {
                "${brand.replaceFirstChar { it.uppercase() }} $model"
            } else {
                model
            }
        }

        private fun computeBroadcastTargets(localIp: String): List<InetAddress> {
            val out = mutableListOf<InetAddress>()
            runCatching { out += InetAddress.getByName("255.255.255.255") }
            val parts = localIp.split(".")
            if (parts.size == 4 && parts[0] != "127") {
                runCatching {
                    val bcast = InetAddress.getByName("${parts[0]}.${parts[1]}.${parts[2]}.255")
                    if (bcast !in out) out += bcast
                }
            }
            return out
        }

        fun findLocalIpv4Address(): String? {
            return runCatching {
                val interfaces = NetworkInterface.getNetworkInterfaces() ?: return null
                var fallback: String? = null
                while (interfaces.hasMoreElements()) {
                    val nif = interfaces.nextElement()
                    if (!nif.isUp || nif.isLoopback) continue
                    val addrs = nif.inetAddresses
                    while (addrs.hasMoreElements()) {
                        val addr = addrs.nextElement()
                        if (addr is Inet4Address && !addr.isLoopbackAddress) {
                            val ip = addr.hostAddress ?: continue
                            if (ip.startsWith("192.168.")) return ip
                            if (fallback == null && isPrivateLanHost(ip)) fallback = ip
                        }
                    }
                }
                fallback
            }.getOrNull()
        }

        fun isPrivateLanHost(host: String): Boolean {
            val trimmed = host.trim().removePrefix("[").removeSuffix("]")
            if (trimmed.equals("localhost", ignoreCase = true) || trimmed == "127.0.0.1") return true
            val parts = trimmed.split(".")
            if (parts.size != 4) return false
            val nums = parts.map { it.toIntOrNull() ?: return false }
            if (nums.any { it !in 0..255 }) return false
            return when {
                nums[0] == 10 -> true
                nums[0] == 172 && nums[1] in 16..31 -> true
                nums[0] == 192 && nums[1] == 168 -> true
                nums[0] == 127 -> true
                else -> runCatching { InetAddress.getByName(trimmed).isSiteLocalAddress }.getOrDefault(false)
            }
        }

        fun parsePeerTarget(hostOrUrl: String, fallbackPin: String): Triple<String, Int, String> {
            val cleaned = hostOrUrl.trim()
            if (
                cleaned.startsWith("http://", ignoreCase = true) ||
                cleaned.startsWith("https://", ignoreCase = true) ||
                cleaned.startsWith("mussy://", ignoreCase = true)
            ) {
                val normalized = if (cleaned.startsWith("mussy://", ignoreCase = true)) {
                    "http://" + cleaned.substring(8)
                } else {
                    cleaned
                }
                val uri = URI(normalized)
                val queryMap = uri.rawQuery.orEmpty().split("&")
                    .mapNotNull { kv ->
                        val idx = kv.indexOf('=')
                        if (idx > 0) kv.substring(0, idx) to kv.substring(idx + 1) else null
                    }
                    .toMap()
                val host = queryMap["ip"]?.takeIf { it.isNotBlank() } ?: uri.host ?: error("Thiếu địa chỉ IP")
                val port = queryMap["port"]?.toIntOrNull() ?: if (uri.port > 0) uri.port else 80
                val queryPin = queryMap["token"] ?: queryMap["pin"] ?: ""
                return Triple(host, port, queryPin.ifBlank { fallbackPin.trim() })
            }
            val host = cleaned.substringBefore(":").trim()
            val port = cleaned.substringAfter(":", "").trim().toIntOrNull()
                ?: error("Vui lòng nhập dạng IP:Cổng (VD: 192.168.1.10:43210)")
            return Triple(host, port, fallbackPin.trim())
        }
    }
}
