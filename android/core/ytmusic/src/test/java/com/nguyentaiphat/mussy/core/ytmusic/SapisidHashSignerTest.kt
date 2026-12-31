package com.nguyentaiphat.mussy.core.ytmusic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SapisidHashSignerTest {
    @Test
    fun computesExactSha1SapisidHash() {
        val header = SapisidHashSigner.compute(
            cookies = "SID=1; SAPISID=test_sapisid; PREF=tz=Asia.Ho_Chi_Minh",
            nowEpochSec = 1700000000L,
        )
        assertEquals("SAPISIDHASH 1700000000_34f6546f99ec18cec46e50e842f2dab45b9d2d7d", header)
    }

    @Test
    fun fallsBackToSecure3PapisidAndReturnsNullWhenMissing() {
        val header = SapisidHashSigner.compute(
            cookies = "__Secure-3PAPISID=test_sapisid",
            nowEpochSec = 1700000000L,
        )
        assertEquals("SAPISIDHASH 1700000000_34f6546f99ec18cec46e50e842f2dab45b9d2d7d", header)
        assertNull(SapisidHashSigner.compute("SID=1; PREF=x", 1700000000L))
    }
}
