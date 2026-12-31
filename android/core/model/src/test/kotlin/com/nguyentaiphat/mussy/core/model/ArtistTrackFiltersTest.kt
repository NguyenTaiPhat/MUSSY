package com.nguyentaiphat.mussy.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtistTrackFiltersTest {
    @Test
    fun parsesEnAndViPlayCountsAccurately() {
        assertEquals(1_200_000_000L, ArtistTrackFilters.parsePlayCountText("1.2B plays"))
        assertEquals(45_000_000L, ArtistTrackFilters.parsePlayCountText("45M views"))
        assertEquals(820_000L, ArtistTrackFilters.parsePlayCountText("820K plays"))
        assertEquals(12_345L, ArtistTrackFilters.parsePlayCountText("12,345 views"))
        assertEquals(1_200_000L, ArtistTrackFilters.parsePlayCountText("1,2 Tr lượt phát"))
        assertEquals(450_000L, ArtistTrackFilters.parsePlayCountText("450 N lượt xem"))
        assertEquals(1_500_000_000L, ArtistTrackFilters.parsePlayCountText("1,5 T lượt xem"))
        assertEquals(12_345L, ArtistTrackFilters.parsePlayCountText("12.345 lượt phát"))
        assertNull(ArtistTrackFilters.parsePlayCountText("2024"))
    }

    @Test
    fun sortsAllEightModesWithMissingValuesAtBottom() {
        val t1 = Track(
            id = "ytm:aaa11111111",
            videoId = "aaa11111111",
            title = "Đừng Làm Trái Tim Anh Đau",
            artistName = "Sơn Tùng M-TP",
            durationSec = 280,
            releaseYear = "2024",
            releaseDate = "2024-06-08",
            playCount = 120_000_000L,
        )
        val t2 = Track(
            id = "ytm:bbb22222222",
            videoId = "bbb22222222",
            title = "Chạy Ngay Đi",
            artistName = "Sơn Tùng M-TP",
            durationSec = 248,
            releaseYear = "2018",
            playCount = 165_000_000L,
        )
        val t3 = Track(
            id = "ytm:ccc33333333",
            videoId = "ccc33333333",
            title = "Hãy Trao Cho Anh (ft. Snoop Dogg)",
            artistName = "Sơn Tùng M-TP ft. Snoop Dogg",
            durationSec = 245,
            releaseYear = null,
            playCount = null,
        )
        val tracks = listOf(t1, t2, t3)

        // Views desc: missing goes to bottom
        val viewsDesc = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(sortBy = ArtistTrackSortBy.VIEWS_DESC),
        )
        assertEquals(listOf(t2.id, t1.id, t3.id), viewsDesc.map { it.id })

        // Views asc: missing still goes to bottom
        val viewsAsc = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(sortBy = ArtistTrackSortBy.VIEWS_ASC),
        )
        assertEquals(listOf(t1.id, t2.id, t3.id), viewsAsc.map { it.id })

        // Release desc: 2024 -> 2018 -> missing
        val relDesc = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(sortBy = ArtistTrackSortBy.RELEASE_DESC),
        )
        assertEquals(listOf(t1.id, t2.id, t3.id), relDesc.map { it.id })

        // Duration asc
        val durAsc = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(sortBy = ArtistTrackSortBy.DURATION_ASC),
        )
        assertEquals(listOf(t3.id, t2.id, t1.id), durAsc.map { it.id })

        // Solo vs Collabs + accent-insensitive query
        assertTrue(ArtistTrackFilters.isCollaborationTrack(t3, "Sơn Tùng M-TP"))
        assertFalse(ArtistTrackFilters.isCollaborationTrack(t1, "Sơn Tùng M-TP"))

        val queryFiltered = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(query = "dung lam trai tim"),
        )
        assertEquals(listOf(t1.id), queryFiltered.map { it.id })

        val likedFiltered = ArtistTrackFilters.filterAndSort(
            tracks,
            "Sơn Tùng M-TP",
            ArtistTrackFilterState(likedOnly = true),
            likedIds = setOf(t2.id),
        )
        assertEquals(listOf(t2.id), likedFiltered.map { it.id })
    }

    @Test
    fun parsesYouTubeAndDirectAudioLinks() {
        val ytm = YouTubeLinkParser.parse("https://music.youtube.com/watch?v=7u4g483WTzw&feature=share")
        assertEquals(
            ParsedImportLink.YouTubeVideo("7u4g483WTzw", "https://music.youtube.com/watch?v=7u4g483WTzw"),
            ytm,
        )
        val shortUrl = YouTubeLinkParser.parse("https://youtu.be/DlFXDl_ROAM?si=xyz")
        assertEquals(
            ParsedImportLink.YouTubeVideo("DlFXDl_ROAM", "https://music.youtube.com/watch?v=DlFXDl_ROAM"),
            shortUrl,
        )
        val playlist = YouTubeLinkParser.parse("https://music.youtube.com/playlist?list=PL1234567890abcdef")
        assertEquals(
            ParsedImportLink.YouTubePlaylist(
                "PL1234567890abcdef",
                "https://music.youtube.com/playlist?list=PL1234567890abcdef",
            ),
            playlist,
        )
        val direct = YouTubeLinkParser.parse("https://archive.org/download/demo/my_song-mix.mp3")
        assertEquals(
            ParsedImportLink.DirectAudio("https://archive.org/download/demo/my_song-mix.mp3", "my song mix"),
            direct,
        )
    }
}
