package com.nguyentaiphat.mussy.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TasteQuickPicksRankerTest {
    private fun track(id: String, title: String, artist: String, artistId: String? = null) = Track(
        id = "ytm:$id",
        videoId = id,
        title = title,
        artistName = artist,
        artistId = artistId,
        durationSec = 210,
        coverUrl = "https://lh3.googleusercontent.com/$id=w544-h544-l90-rj",
    )

    @Test
    fun promotesPickedSongsAndFavoriteArtistsWithDiversityOrdering() {
        val pick1 = track("vid00000001", "Đừng Làm Trái Tim Anh Đau", "Sơn Tùng M-TP", "UC3muIvzjhubNpJ4Pn_0kCQw")
        val pick2 = track("vid00000002", "Nơi Này Có Anh", "Sơn Tùng M-TP", "UC3muIvzjhubNpJ4Pn_0kCQw")
        val pick3 = track("vid00000003", "Lạ Lùng", "Vũ.", "UCtmovuboAb2Yi_bD0wqLP0Q")
        val matchedSoobin = track("vid00000004", "Giá Như", "SOOBIN", "UCbB39VCJGo7ZASuDAX5vTIA")
        val matchedVu = track("vid00000005", "Bước Qua Mùa Cô Đơn", "Vũ.", "UCtmovuboAb2Yi_bD0wqLP0Q")
        val unrelated = track("vid00000006", "Random Noise", "Unknown Band", "UCRandom000000000000001")

        val profile = UserTasteProfile(
            completed = true,
            favoriteArtistIds = listOf("UC3muIvzjhubNpJ4Pn_0kCQw", "UCbB39VCJGo7ZASuDAX5vTIA"),
            favoriteArtistNames = listOf("Sơn Tùng M-TP", "SOOBIN"),
            favoriteGenreSlugs = listOf("vpop", "synthwave"),
            favoriteTrackIds = listOf(pick1.id, pick2.id, pick3.id),
            favoriteTracks = listOf(pick1, pick2, pick3),
        )

        val quickPicks = TasteQuickPicksRanker.buildQuickPicks(
            profile = profile,
            candidateTracks = listOf(unrelated, matchedSoobin, matchedVu, pick1),
            limit = 6,
        )

        assertEquals(6, quickPicks.size)
        // Deduplicated and top slots must contain all 3 favorite picks + matched SOOBIN ahead of unrelated
        val topFiveIds = quickPicks.take(5).map { it.id }.toSet()
        assertTrue(pick1.id in topFiveIds)
        assertTrue(pick2.id in topFiveIds)
        assertTrue(pick3.id in topFiveIds)
        assertTrue(matchedSoobin.id in topFiveIds)
        assertEquals(unrelated.id, quickPicks.last().id)

        // Diversity pass avoids putting two Sơn Tùng tracks immediately back-to-back at slots 0 and 1
        assertNotEquals(quickPicks[0].artistName, quickPicks[1].artistName)
    }

    @Test
    fun emptyProfilePreservesDefaultOrderWithoutCrashing() {
        val t1 = track("vid11111111", "Track 1", "Artist 1")
        val t2 = track("vid22222222", "Track 2", "Artist 2")
        val out = TasteQuickPicksRanker.buildQuickPicks(
            profile = UserTasteProfile(completed = true),
            candidateTracks = listOf(t1, t2),
            limit = 6,
        )
        assertEquals(listOf(t1.id, t2.id), out.map { it.id })
    }

    @Test
    fun ranksFavoriteArtistsFirst() {
        val profile = UserTasteProfile(
            completed = true,
            favoriteArtistIds = listOf("UCVu"),
            favoriteArtistNames = listOf("Vũ."),
        )
        val input = listOf("UC1" to "Artist One", "UCVu" to "Vũ.", "UC2" to "Artist Two")
        val ranked = TasteQuickPicksRanker.rankArtistsForProfile(
            profile = profile,
            artists = input,
            getId = { it.first },
            getName = { it.second },
        )
        assertEquals("UCVu", ranked.first().first)
    }
}
