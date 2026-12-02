import { z } from "zod";

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

const usernameField = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Username may only contain letters, numbers, and underscores");

const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

export const registerSchema = z.object({
  email: emailField,
  password: passwordField,
  displayName: z.string().trim().min(1, "Display name is required").max(80),
  username: usernameField,
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Password is required").max(128),
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z.object({
  password: passwordField,
});

export const changePasswordSchema = z.object({
  newPassword: passwordField,
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1, "Display name is required").max(80).optional(),
  username: usernameField.optional(),
  bio: z.string().trim().max(400, "Bio must be 400 characters or fewer").nullable().optional(),
});

export const updatePreferencesSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  crossfade_seconds: z.number().int().min(0).max(12).optional(),
  gapless_enabled: z.boolean().optional(),
  autoplay_enabled: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(),
  is_muted: z.boolean().optional(),
  preferred_genre_ids: z.array(z.string().uuid()).max(20).optional(),
});

export const playbackSessionSchema = z
  .object({
    current_track_id: z.string().uuid().nullable(),
    queue_track_ids: z.array(z.string().uuid()).max(200),
    queue_index: z.number().int().min(0).max(199),
    position_sec: z.number().min(0).max(86400),
    shuffle: z.boolean(),
    repeat_mode: z.enum(["off", "all", "one"]),
    context_type: z.string().trim().max(40).nullable().optional(),
    context_id: z.string().uuid().nullable().optional(),
  })
  .refine(
    (d) =>
      d.queue_track_ids.length === 0
        ? d.queue_index === 0
        : d.queue_index < d.queue_track_ids.length,
    {
      message: "queue_index out of bounds for queue_track_ids",
      path: ["queue_index"],
    },
  );
