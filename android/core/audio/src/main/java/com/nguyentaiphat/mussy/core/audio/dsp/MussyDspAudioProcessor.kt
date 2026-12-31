package com.nguyentaiphat.mussy.core.audio.dsp

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import com.nguyentaiphat.mussy.core.model.DspSettings
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicReference
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.roundToInt

/**
 * Lock-free Media3 [AudioProcessor] applying Mussy's real-time [DspChain] directly to ExoPlayer's
 * decoded stereo PCM stream with zero-overhead bit-exact bypass when DSP is flat/off.
 */
@OptIn(UnstableApi::class)
@Singleton
class MussyDspAudioProcessor @Inject constructor() : BaseAudioProcessor() {

    private val desiredSettings = AtomicReference(DspSettings())
    private var appliedSettings: DspSettings = DspSettings()
    private var chain: DspChain? = null

    fun updateSettings(settings: DspSettings) {
        desiredSettings.set(settings)
    }

    fun currentSettings(): DspSettings = desiredSettings.get()

    override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
        val supportedEncoding = inputAudioFormat.encoding == C.ENCODING_PCM_16BIT ||
            inputAudioFormat.encoding == C.ENCODING_PCM_FLOAT
        if (!supportedEncoding || (inputAudioFormat.channelCount != 1 && inputAudioFormat.channelCount != 2)) {
            chain = null
            return AudioFormat.NOT_SET
        }
        val created = DspChain(inputAudioFormat.sampleRate).also {
            val snap = desiredSettings.get()
            appliedSettings = snap
            it.updateSettings(snap)
        }
        chain = created
        return inputAudioFormat
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return

        val dsp = chain
        val latest = desiredSettings.get()
        if (dsp != null && latest != appliedSettings) {
            appliedSettings = latest
            dsp.updateSettings(latest)
        }

        val out = replaceOutputBuffer(remaining)
        if (dsp == null || dsp.canBypass()) {
            // Bit-exact zero-overhead bypass
            out.put(inputBuffer)
            out.flip()
            return
        }

        val channels = inputAudioFormat.channelCount
        when (inputAudioFormat.encoding) {
            C.ENCODING_PCM_16BIT -> processPcm16(inputBuffer, out, dsp, channels)
            C.ENCODING_PCM_FLOAT -> processPcmFloat(inputBuffer, out, dsp, channels)
            else -> out.put(inputBuffer)
        }
        out.flip()
    }

    private fun processPcm16(
        input: ByteBuffer,
        output: ByteBuffer,
        dsp: DspChain,
        channels: Int,
    ) {
        val bytesPerFrame = channels * 2
        val frameCount = input.remaining() / bytesPerFrame
        if (channels == 2) {
            repeat(frameCount) {
                val l = input.short / 32768f
                val r = input.short / 32768f
                dsp.processFrame(l, r)
                output.putShort(floatToPcm16(dsp.outL))
                output.putShort(floatToPcm16(dsp.outR))
            }
        } else {
            repeat(frameCount) {
                val m = input.short / 32768f
                dsp.processFrame(m, m)
                output.putShort(floatToPcm16(0.5f * (dsp.outL + dsp.outR)))
            }
        }
        // Copy any trailing partial byte cleanly
        while (input.hasRemaining()) {
            output.put(input.get())
        }
    }

    private fun processPcmFloat(
        input: ByteBuffer,
        output: ByteBuffer,
        dsp: DspChain,
        channels: Int,
    ) {
        val bytesPerFrame = channels * 4
        val frameCount = input.remaining() / bytesPerFrame
        if (channels == 2) {
            repeat(frameCount) {
                val l = input.float
                val r = input.float
                dsp.processFrame(l, r)
                output.putFloat(dsp.outL)
                output.putFloat(dsp.outR)
            }
        } else {
            repeat(frameCount) {
                val m = input.float
                dsp.processFrame(m, m)
                output.putFloat(0.5f * (dsp.outL + dsp.outR))
            }
        }
        while (input.hasRemaining()) {
            output.put(input.get())
        }
    }

    override fun onFlush() {
        chain?.resetTails()
    }

    override fun onReset() {
        chain?.resetTails()
        chain = null
    }

    private fun floatToPcm16(sample: Float): Short {
        val scaled = (sample.coerceIn(-1f, 1f) * 32767f).roundToInt()
        return scaled.coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
    }
}
