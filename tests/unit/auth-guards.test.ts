import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isSafeRedirectPath,
  recordLastLogin,
  requireActiveUser,
  requireAdmin,
} from "@/lib/security/auth-guards";

const mockIsSupabaseConfigured = vi.fn(() => true);
const mockGetUser = vi.fn();
const mockSingle = vi.fn();
const mockEq = vi.fn(() => ({ single: mockSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ select: mockSelect }));

const mockAdminEq = vi.fn().mockResolvedValue({ error: null });
const mockAdminUpdate = vi.fn(() => ({ eq: mockAdminEq }));
const mockAdminFrom = vi.fn(() => ({ update: mockAdminUpdate }));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => mockIsSupabaseConfigured(),
  getPublicSupabaseEnv: () => ({ url: "https://demo.supabase.co", anonKey: "anon" }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

describe("isSafeRedirectPath", () => {
  it("allows relative internal paths and rejects protocol-relative, backslash, control-char, or external URLs", () => {
    expect(isSafeRedirectPath("/settings/profile")).toBe(true);
    expect(isSafeRedirectPath("/settings/profile?tab=security")).toBe(true);
    expect(isSafeRedirectPath("/")).toBe(true);
    expect(isSafeRedirectPath("//evil.com")).toBe(false);
    expect(isSafeRedirectPath("https://evil.com")).toBe(false);
    expect(isSafeRedirectPath("/\\evil.com")).toBe(false);
    expect(isSafeRedirectPath("/\t/evil.com")).toBe(false);
    expect(isSafeRedirectPath("/\n/evil.com")).toBe(false);
    expect(isSafeRedirectPath("/foo\\bar")).toBe(false);
  });
});

describe("auth guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
  });

  it("returns 503 when Supabase is not configured", async () => {
    mockIsSupabaseConfigured.mockReturnValue(false);
    const res = await requireActiveUser();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(503);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await requireActiveUser();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(401);
  });

  it("returns 403 when user is suspended", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "a@b.com" } }, error: null });
    mockSingle.mockResolvedValue({
      data: { id: "u1", email: "a@b.com", role: "user", status: "suspended", email_verified_at: null },
      error: null,
    });
    const res = await requireActiveUser();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(403);
  });

  it("returns ok with active account from requireActiveUser", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "a@b.com" } }, error: null });
    mockSingle.mockResolvedValue({
      data: { id: "u1", email: "a@b.com", role: "user", status: "active", email_verified_at: "2026-01-01" },
      error: null,
    });
    const res = await requireActiveUser();
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.account.id).toBe("u1");
      expect(res.account.status).toBe("active");
    }
  });

  it("returns 403 from requireAdmin for active non-admin user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "a@b.com" } }, error: null });
    mockSingle.mockResolvedValue({
      data: { id: "u1", email: "a@b.com", role: "user", status: "active", email_verified_at: null },
      error: null,
    });
    const res = await requireAdmin();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(403);
  });

  it("returns 403 from requireAdmin for suspended admin user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "a1", email: "admin@mussy.app" } }, error: null });
    mockSingle.mockResolvedValue({
      data: { id: "a1", email: "admin@mussy.app", role: "admin", status: "suspended", email_verified_at: "2026-01-01" },
      error: null,
    });
    const res = await requireAdmin();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(403);
  });

  it("returns ok with admin account when role=admin and status=active", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "a1", email: "admin@mussy.app" } }, error: null });
    mockSingle.mockResolvedValue({
      data: { id: "a1", email: "admin@mussy.app", role: "admin", status: "active", email_verified_at: "2026-01-01" },
      error: null,
    });
    const res = await requireAdmin();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.account.role).toBe("admin");
  });
});

describe("recordLastLogin", () => {
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
    mockAdminEq.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    if (originalServiceKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    }
  });

  it("skips admin write when SUPABASE_SERVICE_ROLE_KEY is missing", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await expect(recordLastLogin("u1")).resolves.toBeUndefined();
    expect(mockAdminFrom).not.toHaveBeenCalled();
  });

  it("updates users.last_login_at via admin client when configured", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    await recordLastLogin("u1");
    expect(mockAdminFrom).toHaveBeenCalledWith("users");
    expect(mockAdminUpdate).toHaveBeenCalledWith({
      last_login_at: expect.any(String),
    });
    expect(mockAdminEq).toHaveBeenCalledWith("id", "u1");
  });

  it("swallows admin update errors non-blockingly", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    mockAdminEq.mockRejectedValueOnce(new Error("db unavailable"));
    await expect(recordLastLogin("u1")).resolves.toBeUndefined();
  });
});
