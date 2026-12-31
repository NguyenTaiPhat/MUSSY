package com.nguyentaiphat.mussy.core.sync

import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.text.Normalizer
import java.util.Locale

data class QrMatrix(
    val size: Int,
    val bits: BooleanArray,
) {
    fun get(row: Int, col: Int): Boolean =
        row in 0 until size && col in 0 until size && bits[row * size + col]
}

/**
 * 1:1 Kotlin port of Mussy Desktop `src/lib/utils/vietqr.ts`.
 * Generates standard NAPAS VietQR EMVCo payloads scannable by all Vietnamese banking apps.
 */
object VietQrGenerator {
    const val TPBANK_BIN = "970423"
    const val ACCOUNT_NUMBER = "10005025333"
    const val ACCOUNT_DISPLAY = "1000 5025 333"
    const val ACCOUNT_HOLDER = "NGUYEN TAI PHAT"
    const val BANK_NAME = "TPBank"

    private val DIACRITICS_REGEX = Regex("\\p{InCombiningDiacriticalMarks}+")
    private val NON_ALNUM_SPACE = Regex("[^A-Za-z0-9 ]")

    fun buildVietQrPayload(
        bankBin: String = TPBANK_BIN,
        accountNumber: String = ACCOUNT_NUMBER,
        amount: Long? = null,
        description: String? = "Ung ho Mussy",
    ): String {
        val isDynamic = amount != null && amount > 0L
        val beneficiary = tlv("00", bankBin) + tlv("01", accountNumber)
        val merchantAccount = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA")

        val sb = StringBuilder()
        sb.append(tlv("00", "01"))
        sb.append(tlv("01", if (isDynamic) "12" else "11"))
        sb.append(tlv("38", merchantAccount))
        sb.append(tlv("53", "704"))

        if (isDynamic) {
            sb.append(tlv("54", amount.toString()))
        }

        sb.append(tlv("58", "VN"))

        val cleanDesc = description
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?.let { raw ->
                Normalizer.normalize(raw, Normalizer.Form.NFD)
                    .replace(DIACRITICS_REGEX, "")
                    .replace('đ', 'd')
                    .replace('Đ', 'D')
                    .replace(NON_ALNUM_SPACE, "")
                    .trim()
                    .take(50)
            }

        if (!cleanDesc.isNullOrEmpty()) {
            sb.append(tlv("62", tlv("08", cleanDesc)))
        }

        sb.append("6304")
        val withoutCrc = sb.toString()
        return withoutCrc + crc16CcittFalse(withoutCrc)
    }

    fun encodeQrMatrix(
        payload: String,
        highErrorCorrection: Boolean = true,
    ): QrMatrix {
        val hints = mapOf(
            EncodeHintType.ERROR_CORRECTION to if (highErrorCorrection) ErrorCorrectionLevel.H else ErrorCorrectionLevel.M,
            EncodeHintType.MARGIN to 0,
            EncodeHintType.CHARACTER_SET to "UTF-8",
        )
        val bitMatrix = QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, 0, 0, hints)
        val size = bitMatrix.width
        val bits = BooleanArray(size * size)
        for (r in 0 until size) {
            for (c in 0 until size) {
                bits[r * size + c] = bitMatrix.get(c, r)
            }
        }
        return QrMatrix(size = size, bits = bits)
    }

    private fun tlv(id: String, value: String): String {
        val len = value.length.toString().padStart(2, '0')
        return "$id$len$value"
    }

    fun crc16CcittFalse(input: String): String {
        var crc = 0xFFFF
        for (i in input.indices) {
            crc = crc xor ((input[i].code and 0xFF) shl 8)
            repeat(8) {
                crc = if ((crc and 0x8000) != 0) {
                    ((crc shl 1) xor 0x1021) and 0xFFFF
                } else {
                    (crc shl 1) and 0xFFFF
                }
            }
        }
        return crc.toString(16).uppercase(Locale.ROOT).padStart(4, '0')
    }
}
