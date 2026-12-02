// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLrclibLyrics } from "@/lib/lyrics/lrclib";

const USER_AGENT = "Mussy/0.1.0 (https://mussy.local)";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("fetchLrclibLyrics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("queries /api/get with User-Agent header and parses synced lyrics", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        id: 101,
        trackName: "Tape Horizon",
        artistName: "Kuro Tape Ensemble",
        albumName: "Midnight Console",
        duration: 180,
        instrumental: false,
        plainLyrics: "Line one\nLine two",
        syncedLyrics: "[00:01.00] Line one\n[00:05.50] Line two",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLrclibLyrics(
      {
        trackName: "Tape Horizon",
        artistName: "Kuro Tape Ensemble",
        albumName: "Midnight Console",
        durationSec: 180.4,
      },
      USER_AGENT,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedUrl = new URL(calledUrl);
    expect(parsedUrl.origin + parsedUrl.pathname).toBe("https://lrclib.net/api/get");
    expect(parsedUrl.searchParams.get("track_name")).toBe("Tape Horizon");
    expect(parsedUrl.searchParams.get("artist_name")).toBe("Kuro Tape Ensemble");
    expect(parsedUrl.searchParams.get("album_name")).toBe("Midnight Console");
    expect(parsedUrl.searchParams.get("duration")).toBe("180");
    expect(new Headers(init.headers).get("User-Agent")).toBe(USER_AGENT);
    expect(init.signal).toBeInstanceOf(AbortSignal);

    expect(result).toEqual({
      found: true,
      format: "lrc",
      plainText: "Line one\nLine two",
      syncedLines: [
        { timeMs: 1000, text: "Line one" },
        { timeMs: 5500, text: "Line two" },
      ],
      language: "en",
      isInstrumental: false,
      sourceProvider: "lrclib",
      rightsAttribution: "Lyrics provided via LRCLIB",
    });
  });

  it("falls back to /api/search on 404 and prefers closest match within 15s", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: "Track not found" }, 404))
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: 201,
            duration: 240,
            instrumental: false,
            plainLyrics: "Far duration match",
            syncedLyrics: "[00:10.00] Far duration match",
          },
          {
            id: 202,
            duration: 183,
            instrumental: false,
            plainLyrics: "Close duration match",
            syncedLyrics: "[00:02.00] Close duration match",
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLrclibLyrics(
      {
        trackName: "Signal Drift",
        artistName: "Kuro Tape Ensemble",
        durationSec: 180,
      },
      USER_AGENT,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [searchUrl, searchInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const parsedSearch = new URL(searchUrl);
    expect(parsedSearch.origin + parsedSearch.pathname).toBe("https://lrclib.net/api/search");
    expect(parsedSearch.searchParams.get("track_name")).toBe("Signal Drift");
    expect(parsedSearch.searchParams.get("artist_name")).toBe("Kuro Tape Ensemble");
    expect(new Headers(searchInit.headers).get("User-Agent")).toBe(USER_AGENT);

    expect(result).toEqual({
      found: true,
      format: "lrc",
      plainText: "Close duration match",
      syncedLines: [{ timeMs: 2000, text: "Close duration match" }],
      language: "en",
      isInstrumental: false,
      sourceProvider: "lrclib",
      rightsAttribution: "Lyrics provided via LRCLIB",
    });
  });

  it("falls back to /api/search when /api/get returns empty lyrics and handles plain text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          id: 301,
          instrumental: false,
          plainLyrics: "   ",
          syncedLyrics: "",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: 302,
            instrumental: false,
            plainLyrics: "",
            syncedLyrics: "",
          },
          {
            id: 303,
            instrumental: false,
            plainLyrics: "Plain verse one\nPlain verse two",
            syncedLyrics: null,
          },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLrclibLyrics(
      {
        trackName: "Harbor Bell",
        artistName: "Lumen Harbor",
      },
      USER_AGENT,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      found: true,
      format: "plain",
      plainText: "Plain verse one\nPlain verse two",
      syncedLines: [],
      language: "en",
      isInstrumental: false,
      sourceProvider: "lrclib",
      rightsAttribution: "Lyrics provided via LRCLIB",
    });
  });

  it("supports instrumental responses from LRCLIB", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        id: 401,
        instrumental: true,
        plainLyrics: null,
        syncedLyrics: null,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchLrclibLyrics(
      {
        trackName: "Graphite Study",
        artistName: "Atelier Drift",
      },
      USER_AGENT,
    );

    expect(result).toEqual({
      found: true,
      format: "plain",
      plainText: null,
      syncedLines: [],
      language: "en",
      isInstrumental: true,
      sourceProvider: "lrclib",
      rightsAttribution: "Lyrics provided via LRCLIB",
    });
  });

  it("returns null gracefully on empty search results, network errors, timeouts, or malformed JSON", async () => {
    const emptyFetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse([]));
    vi.stubGlobal("fetch", emptyFetch);
    await expect(
      fetchLrclibLyrics({ trackName: "Unknown", artistName: "Nobody" }, USER_AGENT),
    ).resolves.toBeNull();

    const networkErrFetch = vi.fn().mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"));
    vi.stubGlobal("fetch", networkErrFetch);
    await expect(
      fetchLrclibLyrics({ trackName: "Unknown", artistName: "Nobody" }, USER_AGENT),
    ).resolves.toBeNull();

    const malformedFetch = vi.fn().mockResolvedValueOnce(
      new Response("not-valid-json{", { status: 200 }),
    );
    vi.stubGlobal("fetch", malformedFetch);
    await expect(
      fetchLrclibLyrics({ trackName: "Unknown", artistName: "Nobody" }, USER_AGENT),
    ).resolves.toBeNull();

    const serverErrFetch = vi.fn().mockResolvedValueOnce(jsonResponse({ error: "down" }, 503));
    vi.stubGlobal("fetch", serverErrFetch);
    await expect(
      fetchLrclibLyrics({ trackName: "Unknown", artistName: "Nobody" }, USER_AGENT),
    ).resolves.toBeNull();

    const blankFetch = vi.fn();
    vi.stubGlobal("fetch", blankFetch);
    await expect(
      fetchLrclibLyrics({ trackName: "   ", artistName: "Nobody" }, USER_AGENT),
    ).resolves.toBeNull();
    expect(blankFetch).not.toHaveBeenCalled();
  });
});
