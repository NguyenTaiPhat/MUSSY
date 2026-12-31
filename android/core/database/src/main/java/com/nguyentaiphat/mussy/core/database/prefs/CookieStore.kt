package com.nguyentaiphat.mussy.core.database.prefs

interface CookieStore {
    fun loadCookies(): String?
    fun saveCookies(rawCookieHeader: String)
    fun clearCookies()
}

object CookieSanitizer {
    val ESSENTIAL_COOKIES: Set<String> = setOf(
        "SAPISID",
        "APISID",
        "HSID",
        "SSID",
        "SID",
        "SIDCC",
        "LOGIN_INFO",
        "PREF",
        "VISITOR_INFO1_LIVE",
        "__Secure-1PAPISID",
        "__Secure-3PAPISID",
        "__Secure-1PSID",
        "__Secure-3PSID",
        "__Secure-1PSIDTS",
        "__Secure-3PSIDTS",
        "__Secure-1PSIDCC",
        "__Secure-3PSIDCC",
    )

    fun parseCookieMap(rawHeader: String): LinkedHashMap<String, String> {
        val out = LinkedHashMap<String, String>()
        rawHeader.split(';').forEach { segment ->
            val trimmed = segment.trim()
            val eqIdx = trimmed.indexOf('=')
            if (eqIdx > 0) {
                val name = trimmed.substring(0, eqIdx).trim()
                val value = trimmed.substring(eqIdx + 1).trim()
                if (name.isNotEmpty() && value.isNotEmpty()) {
                    out[name] = value
                }
            }
        }
        return out
    }

    fun filterEssential(rawHeader: String): String {
        val parsed = parseCookieMap(rawHeader)
        return parsed.entries
            .filter { (name, _) -> name in ESSENTIAL_COOKIES }
            .joinToString("; ") { (name, value) -> "$name=$value" }
    }

    fun hasAuthSession(cookieHeader: String?): Boolean {
        if (cookieHeader.isNullOrBlank()) return false
        val map = parseCookieMap(cookieHeader)
        val hasSapisid = !map["SAPISID"].isNullOrBlank() || !map["__Secure-3PAPISID"].isNullOrBlank()
        val hasSid = !map["SID"].isNullOrBlank() || !map["__Secure-3PSID"].isNullOrBlank()
        return hasSapisid && hasSid
    }
}
