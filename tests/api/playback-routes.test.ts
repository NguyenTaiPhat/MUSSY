// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as externalSearchGet } from "@/app/api/external/search/route";
import { POST as playbackUrlPost } from "@/app/api/tracks/[id]/playback-url/route";
import { GET as streamGet, HEAD as streamHead } from "@/app/api/stream/[id]/route";
import { GET as lyricsGet } from "@/app/api/tracks/[id]/lyrics/route";

const TAPE_HORIZON_ID = "44444444-4444-4444-8444-444444444401";
const DB_TRACK_UUID = "55555555-5555-4555-8555-555555555501";
const UNKNOWN_UUID = "99999999-9999-4999-8999-999999999999";

const mockIsSupabaseConfigured = vi.fn(() => false);
const mockGetExternalMediaConfig = vi.fn(() => ({
  youtubeApiKey: null as string | null,
  jamendoClientId: null as string | null,
  audiusAppName: "Mussy",
  lrclibUserAgent: "Mussy/0.1.0 (http://localhost:3000)",
}));

const mockTrackMaybeSingle = vi.fn();
const mockLyricsMaybeSingle = vi.fn();
const mockArtistMaybeSingle = vi.fn();
const mockAlbumMaybeSingle = vi.fn();
const mockAdminLyricsUpsert = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => mockIsSupabaseConfigured(),
  getExternalMediaConfig: () => mockGetExternalMediaConfig(),
  getPublicSupabaseEnv: () => ({ url: "https://demo.supabase.co", anonKey: "anon" }),
  getServerSupabaseEnv: () => ({
    url: "https://demo.supabase.co",
    anonKey: "anon",
    serviceRoleKey: "service-role",
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle:
            table === "lyrics"
              ? mockLyricsMaybeSingle
              : table === "artists"
                ? mockArtistMaybeSingle
                : table === "albums"
                  ? mockAlbumMaybeSingle
                  : mockTrackMaybeSingle,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      upsert: mockAdminLyricsUpsert,
    }),
    storage: {
      from: () => ({
        createSignedUrl: mockCreateSignedUrl,
      }),
    },
  }),
}));

function makeParamsContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("playback, stream, external search, and lyrics routes", () => {
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(false);
    mockGetExternalMediaConfig.mockReturnValue({
      youtubeApiKey: null,
      jamendoClientId: null,
      audiusAppName: "Mussy",
      lrclibUserAgent: "Mussy/0.1.0 (http://localhost:3000)",
    });
    mockAdminLyricsUpsert.mockResolvedValue({ error: null });
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    if (originalServiceKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    }
    vi.unstubAllGlobals();
  });

  describe("GET /api/external/search", () => {
    it("returns 400 when q is missing or invalid", async () => {
      const req = new Request("http://localhost:3000/api/external/search?q=&source=all", {
        headers: { "x-forwarded-for": "10.10.0.1" },
      });
      const res = await externalSearchGet(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns normalized tracks and provider statuses on valid search", async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: "aud123",
                title: "Midnight Pulse",
                duration: 205,
                user: { name: "Audius Producer" },
                artwork: { "480x480": "https://cdn.audius.co/art.jpg" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      vi.stubGlobal("fetch", fetchMock);

      const req = new Request(
        "http://localhost:3000/api/external/search?q=midnight&source=audius&limit=5",
        { headers: { "x-forwarded-for": "10.10.0.2" } },
      );
      const res = await externalSearchGet(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.error).toBeNull();
      expect(json.data.providers).toEqual([{ provider: "audius", status: "ok", count: 1 }]);
      expect(json.data.tracks).toHaveLength(1);
      expect(json.data.tracks[0].id).toBe("ext:audius:aud123");
    });

    it("rate-limits excessive external search requests with 429", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const makeReq = () =>
        new Request("http://localhost:3000/api/external/search?q=ambient&source=audius", {
          headers: { "x-forwarded-for": "10.10.9.99" },
        });

      for (let i = 0; i < 30; i += 1) {
        const res = await externalSearchGet(makeReq());
        expect(res.status).toBe(200);
      }

      const limited = await externalSearchGet(makeReq());
      expect(limited.status).toBe(429);
    });
  });

  describe("POST /api/tracks/[id]/playback-url", () => {
    it("returns 400 on invalid track id", async () => {
      const req = new Request("http://localhost:3000/api/tracks/bad-id/playback-url", {
        method: "POST",
        headers: { "x-forwarded-for": "10.10.1.1" },
      });
      const res = await playbackUrlPost(req, makeParamsContext("ext:jamendo:../evil"));
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("INVALID_TRACK_ID");
    });

    it("resolves CC0 seed fallback track when Supabase is unconfigured", async () => {
      const req = new Request(
        `http://localhost:3000/api/tracks/${TAPE_HORIZON_ID}/playback-url`,
        {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.2" },
        },
      );
      const res = await playbackUrlPost(req, makeParamsContext(TAPE_HORIZON_ID));
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({
        trackId: TAPE_HORIZON_ID,
        sourceType: "supabase_storage",
        streamUrl: `/api/stream/${TAPE_HORIZON_ID}`,
        videoId: null,
        mimeType: "audio/wav",
        sourceProvider: "cc0_seed",
        licenseType: "cc0",
        licenseAttribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
        expiresAt: null,
      });
    });

    it("resolves external youtube_embed and audius track IDs", async () => {
      const ytReq = new Request(
        "http://localhost:3000/api/tracks/ext:youtube_embed:dQw4w9WgXcQ/playback-url",
        { method: "POST", headers: { "x-forwarded-for": "10.10.1.3" } },
      );
      const ytRes = await playbackUrlPost(
        ytReq,
        makeParamsContext("ext:youtube_embed:dQw4w9WgXcQ"),
      );
      const ytJson = await ytRes.json();

      expect(ytRes.status).toBe(200);
      expect(ytJson.data).toMatchObject({
        trackId: "ext:youtube_embed:dQw4w9WgXcQ",
        sourceType: "youtube_embed",
        streamUrl: null,
        videoId: "dQw4w9WgXcQ",
        sourceProvider: "youtube_embed",
      });

      const audReq = new Request(
        "http://localhost:3000/api/tracks/ext:audius:trk42/playback-url",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": "10.10.1.3",
          },
          body: JSON.stringify({}),
        },
      );
      const audRes = await playbackUrlPost(audReq, makeParamsContext("ext:audius:trk42"));
      const audJson = await audRes.json();

      expect(audRes.status).toBe(200);
      expect(audJson.data.streamUrl).toBe(
        "https://api.audius.co/v1/tracks/trk42/stream?app_name=Mussy",
      );
    });

    it("enforces published status (404) and verified rights (403) when Supabase is configured", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "draft",
          rights_status: "verified",
          audio_source_type: "supabase_storage",
          audio_path: "tracks/demo.mp3",
          external_stream_url: null,
          external_video_id: null,
          external_id: null,
          mime_type: "audio/mpeg",
          source_provider: "admin_upload",
          license_type: "owned",
          license_attribution: null,
        },
        error: null,
      });

      const draftRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.4" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect(draftRes.status).toBe(404);

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "pending",
          audio_source_type: "supabase_storage",
          audio_path: "tracks/demo.mp3",
          external_stream_url: null,
          external_video_id: null,
          external_id: null,
          mime_type: "audio/mpeg",
          source_provider: "admin_upload",
          license_type: "owned",
          license_attribution: null,
        },
        error: null,
      });

      const unverifiedRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.4" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const unverifiedJson = await unverifiedRes.json();
      expect(unverifiedRes.status).toBe(403);
      expect(unverifiedJson.error.code).toBe("RIGHTS_UNVERIFIED");

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "supabase_storage",
          audio_path: "tracks/demo.mp3",
          external_stream_url: null,
          external_video_id: null,
          external_id: null,
          mime_type: "audio/mpeg",
          source_provider: "admin_upload",
          license_type: "owned",
          license_attribution: "Owned Catalog",
        },
        error: null,
      });

      const okRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.4" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const okJson = await okRes.json();
      expect(okRes.status).toBe(200);
      expect(okJson.data.streamUrl).toBe(`/api/stream/${DB_TRACK_UUID}`);
    });

    it("re-resolves Jamendo stream URL, resolves YouTube DB row, and rejects unsafe external stream URLs", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);
      mockGetExternalMediaConfig.mockReturnValue({
        youtubeApiKey: null,
        jamendoClientId: "jam-secret-key",
        audiusAppName: "Mussy",
        lrclibUserAgent: "Mussy/0.1.0",
      });

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "external_licensed",
          audio_path: null,
          external_stream_url: "https://stale.jamendo.com/old.mp3",
          external_video_id: null,
          external_id: "888",
          mime_type: "audio/mpeg",
          source_provider: "jamendo",
          license_type: "cc_by",
          license_attribution: "Jamendo CC BY",
        },
        error: null,
      });

      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [{ id: "888", audio: "https://fresh.jamendo.com/new.mp3" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      vi.stubGlobal("fetch", fetchMock);

      const jamRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const jamJson = await jamRes.json();
      expect(jamRes.status).toBe(200);
      expect(jamJson.data.streamUrl).toBe("https://fresh.jamendo.com/new.mp3");
      expect(JSON.stringify(jamJson)).not.toContain("jam-secret-key");

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "youtube_embed",
          audio_path: null,
          external_stream_url: null,
          external_video_id: "ytVideo1234",
          external_id: "ytVideo1234",
          mime_type: null,
          source_provider: "youtube_embed",
          license_type: "youtube_official",
          license_attribution: null,
        },
        error: null,
      });

      const ytRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const ytJson = await ytRes.json();
      expect(ytRes.status).toBe(200);
      expect(ytJson.data).toMatchObject({
        sourceType: "youtube_embed",
        streamUrl: null,
        videoId: "ytVideo1234",
      });

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "external_licensed",
          audio_path: null,
          external_stream_url: "http://insecure.example.com/bad.mp3",
          external_video_id: null,
          external_id: null,
          mime_type: "audio/mpeg",
          source_provider: "admin_upload",
          license_type: "licensed",
          license_attribution: null,
        },
        error: null,
      });

      const unsafeRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect(unsafeRes.status).toBe(502);

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "youtube_embed",
          audio_path: null,
          external_stream_url: null,
          external_video_id: "../evil",
          external_id: null,
          mime_type: null,
          source_provider: "youtube_embed",
          license_type: "youtube_official",
          license_attribution: null,
        },
        error: null,
      });

      const badYtRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect(badYtRes.status).toBe(502);

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { message: "relation pg_internal_secret does not exist" },
      });
      const dbErrRes = await playbackUrlPost(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/playback-url`, {
          method: "POST",
          headers: { "x-forwarded-for": "10.10.1.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const dbErrJson = await dbErrRes.json();
      expect(dbErrRes.status).toBe(500);
      expect(dbErrJson.error.message).not.toContain("pg_internal_secret");
    });
  });

  describe("GET & HEAD /api/stream/[id]", () => {
    const seedPath = path.resolve(
      process.cwd(),
      "public",
      "audio",
      "seed",
      "tape-horizon.wav",
    );
    const seedBytes = fs.readFileSync(seedPath);

    it("returns 400 on non-UUID and 404 on unknown UUID", async () => {
      const badRes = await streamGet(
        new Request("http://localhost:3000/api/stream/ext:jamendo:1", {
          headers: { "x-forwarded-for": "10.10.2.1" },
        }),
        makeParamsContext("ext:jamendo:1"),
      );
      expect(badRes.status).toBe(400);

      const missingRes = await streamGet(
        new Request(`http://localhost:3000/api/stream/${UNKNOWN_UUID}`, {
          headers: { "x-forwarded-for": "10.10.2.1" },
        }),
        makeParamsContext(UNKNOWN_UUID),
      );
      expect(missingRes.status).toBe(404);
    });

    it("streams full 200 WAV file and supports HEAD", async () => {
      const res = await streamGet(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          headers: { "x-forwarded-for": "10.10.2.2" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("accept-ranges")).toBe("bytes");
      expect(res.headers.get("content-type")).toBe("audio/wav");
      expect(res.headers.get("content-length")).toBe(String(seedBytes.byteLength));
      const body = new Uint8Array(await res.arrayBuffer());
      expect(body.byteLength).toBe(seedBytes.byteLength);
      expect(Buffer.from(body.slice(0, 4)).toString("ascii")).toBe("RIFF");

      const headRes = await streamHead(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          method: "HEAD",
          headers: { "x-forwarded-for": "10.10.2.2" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get("content-length")).toBe(String(seedBytes.byteLength));
      expect((await headRes.arrayBuffer()).byteLength).toBe(0);
    });

    it("streams 206 Partial Content for bytes=0-99 and bytes=100- and 416 for invalid ranges", async () => {
      const partial1 = await streamGet(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          headers: { range: "bytes=0-99", "x-forwarded-for": "10.10.2.3" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(partial1.status).toBe(206);
      expect(partial1.headers.get("content-range")).toBe(
        `bytes 0-99/${seedBytes.byteLength}`,
      );
      expect(partial1.headers.get("content-length")).toBe("100");
      const chunk1 = new Uint8Array(await partial1.arrayBuffer());
      expect(Buffer.from(chunk1)).toEqual(seedBytes.subarray(0, 100));

      const partial2 = await streamGet(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          headers: { range: "bytes=100-", "x-forwarded-for": "10.10.2.3" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(partial2.status).toBe(206);
      expect(partial2.headers.get("content-range")).toBe(
        `bytes 100-${seedBytes.byteLength - 1}/${seedBytes.byteLength}`,
      );
      expect(partial2.headers.get("content-length")).toBe(
        String(seedBytes.byteLength - 100),
      );
      const chunk2 = new Uint8Array(await partial2.arrayBuffer());
      expect(Buffer.from(chunk2)).toEqual(seedBytes.subarray(100));

      const invalidRange = await streamGet(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          headers: {
            range: `bytes=${seedBytes.byteLength}-`,
            "x-forwarded-for": "10.10.2.3",
          },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(invalidRange.status).toBe(416);
      expect(invalidRange.headers.get("content-range")).toBe(
        `bytes */${seedBytes.byteLength}`,
      );

      const suffixRange = await streamGet(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          headers: { range: "bytes=-64", "x-forwarded-for": "10.10.2.3" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(suffixRange.status).toBe(206);
      expect(suffixRange.headers.get("content-range")).toBe(
        `bytes ${seedBytes.byteLength - 64}-${seedBytes.byteLength - 1}/${seedBytes.byteLength}`,
      );
      expect(Buffer.from(await suffixRange.arrayBuffer())).toEqual(
        seedBytes.subarray(seedBytes.byteLength - 64),
      );

      const headRange = await streamHead(
        new Request(`http://localhost:3000/api/stream/${TAPE_HORIZON_ID}`, {
          method: "HEAD",
          headers: { range: "bytes=0-99", "x-forwarded-for": "10.10.2.3" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      expect(headRange.status).toBe(206);
      expect(headRange.headers.get("content-range")).toBe(
        `bytes 0-99/${seedBytes.byteLength}`,
      );
      expect((await headRange.arrayBuffer()).byteLength).toBe(0);
    });

    it("enforces rights_status on stream endpoint and falls back to local seed file if Storage object is not yet uploaded", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "revoked",
          audio_source_type: "supabase_storage",
          audio_path: "seed/tape-horizon.wav",
          mime_type: "audio/wav",
        },
        error: null,
      });

      const forbiddenRes = await streamGet(
        new Request(`http://localhost:3000/api/stream/${DB_TRACK_UUID}`, {
          headers: { "x-forwarded-for": "10.10.2.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect(forbiddenRes.status).toBe(403);

      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "supabase_storage",
          audio_path: "seed/tape-horizon.wav",
          mime_type: "audio/wav",
        },
        error: null,
      });
      mockCreateSignedUrl.mockResolvedValueOnce({
        data: null,
        error: { message: "Object not found" },
      });

      const fallbackRes = await streamGet(
        new Request(`http://localhost:3000/api/stream/${DB_TRACK_UUID}`, {
          headers: { range: "bytes=0-3", "x-forwarded-for": "10.10.2.5" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect(fallbackRes.status).toBe(206);
      expect(Buffer.from(await fallbackRes.arrayBuffer()).toString("ascii")).toBe("RIFF");
    });

    it("proxies signed Supabase Storage streams with Range support when configured", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          status: "published",
          rights_status: "verified",
          audio_source_type: "supabase_storage",
          audio_path: "uploads/demo.mp3",
          mime_type: "audio/mpeg",
        },
        error: null,
      });
      mockCreateSignedUrl.mockResolvedValueOnce({
        data: { signedUrl: "https://demo.supabase.co/storage/v1/object/sign/audio-tracks/uploads/demo.mp3?token=abc" },
        error: null,
      });

      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 206,
          headers: {
            "Content-Type": "audio/mpeg",
            "Content-Length": "4",
            "Content-Range": "bytes 0-3/100",
            "Accept-Ranges": "bytes",
          },
        }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const res = await streamGet(
        new Request(`http://localhost:3000/api/stream/${DB_TRACK_UUID}`, {
          headers: { range: "bytes=0-3", "x-forwarded-for": "10.10.2.4" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );

      expect(res.status).toBe(206);
      expect(mockCreateSignedUrl).toHaveBeenCalledWith("uploads/demo.mp3", 120);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(res.headers.get("content-range")).toBe("bytes 0-3/100");
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    });
  });

  describe("GET /api/tracks/[id]/lyrics", () => {
    it("returns seed LRC lyrics when Supabase is unconfigured", async () => {
      const res = await lyricsGet(
        new Request(`http://localhost:3000/api/tracks/${TAPE_HORIZON_ID}/lyrics`, {
          headers: { "x-forwarded-for": "10.10.3.1" },
        }),
        makeParamsContext(TAPE_HORIZON_ID),
      );
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data.found).toBe(true);
      expect(json.data.format).toBe("lrc");
      expect(json.data.sourceProvider).toBe("manual");
      expect(json.data.syncedLines.length).toBe(3);
    });

    it("fetches from LRCLIB and best-effort caches into public.lyrics for DB tracks", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
      mockLyricsMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          title: "Signal Drift",
          artist_id: "artist-1",
          album_id: "album-1",
          duration_sec: 190,
          status: "published",
          rights_status: "verified",
        },
        error: null,
      });
      mockArtistMaybeSingle.mockResolvedValueOnce({
        data: { name: "Kuro Tape Ensemble" },
        error: null,
      });
      mockAlbumMaybeSingle.mockResolvedValueOnce({
        data: { title: "Midnight Console" },
        error: null,
      });

      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 55,
            duration: 190,
            instrumental: false,
            plainLyrics: "Drifting signals",
            syncedLyrics: "[00:02.00] Drifting signals",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      vi.stubGlobal("fetch", fetchMock);

      const res = await lyricsGet(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/lyrics`, {
          headers: { "x-forwarded-for": "10.10.3.2" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({
        found: true,
        trackId: DB_TRACK_UUID,
        format: "lrc",
        plainText: "Drifting signals",
        syncedLines: [{ timeMs: 2000, text: "Drifting signals" }],
        language: "en",
        isInstrumental: false,
        sourceProvider: "lrclib",
        rightsAttribution: "Lyrics provided via LRCLIB",
      });
      expect(mockAdminLyricsUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          track_id: DB_TRACK_UUID,
          format: "lrc",
          source_provider: "lrclib",
          synced_lines: [{ timeMs: 2000, text: "Drifting signals" }],
        }),
        { onConflict: "track_id" },
      );
    });

    it("returns found: false cleanly when no lyrics exist", async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({}), { status: 404 }),
      );
      vi.stubGlobal("fetch", fetchMock);

      const res = await lyricsGet(
        new Request(
          `http://localhost:3000/api/tracks/${UNKNOWN_UUID}/lyrics?title=Missing&artist=None`,
          { headers: { "x-forwarded-for": "10.10.3.3" } },
        ),
        makeParamsContext(UNKNOWN_UUID),
      );
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({
        found: false,
        trackId: UNKNOWN_UUID,
        format: "plain",
        plainText: null,
        syncedLines: [],
        language: "en",
        isInstrumental: false,
        sourceProvider: "lrclib",
        rightsAttribution: null,
      });
    });

    it("returns cached DB lyrics without calling LRCLIB, ignores attacker query metadata on UUID tracks, refuses unpublished/unverified tracks, and tolerates cache errors", async () => {
      mockIsSupabaseConfigured.mockReturnValue(true);
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      // 1) Refuses unpublished / unverified / missing UUID tracks even with attacker query params
      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          title: "Restricted Track",
          artist_id: "artist-1",
          album_id: null,
          duration_sec: 180,
          status: "published",
          rights_status: "pending",
        },
        error: null,
      });
      const unverifiedRes = await lyricsGet(
        new Request(
          `http://localhost:3000/api/tracks/${DB_TRACK_UUID}/lyrics?title=Spoof&artist=Attacker`,
          { headers: { "x-forwarded-for": "10.10.3.4" } },
        ),
        makeParamsContext(DB_TRACK_UUID),
      );
      const unverifiedJson = await unverifiedRes.json();
      expect(unverifiedRes.status).toBe(200);
      expect(unverifiedJson.data.found).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mockAdminLyricsUpsert).not.toHaveBeenCalled();

      mockTrackMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
      const missingTrackRes = await lyricsGet(
        new Request(
          `http://localhost:3000/api/tracks/${DB_TRACK_UUID}/lyrics?title=Spoof&artist=Attacker`,
          { headers: { "x-forwarded-for": "10.10.3.4" } },
        ),
        makeParamsContext(DB_TRACK_UUID),
      );
      expect((await missingTrackRes.json()).data.found).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mockAdminLyricsUpsert).not.toHaveBeenCalled();

      // 2) Cached DB lyrics hit for verified published track
      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          title: "Real Song",
          artist_id: "artist-1",
          album_id: null,
          duration_sec: 180,
          status: "published",
          rights_status: "verified",
        },
        error: null,
      });
      mockLyricsMaybeSingle.mockResolvedValueOnce({
        data: {
          track_id: DB_TRACK_UUID,
          format: "lrc",
          plain_text: "Cached line",
          synced_lines: [{ timeMs: 1500, text: "Cached line" }],
          language: "en",
          is_instrumental: false,
          source_provider: "manual",
          rights_attribution: "Manual Attribution",
        },
        error: null,
      });

      const cachedRes = await lyricsGet(
        new Request(`http://localhost:3000/api/tracks/${DB_TRACK_UUID}/lyrics`, {
          headers: { "x-forwarded-for": "10.10.3.4" },
        }),
        makeParamsContext(DB_TRACK_UUID),
      );
      const cachedJson = await cachedRes.json();
      expect(cachedRes.status).toBe(200);
      expect(cachedJson.data).toEqual({
        found: true,
        trackId: DB_TRACK_UUID,
        format: "lrc",
        plainText: "Cached line",
        syncedLines: [{ timeMs: 1500, text: "Cached line" }],
        language: "en",
        isInstrumental: false,
        sourceProvider: "manual",
        rightsAttribution: "Manual Attribution",
      });
      expect(fetchMock).not.toHaveBeenCalled();

      // 3) Uncached published+verified UUID ignores ?title=&artist= override, uses DB metadata, and tolerates cache write failure
      mockTrackMaybeSingle.mockResolvedValueOnce({
        data: {
          id: DB_TRACK_UUID,
          title: "Authoritative Title",
          artist_id: "artist-1",
          album_id: null,
          duration_sec: 200,
          status: "published",
          rights_status: "verified",
        },
        error: null,
      });
      mockLyricsMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
      mockArtistMaybeSingle.mockResolvedValueOnce({
        data: { name: "Authoritative Artist" },
        error: null,
      });
      mockAdminLyricsUpsert.mockRejectedValueOnce(new Error("DB write denied"));
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 99,
            plainLyrics: "Still delivered",
            syncedLyrics: null,
            instrumental: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const tolerantRes = await lyricsGet(
        new Request(
          `http://localhost:3000/api/tracks/${DB_TRACK_UUID}/lyrics?title=AttackerTitle&artist=AttackerArtist`,
          { headers: { "x-forwarded-for": "10.10.3.4" } },
        ),
        makeParamsContext(DB_TRACK_UUID),
      );
      const tolerantJson = await tolerantRes.json();
      expect(tolerantRes.status).toBe(200);
      expect(tolerantJson.data.found).toBe(true);
      expect(tolerantJson.data.plainText).toBe("Still delivered");
      const [lrclibCallUrl] = fetchMock.mock.calls[0] as [string];
      const lrclibParsed = new URL(lrclibCallUrl);
      expect(lrclibParsed.searchParams.get("track_name")).toBe("Authoritative Title");
      expect(lrclibParsed.searchParams.get("artist_name")).toBe("Authoritative Artist");
      expect(mockAdminLyricsUpsert).toHaveBeenCalledTimes(1);

      // 4) External track uses query params and never caches to DB
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 100,
            plainLyrics: "External track line",
            syncedLyrics: "[00:01.00] External track line",
            instrumental: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
      const extRes = await lyricsGet(
        new Request(
          "http://localhost:3000/api/tracks/ext:jamendo:123/lyrics?title=Jam&artist=Band",
          { headers: { "x-forwarded-for": "10.10.3.4" } },
        ),
        makeParamsContext("ext:jamendo:123"),
      );
      const extJson = await extRes.json();
      expect(extRes.status).toBe(200);
      expect(extJson.data.trackId).toBe("ext:jamendo:123");
      expect(extJson.data.found).toBe(true);
      expect(mockAdminLyricsUpsert).toHaveBeenCalledTimes(1);
    });
  });
});
