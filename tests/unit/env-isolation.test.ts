// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getExternalMediaConfig,
  getPublicSupabaseEnv,
  getServerSupabaseEnv,
  isSupabaseConfigured,
} from "@/lib/env";

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

describe("env isolation", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    restoreEnv("NEXT_PUBLIC_SUPABASE_URL", originalUrl);
    restoreEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", originalAnon);
    restoreEnv("SUPABASE_SERVICE_ROLE_KEY", originalService);
    vi.unstubAllGlobals();
  });

  it("reports unconfigured when public keys are blank", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    expect(isSupabaseConfigured()).toBe(false);
    expect(() => getPublicSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("throws when NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(isSupabaseConfigured()).toBe(false);
    expect(() => getPublicSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);

    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => getServerSupabaseEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("returns public and server keys when set in server runtime", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-secret";

    expect(isSupabaseConfigured()).toBe(true);
    expect(getPublicSupabaseEnv()).toEqual({
      url: "https://demo.supabase.co",
      anonKey: "anon-key",
    });
    expect(getServerSupabaseEnv().serviceRoleKey).toBe("service-role-secret");
  });

  it("throws when server-only helpers are called in a browser context", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-secret";

    vi.stubGlobal("window", {});
    expect(() => getServerSupabaseEnv()).toThrow(/browser context/i);
    expect(() => getExternalMediaConfig()).toThrow(/browser context/i);
  });
});
