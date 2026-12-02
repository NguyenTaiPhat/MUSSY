// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as meGet } from "@/app/api/me/route";
import { PATCH as profilePatch } from "@/app/api/me/profile/route";
import { PATCH as prefsPatch } from "@/app/api/me/preferences/route";
import { POST as passwordPost } from "@/app/api/me/password/route";
import {
  GET as playbackSessionGet,
  PUT as playbackSessionPut,
} from "@/app/api/me/playback-session/route";
import { POST as avatarPost } from "@/app/api/me/avatar/route";

const mockRequireActiveUser = vi.fn();
const mockProfileSingle = vi.fn();
const mockPrefsSingle = vi.fn();
const mockUpdateUser = vi.fn();
const mockPlaybackMaybeSingle = vi.fn();
const mockPlaybackUpsertSingle = vi.fn();
const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();

vi.mock("@/lib/security/auth-guards", () => ({
  requireActiveUser: () => mockRequireActiveUser(),
}));

const TRACK_UUID_1 = "11111111-1111-4111-8111-111111111111";
const TRACK_UUID_2 = "22222222-2222-4222-8222-222222222222";

const activeAccount = {
  id: "u1",
  email: "m@x.com",
  role: "user" as const,
  status: "active" as const,
  emailVerifiedAt: "2026-01-01T00:00:00.000Z",
};

describe("/api/me routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/me", () => {
    it("returns 401 on GET /api/me when guard rejects", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: false,
        response: new Response(
          JSON.stringify({ data: null, error: { code: "UNAUTHORIZED", message: "Auth" } }),
          { status: 401 },
        ),
      });

      const res = await meGet();
      expect(res.status).toBe(401);
    });

    it("returns account, profile, and preferences on GET /api/me happy path", async () => {
      const profile = {
        id: "p1",
        user_id: "u1",
        username: "minh_dev",
        display_name: "Minh",
        avatar_url: null,
        bio: null,
      };
      const preferences = {
        user_id: "u1",
        theme: "dark",
        crossfade_seconds: 3,
        gapless_enabled: true,
        autoplay_enabled: true,
        volume: 0.85,
        is_muted: false,
        preferred_genre_ids: [],
      };

      mockProfileSingle.mockResolvedValue({ data: profile, error: null });
      mockPrefsSingle.mockResolvedValue({ data: preferences, error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: (table: string) => ({
            select: () => ({
              eq: () => ({
                single: table === "profiles" ? mockProfileSingle : mockPrefsSingle,
              }),
            }),
          }),
        },
      });

      const res = await meGet();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({
        user: activeAccount,
        profile,
        preferences,
      });
    });

    it("returns 500 when profile or preferences are missing", async () => {
      mockProfileSingle.mockResolvedValue({ data: null, error: { message: "Not found" } });
      mockPrefsSingle.mockResolvedValue({ data: { user_id: "u1" }, error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: (table: string) => ({
            select: () => ({
              eq: () => ({
                single: table === "profiles" ? mockProfileSingle : mockPrefsSingle,
              }),
            }),
          }),
        },
      });

      const res = await meGet();
      expect(res.status).toBe(500);
    });
  });

  describe("PATCH /api/me/profile", () => {
    it("updates profile on PATCH /api/me/profile", async () => {
      mockProfileSingle.mockResolvedValue({
        data: {
          user_id: "u1",
          username: "minh_dev",
          display_name: "Minh",
          bio: "Hi",
          avatar_url: null,
        },
        error: null,
      });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            update: () => ({ eq: () => ({ select: () => ({ single: mockProfileSingle }) }) }),
          }),
        },
      });

      const req = new Request("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: "Minh", username: "minh_dev", bio: "Hi" }),
      });
      const res = await profilePatch(req);
      expect(res.status).toBe(200);
    });

    it("returns 400 NO_CHANGES when profile payload is empty", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { from: vi.fn() },
      });

      const req = new Request("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const res = await profilePatch(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("NO_CHANGES");
    });

    it("returns 409 when username is already taken", async () => {
      mockProfileSingle.mockResolvedValue({
        data: null,
        error: { code: "23505", message: "duplicate key value violates unique constraint" },
      });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            update: () => ({ eq: () => ({ select: () => ({ single: mockProfileSingle }) }) }),
          }),
        },
      });

      const req = new Request("http://localhost:3000/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "taken_name" }),
      });
      const res = await profilePatch(req);
      const json = await res.json();

      expect(res.status).toBe(409);
      expect(json.error.code).toBe("PROFILE_UPDATE_FAILED");
    });
  });

  describe("PATCH /api/me/preferences", () => {
    it("validates crossfade range on PATCH /api/me/preferences", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            update: () => ({ eq: () => ({ select: () => ({ single: mockPrefsSingle }) }) }),
          }),
        },
      });

      const badReq = new Request("http://localhost:3000/api/me/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ crossfade_seconds: 99 }),
      });
      const badRes = await prefsPatch(badReq);
      expect(badRes.status).toBe(400);
    });

    it("returns 400 NO_CHANGES on empty preferences body", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { from: vi.fn() },
      });

      const emptyReq = new Request("http://localhost:3000/api/me/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const res = await prefsPatch(emptyReq);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("NO_CHANGES");
    });

    it("updates valid preferences on PATCH /api/me/preferences", async () => {
      mockPrefsSingle.mockResolvedValue({
        data: { user_id: "u1", theme: "light", crossfade_seconds: 4 },
        error: null,
      });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            update: () => ({ eq: () => ({ select: () => ({ single: mockPrefsSingle }) }) }),
          }),
        },
      });

      const req = new Request("http://localhost:3000/api/me/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ theme: "light", crossfade_seconds: 4 }),
      });
      const res = await prefsPatch(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data.theme).toBe("light");
    });
  });

  describe("POST /api/me/password", () => {
    it("returns 400 on invalid newPassword", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { auth: { updateUser: mockUpdateUser } },
      });

      const req = new Request("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newPassword: "short" }),
      });
      const res = await passwordPost(req);
      expect(res.status).toBe(400);
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it("returns 400 when Supabase updateUser rejects", async () => {
      mockUpdateUser.mockResolvedValue({ error: { message: "Weak password" } });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { auth: { updateUser: mockUpdateUser } },
      });

      const req = new Request("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newPassword: "ValidPassword123" }),
      });
      const res = await passwordPost(req);
      expect(res.status).toBe(400);
    });

    it("updates password on POST /api/me/password", async () => {
      mockUpdateUser.mockResolvedValue({ error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { auth: { updateUser: mockUpdateUser } },
      });

      const req = new Request("http://localhost:3000/api/me/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newPassword: "NewStrongPassword123" }),
      });
      const res = await passwordPost(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({ updated: true });
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NewStrongPassword123" });
    });
  });

  describe("GET & PUT /api/me/playback-session", () => {
    it("returns existing playback session on GET /api/me/playback-session", async () => {
      const session = {
        user_id: "u1",
        current_track_id: TRACK_UUID_1,
        queue_track_ids: [TRACK_UUID_1, TRACK_UUID_2],
        queue_index: 0,
        position_sec: 42.5,
        shuffle: false,
        repeat_mode: "off",
        context_type: "playlist",
        context_id: TRACK_UUID_2,
      };
      mockPlaybackMaybeSingle.mockResolvedValue({ data: session, error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: mockPlaybackMaybeSingle }) }),
          }),
        },
      });

      const res = await playbackSessionGet();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual(session);
    });

    it("returns null data when user has no saved playback session", async () => {
      mockPlaybackMaybeSingle.mockResolvedValue({ data: null, error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: mockPlaybackMaybeSingle }) }),
          }),
        },
      });

      const res = await playbackSessionGet();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toBeNull();
    });

    it("returns 400 when PUT playback session payload has out-of-bounds queue_index", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: { from: vi.fn() },
      });

      const req = new Request("http://localhost:3000/api/me/playback-session", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          current_track_id: TRACK_UUID_1,
          queue_track_ids: [TRACK_UUID_1],
          queue_index: 5,
          position_sec: 12,
          shuffle: false,
          repeat_mode: "off",
        }),
      });
      const res = await playbackSessionPut(req);
      expect(res.status).toBe(400);
    });

    it("upserts playback session on PUT /api/me/playback-session", async () => {
      const savedSession = {
        user_id: "u1",
        current_track_id: TRACK_UUID_1,
        queue_track_ids: [TRACK_UUID_1, TRACK_UUID_2],
        queue_index: 1,
        position_sec: 18.2,
        shuffle: true,
        repeat_mode: "all",
        context_type: null,
        context_id: null,
      };
      const mockUpsert = vi.fn(() => ({
        select: () => ({ single: mockPlaybackUpsertSingle }),
      }));
      mockPlaybackUpsertSingle.mockResolvedValue({ data: savedSession, error: null });
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          from: () => ({ upsert: mockUpsert }),
        },
      });

      const req = new Request("http://localhost:3000/api/me/playback-session", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          current_track_id: TRACK_UUID_1,
          queue_track_ids: [TRACK_UUID_1, TRACK_UUID_2],
          queue_index: 1,
          position_sec: 18.2,
          shuffle: true,
          repeat_mode: "all",
        }),
      });
      const res = await playbackSessionPut(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual(savedSession);
      expect(mockUpsert).toHaveBeenCalledWith(
        {
          user_id: "u1",
          current_track_id: TRACK_UUID_1,
          queue_track_ids: [TRACK_UUID_1, TRACK_UUID_2],
          queue_index: 1,
          position_sec: 18.2,
          shuffle: true,
          repeat_mode: "all",
          context_type: null,
          context_id: null,
        },
        { onConflict: "user_id" },
      );
    });
  });

  describe("POST /api/me/avatar", () => {
    it("rejects missing file with 400", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          storage: { from: () => ({ upload: mockUpload, getPublicUrl: mockGetPublicUrl }) },
        },
      });

      const form = new FormData();
      const req = new Request("http://localhost:3000/api/me/avatar", { method: "POST", body: form });
      const res = await avatarPost(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("MISSING_FILE");
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it("rejects non-image upload magic bytes on POST /api/me/avatar", async () => {
      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          storage: { from: () => ({ upload: mockUpload, getPublicUrl: mockGetPublicUrl }) },
        },
      });

      const form = new FormData();
      form.set("file", new File(["<script>bad</script>"], "bad.png", { type: "image/png" }));
      const req = new Request("http://localhost:3000/api/me/avatar", { method: "POST", body: form });
      const res = await avatarPost(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error.code).toBe("INVALID_IMAGE");
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it("uploads valid PNG avatar and updates profile avatar_url", async () => {
      const publicUrl = "https://demo.supabase.co/storage/v1/object/public/avatars/u1/avatar.png";
      const updatedProfile = {
        user_id: "u1",
        username: "minh_dev",
        display_name: "Minh",
        avatar_url: publicUrl,
      };
      mockUpload.mockResolvedValue({ error: null });
      mockGetPublicUrl.mockReturnValue({ data: { publicUrl } });
      mockProfileSingle.mockResolvedValue({ data: updatedProfile, error: null });

      mockRequireActiveUser.mockResolvedValue({
        ok: true,
        account: activeAccount,
        supabase: {
          storage: { from: () => ({ upload: mockUpload, getPublicUrl: mockGetPublicUrl }) },
          from: () => ({
            update: () => ({ eq: () => ({ select: () => ({ single: mockProfileSingle }) }) }),
          }),
        },
      });

      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const form = new FormData();
      form.set("file", new File([pngBytes], "avatar.png", { type: "image/png" }));
      const req = new Request("http://localhost:3000/api/me/avatar", { method: "POST", body: form });

      const res = await avatarPost(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual(updatedProfile);
      expect(mockUpload).toHaveBeenCalledWith(
        expect.stringMatching(/^u1\/avatar-\d+\.png$/),
        expect.any(Uint8Array),
        { contentType: "image/png", upsert: true },
      );
    });
  });
});
