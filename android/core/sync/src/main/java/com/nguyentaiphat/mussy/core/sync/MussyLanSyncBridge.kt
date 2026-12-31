package com.nguyentaiphat.mussy.core.sync

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import java.security.SecureRandom
import javax.inject.Inject
import javax.inject.Singleton

data class LanSyncServerState(
    val running: Boolean = false,
    val localIp: String = "",
    val port: Int = 0,
    val pin: String = "",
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

/**
 * Ephemeral local Wi-Fi HTTP/1.1 sync bridge between Mussy Android and Mussy Desktop / other phones.
 * - Strictly binds & connects only on RFC-1918 LAN / loopback addresses.
 * - Protected by a fresh 6-digit PIN per session.
 * - Serves a built-in dark Mussy Web Sync Portal at `/` so any Windows/Mac browser on the same Wi-Fi
 *   can download or upload `.mussy-sync.json` in one click.
 */
@Singleton
class MussyLanSyncBridge @Inject constructor(
    private val syncManager: MussySyncManager,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val random = SecureRandom()
    private var serverSocket: ServerSocket? = null
    private var acceptJob: Job? = null

    private val _state = MutableStateFlow(LanSyncServerState())
    val state: StateFlow<LanSyncServerState> = _state.asStateFlow()

    fun startServer(): Result<LanSyncServerState> = runCatching {
        stopServer()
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
            lastEventMessage = null,
        )
        _state.value = runningState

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
        acceptJob?.cancel()
        acceptJob = null
        runCatching { serverSocket?.close() }
        serverSocket = null
        _state.value = LanSyncServerState()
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

    private suspend fun handleClient(socket: Socket, expectedPin: String) {
        socket.use { sock ->
            sock.soTimeout = 10_000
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

            if (path == "/" || path == "/index.html") {
                val html = buildWebPortalHtml(expectedPin)
                writeHttpResponse(output, 200, "text/html; charset=utf-8", html.toByteArray(Charsets.UTF_8))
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
            if (cleaned.startsWith("http://", ignoreCase = true) || cleaned.startsWith("https://", ignoreCase = true)) {
                val uri = URI(cleaned)
                val host = uri.host ?: error("Thiếu địa chỉ IP")
                val port = if (uri.port > 0) uri.port else 80
                val queryPin = uri.rawQuery.orEmpty().split("&")
                    .firstOrNull { it.startsWith("token=") }
                    ?.substringAfter("=")
                    .orEmpty()
                return Triple(host, port, queryPin.ifBlank { fallbackPin.trim() })
            }
            val host = cleaned.substringBefore(":").trim()
            val port = cleaned.substringAfter(":", "").trim().toIntOrNull()
                ?: error("Vui lòng nhập dạng IP:Cổng (VD: 192.168.1.10:43210)")
            return Triple(host, port, fallbackPin.trim())
        }
    }
}
