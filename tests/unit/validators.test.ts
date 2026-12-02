import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  playbackSessionSchema,
  registerSchema,
  resetPasswordSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from "@/lib/validators/auth";

const TRACK_UUID_1 = "11111111-1111-4111-8111-111111111111";
const TRACK_UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("auth & account validators", () => {
  it("accepts valid registration payload and normalizes email", () => {
    const res = registerSchema.safeParse({
      email: "  Listener@Example.COM ",
      password: "StrongPassword123",
      displayName: "Minh Nguyen",
      username: "minh_audio",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe("listener@example.com");
    }
  });

  it("rejects invalid username characters and short passwords", () => {
    const res = registerSchema.safeParse({
      email: "user@example.com",
      password: "123",
      displayName: "A",
      username: "bad-user!",
    });
    expect(res.success).toBe(false);
  });

  it("validates login, forgotPassword, resetPassword, and changePassword schemas", () => {
    const loginOk = loginSchema.safeParse({ email: " User@Example.com ", password: "x" });
    expect(loginOk.success).toBe(true);
    if (loginOk.success) expect(loginOk.data.email).toBe("user@example.com");
    expect(loginSchema.safeParse({ email: "user@example.com", password: "" }).success).toBe(false);

    const forgotOk = forgotPasswordSchema.safeParse({ email: " User@Example.com " });
    expect(forgotOk.success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);

    expect(resetPasswordSchema.safeParse({ password: "ValidPassword1" }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: "short" }).success).toBe(false);

    expect(changePasswordSchema.safeParse({ newPassword: "ValidPassword1" }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ newPassword: "short" }).success).toBe(false);
  });

  it("bounds crossfade_seconds between 0 and 12 and volume between 0 and 1", () => {
    expect(updatePreferencesSchema.safeParse({ crossfade_seconds: 12 }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ crossfade_seconds: 15 }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ volume: 1.5 }).success).toBe(false);
  });

  it("validates preferred_genre_ids UUID arrays", () => {
    expect(
      updatePreferencesSchema.safeParse({ preferred_genre_ids: [TRACK_UUID_1, TRACK_UUID_2] }).success,
    ).toBe(true);
    expect(
      updatePreferencesSchema.safeParse({ preferred_genre_ids: ["not-a-uuid"] }).success,
    ).toBe(false);
    expect(
      updatePreferencesSchema.safeParse({
        preferred_genre_ids: Array.from({ length: 21 }, () => TRACK_UUID_1),
      }).success,
    ).toBe(false);
  });

  it("validates profile bio length <= 400", () => {
    expect(updateProfileSchema.safeParse({ displayName: "Minh", bio: "x".repeat(400) }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ displayName: "Minh", bio: "x".repeat(401) }).success).toBe(false);
  });

  it("validates playbackSessionSchema and rejects out-of-bounds queue_index", () => {
    expect(
      playbackSessionSchema.safeParse({
        current_track_id: null,
        queue_track_ids: [],
        queue_index: 0,
        position_sec: 0,
        shuffle: false,
        repeat_mode: "off",
      }).success,
    ).toBe(true);

    expect(
      playbackSessionSchema.safeParse({
        current_track_id: TRACK_UUID_1,
        queue_track_ids: [TRACK_UUID_1, TRACK_UUID_2],
        queue_index: 1,
        position_sec: 42.5,
        shuffle: true,
        repeat_mode: "all",
      }).success,
    ).toBe(true);

    expect(
      playbackSessionSchema.safeParse({
        current_track_id: null,
        queue_track_ids: [],
        queue_index: 1,
        position_sec: 0,
        shuffle: false,
        repeat_mode: "off",
      }).success,
    ).toBe(false);

    expect(
      playbackSessionSchema.safeParse({
        current_track_id: TRACK_UUID_1,
        queue_track_ids: [TRACK_UUID_1],
        queue_index: 1,
        position_sec: 0,
        shuffle: false,
        repeat_mode: "off",
      }).success,
    ).toBe(false);

    expect(
      playbackSessionSchema.safeParse({
        current_track_id: TRACK_UUID_1,
        queue_track_ids: Array.from({ length: 200 }, () => TRACK_UUID_1),
        queue_index: 200,
        position_sec: 0,
        shuffle: false,
        repeat_mode: "off",
      }).success,
    ).toBe(false);
  });
});
