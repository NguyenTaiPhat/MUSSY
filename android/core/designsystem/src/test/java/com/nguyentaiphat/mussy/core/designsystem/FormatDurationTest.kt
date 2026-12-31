package com.nguyentaiphat.mussy.core.designsystem

import com.nguyentaiphat.mussy.core.designsystem.component.formatDurationMs
import org.junit.Assert.assertEquals
import org.junit.Test

class FormatDurationTest {
    @Test
    fun formatsMinutesAndHoursWithZeroPaddedSeconds() {
        assertEquals("0:00", formatDurationMs(0L))
        assertEquals("0:00", formatDurationMs(-500L))
        assertEquals("1:05", formatDurationMs(65_000L))
        assertEquals("1:01:01", formatDurationMs(3_661_000L))
    }
}
