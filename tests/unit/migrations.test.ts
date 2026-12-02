import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase/migrations");

const EXPECTED_FILES = [
  "0001_extensions_and_core_auth.sql",
  "0002_catalog_tables.sql",
  "0003_library_playlists_and_lyrics.sql",
  "0004_history_preferences_and_cms.sql",
  "0005_indexes_triggers_rls_and_storage.sql",
];

const REQUIRED_TABLES = [
  "users",
  "profiles",
  "artists",
  "albums",
  "tracks",
  "genres",
  "track_genres",
  "playlists",
  "playlist_tracks",
  "liked_songs",
  "followed_artists",
  "saved_albums",
  "listening_history",
  "listening_events",
  "user_preferences",
  "lyrics",
  "playback_sessions",
  "editorial_banners",
  "home_sections",
  "search_history",
];

describe("Supabase SQL migrations", () => {
  it("contains all 5 ordered migration files", () => {
    for (const file of EXPECTED_FILES) {
      expect(fs.existsSync(path.join(MIGRATIONS_DIR, file))).toBe(true);
    }
  });

  it("creates all 20 tables and enables RLS on every table", () => {
    const combinedSql = EXPECTED_FILES.map((file) =>
      fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
    ).join("\n");

    for (const table of REQUIRED_TABLES) {
      expect(combinedSql).toMatch(
        new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${table}\\b`, "i"),
      );
      expect(combinedSql).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, "i"),
      );
    }
  });

  it("includes privilege-escalation guard, admin helper, trigram indexes, and external source constraints", () => {
    const combinedSql = EXPECTED_FILES.map((file) =>
      fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
    ).join("\n");

    expect(combinedSql).toMatch(/create\s+or\s+replace\s+function\s+public\.is_admin\(\)/i);
    expect(combinedSql).toMatch(/create\s+or\s+replace\s+function\s+public\.is_active_user\(\)/i);
    expect(combinedSql).toMatch(/prevent_user_privilege_escalation/i);
    expect(combinedSql).toMatch(/gin_trgm_ops/i);
    expect(combinedSql).toMatch(/tracks_source_external_uidx/i);
    expect(combinedSql).toMatch(/youtube_embed/i);
    expect(combinedSql).toMatch(/lrclib/i);
  });

  it("enforces security invoker privilege escalation guard, playlist moderation guard, search_path, and safe empty-email fallback", () => {
    const sql0001 = fs.readFileSync(path.join(MIGRATIONS_DIR, "0001_extensions_and_core_auth.sql"), "utf8");
    const sql0005 = fs.readFileSync(path.join(MIGRATIONS_DIR, "0005_indexes_triggers_rls_and_storage.sql"), "utf8");

    const privFnMatches = [...(sql0001 + "\n" + sql0005).matchAll(
      /create\s+or\s+replace\s+function\s+public\.prevent_user_privilege_escalation\(\)[\s\S]*?\$\$[\s\S]*?\$\$/gi,
    )];
    expect(privFnMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of privFnMatches) {
      expect(match[0]).not.toMatch(/security\s+definer/i);
      expect(match[0]).toMatch(/security\s+invoker/i);
    }
    expect(sql0005).toMatch(/prevent_user_privilege_escalation[\s\S]*public\.is_admin\(\)/i);

    const setUpdatedAtMatch = sql0005.match(
      /create\s+or\s+replace\s+function\s+public\.set_updated_at\(\)[\s\S]*?\$\$[\s\S]*?\$\$/i,
    );
    expect(setUpdatedAtMatch?.[0]).toMatch(/set\s+search_path\s*=\s*public/i);

    expect(sql0005).toMatch(/create\s+or\s+replace\s+function\s+public\.guard_playlist_moderation_fields\(\)/i);
    expect(sql0005).toMatch(/guard_playlist_moderation_fields[\s\S]*is_curated[\s\S]*is_flagged[\s\S]*moderation_reason/i);
    expect(sql0005).toMatch(/before\s+insert\s+or\s+update\s+on\s+public\.playlists/i);

    expect(sql0001).toMatch(/no-email\.mussy\.local/i);
  });
});
