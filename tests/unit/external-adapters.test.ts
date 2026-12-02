// @vitest-environment node
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  externalSearchQuerySchema,
  lyricsQuerySchema,
  parseCompositeTrackId,
} from "@/lib/validators/playback";
import {
  decodeHtmlEntities,
  getTrendingVietnameseTracks,
  parseIso8601Duration,
  resolveExternalPlayback,
  searchAllExternalSources,
  searchArchiveOrgTracks,
  searchAudiusTracks,
  searchJamendoTracks,
  searchYouTubeVideos,
} from "@/lib/audio/external-adapters";
import {
  parseRangeHeader,
  proxyRemoteRangeStream,
  streamLocalAudioFile,
} from "@/lib/audio/range-stream";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

describe("playback validators", () => {
  it("parses UUID and composite external track IDs safely", () => {
    const seedId = "44444444-4444-4444-8444-444444444401";
    expect(parseCompositeTrackId(seedId)).toEqual({ kind: "uuid", id: seedId });

    expect(parseCompositeTrackId("ext:jamendo:123456")).toEqual({
      kind: "external",
      provider: "jamendo",
      externalId: "123456",
    });
    expect(parseCompositeTrackId("ext:audius:trk_99-A")).toEqual({
      kind: "external",
      provider: "audius",
      externalId: "trk_99-A",
    });
    expect(parseCompositeTrackId("ext:archive_org:Item.2026@demo")).toEqual({
      kind: "external",
      provider: "archive_org",
      externalId: "Item.2026@demo",
    });
    expect(parseCompositeTrackId("ext:youtube_embed:dQw4w9WgXcQ")).toEqual({
      kind: "external",
      provider: "youtube_embed",
      externalId: "dQw4w9WgXcQ",
    });

    expect(parseCompositeTrackId("ext:jamendo:../secret")).toBeNull();
    expect(parseCompositeTrackId("ext:audius:a..b")).toBeNull();
    expect(parseCompositeTrackId("ext:archive_org:.")).toBeNull();
    expect(parseCompositeTrackId("ext:youtube_embed:bad/id")).toBeNull();
    expect(parseCompositeTrackId("ext:youtube_embed:bad id")).toBeNull();
    expect(parseCompositeTrackId("ext:spotify:123")).toBeNull();
    expect(parseCompositeTrackId("ext:jamendo:")).toBeNull();
    expect(parseCompositeTrackId("not-a-valid-id")).toBeNull();
    expect(parseCompositeTrackId("")).toBeNull();
  });

  it("validates external search query params and defaults", () => {
    const parsed = externalSearchQuerySchema.safeParse({ q: "  ambient synth  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({ q: "ambient synth", source: "all", limit: 8 });
    }

    expect(externalSearchQuerySchema.safeParse({ q: "   " }).success).toBe(false);
    expect(externalSearchQuerySchema.safeParse({ q: "x".repeat(121) }).success).toBe(false);
    expect(
      externalSearchQuerySchema.safeParse({ q: "lofi", source: "spotify" }).success,
    ).toBe(false);
    expect(externalSearchQuerySchema.safeParse({ q: "lofi", limit: "0" }).success).toBe(false);
    expect(externalSearchQuerySchema.safeParse({ q: "lofi", limit: "21" }).success).toBe(false);
  });

  it("validates lyrics query parameters", () => {
    const parsed = lyricsQuerySchema.safeParse({
      title: "  Tape Horizon ",
      artist: " Kuro ",
      duration: "180.5",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        title: "Tape Horizon",
        artist: "Kuro",
        duration: 180.5,
      });
    }

    expect(lyricsQuerySchema.safeParse({ duration: -1 }).success).toBe(false);
    expect(lyricsQuerySchema.safeParse({ duration: 90000 }).success).toBe(false);
    expect(lyricsQuerySchema.safeParse({ title: "a".repeat(201) }).success).toBe(false);
  });
});

describe("parseRangeHeader", () => {
  it("parses full, bounded, open-ended, and suffix byte ranges", () => {
    expect(parseRangeHeader(null, 1000)).toEqual({ kind: "full" });
    expect(parseRangeHeader("   ", 1000)).toEqual({ kind: "full" });

    expect(parseRangeHeader("bytes=0-99", 1000)).toEqual({
      kind: "range",
      start: 0,
      end: 99,
    });
    expect(parseRangeHeader("bytes=100-", 1000)).toEqual({
      kind: "range",
      start: 100,
      end: 999,
    });
    expect(parseRangeHeader("bytes=-150", 1000)).toEqual({
      kind: "range",
      start: 850,
      end: 999,
    });
    expect(parseRangeHeader("bytes=0-9999", 1000)).toEqual({
      kind: "range",
      start: 0,
      end: 999,
    });
    expect(parseRangeHeader("bytes=-5000", 1000)).toEqual({
      kind: "range",
      start: 0,
      end: 999,
    });
  });

  it("rejects out-of-bounds, inverted, multi-range, and malformed headers", () => {
    expect(parseRangeHeader("bytes=1000-", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("bytes=500-100", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("bytes=0-10, 20-30", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("bytes=-0", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("bytes=-", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("items=0-10", 1000)).toEqual({ kind: "invalid" });
    expect(parseRangeHeader("bytes=0-10", 0)).toEqual({ kind: "invalid" });
  });
});

describe("external adapter helpers", () => {
  it("parses ISO-8601 YouTube durations with safe fallback", () => {
    expect(parseIso8601Duration("PT3M45S")).toBe(225);
    expect(parseIso8601Duration("PT1H2M3S")).toBe(3723);
    expect(parseIso8601Duration("PT45S")).toBe(45);
    expect(parseIso8601Duration("PT2M")).toBe(120);
    expect(parseIso8601Duration("PT0S")).toBe(180);
    expect(parseIso8601Duration("invalid")).toBe(180);
    expect(parseIso8601Duration(null)).toBe(180);
  });

  it("decodes HTML entities without double-unescaping and rejects surrogate code points", () => {
    expect(
      decodeHtmlEntities("Midnight &amp; Dawn &quot;Session&quot; &#39;01 &lt;Live&gt;"),
    ).toBe('Midnight & Dawn "Session" \'01 <Live>');
    expect(decodeHtmlEntities("&amp;lt;script&amp;gt;")).toBe("&lt;script&gt;");
    expect(decodeHtmlEntities("&#55296;&#xDFFF;&#x110000;")).toBe(
      "&#55296;&#xDFFF;&#x110000;",
    );
  });
});

describe("range-stream helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("supports streamLocalAudioFile multi-chunk reading and clean cancel()", async () => {
    const wavPath = path.resolve(
      process.cwd(),
      "public",
      "audio",
      "seed",
      "tape-horizon.wav",
    );
    const fullRes = await streamLocalAudioFile(wavPath, null, false, "audio/wav");
    expect(fullRes.status).toBe(200);
    const allBytes = new Uint8Array(await fullRes.arrayBuffer());
    expect(allBytes.byteLength).toBeGreaterThan(65536);

    const cancelRes = await streamLocalAudioFile(wavPath, null, false, "audio/wav");
    const reader = cancelRes.body?.getReader();
    expect(reader).toBeDefined();
    const first = await reader!.read();
    expect(first.done).toBe(false);
    await expect(reader!.cancel("seek-abort")).resolves.toBeUndefined();
  });

  it("blocks private/loopback/link-local hosts, cancels 502 bodies, supports HEAD, and clears header timeout", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    for (const badUrl of [
      "http://cdn.example.com/track.mp3",
      "https://localhost/track.mp3",
      "https://127.0.0.1/track.mp3",
      "https://10.0.0.5/track.mp3",
      "https://192.168.1.20/track.mp3",
      "https://169.254.169.254/latest/meta-data/",
      "https://[::1]/track.mp3",
    ]) {
      const blocked = await proxyRemoteRangeStream(badUrl, null, false);
      expect(blocked.status).toBe(502);
    }
    expect(fetchMock).not.toHaveBeenCalled();

    const cancelBodySpy = vi.fn().mockResolvedValue(undefined);
    fetchMock.mockResolvedValueOnce({
      status: 302,
      headers: new Headers({ location: "https://127.0.0.1/evil" }),
      body: { cancel: cancelBodySpy },
    } as unknown as Response);

    const redirectRes = await proxyRemoteRangeStream(
      "https://demo.supabase.co/storage/v1/object/sign/audio-tracks/demo.mp3?token=t",
      "bytes=0-99",
      false,
    );
    expect(redirectRes.status).toBe(502);
    expect(cancelBodySpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ redirect: "manual" }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg", "Content-Length": "1234" },
      }),
    );
    const headRes = await proxyRemoteRangeStream(
      "https://demo.supabase.co/storage/v1/object/sign/audio-tracks/demo.mp3?token=t",
      null,
      true,
    );
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get("content-length")).toBe("1234");
    expect((await headRes.arrayBuffer()).byteLength).toBe(0);

    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(async (_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Response(new Uint8Array([9, 8, 7]), {
        status: 206,
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Range": "bytes 0-2/10",
          "Content-Length": "3",
        },
      });
    });

    const streamRes = await proxyRemoteRangeStream(
      "https://demo.supabase.co/storage/v1/object/sign/audio-tracks/demo.mp3?token=t",
      "bytes=0-2",
      false,
    );
    expect(streamRes.status).toBe(206);
    vi.advanceTimersByTime(30_000);
    expect(capturedSignal?.aborted).toBe(false);
    expect(new Uint8Array(await streamRes.arrayBuffer())).toEqual(
      new Uint8Array([9, 8, 7]),
    );
  });
});

describe("external media adapters", () => {
  const originalYoutubeKey = process.env.YOUTUBE_API_KEY;
  const originalJamendoId = process.env.JAMENDO_CLIENT_ID;
  const originalAudiusApp = process.env.AUDIUS_APP_NAME;

  beforeEach(() => {
    delete process.env.YOUTUBE_API_KEY;
    delete process.env.JAMENDO_CLIENT_ID;
    process.env.AUDIUS_APP_NAME = "MussyTest";
  });

  afterEach(() => {
    restoreEnv("YOUTUBE_API_KEY", originalYoutubeKey);
    restoreEnv("JAMENDO_CLIENT_ID", originalJamendoId);
    restoreEnv("AUDIUS_APP_NAME", originalAudiusApp);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("blocks browser execution via server-only guard", async () => {
    vi.stubGlobal("window", {});
    await expect(searchJamendoTracks("ambient", 5)).rejects.toThrow(/browser context/i);
    await expect(
      searchAllExternalSources({ query: "ambient", source: "all", limit: 5 }),
    ).rejects.toThrow(/browser context/i);
    await expect(resolveExternalPlayback("audius", "123")).rejects.toThrow(/browser context/i);
  });

  it("returns unconfigured status gracefully when Jamendo and YouTube keys are absent", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const jamendoRes = await searchJamendoTracks("ambient", 5);
    expect(jamendoRes.status).toEqual({
      provider: "jamendo",
      status: "unconfigured",
      count: 0,
      message: "Jamendo client ID not configured",
    });
    expect(jamendoRes.tracks).toEqual([]);

    const ytRes = await searchYouTubeVideos("ambient", 5);
    expect(ytRes.status).toEqual({
      provider: "youtube_embed",
      status: "unconfigured",
      count: 0,
      message: "YouTube Data API key not configured",
    });
    expect(ytRes.tracks).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("normalizes Jamendo tracks, filters unsafe stream URLs, and never exposes client_id", async () => {
    process.env.JAMENDO_CLIENT_ID = "secret-jamendo-client-id";
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        headers: { status: "success" },
        results: [
          {
            id: "19482",
            name: "Nocturne &amp; Mist",
            artist_name: "Elena Vance",
            album_name: "Quiet Hours",
            duration: 214.4,
            audio: "https://prod-1.storage.jamendo.com/?trackid=19482&format=mp32",
            album_image: "https://usercontent.jamendo.com?type=album&id=500&width=300",
            audiodownload_allowed: true,
          },
          {
            id: "19483",
            name: "Unsafe Track",
            artist_name: "Bad Host",
            duration: 120,
            audio: "http://insecure.example.com/track.mp3",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchJamendoTracks("nocturne", 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedUrl = new URL(calledUrl);
    expect(parsedUrl.origin + parsedUrl.pathname).toBe("https://api.jamendo.com/v3.0/tracks/");
    expect(parsedUrl.searchParams.get("client_id")).toBe("secret-jamendo-client-id");
    expect(parsedUrl.searchParams.get("namesearch")).toBe("nocturne");
    expect(parsedUrl.searchParams.get("audioformat")).toBe("mp32");
    expect(init.signal).toBeInstanceOf(AbortSignal);

    expect(result.status).toEqual({ provider: "jamendo", status: "ok", count: 1 });
    expect(result.tracks).toEqual([
      {
        id: "ext:jamendo:19482",
        slug: "jamendo-19482",
        title: "Nocturne & Mist",
        artistId: null,
        artistName: "Elena Vance",
        artistBio: null,
        albumId: null,
        albumTitle: "Quiet Hours",
        durationSec: 214,
        coverUrl: "https://usercontent.jamendo.com/?type=album&id=500&width=300",
        audioSourceType: "external_licensed",
        sourceProvider: "jamendo",
        licenseType: "cc_by",
        licenseAttribution: "Creative Commons — Jamendo",
        audioPath: null,
        externalStreamUrl: "https://prod-1.storage.jamendo.com/?trackid=19482&format=mp32",
        externalVideoId: null,
        externalId: "19482",
        isDownloadable: true,
        mood: null,
        bpm: null,
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("secret-jamendo-client-id");
  });

  it("normalizes Audius search tracks with stream URL and artwork fallback", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            id: "D7KyD",
            title: "Glass Skyline",
            duration: 196,
            downloadable: false,
            mood: "Chill",
            user: { name: "Kairo Synth" },
            artwork: { "150x150": "https://cdn.audius.co/img150.jpg" },
          },
          {
            id: "blocked",
            title: "Blocked Track",
            is_streamable: false,
            duration: 100,
            user: { name: "No Stream" },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchAudiusTracks("skyline", 5);
    expect(result.status).toEqual({ provider: "audius", status: "ok", count: 1 });
    expect(result.tracks[0]).toMatchObject({
      id: "ext:audius:D7KyD",
      title: "Glass Skyline",
      artistName: "Kairo Synth",
      durationSec: 196,
      coverUrl: "https://cdn.audius.co/img150.jpg",
      audioSourceType: "external_licensed",
      sourceProvider: "audius",
      licenseType: "cc_by",
      externalStreamUrl:
        "https://api.audius.co/v1/tracks/D7KyD/stream?app_name=MussyTest",
      externalId: "D7KyD",
      isDownloadable: false,
      mood: "Chill",
    });
  });

  it("searches Archive.org and resolves primary MP3 audio metadata in parallel", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      if (urlStr.includes("advancedsearch.php")) {
        return jsonResponse({
          response: {
            docs: [
              {
                identifier: "old-radio-tape",
                title: "Old Radio Tape",
                creator: "Archive Collective",
                licenseurl: "https://creativecommons.org/publicdomain/zero/1.0/",
              },
              {
                identifier: "broken-item",
                title: "Broken Item",
                creator: "Nobody",
              },
            ],
          },
        });
      }
      if (urlStr.includes("/metadata/old-radio-tape")) {
        return jsonResponse({
          files: [
            { name: "empty.mp3", size: "0", length: "10" },
            { name: "folder/track 01.ogg", format: "Ogg Vorbis", size: "12000", length: "140" },
            { name: "folder/track 01.mp3", format: "VBR MP3", size: "45000", length: "03:05" },
          ],
        });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchArchiveOrgTracks("radio", 4);
    expect(result.status).toEqual({ provider: "archive_org", status: "ok", count: 1 });
    expect(result.tracks).toHaveLength(1);
    expect(result.tracks[0]).toMatchObject({
      id: "ext:archive_org:old-radio-tape",
      title: "Old Radio Tape",
      artistName: "Archive Collective",
      durationSec: 185,
      coverUrl: "https://archive.org/services/img/old-radio-tape",
      audioSourceType: "external_licensed",
      sourceProvider: "archive_org",
      licenseType: "cc0",
      externalStreamUrl:
        "https://archive.org/download/old-radio-tape/folder/track%2001.mp3",
      externalId: "old-radio-tape",
      isDownloadable: true,
    });
  });

  it("calls YouTube Data API v3 search + videos, decodes entities, and never leaks youtubeApiKey", async () => {
    process.env.YOUTUBE_API_KEY = "secret-youtube-api-key-999";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          items: [
            {
              id: { videoId: "dQw4w9WgXcQ" },
              snippet: {
                title: "Lofi &amp; Rain &#39;Mix&#39;",
                channelTitle: "Mellow &quot;Beats&quot;",
                thumbnails: {
                  high: { url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" },
                },
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: [{ id: "dQw4w9WgXcQ", contentDetails: { duration: "PT3M45S" } }],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchYouTubeVideos("lofi", 5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [searchCall] = fetchMock.mock.calls[0] as [string];
    const searchUrl = new URL(searchCall);
    expect(searchUrl.origin + searchUrl.pathname).toBe(
      "https://www.googleapis.com/youtube/v3/search",
    );
    expect(searchUrl.searchParams.get("videoEmbeddable")).toBe("true");
    expect(searchUrl.searchParams.get("videoCategoryId")).toBe("10");
    expect(searchUrl.searchParams.get("key")).toBe("secret-youtube-api-key-999");

    expect(result.status).toEqual({ provider: "youtube_embed", status: "ok", count: 1 });
    expect(result.tracks[0]).toEqual({
      id: "ext:youtube_embed:dQw4w9WgXcQ",
      slug: "youtube-dQw4w9WgXcQ",
      title: "Lofi & Rain 'Mix'",
      artistId: null,
      artistName: 'Mellow "Beats"',
      artistBio: null,
      albumId: null,
      albumTitle: null,
      durationSec: 225,
      coverUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
      audioSourceType: "youtube_embed",
      sourceProvider: "youtube_embed",
      licenseType: "youtube_official",
      licenseAttribution: "Official YouTube Embedded Player",
      audioPath: null,
      externalStreamUrl: null,
      externalVideoId: "dQw4w9WgXcQ",
      externalId: "dQw4w9WgXcQ",
      isDownloadable: false,
      mood: null,
      bpm: null,
    });
    expect(JSON.stringify(result)).not.toContain("secret-youtube-api-key-999");
  });

  it("redacts API keys from error messages when upstream fails", async () => {
    process.env.YOUTUBE_API_KEY = "secret-yt-key-abc";
    process.env.JAMENDO_CLIENT_ID = "secret-jamendo-key-xyz";
    const fetchMock = vi.fn().mockRejectedValue(
      new Error(
        "Request failed for https://www.googleapis.com/youtube/v3/search?key=secret-yt-key-abc&client_id=secret-jamendo-key-xyz",
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const aggregated = await searchAllExternalSources({
      query: "ambient",
      source: "all",
      limit: 6,
    });

    const serialized = JSON.stringify(aggregated);
    expect(serialized).not.toContain("secret-yt-key-abc");
    expect(serialized).not.toContain("secret-jamendo-key-xyz");
    expect(aggregated.providers).toHaveLength(6);
    expect(aggregated.providers.every((p) => p.status === "error")).toBe(true);
  });

  it("includes sanitized upstream JSON error details on non-OK HTTP status without leaking keys", async () => {
    process.env.YOUTUBE_API_KEY = "secret-yt-key-abc";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 403,
              message: "Permission denied for key secret-yt-key-abc.",
            },
          },
          403,
        ),
      ),
    );

    const res = await searchYouTubeVideos("ambient", 5);
    expect(res.status.status).toBe("error");
    expect(res.status.message).toContain("Upstream HTTP 403");
    expect(res.status.message).toContain("Permission denied for key [REDACTED].");
    expect(res.status.message).not.toContain("secret-yt-key-abc");
  });

  it("resolves playback descriptors across all external providers", async () => {
    process.env.JAMENDO_CLIENT_ID = "jam-key";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      if (urlStr.includes("api.jamendo.com")) {
        return jsonResponse({
          results: [
            {
              id: "777",
              audio: "https://prod-1.storage.jamendo.com/?trackid=777&format=mp32",
            },
          ],
        });
      }
      if (urlStr.includes("archive.org/metadata/item-1")) {
        return jsonResponse({
          metadata: { licenseurl: "https://creativecommons.org/licenses/by/4.0/" },
          files: [{ name: "audio.mp3", format: "VBR MP3", size: "1024" }],
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await resolveExternalPlayback("youtube_embed", "abc123XYZ")).toEqual({
      trackId: "ext:youtube_embed:abc123XYZ",
      sourceType: "youtube_embed",
      streamUrl: null,
      videoId: "abc123XYZ",
      mimeType: null,
      sourceProvider: "youtube_embed",
      licenseType: "youtube_official",
      licenseAttribution: "Official YouTube Embedded Player",
      expiresAt: null,
    });

    expect(await resolveExternalPlayback("audius", "aud99")).toEqual({
      trackId: "ext:audius:aud99",
      sourceType: "external_licensed",
      streamUrl: "https://api.audius.co/v1/tracks/aud99/stream?app_name=MussyTest",
      videoId: null,
      mimeType: "audio/mpeg",
      sourceProvider: "audius",
      licenseType: "cc_by",
      licenseAttribution: "Audius Stream",
      expiresAt: null,
    });

    expect(await resolveExternalPlayback("jamendo", "777")).toEqual({
      trackId: "ext:jamendo:777",
      sourceType: "external_licensed",
      streamUrl: "https://prod-1.storage.jamendo.com/?trackid=777&format=mp32",
      videoId: null,
      mimeType: "audio/mpeg",
      sourceProvider: "jamendo",
      licenseType: "cc_by",
      licenseAttribution: "Creative Commons — Jamendo",
      expiresAt: null,
    });

    expect(await resolveExternalPlayback("archive_org", "item-1")).toEqual({
      trackId: "ext:archive_org:item-1",
      sourceType: "external_licensed",
      streamUrl: "https://archive.org/download/item-1/audio.mp3",
      videoId: null,
      mimeType: "audio/mpeg",
      sourceProvider: "archive_org",
      licenseType: "cc_by",
      licenseAttribution: "Internet Archive Audio",
      expiresAt: null,
    });
  });

  it("rejects unsafe upstream track IDs containing traversal or slashes across adapters", async () => {
    process.env.JAMENDO_CLIENT_ID = "jam-key";
    process.env.YOUTUBE_API_KEY = "yt-key";

    const jamFetch = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        results: [
          {
            id: "../escape",
            name: "Bad",
            artist_name: "Bad",
            audio: "https://prod-1.storage.jamendo.com/?trackid=1",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", jamFetch);
    expect((await searchJamendoTracks("bad", 5)).tracks).toEqual([]);

    const audFetch = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        data: [{ id: "bad/id", title: "Bad", user: { name: "Bad" } }],
      }),
    );
    vi.stubGlobal("fetch", audFetch);
    expect((await searchAudiusTracks("bad", 5)).tracks).toEqual([]);

    const arcFetch = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        response: { docs: [{ identifier: "../etc", title: "Bad" }] },
      }),
    );
    vi.stubGlobal("fetch", arcFetch);
    expect((await searchArchiveOrgTracks("bad", 5)).tracks).toEqual([]);

    const ytFetch = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        items: [
          {
            id: { videoId: "../../bad" },
            snippet: { title: "Bad", channelTitle: "Bad" },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", ytFetch);
    expect((await searchYouTubeVideos("bad", 5)).tracks).toEqual([]);
  });

  it("parses live Vietnamese chart tracks from YouTube Music chart playlist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse({
          contents: {
            twoColumnBrowseResultsRenderer: {
              secondaryContents: {
                sectionListRenderer: {
                  contents: [
                    {
                      musicPlaylistShelfRenderer: {
                        contents: [
                          {
                            musicResponsiveListItemRenderer: {
                              playlistItemData: { videoId: "hdG28jrzjmU" },
                              flexColumns: [
                                {
                                  musicResponsiveListItemFlexColumnRenderer: {
                                    text: { runs: [{ text: "Chuyện Tình Tứ Cứ Từ Từ Tính" }] },
                                  },
                                },
                                {
                                  musicResponsiveListItemFlexColumnRenderer: {
                                    text: {
                                      runs: [
                                        {
                                          text: "MIN &amp; Trúc Nhân",
                                          navigationEndpoint: {
                                            browseEndpoint: {
                                              browseEndpointContextSupportedConfigs: {
                                                browseEndpointContextMusicConfig: {
                                                  pageType: "MUSIC_PAGE_TYPE_ARTIST",
                                                },
                                              },
                                            },
                                          },
                                        },
                                      ],
                                    },
                                  },
                                },
                              ],
                              fixedColumns: [
                                {
                                  musicResponsiveListItemFixedColumnRenderer: {
                                    text: { runs: [{ text: "4:17" }] },
                                  },
                                },
                              ],
                              thumbnail: {
                                musicThumbnailRenderer: {
                                  thumbnail: {
                                    thumbnails: [
                                      { url: "https://i.ytimg.com/vi/hdG28jrzjmU/hqdefault.jpg" },
                                    ],
                                  },
                                },
                              },
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
        }),
      ),
    );

    const tracks = await getTrendingVietnameseTracks(12);
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: "ext:youtube_embed:hdG28jrzjmU",
      title: "Chuyện Tình Tứ Cứ Từ Từ Tính",
      artistName: "MIN & Trúc Nhân",
      durationSec: 257,
      audioSourceType: "youtube_embed",
      licenseAttribution: null,
    });
  });
});
