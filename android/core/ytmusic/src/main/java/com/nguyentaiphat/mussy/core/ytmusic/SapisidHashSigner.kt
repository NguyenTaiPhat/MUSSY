package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import java.security.MessageDigest

object SapisidHashSigner {
    const val YTM_ORIGIN = "https://music.youtube.com"

    fun compute(
        cookies: String,
        nowEpochSec: Long = System.currentTimeMillis() / 1000L,
        origin: String = YTM_ORIGIN,
    ): String? {
        val map = CookieSanitizer.parseCookieMap(cookies)
        val sapisid = map["SAPISID"]
            ?: map["__Secure-3PAPISID"]
            ?: map["__Secure-1PAPISID"]
            ?: return null
        if (sapisid.isBlank()) return null

        val input = "$nowEpochSec $sapisid $origin"
        val digest = MessageDigest.getInstance("SHA-1").digest(input.toByteArray(Charsets.UTF_8))
        val hex = digest.joinToString("") { "%02x".format(it) }
        return "SAPISIDHASH ${nowEpochSec}_$hex"
    }
}
