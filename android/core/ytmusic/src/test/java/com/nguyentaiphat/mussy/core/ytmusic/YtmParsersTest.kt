package com.nguyentaiphat.mussy.core.ytmusic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class YtmParsersTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun parsesDurationsAndNormalizesGoogleArtworkUrl() {
        assertEquals(225, YtmParsers.parseDurationSec("3:45"))
        assertEquals(3723, YtmParsers.parseDurationSec("1:02:03"))
        assertEquals(0, YtmParsers.parseDurationSec("invalid"))
        assertEquals(
            "https://lh3.googleusercontent.com/abc=w544-h544-l90-rj",
            YtmParsers.normalizeCoverUrl("http://lh3.googleusercontent.com/abc=w60-h60-l90-rj"),
        )
    }

    @Test
    fun parsesHomeCarouselShelf() {
        val fixture = json.parseToJsonElement(
            """
            {
              "contents": {
                "singleColumnBrowseResultsRenderer": {
                  "tabs": [{
                    "tabRenderer": {
                      "content": {
                        "sectionListRenderer": {
                          "contents": [{
                            "musicCarouselShelfRenderer": {
                              "header": {
                                "musicCarouselShelfBasicHeaderRenderer": {
                                  "title": { "runs": [{ "text": "Quick picks" }] }
                                }
                              },
                              "contents": [{
                                "musicResponsiveListItemRenderer": {
                                  "playlistItemData": { "videoId": "dQw4w9WgXcQ" },
                                  "flexColumns": [
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Track One" }] } } },
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [
                                      { "text": "Artist Alpha", "navigationEndpoint": { "browseEndpoint": { "browseId": "UC12345678" } } },
                                      { "text": " • " },
                                      { "text": "3:30" }
                                    ] } } }
                                  ],
                                  "thumbnail": { "musicThumbnailRenderer": { "thumbnail": { "thumbnails": [
                                    { "url": "https://lh3.googleusercontent.com/art1=w120-h120-l90-rj", "width": 120 }
                                  ] } } }
                                }
                              }]
                            }
                          }]
                        }
                      }
                    }
                  }]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val sections = YtmParsers.parseHomeSections(fixture)
        assertEquals(1, sections.size)
        assertEquals("Quick picks", sections[0].title)
        assertEquals(1, sections[0].tracks.size)
        val track = sections[0].tracks[0]
        assertEquals("dQw4w9WgXcQ", track.videoId)
        assertEquals("Track One", track.title)
        assertEquals("Artist Alpha", track.artistName)
        assertEquals("UC12345678", track.artistId)
        assertEquals(210, track.durationSec)
        assertEquals("https://lh3.googleusercontent.com/art1=w544-h544-l90-rj", track.coverUrl)
    }

    @Test
    fun parsesSearchPageWithContinuation() {
        val fixture = json.parseToJsonElement(
            """
            {
              "contents": {
                "tabbedSearchResultsRenderer": {
                  "tabs": [{
                    "tabRenderer": {
                      "content": {
                        "sectionListRenderer": {
                          "contents": [{
                            "musicShelfRenderer": {
                              "contents": [{
                                "musicResponsiveListItemRenderer": {
                                  "playlistItemData": { "videoId": "abPmZCZZrFA" },
                                  "flexColumns": [
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Song Two" }] } } },
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [
                                      { "text": "Song" }, { "text": " • " }, { "text": "Sơn Tùng M-TP" }, { "text": " • " }, { "text": "4:39" }
                                    ] } } }
                                  ]
                                }
                              }],
                              "continuations": [{
                                "nextContinuationData": { "continuation": "TOKEN_PAGE_2" }
                              }]
                            }
                          }]
                        }
                      }
                    }
                  }]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val page = YtmParsers.parseSearchPage(fixture)
        assertEquals(1, page.tracks.size)
        assertEquals("Sơn Tùng M-TP", page.tracks[0].artistName)
        assertEquals(279, page.tracks[0].durationSec)
        assertEquals("TOKEN_PAGE_2", page.continuation)
        assertNotNull(page.tracks[0].coverUrl)
        assertNull(YtmParsers.normalizeCoverUrl("javascript:alert(1)"))
    }

    @Test
    fun parsesTopResultAndShelfArtistsForArtistQuery() {
        val generalFixture = json.parseToJsonElement(
            """
            {
              "contents": {
                "tabbedSearchResultsRenderer": {
                  "tabs": [{
                    "tabRenderer": {
                      "content": {
                        "sectionListRenderer": {
                          "contents": [
                            {
                              "musicCardShelfRenderer": {
                                "title": {
                                  "runs": [{
                                    "text": "Sơn Tùng M-TP",
                                    "navigationEndpoint": {
                                      "browseEndpoint": {
                                        "browseId": "UClyA28-01x4z60eWQ2kiNbA",
                                        "browseEndpointContextSupportedConfigs": {
                                          "browseEndpointContextMusicConfig": {
                                            "pageType": "MUSIC_PAGE_TYPE_ARTIST"
                                          }
                                        }
                                      }
                                    }
                                  }]
                                },
                                "subtitle": {
                                  "runs": [
                                    { "text": "Nghệ sĩ" },
                                    { "text": " • " },
                                    { "text": "10,9 Tr người đăng ký" }
                                  ]
                                },
                                "thumbnail": {
                                  "musicThumbnailRenderer": {
                                    "thumbnail": {
                                      "thumbnails": [
                                        { "url": "https://lh3.googleusercontent.com/stmtp=w120-h120-l90-rj", "width": 120 }
                                      ]
                                    }
                                  }
                                }
                              }
                            },
                            {
                              "musicShelfRenderer": {
                                "title": { "runs": [{ "text": "Nghệ sĩ" }] },
                                "contents": [
                                  {
                                    "musicResponsiveListItemRenderer": {
                                      "navigationEndpoint": {
                                        "browseEndpoint": {
                                          "browseId": "UCFakeCoverChannel000001",
                                          "browseEndpointContextSupportedConfigs": {
                                            "browseEndpointContextMusicConfig": {
                                              "pageType": "MUSIC_PAGE_TYPE_ARTIST"
                                            }
                                          }
                                        }
                                      },
                                      "flexColumns": [
                                        { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Sơn Tùng" }] } } },
                                        { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Nghệ sĩ • 1,2 N người đăng ký" }] } } }
                                      ],
                                      "thumbnail": {
                                        "musicThumbnailRenderer": {
                                          "thumbnail": {
                                            "thumbnails": [
                                              { "url": "https://lh3.googleusercontent.com/other=w120-h120-l90-rj", "width": 120 }
                                            ]
                                          }
                                        }
                                      }
                                    }
                                  }
                                ]
                              }
                            }
                          ]
                        }
                      }
                    }
                  }]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val artists = YtmParsers.parseSearchArtists(
            generalRoot = generalFixture,
            songsRoot = null,
            query = "son tung",
            limit = 10,
        )
        assertEquals(2, artists.size)
        // Official Top Result card must stay #1 ahead of lower-tier exact-string fan channel
        assertEquals("Sơn Tùng M-TP", artists[0].name)
        assertEquals("UClyA28-01x4z60eWQ2kiNbA", artists[0].browseId)
        assertEquals("Nghệ sĩ • 10,9 Tr người đăng ký", artists[0].subtitle)
        assertEquals("https://lh3.googleusercontent.com/stmtp=w544-h544-l90-rj", artists[0].avatarUrl)
        assertEquals("Sơn Tùng", artists[1].name)

        // Punctuation-normalized matching for Vietnamese artist names like "Vũ."
        assertEquals(100, YtmParsers.scoreArtistNameMatch("Vũ.", "vu"))
        assertEquals(100, YtmParsers.scoreArtistNameMatch("HIEUTHUHAI", "hieu thu hai"))
    }

    @Test
    fun fallsBackToMatchingArtistCreditsInsideSongsResponse() {
        val songsFixture = json.parseToJsonElement(
            """
            {
              "contents": {
                "tabbedSearchResultsRenderer": {
                  "tabs": [{
                    "tabRenderer": {
                      "content": {
                        "sectionListRenderer": {
                          "contents": [{
                            "musicShelfRenderer": {
                              "contents": [{
                                "musicResponsiveListItemRenderer": {
                                  "playlistItemData": { "videoId": "abcdefghijk" },
                                  "flexColumns": [
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Lạ Lùng" }] } } },
                                    { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [
                                      { "text": "Vũ.", "navigationEndpoint": { "browseEndpoint": { "browseId": "UCVuOfficialChannel12345" } } },
                                      { "text": " • " },
                                      { "text": "4:21" }
                                    ] } } }
                                  ],
                                  "thumbnail": {
                                    "musicThumbnailRenderer": {
                                      "thumbnail": {
                                        "thumbnails": [
                                          { "url": "https://lh3.googleusercontent.com/vu=w120-h120-l90-rj", "width": 120 }
                                        ]
                                      }
                                    }
                                  }
                                }
                              }]
                            }
                          }]
                        }
                      }
                    }
                  }]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val matched = YtmParsers.parseSearchArtists(generalRoot = null, songsRoot = songsFixture, query = "vu")
        assertEquals(1, matched.size)
        assertEquals("Vũ.", matched[0].name)
        assertEquals("UCVuOfficialChannel12345", matched[0].browseId)

        // Searching an unrelated generic mood should not promote random song credits
        val unrelated = YtmParsers.parseSearchArtists(generalRoot = null, songsRoot = songsFixture, query = "nhac chill")
        assertEquals(0, unrelated.size)
    }

    @Test
    fun excludesUserProfileChannelsFromArtistSearchResults() {
        val mixedFixture = json.parseToJsonElement(
            """
            {
              "contents": {
                "tabbedSearchResultsRenderer": {
                  "tabs": [{
                    "tabRenderer": {
                      "content": {
                        "sectionListRenderer": {
                          "contents": [{
                            "musicShelfRenderer": {
                              "contents": [
                                {
                                  "musicResponsiveListItemRenderer": {
                                    "navigationEndpoint": {
                                      "browseEndpoint": {
                                        "browseId": "UCRealArtistChannel00001",
                                        "browseEndpointContextSupportedConfigs": {
                                          "browseEndpointContextMusicConfig": {
                                            "pageType": "MUSIC_PAGE_TYPE_ARTIST"
                                          }
                                        }
                                      }
                                    },
                                    "flexColumns": [
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Sơn Tùng M-TP" }] } } },
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Nghệ sĩ • 12,9 Tr khán thính giả/tháng" }] } } }
                                    ]
                                  }
                                },
                                {
                                  "musicResponsiveListItemRenderer": {
                                    "navigationEndpoint": {
                                      "browseEndpoint": {
                                        "browseId": "UCUserProfileChannel0002",
                                        "browseEndpointContextSupportedConfigs": {
                                          "browseEndpointContextMusicConfig": {
                                            "pageType": "MUSIC_PAGE_TYPE_USER_CHANNEL"
                                          }
                                        }
                                      }
                                    },
                                    "flexColumns": [
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Son Tung" }] } } },
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Hồ sơ • @SonTung-w1n" }] } } }
                                    ]
                                  }
                                },
                                {
                                  "musicResponsiveListItemRenderer": {
                                    "navigationEndpoint": {
                                      "browseEndpoint": {
                                        "browseId": "UCUserProfileNoPageType3"
                                      }
                                    },
                                    "flexColumns": [
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Son Tung" }] } } },
                                      { "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": [{ "text": "Hồ sơ • @anh_gia_8x" }] } } }
                                    ]
                                  }
                                }
                              ]
                            }
                          }]
                        }
                      }
                    }
                  }]
                }
              }
            }
            """.trimIndent(),
        ) as JsonObject

        val artists = YtmParsers.parseSearchArtists(generalRoot = mixedFixture, query = "Son Tung")
        assertEquals(1, artists.size)
        assertEquals("Sơn Tùng M-TP", artists[0].name)
        assertEquals("UCRealArtistChannel00001", artists[0].browseId)
    }

    @Test
    fun parsesLiveSearchSuggestionsDeduplicatedAndLimited() {
        val fixture = json.parseToJsonElement(
            """
            {
              "contents": [{
                "searchSuggestionsSectionRenderer": {
                  "contents": [
                    {
                      "searchSuggestionRenderer": {
                        "suggestion": { "runs": [{ "text": "nếu lúc đó " }, { "text": "tlinh" }] },
                        "navigationEndpoint": { "searchEndpoint": { "query": "nếu lúc đó tlinh" } }
                      }
                    },
                    {
                      "searchSuggestionRenderer": {
                        "suggestion": { "runs": [{ "text": "NẾU LÚC ĐÓ TLINH" }] },
                        "navigationEndpoint": { "searchEndpoint": { "query": "NẾU LÚC ĐÓ TLINH" } }
                      }
                    },
                    {
                      "searchSuggestionRenderer": {
                        "suggestion": { "runs": [{ "text": "nếu lúc đó karaoke" }] }
                      }
                    }
                  ]
                }
              }]
            }
            """.trimIndent(),
        ) as JsonObject

        val suggestions = YtmParsers.parseSearchSuggestions(fixture, limit = 5)
        assertEquals(listOf("nếu lúc đó tlinh", "nếu lúc đó karaoke"), suggestions)
    }

    @Test
    fun collectsRelatedArtistsAcrossMplaTitleRunsAndNonUcFallbacks() {
        val fixture = json.parseToJsonElement(
            """
            {
              "contents": [
                {
                  "musicTwoRowItemRenderer": {
                    "title": { "runs": [{ "text": "tlinh" }] },
                    "subtitle": { "runs": [{ "text": "1,2M subscribers" }] },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "MPLAUC1sk5IAQQC3B5fK8CJznIpQ" } }
                  }
                },
                {
                  "musicTwoRowItemRenderer": {
                    "title": {
                      "runs": [{
                        "text": "Wren Evans",
                        "navigationEndpoint": { "browseEndpoint": { "browseId": "UCsppqg4lgYAcpa-VMTE9_8Q" } }
                      }]
                    },
                    "subtitle": { "runs": [{ "text": "800K subscribers" }] }
                  }
                },
                {
                  "musicTwoRowItemRenderer": {
                    "title": { "runs": [{ "text": "Wxrdie" }] },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "FEmusic_unknown" } }
                  }
                },
                {
                  "musicTwoRowItemRenderer": {
                    "title": { "runs": [{ "text": "TLINH" }] },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "UC1sk5IAQQC3B5fK8CJznIpQ" } }
                  }
                }
              ]
            }
            """.trimIndent(),
        ) as JsonObject

        val out = mutableListOf<com.nguyentaiphat.mussy.core.model.YtmRelatedArtist>()
        YtmParsers.collectRelatedArtists(fixture, out, limit = 12)

        assertEquals(3, out.size)
        assertEquals("tlinh", out[0].name)
        assertEquals("UC1sk5IAQQC3B5fK8CJznIpQ", out[0].browseId)
        assertEquals("Wren Evans", out[1].name)
        assertEquals("UCsppqg4lgYAcpa-VMTE9_8Q", out[1].browseId)
        assertEquals("Wxrdie", out[2].name)
        assertNull(out[2].browseId)
    }
}
