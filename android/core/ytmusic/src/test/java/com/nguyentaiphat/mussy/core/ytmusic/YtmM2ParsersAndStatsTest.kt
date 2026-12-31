package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.model.YtmArtistRelease
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class YtmM2ParsersAndStatsTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun generateCpnProducesUnique16CharBase64UrlTokens() {
        val a = YtmStatsReporter.generateCpn()
        val b = YtmStatsReporter.generateCpn()
        assertEquals(16, a.length)
        assertEquals(16, b.length)
        assertNotEquals(a, b)
        assertTrue(YtmStatsReporter.isValidYtmIdToken(a, 16, 16))
    }

    @Test
    fun rewriteStatsUrlNormalizesHostAndBlocksSsrf() {
        val ok = YtmStatsReporter.rewriteStatsUrl(
            "https://s.youtube.com/api/stats/playback?ns=yt&docid=7u4g483WTzw&cpn=old",
            "/api/stats/playback",
            listOf("cpn" to "newtoken12345678", "ver" to "2"),
        )
        assertNotNull(ok)
        assertTrue(ok!!.startsWith("https://music.youtube.com/api/stats/playback?"))
        assertTrue(ok.contains("docid=7u4g483WTzw"))
        assertTrue(ok.contains("cpn=newtoken12345678"))
        assertTrue(!ok.contains("cpn=old"))

        // SSRF attempts must be rejected
        assertNull(
            YtmStatsReporter.rewriteStatsUrl(
                "http://music.youtube.com/api/stats/playback?ns=yt",
                "/api/stats/playback",
                emptyList(),
            ),
        )
        assertNull(
            YtmStatsReporter.rewriteStatsUrl(
                "https://evil.example.com/api/stats/playback?ns=yt",
                "/api/stats/playback",
                emptyList(),
            ),
        )
        assertNull(
            YtmStatsReporter.rewriteStatsUrl(
                "https://music.youtube.com/wrong/path",
                "/api/stats/playback",
                emptyList(),
            ),
        )
    }

    @Test
    fun parsesPlayCountAndYearWithoutPollutingArtistOrAlbum() {
        val item = json.parseToJsonElement(
            """
            {
              "playlistItemData": { "videoId": "7u4g483WTzw" },
              "flexColumns": [
                {
                  "musicResponsiveListItemFlexColumnRenderer": {
                    "text": { "runs": [ { "text": "Đừng Làm Trái Tim Anh Đau" } ] }
                  }
                },
                {
                  "musicResponsiveListItemFlexColumnRenderer": {
                    "text": {
                      "runs": [
                        { "text": "Sơn Tùng M-TP", "navigationEndpoint": { "browseEndpoint": { "browseId": "UC3muIvzjhubNpJ4Pn_0kCQw" } } },
                        { "text": " • " },
                        { "text": "1,2 Tr lượt phát" },
                        { "text": " • " },
                        { "text": "2024" }
                      ]
                    }
                  }
                }
              ],
              "fixedColumns": [
                {
                  "musicResponsiveListItemFixedColumnRenderer": {
                    "text": { "runs": [ { "text": "4:40" } ] }
                  }
                }
              ]
            }
            """.trimIndent(),
        ) as JsonObject

        val track = YtmParsers.parseResponsiveListItem(item)
        assertNotNull(track)
        assertEquals("Sơn Tùng M-TP", track!!.artistName)
        assertEquals("UC3muIvzjhubNpJ4Pn_0kCQw", track.artistId)
        assertEquals(1_200_000L, track.playCount)
        assertEquals("1,2 Tr lượt phát", track.playCountText)
        assertEquals("2024", track.releaseYear)
        assertEquals(280, track.durationSec)
    }

    @Test
    fun classifiesArtistSinglesAndAlbumsFromShelf() {
        val shelf = json.parseToJsonElement(
            """
            {
              "contents": [
                {
                  "musicTwoRowItemRenderer": {
                    "title": { "runs": [ { "text": "Đừng Làm Trái Tim Anh Đau" } ] },
                    "subtitle": { "runs": [ { "text": "2024" } ] },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "MPREb_single01" } }
                  }
                },
                {
                  "musicTwoRowItemRenderer": {
                    "title": { "runs": [ { "text": "m-tp M-TP" } ] },
                    "subtitle": { "runs": [ { "text": "Album • 2017" } ] },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "MPREb_album01" } }
                  }
                }
              ]
            }
            """.trimIndent(),
        ) as JsonObject

        val albums = mutableListOf<YtmArtistRelease>()
        val singles = mutableListOf<YtmArtistRelease>()
        YtmParsers.collectArtistReleases(shelf, albums, singles, ReleaseShelfKind.SINGLES)

        assertEquals(1, singles.size)
        assertEquals("single", singles[0].releaseType)
        assertEquals("2024", singles[0].year)
        assertEquals(1, albums.size)
        assertEquals("album", albums[0].releaseType)
        assertEquals("2017", albums[0].year)
    }

    @Test
    fun parsesRadioPanelTracksExcludingSeed() {
        val root = json.parseToJsonElement(
            """
            {
              "contents": {
                "playlistPanelRenderer": {
                  "contents": [
                    {
                      "playlistPanelVideoRenderer": {
                        "videoId": "7u4g483WTzw",
                        "title": { "runs": [ { "text": "Seed Song" } ] }
                      }
                    },
                    {
                      "playlistPanelVideoRenderer": {
                        "videoId": "QGRMZW6nxzQ",
                        "title": { "runs": [ { "text": "Không Thể Say" } ] },
                        "lengthText": { "runs": [ { "text": "3:09" } ] },
                        "longBylineText": {
                          "runs": [
                            { "text": "HIEUTHUHAI", "navigationEndpoint": { "browseEndpoint": { "browseId": "UC-FbBvrUwI1CmCnurnJlc6Q" } } },
                            { "text": " • " },
                            { "text": "Ai Cũng Phải Bắt Đầu Từ Đâu Đó", "navigationEndpoint": { "browseEndpoint": { "browseId": "MPREb_hth01" } } },
                            { "text": " • " },
                            { "text": "2023" }
                          ]
                        }
                      }
                    }
                  ]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val radio = YtmParsers.parseRadioTracks(root, seedVideoId = "7u4g483WTzw", limit = 15)
        assertEquals(1, radio.size)
        assertEquals("QGRMZW6nxzQ", radio[0].videoId)
        assertEquals("HIEUTHUHAI", radio[0].artistName)
        assertEquals("Ai Cũng Phải Bắt Đầu Từ Đâu Đó", radio[0].albumTitle)
        assertEquals("MPREb_hth01", radio[0].albumId)
        assertEquals("2023", radio[0].releaseYear)
        assertEquals(189, radio[0].durationSec)
    }
}
