import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

describe("getClientIp", () => {
  it("extracts first x-forwarded-for IP, falls back to x-real-ip, then 127.0.0.1", () => {
    const forwardedReq = new Request("http://localhost/api/test", {
      headers: { "x-forwarded-for": " 203.0.113.10 , 10.0.0.1 " },
    });
    expect(getClientIp(forwardedReq)).toBe("203.0.113.10");

    const realIpReq = new Request("http://localhost/api/test", {
      headers: { "x-real-ip": " 198.51.100.4 " },
    });
    expect(getClientIp(realIpReq)).toBe("198.51.100.4");

    const defaultReq = new Request("http://localhost/api/test");
    expect(getClientIp(defaultReq)).toBe("127.0.0.1");
  });
});

describe("checkRateLimit", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests within window, decrements remaining, blocks excess, and resets after window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const key = "test-key-fake-timers";
    const first = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(first.retryAfterSec).toBe(0);

    const second = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(second.retryAfterSec).toBe(0);

    const blocked = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    vi.advanceTimersByTime(10_001);

    const afterReset = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(1);
  });
});
