// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractYouTubeVideoId,
  resolveImportedTrackFromUrl,
} from "@/lib/audio/link-importer";
import { POST as importLinkPost } from "@/app/api/tracks/import-link/route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("link importer & /api/tracks/import-link", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("extracts video IDs from watch, youtu.be, music.youtube, and shorts links", () => {
    expect(
      extractYouTubeVideoId(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ")),
    ).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId(new URL("https://youtu.be/jfKfPfyJRdk"))).toBe(
      "jfKfPfyJRdk",
    );
    expect(
      extractYouTubeVideoId(new URL("https://music.youtube.com/watch?v=dQw4w9WgXcQ")),
    ).toBe("dQw4w9WgXcQ");
    expect(
      extractYouTubeVideoId(new URL("https://www.youtube.com/shorts/abcDEF12345")),
    ).toBe("abcDEF12345");
  });

  it("imports a YouTube link via official oEmbed without needing Data API v3", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse({
          title: "Rick Astley - Never Gonna Give You Up",
          author_name: "Rick Astley",
          thumbnail_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
        }),
      ),
    );

    const res = await resolveImportedTrackFromUrl({
      url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.track.id).toBe("ext:youtube_embed:dQw4w9WgXcQ");
      expect(res.track.audioSourceType).toBe("youtube_embed");
      expect(res.track.externalVideoId).toBe("dQw4w9WgXcQ");
      expect(res.track.title).toBe("Rick Astley - Never Gonna Give You Up");
      expect(res.track.artistName).toBe("Rick Astley");
    }
  });

  it("blocks private/loopback SSRF URLs and imports valid public HTTPS audio URLs", async () => {
    const ssrfRes = await resolveImportedTrackFromUrl({
      url: "https://127.0.0.1/secret.mp3",
    });
    expect(ssrfRes.ok).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { "content-type": "audio/mpeg" },
        }),
      ),
    );

    const req = new Request("http://localhost:3000/api/tracks/import-link", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.99.88.77",
      },
      body: JSON.stringify({
        url: "https://cdn.example.com/audio/midnight-demo.mp3",
        title: "Midnight Demo",
        artist: "Studio Host",
      }),
    });

    const apiRes = await importLinkPost(req);
    expect(apiRes.status).toBe(200);
    const body = (await apiRes.json()) as { data?: { track?: { id: string; title: string; externalStreamUrl: string } } };
    expect(body.data?.track?.id).toMatch(/^local:url:[0-9a-f]{16}$/);
    expect(body.data?.track?.title).toBe("Midnight Demo");
    expect(body.data?.track?.externalStreamUrl).toBe(
      "https://cdn.example.com/audio/midnight-demo.mp3",
    );
  });
});
