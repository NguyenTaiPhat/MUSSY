// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLyricsCandidates,
  cleanArtistName,
  cleanMetadataString,
} from "@/lib/lyrics/normalize-query";
import { fetchLyricsOvh } from "@/lib/lyrics/lyrics-ovh";
import { fetchMultiSourceLyrics } from "@/lib/lyrics/multi-source-lyrics";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("multi-source lyrics engine", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("cleans noisy YouTube/catalog titles and splits Artist - Track pairs", () => {
    expect(cleanMetadataString("Yellow (Official Video) [4K]")).toBe("Yellow");
    expect(cleanArtistName("Coldplay - Topic")).toBe("Coldplay");

    const candidates = buildLyricsCandidates(
      "Coldplay - Yellow (Official Video) feat. Guest",
      "ColdplayVEVO",
    );
    expect(candidates.some((c) => c.trackName === "Yellow" && c.artistName === "Coldplay")).toBe(
      true,
    );
  });

  it("falls back through LRCLIB -> relaxed LRCLIB -> Lyrics.ovh", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("lrclib.net")) {
        return jsonResponse([], 404);
      }
      if (url.includes("api.lyrics.ovh/v1/")) {
        return jsonResponse({
          lyrics: "Paroles de la chanson Yellow par Coldplay\nLook at the stars",
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchMultiSourceLyrics(
      {
        trackName: "Yellow (Official Audio)",
        artistName: "Coldplay",
      },
      "Mussy/0.1.0",
    );

    expect(res).toEqual({
      found: true,
      format: "plain",
      plainText: "Look at the stars",
      syncedLines: [],
      language: "en",
      isInstrumental: false,
      sourceProvider: "lyrics_ovh",
      rightsAttribution: "Lyrics provided via Lyrics.ovh",
    });
  });

  it("returns null gracefully when Lyrics.ovh fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("timeout")));
    await expect(
      fetchLyricsOvh({ trackName: "Unknown", artistName: "Artist" }),
    ).resolves.toBeNull();
  });

  it("rejects mismatched-artist LRCLIB relaxed matches like same-title English songs", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("lrclib.net/api/get")) {
        return jsonResponse({}, 404);
      }
      if (url.includes("lrclib.net/api/search")) {
        return jsonResponse([
          {
            id: 999,
            trackName: "My Garden",
            artistName: "Unrelated English Artist",
            duration: 165,
            plainLyrics: "Yeah, you got a lot of wrong lyrics",
            syncedLyrics: "[00:10.00] Yeah, you got a lot of wrong lyrics",
          },
        ]);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchMultiSourceLyrics(
      {
        trackName: "My Garden",
        artistName: "Hằng ssi",
        durationSec: 167,
      },
      "Mussy/0.1.0",
    );

    expect(res).toBeNull();
  });

  it("accepts relaxed LRCLIB match when diacritic-insensitive artist and title match", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("lrclib.net/api/get")) {
        return jsonResponse({}, 404);
      }
      if (url.includes("lrclib.net/api/search?track_name=")) {
        return jsonResponse([]);
      }
      if (url.includes("lrclib.net/api/search?q=")) {
        return jsonResponse([
          {
            id: 1001,
            trackName: "My Garden",
            artistName: "Hang ssi",
            duration: 167,
            plainLyrics: "Khu vườn của em",
            syncedLyrics: "[00:05.00] Khu vườn của em",
          },
        ]);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchMultiSourceLyrics(
      {
        trackName: "My Garden",
        artistName: "Hằng ssi",
        durationSec: 167,
      },
      "Mussy/0.1.0",
    );

    expect(res?.found).toBe(true);
    expect(res?.plainText).toBe("Khu vườn của em");
  });
});
