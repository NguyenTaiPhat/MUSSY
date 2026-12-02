// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as forgotPasswordPost } from "@/app/api/auth/forgot-password/route";
import { POST as resetPasswordPost } from "@/app/api/auth/reset-password/route";
import { GET as callbackGet } from "@/app/auth/callback/route";
import { GET as confirmGet } from "@/app/auth/confirm/route";

const mockIsSupabaseConfigured = vi.fn(() => true);
const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockGetUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();
const mockSelectSingle = vi.fn();

const mockAdminEq = vi.fn().mockResolvedValue({ error: null });
const mockAdminUpdate = vi.fn(() => ({ eq: mockAdminEq }));
const mockAdminFrom = vi.fn(() => ({ update: mockAdminUpdate }));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => mockIsSupabaseConfigured(),
  getPublicSupabaseEnv: () => ({ url: "https://demo.supabase.co", anonKey: "anon" }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
      resetPasswordForEmail: mockResetPasswordForEmail,
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
    },
    from: () => ({
      select: () => ({ eq: () => ({ single: mockSelectSingle }) }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

describe("auth routes", () => {
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
    mockSignOut.mockResolvedValue({ error: null });
    mockAdminEq.mockResolvedValue({ error: null });
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  afterEach(() => {
    if (originalServiceKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    }

    if (originalAppUrl === undefined) {
      delete process.env.NEXT_PUBLIC_APP_URL;
    } else {
      process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    }
  });

  describe("POST /api/auth/register", () => {
    it("returns 400 with flattened validation error on invalid register input", async () => {
      const req = new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.1" },
        body: JSON.stringify({ email: "bad", password: "123", displayName: "", username: "!" }),
      });
      const res = await registerPost(req);
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.data).toBeNull();
      expect(json.error.code).toBe("VALIDATION_ERROR");
      expect(json.error.details.fieldErrors).toBeDefined();
    });

    it("returns 503 when Supabase is not configured", async () => {
      mockIsSupabaseConfigured.mockReturnValue(false);
      const req = new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.2" },
        body: JSON.stringify({
          email: "user@example.com",
          password: "Password123",
          displayName: "Minh",
          username: "minh_dev",
        }),
      });

      const res = await registerPost(req);
      expect(res.status).toBe(503);
    });

    it("registers a new user and returns 201", async () => {
      mockSignUp.mockResolvedValue({
        data: { user: { id: "u1", email: "user@example.com" }, session: null },
        error: null,
      });

      const req = new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.3" },
        body: JSON.stringify({
          email: "User@Example.com",
          password: "Password123",
          displayName: "Minh",
          username: "minh_dev",
        }),
      });

      const res = await registerPost(req);
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.data).toEqual({
        userId: "u1",
        email: "user@example.com",
        requiresEmailVerification: true,
      });
      expect(mockSignUp).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "Password123",
        options: {
          emailRedirectTo: "http://localhost:3000/auth/callback",
          data: {
            display_name: "Minh",
            username: "minh_dev",
          },
        },
      });
    });

    it("returns 409 when account already exists", async () => {
      mockSignUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: "User already registered" },
      });

      const req = new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.4" },
        body: JSON.stringify({
          email: "user@example.com",
          password: "Password123",
          displayName: "Minh",
          username: "minh_dev",
        }),
      });

      const res = await registerPost(req);
      expect(res.status).toBe(409);
    });

    it("returns 429 when registration rate limit is exceeded", async () => {
      mockSignUp.mockResolvedValue({
        data: { user: { id: "u1", email: "user@example.com" }, session: null },
        error: null,
      });

      const makeReq = () =>
        new Request("http://localhost:3000/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "10.0.9.10" },
          body: JSON.stringify({
            email: "user@example.com",
            password: "Password123",
            displayName: "Minh",
            username: "minh_dev",
          }),
        });

      for (let i = 0; i < 10; i += 1) {
        const okRes = await registerPost(makeReq());
        expect(okRes.status).toBe(201);
      }

      const limitedRes = await registerPost(makeReq());
      expect(limitedRes.status).toBe(429);
    });
  });

  describe("POST /api/auth/login", () => {
    it("returns 400 on invalid login payload", async () => {
      const req = new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.2.1" },
        body: JSON.stringify({ email: "not-an-email", password: "" }),
      });

      const res = await loginPost(req);
      expect(res.status).toBe(400);
    });

    it("returns 401 on invalid credentials", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: "Invalid login credentials" },
      });

      const req = new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.2.2" },
        body: JSON.stringify({ email: "user@example.com", password: "WrongPassword" }),
      });

      const res = await loginPost(req);
      expect(res.status).toBe(401);
    });

    it("signs out and returns 403 ACCOUNT_SUSPENDED for suspended user", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "u-susp", email: "susp@example.com" } },
        error: null,
      });
      mockSelectSingle.mockResolvedValue({ data: { status: "suspended" }, error: null });

      const req = new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.2.3" },
        body: JSON.stringify({ email: "susp@example.com", password: "Password123" }),
      });

      const res = await loginPost(req);
      const json = await res.json();

      expect(res.status).toBe(403);
      expect(json.error.code).toBe("ACCOUNT_SUSPENDED");
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(mockAdminUpdate).not.toHaveBeenCalled();
    });

    it("signs in active user cleanly and records last_login_at", async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: "u1", email: "user@example.com" } },
        error: null,
      });
      mockSelectSingle.mockResolvedValue({ data: { status: "active" }, error: null });

      const req = new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.2.4" },
        body: JSON.stringify({ email: "user@example.com", password: "Password123" }),
      });

      const res = await loginPost(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({ userId: "u1", email: "user@example.com" });
      expect(mockAdminFrom).toHaveBeenCalledWith("users");
      expect(mockAdminUpdate).toHaveBeenCalledWith({ last_login_at: expect.any(String) });
      expect(mockAdminEq).toHaveBeenCalledWith("id", "u1");
    });
  });

  describe("POST /api/auth/logout", () => {
    it("signs out user and returns 200", async () => {
      const res = await logoutPost();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({ signedOut: true });
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });

    it("returns 200 signedOut when Supabase is unconfigured", async () => {
      mockIsSupabaseConfigured.mockReturnValue(false);
      const res = await logoutPost();
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({ signedOut: true });
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it("returns 500 when Supabase signOut fails", async () => {
      mockSignOut.mockResolvedValue({ error: { message: "Sign out failed" } });
      const res = await logoutPost();

      expect(res.status).toBe(500);
    });
  });

  describe("POST /api/auth/forgot-password", () => {
    it("returns 400 on invalid email", async () => {
      const req = new Request("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.3.1" },
        body: JSON.stringify({ email: "invalid" }),
      });

      const res = await forgotPasswordPost(req);
      expect(res.status).toBe(400);
    });

    it("returns neutral 200 confirmation to prevent email enumeration", async () => {
      mockResetPasswordForEmail.mockResolvedValue({
        data: {},
        error: { message: "User not found" },
      });

      const req = new Request("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.3.2" },
        body: JSON.stringify({ email: "nobody@example.com" }),
      });

      const res = await forgotPasswordPost(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data.sent).toBe(true);
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith("nobody@example.com", {
        redirectTo: "http://localhost:3000/auth/callback?next=/reset-password",
      });
    });

    it("returns 429 when forgot-password rate limit is exceeded", async () => {
      mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });

      const makeReq = () =>
        new Request("http://localhost:3000/api/auth/forgot-password", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "10.0.9.20" },
          body: JSON.stringify({ email: "user@example.com" }),
        });

      for (let i = 0; i < 6; i += 1) {
        const res = await forgotPasswordPost(makeReq());
        expect(res.status).toBe(200);
      }

      const limitedRes = await forgotPasswordPost(makeReq());
      expect(limitedRes.status).toBe(429);
    });
  });

  describe("POST /api/auth/reset-password", () => {
    it("returns 400 on weak password", async () => {
      const req = new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "short" }),
      });

      const res = await resetPasswordPost(req);
      expect(res.status).toBe(400);
    });

    it("returns 401 when recovery session is missing", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      const req = new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "NewStrongPassword123" }),
      });

      const res = await resetPasswordPost(req);
      expect(res.status).toBe(401);
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it("updates password when recovery session is valid", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
      mockUpdateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

      const req = new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "NewStrongPassword123" }),
      });

      const res = await resetPasswordPost(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.data).toEqual({ updated: true });
      expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NewStrongPassword123" });
    });

    it("returns 400 when Supabase updateUser returns an error", async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
      mockUpdateUser.mockResolvedValue({
        data: { user: null },
        error: { message: "New password should be different" },
      });

      const req = new Request("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: "NewStrongPassword123" }),
      });

      const res = await resetPasswordPost(req);
      expect(res.status).toBe(400);
    });
  });

  describe("GET /auth/callback", () => {
    it("blocks open redirect in /auth/callback and falls back to /", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
      mockSelectSingle.mockResolvedValue({ data: { status: "active" }, error: null });

      const req = new Request("http://localhost:3000/auth/callback?code=abc&next=//evil.com");
      const res = await callbackGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/");
    });

    it("exchanges code, records last login, and redirects active user to safe next path", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
      mockSelectSingle.mockResolvedValue({ data: { status: "active" }, error: null });

      const req = new Request(
        "http://localhost:3000/auth/callback?code=abc&next=/settings/profile",
      );
      const res = await callbackGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/settings/profile");
      expect(mockAdminFrom).toHaveBeenCalledWith("users");
      expect(mockAdminEq).toHaveBeenCalledWith("id", "u1");
    });

    it("signs out and redirects suspended user to /login?error=account_suspended", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        data: { user: { id: "u-susp" } },
        error: null,
      });
      mockSelectSingle.mockResolvedValue({ data: { status: "suspended" }, error: null });

      const req = new Request("http://localhost:3000/auth/callback?code=abc&next=/library");
      const res = await callbackGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "http://localhost:3000/login?error=account_suspended",
      );
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(mockAdminUpdate).not.toHaveBeenCalled();
    });

    it("redirects to /login?error=auth_callback_failed when code is missing or exchange fails", async () => {
      const noCodeRes = await callbackGet(new Request("http://localhost:3000/auth/callback"));
      expect(noCodeRes.status).toBe(307);
      expect(noCodeRes.headers.get("location")).toBe(
        "http://localhost:3000/login?error=auth_callback_failed",
      );

      mockExchangeCodeForSession.mockResolvedValue({
        data: { user: null },
        error: { message: "bad code" },
      });
      const failedRes = await callbackGet(
        new Request("http://localhost:3000/auth/callback?code=bad"),
      );
      expect(failedRes.status).toBe(307);
      expect(failedRes.headers.get("location")).toBe(
        "http://localhost:3000/login?error=auth_callback_failed",
      );
    });

    it("redirects to /login?error=supabase_unconfigured when unconfigured", async () => {
      mockIsSupabaseConfigured.mockReturnValue(false);
      const res = await callbackGet(new Request("http://localhost:3000/auth/callback?code=abc"));

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "http://localhost:3000/login?error=supabase_unconfigured",
      );
    });
  });

  describe("GET /auth/confirm", () => {
    it("verifies valid OTP token_hash and redirects to safe next path", async () => {
      mockVerifyOtp.mockResolvedValue({ error: null });

      const req = new Request(
        "http://localhost:3000/auth/confirm?token_hash=tok123&type=recovery&next=/reset-password",
      );
      const res = await confirmGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/reset-password");
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        type: "recovery",
        token_hash: "tok123",
      });
    });

    it("blocks open redirect in /auth/confirm and falls back to /", async () => {
      mockVerifyOtp.mockResolvedValue({ error: null });

      const req = new Request(
        "http://localhost:3000/auth/confirm?token_hash=tok123&type=signup&next=https://evil.com",
      );
      const res = await confirmGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/");
    });

    it("redirects to verification_failed when token_hash or type is invalid", async () => {
      const req = new Request(
        "http://localhost:3000/auth/confirm?token_hash=tok123&type=unknown_type",
      );
      const res = await confirmGet(req);

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "http://localhost:3000/login?error=verification_failed",
      );
      expect(mockVerifyOtp).not.toHaveBeenCalled();
    });
  });
});
