package com.nguyentaiphat.mussy.feature.home

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import android.view.TextureView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.nguyentaiphat.mussy.core.designsystem.theme.LocalMussyColors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight zero-dependency Camera2 + ZXing in-app QR scanner for instant Mussy Connect pairing.
 * Assumes CAMERA runtime permission has already been granted by the caller.
 */
@Composable
internal fun QrScannerDialog(
    isEn: Boolean,
    onQrDetected: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalMussyColors.current
    val context = LocalContext.current
    var cameraError by remember { mutableStateOf<String?>(null) }

    val controller = remember {
        Camera2QrController(
            context = context,
            onDetected = onQrDetected,
            onError = { cameraError = it },
        )
    }

    DisposableEffect(controller) {
        onDispose {
            controller.release()
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnClickOutside = false,
        ),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black),
        ) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    TextureView(ctx).apply {
                        surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                            override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
                                controller.start(st)
                            }
                            override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) = Unit
                            override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
                                controller.release()
                                return true
                            }
                            override fun onSurfaceTextureUpdated(st: SurfaceTexture) = Unit
                        }
                    }
                },
            )

            // Scrim & orange viewfinder reticle
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(248.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .border(1.5.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(22.dp)),
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val stroke = 5.dp.toPx()
                        val corner = 34.dp.toPx()
                        val accent = Color(0xFFFF6B3D)
                        val w = size.width
                        val h = size.height
                        // Top-left
                        drawLine(accent, Offset(0f, corner), Offset(0f, 0f), stroke, StrokeCap.Round)
                        drawLine(accent, Offset(0f, 0f), Offset(corner, 0f), stroke, StrokeCap.Round)
                        // Top-right
                        drawLine(accent, Offset(w - corner, 0f), Offset(w, 0f), stroke, StrokeCap.Round)
                        drawLine(accent, Offset(w, 0f), Offset(w, corner), stroke, StrokeCap.Round)
                        // Bottom-left
                        drawLine(accent, Offset(0f, h - corner), Offset(0f, h), stroke, StrokeCap.Round)
                        drawLine(accent, Offset(0f, h), Offset(corner, h), stroke, StrokeCap.Round)
                        // Bottom-right
                        drawLine(accent, Offset(w - corner, h), Offset(w, h), stroke, StrokeCap.Round)
                        drawLine(accent, Offset(w, h - corner), Offset(w, h), stroke, StrokeCap.Round)
                    }
                }
            }

            // Top bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.55f))
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.QrCodeScanner,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = if (isEn) "Scan Mussy PC QR Code" else "Quét mã QR trên Mussy PC",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = Color.White,
                    )
                }

                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.6f))
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Đóng",
                        tint = Color.White,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            // Bottom helper caption / error
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 42.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = cameraError ?: if (isEn) {
                        "Point camera at the QR code in Mussy Desktop → Connect to pair & continue playback instantly."
                    } else {
                        "Đưa camera vào mã QR trên Mussy Windows → Kết nối ĐT để ghép đôi và phát tiếp tức thì."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = if (cameraError != null) Color(0xFFFF7A7A) else Color.White.copy(alpha = 0.9f),
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.Black.copy(alpha = 0.62f))
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                )
                Spacer(Modifier.height(8.dp))
            }
        }
    }
}

private class Camera2QrController(
    private val context: Context,
    private val onDetected: (String) -> Unit,
    private val onError: (String) -> Unit,
) {
    private val handled = AtomicBoolean(false)
    private val released = AtomicBoolean(false)
    private val mainHandler = Handler(context.mainLooper)
    private var bgThread: HandlerThread? = null
    private var bgHandler: Handler? = null
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var imageReader: ImageReader? = null
    private var lastDecodeMs = 0L

    private val reader = MultiFormatReader().apply {
        setHints(
            mapOf(
                DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
                DecodeHintType.TRY_HARDER to true,
            ),
        )
    }

    @SuppressLint("MissingPermission")
    fun start(surfaceTexture: SurfaceTexture) {
        if (released.get()) return
        try {
            val thread = HandlerThread("MussyQrCamera").also { it.start() }
            val handler = Handler(thread.looper)
            bgThread = thread
            bgHandler = handler

            val manager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val cameraId = manager.cameraIdList.firstOrNull { id ->
                val chars = manager.getCameraCharacteristics(id)
                chars.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
            } ?: manager.cameraIdList.firstOrNull()

            if (cameraId == null) {
                mainHandler.post { onError("Không tìm thấy camera trên thiết bị này") }
                return
            }

            manager.openCamera(
                cameraId,
                object : CameraDevice.StateCallback() {
                    override fun onOpened(device: CameraDevice) {
                        if (released.get()) {
                            runCatching { device.close() }
                            return
                        }
                        cameraDevice = device
                        createPreviewSession(device, surfaceTexture, handler)
                    }

                    override fun onDisconnected(device: CameraDevice) {
                        runCatching { device.close() }
                    }

                    override fun onError(device: CameraDevice, error: Int) {
                        runCatching { device.close() }
                        mainHandler.post { onError("Không mở được camera (mã lỗi $error)") }
                    }
                },
                handler,
            )
        } catch (e: Exception) {
            mainHandler.post { onError("Lỗi khởi tạo camera: ${e.localizedMessage ?: "Không rõ"}") }
        }
    }

    private fun createPreviewSession(
        device: CameraDevice,
        surfaceTexture: SurfaceTexture,
        handler: Handler,
    ) {
        try {
            surfaceTexture.setDefaultBufferSize(1280, 720)
            val previewSurface = Surface(surfaceTexture)
            val readerInstance = ImageReader.newInstance(640, 480, ImageFormat.YUV_420_888, 2)
            imageReader = readerInstance

            readerInstance.setOnImageAvailableListener({ ir ->
                val image = ir.acquireLatestImage() ?: return@setOnImageAvailableListener
                try {
                    val now = System.currentTimeMillis()
                    if (handled.get() || now - lastDecodeMs < 110L) return@setOnImageAvailableListener
                    lastDecodeMs = now

                    val yPlane = image.planes[0]
                    val yBuffer = yPlane.buffer
                    val rowStride = yPlane.rowStride
                    val w = image.width
                    val h = image.height
                    val yData = ByteArray(w * h)
                    if (rowStride == w) {
                        yBuffer.get(yData, 0, w * h)
                    } else {
                        val rowBytes = ByteArray(rowStride)
                        for (row in 0 until h) {
                            val remaining = yBuffer.remaining()
                            if (remaining <= 0) break
                            val copyLen = minOf(rowStride, remaining)
                            yBuffer.get(rowBytes, 0, copyLen)
                            System.arraycopy(rowBytes, 0, yData, row * w, minOf(w, copyLen))
                        }
                    }

                    val source = PlanarYUVLuminanceSource(yData, w, h, 0, 0, w, h, false)
                    val bitmap = BinaryBitmap(HybridBinarizer(source))
                    val result = runCatching { reader.decodeWithState(bitmap) }.getOrNull()
                    reader.reset()

                    val text = result?.text?.trim().orEmpty()
                    if (
                        text.isNotEmpty() &&
                        (text.contains("token=") || text.startsWith("mussy://", ignoreCase = true) || text.startsWith("http://", ignoreCase = true))
                    ) {
                        if (handled.compareAndSet(false, true)) {
                            mainHandler.post { onDetected(text) }
                        }
                    }
                } finally {
                    image.close()
                }
            }, handler)

            val requestBuilder = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                addTarget(previewSurface)
                addTarget(readerInstance.surface)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
            }

            @Suppress("DEPRECATION")
            device.createCaptureSession(
                listOf(previewSurface, readerInstance.surface),
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(session: CameraCaptureSession) {
                        if (released.get()) {
                            runCatching { session.close() }
                            return
                        }
                        captureSession = session
                        runCatching {
                            session.setRepeatingRequest(requestBuilder.build(), null, handler)
                        }
                    }

                    override fun onConfigureFailed(session: CameraCaptureSession) {
                        mainHandler.post { onError("Cấu hình khung hình camera thất bại") }
                    }
                },
                handler,
            )
        } catch (e: Exception) {
            mainHandler.post { onError("Lỗi phiên camera: ${e.localizedMessage ?: "Không rõ"}") }
        }
    }

    fun release() {
        if (!released.compareAndSet(false, true)) return
        runCatching { captureSession?.close() }
        captureSession = null
        runCatching { cameraDevice?.close() }
        cameraDevice = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching { bgThread?.quitSafely() }
        bgThread = null
        bgHandler = null
    }
}
