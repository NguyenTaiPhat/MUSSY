package com.nguyentaiphat.mussy.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtistCreditsParserTest {

    @Test
    fun parsesParenthesizedAndInlineFeaturedArtistsFromTitle() {
        val parenVi = ArtistCreditsParser.parseTrackTitleWithFeat("Anh Nhớ Ra (cùng với TRANG)")
        assertEquals("Anh Nhớ Ra", parenVi.mainTitle)
        assertEquals(listOf("TRANG"), parenVi.featuredArtists)
        assertTrue(parenVi.wrappedInParens)
        assertEquals("", parenVi.trailingText)

        val parenMulti = ArtistCreditsParser.parseTrackTitleWithFeat("Hãy Trao Cho Anh (feat. Snoop Dogg, Guest 2)")
        assertEquals("Hãy Trao Cho Anh", parenMulti.mainTitle)
        assertEquals(listOf("Snoop Dogg", "Guest 2"), parenMulti.featuredArtists)
        assertTrue(parenMulti.wrappedInParens)

        val bracketed = ArtistCreditsParser.parseTrackTitleWithFeat("Mới Em [ft. Mcee Blue] (Live)")
        assertEquals("Mới Em", bracketed.mainTitle)
        assertEquals(listOf("Mcee Blue"), bracketed.featuredArtists)
        assertTrue(bracketed.wrappedInParens)
        assertEquals(" (Live)", bracketed.trailingText)

        val inline = ArtistCreditsParser.parseTrackTitleWithFeat("Chìm Sâu ft. Trung Trần")
        assertEquals("Chìm Sâu", inline.mainTitle)
        assertEquals(listOf("Trung Trần"), inline.featuredArtists)
        assertFalse(inline.wrappedInParens)

        val solo = ArtistCreditsParser.parseTrackTitleWithFeat("Đừng Làm Trái Tim Anh Đau")
        assertEquals("Đừng Làm Trái Tim Anh Đau", solo.mainTitle)
        assertTrue(solo.featuredArtists.isEmpty())
    }

    @Test
    fun parsesAndDeduplicatesMultiArtistCreditsFromArtistAlbumAndTitle() {
        val parsed = ArtistCreditsParser.parseTrackArtistCredits(
            artistName = "Sơn Tùng M-TP",
            albumTitle = "Sơn Tùng M-TP & Snoop Dogg",
            trackTitle = "Hãy Trao Cho Anh (feat. Snoop Dogg)",
        )
        assertEquals(listOf("Sơn Tùng M-TP", "Snoop Dogg"), parsed.artists)
        assertTrue(parsed.albumIsArtistCredits)

        val viParsed = ArtistCreditsParser.parseTrackArtistCredits(
            artistName = "Wxrdie, Mcee Blue",
            albumTitle = "TRÁCSTAR",
            trackTitle = "Mới Em (cùng với Mcee Blue, Low G)",
        )
        assertEquals(listOf("Wxrdie", "Mcee Blue", "Low G"), viParsed.artists)
        assertFalse(viParsed.albumIsArtistCredits)
    }
}
