package com.nguyentaiphat.mussy.core.database

import com.nguyentaiphat.mussy.core.database.prefs.CookieSanitizer
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CookieHeaderFilterTest {
    @Test
    fun retainsOnlyEssentialYoutubeCookiesAndDetectsAuth() {
        val raw = "SAPISID=abc123; TRACKING_JUNK=zzz; __Secure-3PAPISID=xyz789; SID=sid01"
        val filtered = CookieSanitizer.filterEssential(raw)
        assertTrue(filtered.contains("SAPISID=abc123"))
        assertTrue(filtered.contains("__Secure-3PAPISID=xyz789"))
        assertTrue(filtered.contains("SID=sid01"))
        assertFalse(filtered.contains("TRACKING_JUNK"))
        assertTrue(CookieSanitizer.hasAuthSession(filtered))
        assertFalse(CookieSanitizer.hasAuthSession("PREF=f1=50000000"))
        assertFalse(CookieSanitizer.hasAuthSession("SAPISID=only_sapisid_no_sid"))
    }
}
