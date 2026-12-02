import { z } from "zod";
import { isUuid } from "@/types/player";

export const EXTERNAL_PROVIDERS = [
  "audius",
  "deezer",
  "itunes",
  "archive_org",
  "youtube_embed",
  "jamendo",
] as const;

export const EXTERNAL_SOURCE_FILTERS = ["all", ...EXTERNAL_PROVIDERS] as const;

export type ExternalProvider = (typeof EXTERNAL_PROVIDERS)[number];
export type ExternalSourceFilter = (typeof EXTERNAL_SOURCE_FILTERS)[number];

export const externalSourceFilterSchema = z.enum(EXTERNAL_SOURCE_FILTERS);

export const externalSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Search query is required")
    .max(120, "Search query must be 120 characters or fewer"),
  source: externalSourceFilterSchema.default("all"),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

export const lyricsQuerySchema = z.object({
  title: z.string().trim().max(200).optional(),
  artist: z.string().trim().max(200).optional(),
  album: z.string().trim().max(200).optional(),
  duration: z.coerce.number().finite().min(1).max(86400).optional(),
});

export const playbackRequestSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    artistName: z.string().trim().max(200).optional(),
  })
  .optional();

export const importLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(8, "Enter a valid music link")
    .max(1000, "URL must be 1000 characters or fewer"),
  title: z.string().trim().max(200).optional(),
  artist: z.string().trim().max(200).optional(),
});

export type CompositeTrackId =
  | { kind: "uuid"; id: string }
  | { kind: "external"; provider: ExternalProvider; externalId: string };

const COMPOSITE_EXTERNAL_ID_RE =
  /^ext:(jamendo|audius|archive_org|youtube_embed|deezer|itunes):([A-Za-z0-9._@-]{1,128})$/;

/**
 * Parses a route `[id]` into either a canonical catalog UUID or a validated
 * external composite identifier (`ext:<provider>:<externalId>`).
 */
export function parseCompositeTrackId(id: string): CompositeTrackId | null {
  if (typeof id !== "string" || !id) {
    return null;
  }

  if (isUuid(id)) {
    return { kind: "uuid", id };
  }

  const match = COMPOSITE_EXTERNAL_ID_RE.exec(id);
  if (!match) {
    return null;
  }

  const provider = match[1] as ExternalProvider | undefined;
  const externalId = match[2];
  if (!provider || !externalId) {
    return null;
  }

  if (externalId === "." || externalId.includes("..")) {
    return null;
  }

  return { kind: "external", provider, externalId };
}
