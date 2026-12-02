# Mussy Phase 2: Authentication & Database Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the complete 20-table PostgreSQL/Supabase schema with RLS and storage buckets, strict server-validated Supabase Auth (register, login, logout, verification, password reset, Google OAuth), `/api/auth/*` and `/api/me/*` routes, auth/settings UI pages, and an idempotent CC0 audio + catalog seed pipeline.

**Architecture:** Database security is enforced in PostgreSQL via RLS, `is_admin()`, `is_active_user()`, and a trigger preventing non-service-role updates to `users.role` or `users.status`. Next.js `16.4.6` uses `src/proxy.ts` for session cookie refresh and route guarding, Zod v4 for payload validation, magic-byte inspection for image/audio uploads, and `AuthProvider` hydrated into `RootLayout` so auth state stays decoupled from playback.

**Tech Stack:** Next.js `16.4.6`, React `19.3.1`, TypeScript (`strict: true`), Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod `4.6.7`, Zustand `5.1.0`, Tailwind CSS `4.3.5`, Lucide React `1.84.0`, Vitest `5.1.2`.

## Global Constraints

- Unslop visual discipline: Graphite neutral ramp (`#0F0F10`, `#141415`, `#19191B`, `#232325`) + Light ramp (`#F4F4F5`, `#FAFAFA`, `#FFFFFF`), single accent `#FF6B3D` with `#12110F` dark ink (`6.67:1` contrast), `#EDEDED`/`#141415` primary dark-mode CTA, semantic `--status-positive` / `--status-negative`.
- Typography & Icons: `DM Sans` (`400`, `500`, sentence case) + `JetBrains Mono` (`tabular-nums`), `lucide-react` (`16px`/`18px`, `strokeWidth={1.5}`), zero emojis, `4px` spacing grid, single easing `cubic-bezier(0.22, 1, 0.36, 1)`.
- Security: `SUPABASE_SERVICE_ROLE_KEY` must never be referenced in client components or `NEXT_PUBLIC_*` variables. All API mutations validate inputs via Zod, apply rate limits, verify active user status (`status = 'active'`), and enforce safe redirects (no open redirects).
- Database & Rights: Support `source_provider` (`admin_upload`, `cc0_seed`, `audius`, `archive_org`, `jamendo`, `youtube_embed`) and `lyrics.source_provider` (`manual`, `lrclib`) without storing unauthorized scraped streams.
- Next.js 16 convention: Use `src/proxy.ts` (`export async function proxy(...)`) rather than deprecated `middleware.ts`. Use `@supabase/ssr` `getAll`/`setAll` cookie API.
- Git safety: Do NOT run `git init` or `git commit` unless explicitly authorized.

---

### Task 1: PostgreSQL Schema Migrations (20 Tables, Triggers, Search Indexes, RLS & Storage)

**Files:**
- Create: `supabase/migrations/0001_extensions_and_core_auth.sql`
- Create: `supabase/migrations/0002_catalog_tables.sql`
- Create: `supabase/migrations/0003_library_playlists_and_lyrics.sql`
- Create: `supabase/migrations/0004_history_preferences_and_cms.sql`
- Create: `supabase/migrations/0005_indexes_triggers_rls_and_storage.sql`
- Test: `tests/unit/migrations.test.ts`

**Interfaces:**
- Produces: 20 relational tables (`users`, `profiles`, `artists`, `albums`, `tracks`, `genres`, `track_genres`, `playlists`, `playlist_tracks`, `liked_songs`, `followed_artists`, `saved_albums`, `listening_history`, `listening_events`, `user_preferences`, `lyrics`, `playback_sessions`, `editorial_banners`, `home_sections`, `search_history`), auth signup/verification triggers, privilege-escalation guard trigger, `is_admin()` & `is_active_user()` SQL functions, `pg_trgm`/`tsvector` search indexes, RLS on all 20 tables, and 4 storage buckets (`audio-tracks`, `covers`, `avatars`, `banners`).

- [ ] **Step 1: Write failing migration schema verification test**

Create `tests/unit/migrations.test.ts`:
```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/unit/migrations.test.ts`
Expected: FAIL (`ENOENT` on `supabase/migrations/0001_extensions_and_core_auth.sql`).

- [ ] **Step 3: Write the 5 SQL migration files**

Create `supabase/migrations/0001_extensions_and_core_auth.sql`:
```sql
-- 0001: Extensions, core user/profile tables, and Supabase Auth sync triggers

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists citext;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  email_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.users(id) on delete cascade,
  username citext unique not null check (char_length(username) between 3 and 30 and username ~ '^[a-zA-Z0-9_]+$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  avatar_url text,
  bio text check (bio is null or char_length(bio) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.prevent_user_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if auth.role() = 'service_role' then
    return new;
  end if;

  if new.role is distinct from old.role or new.status is distinct from old.status then
    raise exception 'Direct modification of role or status is not permitted';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_user_privilege_escalation on public.users;
create trigger trg_prevent_user_privilege_escalation
  before update on public.users
  for each row
  execute function public.prevent_user_privilege_escalation();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
  base_username text;
  candidate_username text;
  suffix text;
begin
  insert into public.users (id, email, email_verified_at)
  values (new.id, coalesce(new.email, ''), new.email_confirmed_at)
  on conflict (id) do update
    set email = excluded.email,
        email_verified_at = coalesce(excluded.email_verified_at, public.users.email_verified_at),
        updated_at = now();

  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, 'listener'), '@', 1), ''),
    'Listener'
  );

  base_username := regexp_replace(
    lower(coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(coalesce(new.email, 'user'), '@', 1))),
    '[^a-z0-9_]',
    '',
    'g'
  );
  if char_length(base_username) < 3 then
    base_username := 'listener';
  end if;
  base_username := left(base_username, 20);
  suffix := left(replace(new.id::text, '-', ''), 6);
  candidate_username := base_username || '_' || suffix;

  insert into public.profiles (user_id, username, display_name, avatar_url)
  values (
    new.id,
    candidate_username,
    left(raw_name, 80),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

create or replace function public.sync_auth_user_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is distinct from old.email_confirmed_at
     or new.email is distinct from old.email then
    update public.users
    set email_verified_at = new.email_confirmed_at,
        email = coalesce(new.email, email),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of email_confirmed_at, email on auth.users
  for each row
  execute function public.sync_auth_user_verified();
```

Create `supabase/migrations/0002_catalog_tables.sql`:
```sql
-- 0002: Catalog tables (artists, albums, tracks, genres, track_genres)

create table if not exists public.artists (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  bio text,
  avatar_url text,
  banner_url text,
  is_verified boolean not null default false,
  total_plays bigint not null default 0 check (total_plays >= 0),
  follower_count integer not null default 0 check (follower_count >= 0),
  source_provider text not null default 'admin_upload'
    check (source_provider in ('admin_upload', 'cc0_seed', 'audius', 'archive_org', 'jamendo', 'youtube_embed')),
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  artist_id uuid not null references public.artists(id) on delete restrict,
  title text not null,
  album_type text not null default 'album'
    check (album_type in ('album', 'single', 'ep', 'compilation')),
  cover_url text,
  release_date date,
  release_year smallint check (release_year is null or (release_year >= 1900 and release_year <= 2100)),
  description text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  is_featured boolean not null default false,
  source_provider text not null default 'admin_upload'
    check (source_provider in ('admin_upload', 'cc0_seed', 'audius', 'archive_org', 'jamendo', 'youtube_embed')),
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  artist_id uuid not null references public.artists(id) on delete restrict,
  album_id uuid references public.albums(id) on delete set null,
  track_number smallint not null default 1 check (track_number > 0),
  disc_number smallint not null default 1 check (disc_number > 0),
  duration_sec integer not null check (duration_sec > 0),
  cover_url text,
  mood text,
  bpm smallint check (bpm is null or (bpm >= 20 and bpm <= 320)),
  is_explicit boolean not null default false,
  audio_source_type text not null default 'supabase_storage'
    check (audio_source_type in ('supabase_storage', 'external_licensed', 'youtube_embed')),
  audio_path text,
  external_stream_url text,
  external_video_id text,
  external_id text,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  license_type text not null default 'owned'
    check (license_type in ('owned', 'cc0', 'cc_by', 'cc_by_sa', 'public_domain', 'licensed', 'youtube_official')),
  license_attribution text,
  source_provider text not null default 'admin_upload'
    check (source_provider in ('admin_upload', 'cc0_seed', 'audius', 'archive_org', 'jamendo', 'youtube_embed')),
  rights_status text not null default 'verified'
    check (rights_status in ('pending', 'verified', 'revoked')),
  is_downloadable boolean not null default false,
  is_trending boolean not null default false,
  is_featured boolean not null default false,
  play_count bigint not null default 0 check (play_count >= 0),
  like_count integer not null default 0 check (like_count >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  search_tsv tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(mood, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tracks_source_payload_chk check (
    (audio_source_type = 'supabase_storage' and audio_path is not null)
    or (audio_source_type = 'external_licensed' and external_stream_url is not null)
    or (audio_source_type = 'youtube_embed' and external_video_id is not null)
  )
);

create table if not exists public.genres (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text unique not null,
  description text,
  color_hex text not null default '#FF6B3D' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  cover_url text,
  sort_order integer not null default 0
);

create table if not exists public.track_genres (
  track_id uuid not null references public.tracks(id) on delete cascade,
  genre_id uuid not null references public.genres(id) on delete cascade,
  primary key (track_id, genre_id)
);
```

Create `supabase/migrations/0003_library_playlists_and_lyrics.sql`:
```sql
-- 0003: Playlists, user library collections, and cached/manual lyrics

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  share_slug text unique not null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  cover_url text,
  is_public boolean not null default false,
  is_curated boolean not null default false,
  is_flagged boolean not null default false,
  moderation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  added_by uuid references public.users(id) on delete set null,
  position integer not null check (position >= 0),
  added_at timestamptz not null default now(),
  unique (playlist_id, position)
);

create table if not exists public.liked_songs (
  user_id uuid not null references public.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

create table if not exists public.followed_artists (
  user_id uuid not null references public.users(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artist_id)
);

create table if not exists public.saved_albums (
  user_id uuid not null references public.users(id) on delete cascade,
  album_id uuid not null references public.albums(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, album_id)
);

create table if not exists public.lyrics (
  id uuid primary key default gen_random_uuid(),
  track_id uuid unique not null references public.tracks(id) on delete cascade,
  format text not null default 'plain' check (format in ('plain', 'lrc')),
  plain_text text,
  synced_lines jsonb not null default '[]'::jsonb,
  language text not null default 'en',
  source_provider text not null default 'manual' check (source_provider in ('manual', 'lrclib')),
  external_lrclib_id integer,
  is_instrumental boolean not null default false,
  rights_attribution text,
  updated_at timestamptz not null default now()
);
```

Create `supabase/migrations/0004_history_preferences_and_cms.sql`:
```sql
-- 0004: Listening history/events, preferences, playback sessions, search history, and CMS

create table if not exists public.listening_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  context_type text,
  context_id uuid,
  play_count integer not null default 1 check (play_count > 0),
  last_played_at timestamptz not null default now(),
  unique (user_id, track_id)
);

create table if not exists public.listening_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  track_id uuid not null references public.tracks(id) on delete cascade,
  event_type text not null check (event_type in ('start', 'progress', 'complete', 'skip')),
  played_ms integer not null default 0 check (played_ms >= 0),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  completion_rate real check (completion_rate is null or (completion_rate >= 0 and completion_rate <= 1)),
  context_type text,
  context_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  crossfade_seconds smallint not null default 0 check (crossfade_seconds between 0 and 12),
  gapless_enabled boolean not null default true,
  autoplay_enabled boolean not null default true,
  volume real not null default 0.85 check (volume >= 0 and volume <= 1),
  is_muted boolean not null default false,
  preferred_genre_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.playback_sessions (
  user_id uuid primary key references public.users(id) on delete cascade,
  current_track_id uuid references public.tracks(id) on delete set null,
  queue_track_ids jsonb not null default '[]'::jsonb,
  queue_index integer not null default 0 check (queue_index >= 0),
  position_sec real not null default 0 check (position_sec >= 0),
  shuffle boolean not null default false,
  repeat_mode text not null default 'off' check (repeat_mode in ('off', 'all', 'one')),
  context_type text,
  context_id uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.editorial_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  image_url text not null,
  cta_label text,
  target_type text check (target_type is null or target_type in ('album', 'playlist', 'artist', 'track', 'url')),
  target_id uuid,
  target_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.home_sections (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  section_kind text not null check (section_kind in ('curated_tracks', 'curated_albums', 'curated_playlists', 'mood', 'genre')),
  config jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  query text not null check (char_length(trim(query)) between 1 and 120),
  created_at timestamptz not null default now()
);

-- Ensure user_preferences row is provisioned automatically with every new user
create or replace function public.handle_new_user_preferences()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_public_user_created_preferences on public.users;
create trigger on_public_user_created_preferences
  after insert on public.users
  for each row
  execute function public.handle_new_user_preferences();
```

Create `supabase/migrations/0005_indexes_triggers_rls_and_storage.sql`:
```sql
-- 0005: Indexes, updated_at triggers, RLS policies across all 20 tables, and Storage buckets

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_artists_updated_at on public.artists;
create trigger trg_artists_updated_at before update on public.artists for each row execute function public.set_updated_at();

drop trigger if exists trg_albums_updated_at on public.albums;
create trigger trg_albums_updated_at before update on public.albums for each row execute function public.set_updated_at();

drop trigger if exists trg_tracks_updated_at on public.tracks;
create trigger trg_tracks_updated_at before update on public.tracks for each row execute function public.set_updated_at();

drop trigger if exists trg_playlists_updated_at on public.playlists;
create trigger trg_playlists_updated_at before update on public.playlists for each row execute function public.set_updated_at();

drop trigger if exists trg_lyrics_updated_at on public.lyrics;
create trigger trg_lyrics_updated_at before update on public.lyrics for each row execute function public.set_updated_at();

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();

drop trigger if exists trg_playback_sessions_updated_at on public.playback_sessions;
create trigger trg_playback_sessions_updated_at before update on public.playback_sessions for each row execute function public.set_updated_at();

drop trigger if exists trg_editorial_banners_updated_at on public.editorial_banners;
create trigger trg_editorial_banners_updated_at before update on public.editorial_banners for each row execute function public.set_updated_at();

drop trigger if exists trg_home_sections_updated_at on public.home_sections;
create trigger trg_home_sections_updated_at before update on public.home_sections for each row execute function public.set_updated_at();

-- External-source deduplication partial unique indexes
create unique index if not exists artists_source_external_uidx
  on public.artists (source_provider, external_id) where external_id is not null;

create unique index if not exists albums_source_external_uidx
  on public.albums (source_provider, external_id) where external_id is not null;

create unique index if not exists tracks_source_external_uidx
  on public.tracks (source_provider, external_id) where external_id is not null;

-- Search & query performance indexes
create index if not exists tracks_search_tsv_idx on public.tracks using gin (search_tsv);
create index if not exists tracks_title_trgm_idx on public.tracks using gin (title gin_trgm_ops);
create index if not exists artists_name_trgm_idx on public.artists using gin (name gin_trgm_ops);
create index if not exists albums_title_trgm_idx on public.albums using gin (title gin_trgm_ops);
create index if not exists playlists_title_trgm_idx on public.playlists using gin (title gin_trgm_ops);
create index if not exists genres_name_trgm_idx on public.genres using gin (name gin_trgm_ops);

create index if not exists albums_artist_idx on public.albums (artist_id);
create index if not exists tracks_artist_idx on public.tracks (artist_id);
create index if not exists tracks_album_idx on public.tracks (album_id);
create index if not exists tracks_status_rights_idx on public.tracks (status, rights_status);
create index if not exists playlist_tracks_playlist_pos_idx on public.playlist_tracks (playlist_id, position);
create index if not exists listening_history_user_recent_idx on public.listening_history (user_id, last_played_at desc);
create index if not exists listening_events_created_idx on public.listening_events (created_at desc);
create index if not exists listening_events_track_idx on public.listening_events (track_id, created_at desc);
create index if not exists search_history_user_recent_idx on public.search_history (user_id, created_at desc);

-- Security helper functions
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where id = auth.uid()
      and status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
  );
$$;

-- Enable RLS on all 20 tables
alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.artists enable row level security;
alter table public.albums enable row level security;
alter table public.tracks enable row level security;
alter table public.genres enable row level security;
alter table public.track_genres enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;
alter table public.liked_songs enable row level security;
alter table public.followed_artists enable row level security;
alter table public.saved_albums enable row level security;
alter table public.listening_history enable row level security;
alter table public.listening_events enable row level security;
alter table public.user_preferences enable row level security;
alter table public.lyrics enable row level security;
alter table public.playback_sessions enable row level security;
alter table public.editorial_banners enable row level security;
alter table public.home_sections enable row level security;
alter table public.search_history enable row level security;

-- Policies: users & profiles
drop policy if exists "users_select_self_or_admin" on public.users;
create policy "users_select_self_or_admin" on public.users
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "users_admin_update" on public.users;
create policy "users_admin_update" on public.users
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read" on public.profiles
  for select using (true);

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update using (auth.uid() = user_id and public.is_active_user())
  with check (auth.uid() = user_id and public.is_active_user());

-- Policies: catalog (public read published/verified; admin full access)
drop policy if exists "artists_public_read" on public.artists;
create policy "artists_public_read" on public.artists for select using (true);
drop policy if exists "artists_admin_write" on public.artists;
create policy "artists_admin_write" on public.artists for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "albums_public_read" on public.albums;
create policy "albums_public_read" on public.albums
  for select using (status = 'published' or public.is_admin());
drop policy if exists "albums_admin_write" on public.albums;
create policy "albums_admin_write" on public.albums for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "tracks_public_read" on public.tracks;
create policy "tracks_public_read" on public.tracks
  for select using ((status = 'published' and rights_status = 'verified') or public.is_admin());
drop policy if exists "tracks_admin_write" on public.tracks;
create policy "tracks_admin_write" on public.tracks for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "genres_public_read" on public.genres;
create policy "genres_public_read" on public.genres for select using (true);
drop policy if exists "genres_admin_write" on public.genres;
create policy "genres_admin_write" on public.genres for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "track_genres_public_read" on public.track_genres;
create policy "track_genres_public_read" on public.track_genres for select using (true);
drop policy if exists "track_genres_admin_write" on public.track_genres;
create policy "track_genres_admin_write" on public.track_genres for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lyrics_public_read" on public.lyrics;
create policy "lyrics_public_read" on public.lyrics
  for select using (
    exists (
      select 1 from public.tracks t
      where t.id = track_id
        and ((t.status = 'published' and t.rights_status = 'verified') or public.is_admin())
    )
  );
drop policy if exists "lyrics_admin_write" on public.lyrics;
create policy "lyrics_admin_write" on public.lyrics for all using (public.is_admin()) with check (public.is_admin());

-- Policies: playlists & playlist_tracks
drop policy if exists "playlists_read" on public.playlists;
create policy "playlists_read" on public.playlists
  for select using ((is_public = true and is_flagged = false) or owner_id = auth.uid() or public.is_admin());
drop policy if exists "playlists_owner_insert" on public.playlists;
create policy "playlists_owner_insert" on public.playlists
  for insert with check (owner_id = auth.uid() and public.is_active_user());
drop policy if exists "playlists_owner_update" on public.playlists;
create policy "playlists_owner_update" on public.playlists
  for update using ((owner_id = auth.uid() and public.is_active_user()) or public.is_admin())
  with check ((owner_id = auth.uid() and public.is_active_user()) or public.is_admin());
drop policy if exists "playlists_owner_delete" on public.playlists;
create policy "playlists_owner_delete" on public.playlists
  for delete using ((owner_id = auth.uid() and public.is_active_user()) or public.is_admin());

drop policy if exists "playlist_tracks_read" on public.playlist_tracks;
create policy "playlist_tracks_read" on public.playlist_tracks
  for select using (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id
        and ((p.is_public = true and p.is_flagged = false) or p.owner_id = auth.uid() or public.is_admin())
    )
  );
drop policy if exists "playlist_tracks_owner_write" on public.playlist_tracks;
create policy "playlist_tracks_owner_write" on public.playlist_tracks
  for all using (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id
        and ((p.owner_id = auth.uid() and public.is_active_user()) or public.is_admin())
    )
  ) with check (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id
        and ((p.owner_id = auth.uid() and public.is_active_user()) or public.is_admin())
    )
  );

-- Policies: user-owned personal tables
drop policy if exists "liked_songs_owner" on public.liked_songs;
create policy "liked_songs_owner" on public.liked_songs
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "followed_artists_owner" on public.followed_artists;
create policy "followed_artists_owner" on public.followed_artists
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "saved_albums_owner" on public.saved_albums;
create policy "saved_albums_owner" on public.saved_albums
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "listening_history_owner" on public.listening_history;
create policy "listening_history_owner" on public.listening_history
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "listening_events_read" on public.listening_events;
create policy "listening_events_read" on public.listening_events
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "listening_events_insert" on public.listening_events;
create policy "listening_events_insert" on public.listening_events
  for insert with check (user_id is null or (user_id = auth.uid() and public.is_active_user()));

drop policy if exists "user_preferences_owner" on public.user_preferences;
create policy "user_preferences_owner" on public.user_preferences
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "playback_sessions_owner" on public.playback_sessions;
create policy "playback_sessions_owner" on public.playback_sessions
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

drop policy if exists "search_history_owner" on public.search_history;
create policy "search_history_owner" on public.search_history
  for all using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

-- Policies: Editorial CMS
drop policy if exists "editorial_banners_read" on public.editorial_banners;
create policy "editorial_banners_read" on public.editorial_banners
  for select using (is_active = true or public.is_admin());
drop policy if exists "editorial_banners_admin_write" on public.editorial_banners;
create policy "editorial_banners_admin_write" on public.editorial_banners
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "home_sections_read" on public.home_sections;
create policy "home_sections_read" on public.home_sections
  for select using (is_visible = true or public.is_admin());
drop policy if exists "home_sections_admin_write" on public.home_sections;
create policy "home_sections_admin_write" on public.home_sections
  for all using (public.is_admin()) with check (public.is_admin());

-- Storage buckets
insert into storage.buckets (id, name, public)
values
  ('audio-tracks', 'audio-tracks', false),
  ('covers', 'covers', true),
  ('avatars', 'avatars', true),
  ('banners', 'banners', true)
on conflict (id) do nothing;

drop policy if exists "public_read_covers_avatars_banners" on storage.objects;
create policy "public_read_covers_avatars_banners" on storage.objects
  for select using (bucket_id in ('covers', 'avatars', 'banners'));

drop policy if exists "avatars_user_scoped_write" on storage.objects;
create policy "avatars_user_scoped_write" on storage.objects
  for all using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_active_user()
  )
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_active_user()
  );

drop policy if exists "storage_admin_all" on storage.objects;
create policy "storage_admin_all" on storage.objects
  for all using (public.is_admin()) with check (public.is_admin());
```

- [ ] **Step 4: Run migration verification test**

Run: `npm test -- tests/unit/migrations.test.ts`
Expected: PASS.

---

### Task 2: Environment Config, Database & Domain Types, Zod Validators & Upload Magic-Byte Guard

**Files:**
- Modify: `.env.example`
- Create: `src/lib/env.ts`
- Create: `src/types/database.ts`
- Create: `src/types/domain.ts`
- Create: `src/lib/validators/auth.ts`
- Create: `src/lib/security/upload-validator.ts`
- Test: `tests/unit/validators.test.ts`
- Test: `tests/unit/upload-validator.test.ts`
- Test: `tests/unit/env-isolation.test.ts`

**Interfaces:**
- Produces:
  - `getPublicSupabaseEnv()`, `getServerSupabaseEnv()`, `getExternalMediaConfig()`, `isSupabaseConfigured()`
  - `Database` type (with `Relationships: []` per table matching `@supabase/supabase-js` v2.119.2 `GenericTable`)
  - Domain types: `UserRole`, `UserStatus`, `UserAccount`, `UserProfile`, `UserPreferences`, `PlaybackSessionRecord`, `AuthSessionData`
  - Zod v4 schemas: `registerSchema`, `loginSchema`, `forgotPasswordSchema`, `resetPasswordSchema`, `updateProfileSchema`, `updatePreferencesSchema`, `changePasswordSchema`, `playbackSessionSchema`
  - Upload guards: `validateImageUpload(file: File | Blob, originalName: string)`, `validateAudioUpload(file: File | Blob, originalName: string)`, `sanitizeUploadFilename(name: string)`

- [ ] **Step 1: Write failing unit tests for env isolation, validators, and upload magic-byte checks**

Create `tests/unit/env-isolation.test.ts`:
```ts
import { afterEach, describe, expect, it } from "vitest";
import { getPublicSupabaseEnv, getServerSupabaseEnv, isSupabaseConfigured } from "@/lib/env";

describe("env isolation", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon;
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalService;
  });

  it("reports unconfigured when public keys are blank", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
    expect(isSupabaseConfigured()).toBe(false);
    expect(() => getPublicSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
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
});
```

Create `tests/unit/validators.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import {
  registerSchema,
  updateProfileSchema,
  updatePreferencesSchema,
} from "@/lib/validators/auth";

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

  it("bounds crossfade_seconds between 0 and 12 and volume between 0 and 1", () => {
    expect(updatePreferencesSchema.safeParse({ crossfade_seconds: 12 }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ crossfade_seconds: 15 }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ volume: 1.5 }).success).toBe(false);
  });

  it("validates profile bio length <= 400", () => {
    expect(updateProfileSchema.safeParse({ displayName: "Minh", bio: "x".repeat(400) }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ displayName: "Minh", bio: "x".repeat(401) }).success).toBe(false);
  });
});
```

Create `tests/unit/upload-validator.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import {
  sanitizeUploadFilename,
  validateAudioUpload,
  validateImageUpload,
} from "@/lib/security/upload-validator";

function makeBlob(bytes: number[], type: string): Blob {
  return new Blob([new Uint8Array(bytes)], { type });
}

describe("upload magic-byte validator", () => {
  it("accepts valid PNG image bytes", async () => {
    const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00];
    const res = await validateImageUpload(makeBlob(pngHeader, "image/png"), "avatar.png");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.extension).toBe("png");
    }
  });

  it("rejects disguised HTML payload claiming image/png", async () => {
    const htmlBytes = Array.from(new TextEncoder().encode("<script>alert(1)</script>"));
    const res = await validateImageUpload(makeBlob(htmlBytes, "image/png"), "evil.png");
    expect(res.ok).toBe(false);
  });

  it("accepts valid RIFF WAVE audio bytes", async () => {
    const wavHeader = [
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
      0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20,
    ];
    const res = await validateAudioUpload(makeBlob(wavHeader, "audio/wav"), "tone.wav");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.extension).toBe("wav");
    }
  });

  it("sanitizes path traversal from filenames", () => {
    expect(sanitizeUploadFilename("../../My Cover!!.png")).toBe("my-cover.png");
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- tests/unit/env-isolation.test.ts tests/unit/validators.test.ts tests/unit/upload-validator.test.ts`
Expected: FAIL resolving modules.

- [ ] **Step 3: Implement `.env.example`, `env.ts`, `database.ts`, `domain.ts`, `validators/auth.ts`, `upload-validator.ts`**

Update `.env.example`:
```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Optional external music & lyrics providers
YOUTUBE_API_KEY=
JAMENDO_CLIENT_ID=
AUDIUS_APP_NAME=Mussy
LRCLIB_USER_AGENT=Mussy/0.1.0 (https://localhost:3000)

# Optional initial admin seed credentials (used only by supabase/seed/seed.ts)
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
```

Create `src/lib/env.ts`:
```ts
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

export function getPublicSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL environment variable");
  }
  if (!anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable");
  }

  return { url, anonKey };
}

export function getServerSupabaseEnv(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} {
  if (typeof window !== "undefined") {
    throw new Error("getServerSupabaseEnv cannot be called in a browser context");
  }

  const publicEnv = getPublicSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY environment variable");
  }

  return { ...publicEnv, serviceRoleKey };
}

export function getExternalMediaConfig() {
  if (typeof window !== "undefined") {
    throw new Error("getExternalMediaConfig cannot be called in a browser context");
  }

  return {
    youtubeApiKey: process.env.YOUTUBE_API_KEY?.trim() || null,
    jamendoClientId: process.env.JAMENDO_CLIENT_ID?.trim() || null,
    audiusAppName: process.env.AUDIUS_APP_NAME?.trim() || "Mussy",
    lrclibUserAgent:
      process.env.LRCLIB_USER_AGENT?.trim() || "Mussy/0.1.0 (http://localhost:3000)",
  };
}
```

Create `src/types/database.ts` (strictly matching all 20 tables with `Relationships: []`):
```ts
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type UserRoleDb = "user" | "admin";
export type UserStatusDb = "active" | "suspended";
export type SourceProviderDb =
  | "admin_upload"
  | "cc0_seed"
  | "audius"
  | "archive_org"
  | "jamendo"
  | "youtube_embed";
export type AudioSourceTypeDb =
  | "supabase_storage"
  | "external_licensed"
  | "youtube_embed";
export type LicenseTypeDb =
  | "owned"
  | "cc0"
  | "cc_by"
  | "cc_by_sa"
  | "public_domain"
  | "licensed"
  | "youtube_official";
export type RightsStatusDb = "pending" | "verified" | "revoked";
export type PublishStatusDb = "draft" | "published" | "archived";
export type RepeatModeDb = "off" | "all" | "one";

export interface UsersRow {
  id: string;
  email: string;
  role: UserRoleDb;
  status: UserStatusDb;
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfilesRow {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
}

export interface ArtistsRow {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  is_verified: boolean;
  total_plays: number;
  follower_count: number;
  source_provider: SourceProviderDb;
  external_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AlbumsRow {
  id: string;
  slug: string;
  artist_id: string;
  title: string;
  album_type: "album" | "single" | "ep" | "compilation";
  cover_url: string | null;
  release_date: string | null;
  release_year: number | null;
  description: string | null;
  status: PublishStatusDb;
  is_featured: boolean;
  source_provider: SourceProviderDb;
  external_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TracksRow {
  id: string;
  slug: string;
  title: string;
  artist_id: string;
  album_id: string | null;
  track_number: number;
  disc_number: number;
  duration_sec: number;
  cover_url: string | null;
  mood: string | null;
  bpm: number | null;
  is_explicit: boolean;
  audio_source_type: AudioSourceTypeDb;
  audio_path: string | null;
  external_stream_url: string | null;
  external_video_id: string | null;
  external_id: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  license_type: LicenseTypeDb;
  license_attribution: string | null;
  source_provider: SourceProviderDb;
  rights_status: RightsStatusDb;
  is_downloadable: boolean;
  is_trending: boolean;
  is_featured: boolean;
  play_count: number;
  like_count: number;
  status: PublishStatusDb;
  created_at: string;
  updated_at: string;
}

export interface GenresRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  color_hex: string;
  cover_url: string | null;
  sort_order: number;
}

export interface TrackGenresRow {
  track_id: string;
  genre_id: string;
}

export interface PlaylistsRow {
  id: string;
  owner_id: string;
  share_slug: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  is_public: boolean;
  is_curated: boolean;
  is_flagged: boolean;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaylistTracksRow {
  id: string;
  playlist_id: string;
  track_id: string;
  added_by: string | null;
  position: number;
  added_at: string;
}

export interface UserTrackLinkRow {
  user_id: string;
  track_id: string;
  created_at: string;
}

export interface FollowedArtistsRow {
  user_id: string;
  artist_id: string;
  created_at: string;
}

export interface SavedAlbumsRow {
  user_id: string;
  album_id: string;
  created_at: string;
}

export interface LyricsRow {
  id: string;
  track_id: string;
  format: "plain" | "lrc";
  plain_text: string | null;
  synced_lines: Json;
  language: string;
  source_provider: "manual" | "lrclib";
  external_lrclib_id: number | null;
  is_instrumental: boolean;
  rights_attribution: string | null;
  updated_at: string;
}

export interface ListeningHistoryRow {
  id: string;
  user_id: string;
  track_id: string;
  context_type: string | null;
  context_id: string | null;
  play_count: number;
  last_played_at: string;
}

export interface ListeningEventsRow {
  id: string;
  user_id: string | null;
  track_id: string;
  event_type: "start" | "progress" | "complete" | "skip";
  played_ms: number;
  duration_ms: number;
  completion_rate: number | null;
  context_type: string | null;
  context_id: string | null;
  created_at: string;
}

export interface UserPreferencesRow {
  user_id: string;
  theme: "dark" | "light";
  crossfade_seconds: number;
  gapless_enabled: boolean;
  autoplay_enabled: boolean;
  volume: number;
  is_muted: boolean;
  preferred_genre_ids: string[];
  updated_at: string;
}

export interface PlaybackSessionsRow {
  user_id: string;
  current_track_id: string | null;
  queue_track_ids: Json;
  queue_index: number;
  position_sec: number;
  shuffle: boolean;
  repeat_mode: RepeatModeDb;
  context_type: string | null;
  context_id: string | null;
  updated_at: string;
}

export interface EditorialBannersRow {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  cta_label: string | null;
  target_type: "album" | "playlist" | "artist" | "track" | "url" | null;
  target_id: string | null;
  target_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HomeSectionsRow {
  id: string;
  slug: string;
  title: string;
  section_kind: "curated_tracks" | "curated_albums" | "curated_playlists" | "mood" | "genre";
  config: Json;
  sort_order: number;
  is_visible: boolean;
  updated_at: string;
}

export interface SearchHistoryRow {
  id: string;
  user_id: string;
  query: string;
  created_at: string;
}

export interface Database {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      users: TableDef<UsersRow>;
      profiles: TableDef<ProfilesRow>;
      artists: TableDef<ArtistsRow>;
      albums: TableDef<AlbumsRow>;
      tracks: TableDef<TracksRow>;
      genres: TableDef<GenresRow>;
      track_genres: TableDef<TrackGenresRow>;
      playlists: TableDef<PlaylistsRow>;
      playlist_tracks: TableDef<PlaylistTracksRow>;
      liked_songs: TableDef<UserTrackLinkRow>;
      followed_artists: TableDef<FollowedArtistsRow>;
      saved_albums: TableDef<SavedAlbumsRow>;
      lyrics: TableDef<LyricsRow>;
      listening_history: TableDef<ListeningHistoryRow>;
      listening_events: TableDef<ListeningEventsRow>;
      user_preferences: TableDef<UserPreferencesRow>;
      playback_sessions: TableDef<PlaybackSessionsRow>;
      editorial_banners: TableDef<EditorialBannersRow>;
      home_sections: TableDef<HomeSectionsRow>;
      search_history: TableDef<SearchHistoryRow>;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_active_user: { Args: Record<string, never>; Returns: boolean };
    };
  };
}
```

Create `src/types/domain.ts`:
```ts
import type {
  PlaybackSessionsRow,
  ProfilesRow,
  UserPreferencesRow,
  UserRoleDb,
  UserStatusDb,
} from "@/types/database";

export interface UserAccount {
  id: string;
  email: string;
  role: UserRoleDb;
  status: UserStatusDb;
  emailVerifiedAt: string | null;
}

export interface AuthSessionData {
  user: UserAccount;
  profile: ProfilesRow;
  preferences: UserPreferencesRow;
}

export interface PlaybackSessionDTO {
  currentTrackId: string | null;
  queueTrackIds: string[];
  queueIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: PlaybackSessionsRow["repeat_mode"];
  contextType: string | null;
  contextId: string | null;
  updatedAt: string;
}

export interface ApiSuccess<T, M = Record<string, unknown>> {
  data: T;
  error: null;
  meta?: M;
}

export interface ApiFailure {
  data: null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

Create `src/lib/validators/auth.ts`:
```ts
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

export const playbackSessionSchema = z.object({
  current_track_id: z.string().uuid().nullable(),
  queue_track_ids: z.array(z.string().uuid()).max(200),
  queue_index: z.number().int().min(0).max(200),
  position_sec: z.number().min(0).max(86400),
  shuffle: z.boolean(),
  repeat_mode: z.enum(["off", "all", "one"]),
  context_type: z.string().trim().max(40).nullable().optional(),
  context_id: z.string().uuid().nullable().optional(),
});
```

Create `src/lib/security/upload-validator.ts`:
```ts
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

export type UploadValidationResult =
  | { ok: true; extension: string; mimeType: string; bytes: Uint8Array }
  | { ok: false; message: string };

export function sanitizeUploadFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || "upload";
  const lastDot = base.lastIndexOf(".");
  const rawStem = lastDot > 0 ? base.slice(0, lastDot) : base;
  const rawExt = lastDot > 0 ? base.slice(lastDot + 1) : "";

  const cleanStem = rawStem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "file";
  const cleanExt = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);

  return cleanExt ? `${cleanStem}.${cleanExt}` : cleanStem;
}

function matchesPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((val, i) => bytes[i] === val);
}

function matchesAsciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

export async function validateImageUpload(
  file: Blob,
  _filename: string,
): Promise<UploadValidationResult> {
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Image must be between 1 byte and 5 MB" };
  }

  const buffer = await file.slice(0, 16).arrayBuffer();
  const header = new Uint8Array(buffer);

  const isPng = matchesPrefix(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isJpeg = matchesPrefix(header, [0xff, 0xd8, 0xff]);
  const isWebp = matchesAsciiAt(header, 0, "RIFF") && matchesAsciiAt(header, 8, "WEBP");

  if (!isPng && !isJpeg && !isWebp) {
    return { ok: false, message: "Unsupported or invalid image format (allowed: PNG, JPEG, WEBP)" };
  }

  const fullBytes = new Uint8Array(await file.arrayBuffer());
  if (isPng) return { ok: true, extension: "png", mimeType: "image/png", bytes: fullBytes };
  if (isJpeg) return { ok: true, extension: "jpg", mimeType: "image/jpeg", bytes: fullBytes };
  return { ok: true, extension: "webp", mimeType: "image/webp", bytes: fullBytes };
}

export async function validateAudioUpload(
  file: Blob,
  _filename: string,
): Promise<UploadValidationResult> {
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return { ok: false, message: "Audio file must be between 1 byte and 50 MB" };
  }

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());

  const isWav = matchesAsciiAt(header, 0, "RIFF") && matchesAsciiAt(header, 8, "WAVE");
  const isOgg = matchesAsciiAt(header, 0, "OggS");
  const isFlac = matchesAsciiAt(header, 0, "fLaC");
  const isM4a = matchesAsciiAt(header, 4, "ftyp");
  const isMp3Id3 = matchesAsciiAt(header, 0, "ID3");
  const isMp3Frame =
    header.length >= 2 && header[0] === 0xff && ((header[1] ?? 0) & 0xe0) === 0xe0;

  if (!isWav && !isOgg && !isFlac && !isM4a && !isMp3Id3 && !isMp3Frame) {
    return {
      ok: false,
      message: "Unsupported or invalid audio format (allowed: MP3, WAV, OGG, FLAC, M4A)",
    };
  }

  const fullBytes = new Uint8Array(await file.arrayBuffer());
  if (isWav) return { ok: true, extension: "wav", mimeType: "audio/wav", bytes: fullBytes };
  if (isOgg) return { ok: true, extension: "ogg", mimeType: "audio/ogg", bytes: fullBytes };
  if (isFlac) return { ok: true, extension: "flac", mimeType: "audio/flac", bytes: fullBytes };
  if (isM4a) return { ok: true, extension: "m4a", mimeType: "audio/mp4", bytes: fullBytes };
  return { ok: true, extension: "mp3", mimeType: "audio/mpeg", bytes: fullBytes };
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- tests/unit/env-isolation.test.ts tests/unit/validators.test.ts tests/unit/upload-validator.test.ts` and `npm run typecheck`
Expected: PASS (exit 0).

---

### Task 3: Supabase SSR/Admin Clients, Rate Limiter, Auth Guards & `src/proxy.ts`

**Files:**
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/lib/supabase/admin.ts`
- Create: `src/lib/security/rate-limit.ts`
- Create: `src/lib/api/response.ts`
- Create: `src/lib/security/auth-guards.ts`
- Create: `src/proxy.ts`
- Test: `tests/unit/rate-limit.test.ts`
- Test: `tests/unit/auth-guards.test.ts`

**Interfaces:**
- Consumes: `getPublicSupabaseEnv`, `getServerSupabaseEnv`, `isSupabaseConfigured` from `@/lib/env`; `Database` from `@/types/database`; `UserAccount` from `@/types/domain`.
- Produces:
  - `createSupabaseBrowserClient()`
  - `createSupabaseServerClient()`
  - `createSupabaseAdminClient()` (server-only)
  - `checkRateLimit(key: string, opts: { limit: number; windowMs: number }): { allowed: boolean; remaining: number; retryAfterSec: number }`
  - `apiOk(data, meta?, status?)`, `apiError(code, message, status, details?)`
  - `getAuthenticatedContext()`, `requireActiveUser()`, `requireAdmin()`, `isSafeRedirectPath(path)`
  - `proxy(request: NextRequest)`

- [ ] **Step 1: Write failing tests for rate limiter, safe redirect, and auth guards**

Create `tests/unit/rate-limit.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("checkRateLimit", () => {
  it("allows requests within window and blocks excess requests", () => {
    const key = `test-key-${Date.now()}`;
    expect(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    const blocked = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});
```

Create `tests/unit/auth-guards.test.ts`:
```ts
import { describe, expect, it, vi, beforeEach } from "vitest";
import { isSafeRedirectPath, requireActiveUser, requireAdmin } from "@/lib/security/auth-guards";

const mockGetUser = vi.fn();
const mockSingle = vi.fn();
const mockEq = vi.fn(() => ({ single: mockSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ select: mockSelect }));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => true,
  getPublicSupabaseEnv: () => ({ url: "https://demo.supabase.co", anonKey: "anon" }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

describe("isSafeRedirectPath", () => {
  it("allows relative internal paths and rejects protocol-relative or external URLs", () => {
    expect(isSafeRedirectPath("/settings/profile")).toBe(true);
    expect(isSafeRedirectPath("/")).toBe(true);
    expect(isSafeRedirectPath("//evil.com")).toBe(false);
    expect(isSafeRedirectPath("https://evil.com")).toBe(false);
    expect(isSafeRedirectPath("/\\evil.com")).toBe(false);
  });
});

describe("auth guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- tests/unit/rate-limit.test.ts tests/unit/auth-guards.test.ts`
Expected: FAIL resolving modules.

- [ ] **Step 3: Implement Supabase clients, rate limiter, response helpers, auth guards, and `src/proxy.ts`**

Create `src/lib/supabase/client.ts`:
```ts
"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database";

let cachedClient: ReturnType<typeof createBrowserClient<Database>> | null = null;

export function createSupabaseBrowserClient() {
  if (!cachedClient) {
    const { url, anonKey } = getPublicSupabaseEnv();
    cachedClient = createBrowserClient<Database>(url, anonKey);
  }
  return cachedClient;
}
```

Create `src/lib/supabase/server.ts`:
```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getPublicSupabaseEnv();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component read-only render; proxy.ts handles cookie refresh.
        }
      },
    },
  });
}
```

Create `src/lib/supabase/admin.ts`:
```ts
import { createClient } from "@supabase/supabase-js";
import { getServerSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database";

export function createSupabaseAdminClient() {
  const { url, serviceRoleKey } = getServerSupabaseEnv();
  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
```

Create `src/lib/security/rate-limit.ts`:
```ts
const buckets = new Map<string, number[]>();

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, timestamps);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSec: 0,
  };
}
```

Create `src/lib/api/response.ts`:
```ts
import { NextResponse } from "next/server";
import { z, type ZodError } from "zod";
import type { ApiFailure, ApiSuccess } from "@/types/domain";

export function apiOk<T, M = Record<string, unknown>>(
  data: T,
  meta?: M,
  status = 200,
): NextResponse<ApiSuccess<T, M>> {
  const body: ApiSuccess<T, M> = meta ? { data, error: null, meta } : { data, error: null };
  return NextResponse.json(body, { status });
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: unknown,
): NextResponse<ApiFailure> {
  return NextResponse.json(
    {
      data: null,
      error: details !== undefined ? { code, message, details } : { code, message },
    },
    { status },
  );
}

export function validationError(message: string, error: ZodError): NextResponse<ApiFailure> {
  return apiError("VALIDATION_ERROR", message, 400, z.flattenError(error));
}
```

Create `src/lib/security/auth-guards.ts`:
```ts
import type { NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ApiFailure, UserAccount } from "@/types/domain";

export function isSafeRedirectPath(path: string | null | undefined): path is string {
  if (!path) return false;
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//") || path.startsWith("/\\")) return false;
  return !path.includes("://");
}

export async function getAuthenticatedContext(): Promise<{
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> | null;
  account: UserAccount | null;
}> {
  if (!isSupabaseConfigured()) {
    return { supabase: null, account: null };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { supabase, account: null };
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select("id, email, role, status, email_verified_at")
    .eq("id", user.id)
    .single();

  if (userError || !userRow) {
    return { supabase, account: null };
  }

  return {
    supabase,
    account: {
      id: userRow.id,
      email: userRow.email,
      role: userRow.role,
      status: userRow.status,
      emailVerifiedAt: userRow.email_verified_at,
    },
  };
}

export async function requireActiveUser(): Promise<
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
      account: UserAccount;
    }
  | { ok: false; response: NextResponse<ApiFailure> }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: apiError(
        "SUPABASE_NOT_CONFIGURED",
        "Supabase environment variables are not configured",
        503,
      ),
    };
  }

  const { supabase, account } = await getAuthenticatedContext();
  if (!supabase || !account) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Authentication required", 401),
    };
  }

  if (account.status !== "active") {
    return {
      ok: false,
      response: apiError("ACCOUNT_SUSPENDED", "This account has been suspended", 403),
    };
  }

  return { ok: true, supabase, account };
}

export async function requireAdmin(): Promise<
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
      account: UserAccount;
    }
  | { ok: false; response: NextResponse<ApiFailure> }
> {
  const userCheck = await requireActiveUser();
  if (!userCheck.ok) {
    return userCheck;
  }

  if (userCheck.account.role !== "admin") {
    return {
      ok: false,
      response: apiError("FORBIDDEN", "Administrator privileges required", 403),
    };
  }

  return userCheck;
}
```

Create `src/proxy.ts`:
```ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseEnv, isSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/types/database";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!isSupabaseConfigured()) {
    return response;
  }

  const { url, anonKey } = getPublicSupabaseEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const requiresAuth =
    pathname.startsWith("/settings") || pathname.startsWith("/admin");

  if (requiresAuth && !user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/admin") && user) {
    const { data: userRow } = await supabase
      .from("users")
      .select("role, status")
      .eq("id", user.id)
      .single();

    if (!userRow || userRow.role !== "admin" || userRow.status !== "active") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|audio/|images/).*)",
  ],
};
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- tests/unit/rate-limit.test.ts tests/unit/auth-guards.test.ts` and `npm run typecheck`
Expected: PASS (exit 0).

---

### Task 4: Auth & Account Route Handlers (`/auth/*`, `/api/auth/*`, `/api/me/*`)

**Files:**
- Create: `src/app/auth/callback/route.ts`
- Create: `src/app/auth/confirm/route.ts`
- Create: `src/app/api/auth/register/route.ts`
- Create: `src/app/api/auth/login/route.ts`
- Create: `src/app/api/auth/logout/route.ts`
- Create: `src/app/api/auth/forgot-password/route.ts`
- Create: `src/app/api/auth/reset-password/route.ts`
- Create: `src/app/api/me/route.ts`
- Create: `src/app/api/me/profile/route.ts`
- Create: `src/app/api/me/avatar/route.ts`
- Create: `src/app/api/me/preferences/route.ts`
- Create: `src/app/api/me/password/route.ts`
- Create: `src/app/api/me/playback-session/route.ts`
- Test: `tests/api/auth-routes.test.ts`
- Test: `tests/api/me-routes.test.ts`

**Interfaces:**
- Consumes: `apiOk`, `apiError`, `checkRateLimit`, `getClientIp`, `requireActiveUser`, `isSafeRedirectPath`, `validateImageUpload`, `createSupabaseServerClient`, `auth.ts` Zod schemas.
- Produces: Complete REST API surface for auth lifecycle, profile & avatar upload, preferences, password update, and cross-device playback session persistence.

- [ ] **Step 1: Write failing API route tests**

Create `tests/api/auth-routes.test.ts`:
```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as callbackGet } from "@/app/auth/callback/route";

const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockUpdate = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }));
const mockSelectSingle = vi.fn();

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => true,
  getPublicSupabaseEnv: () => ({ url: "https://demo.supabase.co", anonKey: "anon" }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
    from: () => ({
      select: () => ({ eq: () => ({ single: mockSelectSingle }) }),
      update: mockUpdate,
    }),
  }),
}));

describe("auth routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 on invalid register input", async () => {
    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({ email: "bad", password: "123", displayName: "", username: "!" }),
    });
    const res = await registerPost(req);
    expect(res.status).toBe(400);
  });

  it("signs in active user cleanly", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: { id: "u1", email: "user@example.com" } },
      error: null,
    });
    mockSelectSingle.mockResolvedValue({ data: { status: "active" }, error: null });

    const req = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.2" },
      body: JSON.stringify({ email: "user@example.com", password: "Password123" }),
    });
    const res = await loginPost(req);
    expect(res.status).toBe(200);
  });

  it("blocks open redirect in /auth/callback and falls back to /", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const req = new Request("http://localhost:3000/auth/callback?code=abc&next=//evil.com");
    const res = await callbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/");
  });
});
```

Create `tests/api/me-routes.test.ts`:
```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as meGet } from "@/app/api/me/route";
import { PATCH as profilePatch } from "@/app/api/me/profile/route";
import { PATCH as prefsPatch } from "@/app/api/me/preferences/route";
import { POST as avatarPost } from "@/app/api/me/avatar/route";

const mockRequireActiveUser = vi.fn();
const mockProfileSingle = vi.fn();
const mockPrefsSingle = vi.fn();
const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();

vi.mock("@/lib/security/auth-guards", () => ({
  requireActiveUser: () => mockRequireActiveUser(),
}));

describe("/api/me routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 on GET /api/me when guard rejects", async () => {
    mockRequireActiveUser.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ data: null, error: { code: "UNAUTHORIZED", message: "Auth" } }), {
        status: 401,
      }),
    });
    const res = await meGet();
    expect(res.status).toBe(401);
  });

  it("updates profile on PATCH /api/me/profile", async () => {
    mockProfileSingle.mockResolvedValue({
      data: { user_id: "u1", username: "minh_dev", display_name: "Minh", bio: "Hi", avatar_url: null },
      error: null,
    });
    mockRequireActiveUser.mockResolvedValue({
      ok: true,
      account: { id: "u1", email: "m@x.com", role: "user", status: "active", emailVerifiedAt: null },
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

  it("validates crossfade range on PATCH /api/me/preferences", async () => {
    mockRequireActiveUser.mockResolvedValue({
      ok: true,
      account: { id: "u1", email: "m@x.com", role: "user", status: "active", emailVerifiedAt: null },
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

  it("rejects non-image upload magic bytes on POST /api/me/avatar", async () => {
    mockRequireActiveUser.mockResolvedValue({
      ok: true,
      account: { id: "u1", email: "m@x.com", role: "user", status: "active", emailVerifiedAt: null },
      supabase: {
        storage: { from: () => ({ upload: mockUpload, getPublicUrl: mockGetPublicUrl }) },
      },
    });

    const form = new FormData();
    form.set("file", new File(["<script>bad</script>"], "bad.png", { type: "image/png" }));
    const req = new Request("http://localhost:3000/api/me/avatar", { method: "POST", body: form });
    const res = await avatarPost(req);
    expect(res.status).toBe(400);
    expect(mockUpload).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test -- tests/api/auth-routes.test.ts tests/api/me-routes.test.ts`
Expected: FAIL resolving route modules.

- [ ] **Step 3: Implement all auth callbacks and API route handlers**

Create `src/app/auth/callback/route.ts`:
```ts
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { isSafeRedirectPath } from "@/lib/security/auth-guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next");
  const nextPath = isSafeRedirectPath(rawNext) ? rawNext : "/";

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_unconfigured`);
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await supabase
        .from("users")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", data.user.id);
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
```

Create `src/app/auth/confirm/route.ts`:
```ts
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { isSafeRedirectPath } from "@/lib/security/auth-guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const rawNext = searchParams.get("next");
  const nextPath = isSafeRedirectPath(rawNext) ? rawNext : "/";

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_unconfigured`);
  }

  if (tokenHash && type && ALLOWED_OTP_TYPES.has(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=verification_failed`);
}
```

Create `src/app/api/auth/register/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { registerSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return apiError("SUPABASE_NOT_CONFIGURED", "Supabase is not configured", 503);
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`auth:register:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many registration attempts. Try again later.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid registration details", 400, parsed.error.flatten());
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        display_name: parsed.data.displayName,
        username: parsed.data.username,
      },
    },
  });

  if (error) {
    const status = error.message.toLowerCase().includes("already") ? 409 : 400;
    return apiError("REGISTER_FAILED", error.message, status);
  }

  return apiOk(
    {
      userId: data.user?.id ?? null,
      email: data.user?.email ?? parsed.data.email,
      requiresEmailVerification: !data.session,
    },
    undefined,
    201,
  );
}
```

Create `src/app/api/auth/login/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return apiError("SUPABASE_NOT_CONFIGURED", "Supabase is not configured", 503);
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`auth:login:${ip}`, { limit: 15, windowMs: 5 * 60_000 });
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many sign-in attempts. Try again shortly.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid credentials payload", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return apiError("INVALID_CREDENTIALS", error?.message || "Invalid email or password", 401);
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("status")
    .eq("id", data.user.id)
    .single();

  if (userRow?.status === "suspended") {
    await supabase.auth.signOut();
    return apiError("ACCOUNT_SUSPENDED", "This account has been suspended", 403);
  }

  await supabase
    .from("users")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", data.user.id);

  return apiOk({ userId: data.user.id, email: data.user.email });
}
```

Create `src/app/api/auth/logout/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (!isSupabaseConfigured()) {
    return apiOk({ signedOut: true });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    return apiError("LOGOUT_FAILED", error.message, 500);
  }

  return apiOk({ signedOut: true });
}
```

Create `src/app/api/auth/forgot-password/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { forgotPasswordSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return apiError("SUPABASE_NOT_CONFIGURED", "Supabase is not configured", 503);
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`auth:forgot:${ip}`, { limit: 6, windowMs: 15 * 60_000 });
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many reset requests. Please wait.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Enter a valid email address", 400, parsed.error.flatten());
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const supabase = await createSupabaseServerClient();

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  // Always return neutral confirmation to prevent email enumeration
  return apiOk({
    sent: true,
    message: "If an account exists for that email, reset instructions were sent.",
  });
}
```

Create `src/app/api/auth/reset-password/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resetPasswordSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return apiError("SUPABASE_NOT_CONFIGURED", "Supabase is not configured", 503);
  }

  const body = await request.json().catch(() => null);
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Password does not meet requirements", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return apiError("UNAUTHORIZED", "Recovery session expired or invalid", 401);
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return apiError("RESET_FAILED", error.message, 400);
  }

  return apiOk({ updated: true });
}
```

Create `src/app/api/me/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";

export async function GET() {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const { supabase, account } = guard;

  const [{ data: profile, error: profileErr }, { data: preferences, error: prefErr }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("user_id", account.id).single(),
      supabase.from("user_preferences").select("*").eq("user_id", account.id).single(),
    ]);

  if (profileErr || !profile || prefErr || !preferences) {
    return apiError("PROFILE_NOT_FOUND", "User profile data is incomplete", 500);
  }

  return apiOk({
    user: account,
    profile,
    preferences,
  });
}
```

Create `src/app/api/me/profile/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";
import { updateProfileSchema } from "@/lib/validators/auth";

export async function PATCH(request: Request) {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid profile fields", 400, parsed.error.flatten());
  }

  const updates: {
    display_name?: string;
    username?: string;
    bio?: string | null;
  } = {};

  if (parsed.data.displayName !== undefined) updates.display_name = parsed.data.displayName;
  if (parsed.data.username !== undefined) updates.username = parsed.data.username;
  if (parsed.data.bio !== undefined) updates.bio = parsed.data.bio;

  if (Object.keys(updates).length === 0) {
    return apiError("NO_CHANGES", "Provide at least one field to update", 400);
  }

  const { data, error } = await guard.supabase
    .from("profiles")
    .update(updates)
    .eq("user_id", guard.account.id)
    .select("*")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 400;
    const message =
      error.code === "23505" ? "Username is already taken" : error.message;
    return apiError("PROFILE_UPDATE_FAILED", message, status);
  }

  return apiOk(data);
}
```

Create `src/app/api/me/avatar/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { validateImageUpload } from "@/lib/security/upload-validator";

export async function POST(request: Request) {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const rl = checkRateLimit(`me:avatar:${guard.account.id}`, {
    limit: 10,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many avatar uploads", 429);
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof Blob)) {
    return apiError("MISSING_FILE", "Avatar image file is required", 400);
  }

  const filename = file instanceof File ? file.name : "avatar.png";
  const checked = await validateImageUpload(file, filename);
  if (!checked.ok) {
    return apiError("INVALID_IMAGE", checked.message, 400);
  }

  const objectPath = `${guard.account.id}/avatar-${Date.now()}.${checked.extension}`;
  const { error: uploadError } = await guard.supabase.storage
    .from("avatars")
    .upload(objectPath, checked.bytes, {
      contentType: checked.mimeType,
      upsert: true,
    });

  if (uploadError) {
    return apiError("UPLOAD_FAILED", uploadError.message, 500);
  }

  const {
    data: { publicUrl },
  } = guard.supabase.storage.from("avatars").getPublicUrl(objectPath);

  const { data: profile, error: updateError } = await guard.supabase
    .from("profiles")
    .update({ avatar_url: publicUrl })
    .eq("user_id", guard.account.id)
    .select("*")
    .single();

  if (updateError) {
    return apiError("PROFILE_UPDATE_FAILED", updateError.message, 500);
  }

  return apiOk(profile);
}
```

Create `src/app/api/me/preferences/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";
import { updatePreferencesSchema } from "@/lib/validators/auth";

export async function PATCH(request: Request) {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = updatePreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid preferences payload", 400, parsed.error.flatten());
  }

  if (Object.keys(parsed.data).length === 0) {
    return apiError("NO_CHANGES", "Provide at least one preference to update", 400);
  }

  const { data, error } = await guard.supabase
    .from("user_preferences")
    .update(parsed.data)
    .eq("user_id", guard.account.id)
    .select("*")
    .single();

  if (error) {
    return apiError("PREFERENCES_UPDATE_FAILED", error.message, 400);
  }

  return apiOk(data);
}
```

Create `src/app/api/me/password/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";
import { changePasswordSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Password must be 8–128 characters", 400, parsed.error.flatten());
  }

  const { error } = await guard.supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    return apiError("PASSWORD_UPDATE_FAILED", error.message, 400);
  }

  return apiOk({ updated: true });
}
```

Create `src/app/api/me/playback-session/route.ts`:
```ts
import { apiError, apiOk } from "@/lib/api/response";
import { requireActiveUser } from "@/lib/security/auth-guards";
import { playbackSessionSchema } from "@/lib/validators/auth";

export async function GET() {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const { data, error } = await guard.supabase
    .from("playback_sessions")
    .select("*")
    .eq("user_id", guard.account.id)
    .maybeSingle();

  if (error) {
    return apiError("SESSION_FETCH_FAILED", error.message, 500);
  }

  return apiOk(data);
}

export async function PUT(request: Request) {
  const guard = await requireActiveUser();
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = playbackSessionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid playback session payload", 400, parsed.error.flatten());
  }

  const { data, error } = await guard.supabase
    .from("playback_sessions")
    .upsert(
      {
        user_id: guard.account.id,
        current_track_id: parsed.data.current_track_id,
        queue_track_ids: parsed.data.queue_track_ids,
        queue_index: parsed.data.queue_index,
        position_sec: parsed.data.position_sec,
        shuffle: parsed.data.shuffle,
        repeat_mode: parsed.data.repeat_mode,
        context_type: parsed.data.context_type ?? null,
        context_id: parsed.data.context_id ?? null,
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();

  if (error) {
    return apiError("SESSION_SAVE_FAILED", error.message, 400);
  }

  return apiOk(data);
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- tests/api/auth-routes.test.ts tests/api/me-routes.test.ts` and `npm run typecheck`
Expected: PASS (exit 0).

---

### Task 5: Auth Store, AuthProvider, Auth Pages, Profile/Account Settings UI & TopBar Integration

**Files:**
- Create: `src/stores/auth-store.ts`
- Create: `src/components/auth/AuthProvider.tsx`
- Create: `src/components/auth/AuthFormShell.tsx`
- Create: `src/components/auth/GoogleOAuthButton.tsx`
- Modify: `src/app/(auth)/login/page.tsx`
- Create: `src/app/(auth)/register/page.tsx`
- Create: `src/app/(auth)/forgot-password/page.tsx`
- Create: `src/app/(auth)/reset-password/page.tsx`
- Create: `src/components/settings/ProfileSettingsForm.tsx`
- Create: `src/components/settings/AccountSettingsPanel.tsx`
- Modify: `src/app/(app)/settings/profile/page.tsx`
- Create: `src/app/(app)/settings/account/page.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/layout/TopBar.tsx`
- Test: `tests/components/auth-and-settings.test.tsx`

**Interfaces:**
- Consumes: `useUIStore`, `useToast`, `Button`, `MussyLogo`, `StateCard`, `createSupabaseBrowserClient`, `/api/auth/*`, `/api/me/*`.
- Produces: Real interactive Login/Register/Forgot/Reset/Google OAuth flows, Profile & Avatar editing, Account password/crossfade/gapless/autoplay/theme preferences, and auth-aware `TopBar` (with Admin portal link shown only when `user.role === 'admin'`).

- [ ] **Step 1: Write failing component tests for Auth & Settings UI**

Create `tests/components/auth-and-settings.test.tsx`:
```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import { ProfileSettingsForm } from "@/components/settings/ProfileSettingsForm";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(),
}));

describe("Auth and Settings UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      status: "unauthenticated",
      user: null,
      profile: null,
      preferences: null,
    });
  });

  it("submits login form to /api/auth/login and redirects on success", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: { userId: "u1" }, error: null }), {
        status: 200,
      }),
    );

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/login",
        expect.objectContaining({ method: "POST" }),
      );
      expect(mockPush).toHaveBeenCalledWith("/");
    });

    fetchSpy.mockRestore();
  });

  it("renders register fields and Google OAuth button", () => {
    render(
      <ToastProvider>
        <RegisterPage />
      </ToastProvider>,
    );

    expect(screen.getByLabelText("Display name")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
  });

  it("shows sign-in StateCard in ProfileSettingsForm when unauthenticated", () => {
    render(
      <ToastProvider>
        <ProfileSettingsForm />
      </ToastProvider>,
    );

    expect(screen.getByText("Sign in to manage your profile")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm test -- tests/components/auth-and-settings.test.tsx`
Expected: FAIL resolving `@/stores/auth-store` and components.

- [ ] **Step 3: Implement auth store, provider, auth forms/pages, settings pages, and update `RootLayout` + `TopBar`**

Create `src/stores/auth-store.ts`:
```ts
"use client";

import { create } from "zustand";
import type { ProfilesRow, UserPreferencesRow } from "@/types/database";
import type { AuthSessionData, UserAccount } from "@/types/domain";

export type AuthLoadStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthStoreState {
  status: AuthLoadStatus;
  user: UserAccount | null;
  profile: ProfilesRow | null;
  preferences: UserPreferencesRow | null;
  setSession: (data: AuthSessionData) => void;
  setProfile: (profile: ProfilesRow) => void;
  setPreferences: (preferences: UserPreferencesRow) => void;
  clearSession: () => void;
  refreshSession: () => Promise<AuthSessionData | null>;
}

export const useAuthStore = create<AuthStoreState>((set) => ({
  status: "loading",
  user: null,
  profile: null,
  preferences: null,
  setSession: (data) =>
    set({
      status: "authenticated",
      user: data.user,
      profile: data.profile,
      preferences: data.preferences,
    }),
  setProfile: (profile) => set({ profile }),
  setPreferences: (preferences) => set({ preferences }),
  clearSession: () =>
    set({
      status: "unauthenticated",
      user: null,
      profile: null,
      preferences: null,
    }),
  refreshSession: async () => {
    try {
      const res = await fetch("/api/me", { credentials: "same-origin" });
      if (!res.ok) {
        set({
          status: "unauthenticated",
          user: null,
          profile: null,
          preferences: null,
        });
        return null;
      }
      const json = (await res.json()) as { data: AuthSessionData | null };
      if (!json.data) {
        set({ status: "unauthenticated", user: null, profile: null, preferences: null });
        return null;
      }
      set({
        status: "authenticated",
        user: json.data.user,
        profile: json.data.profile,
        preferences: json.data.preferences,
      });
      return json.data;
    } catch {
      set({ status: "unauthenticated", user: null, profile: null, preferences: null });
      return null;
    }
  },
}));
```

Create `src/components/auth/AuthProvider.tsx`:
```tsx
"use client";

import { useEffect, type ReactNode } from "react";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

export function AuthProvider({ children }: { children: ReactNode }) {
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const setTheme = useUIStore((s) => s.setTheme);

  useEffect(() => {
    let active = true;
    void refreshSession().then((session) => {
      if (active && session?.preferences?.theme) {
        setTheme(session.preferences.theme);
      }
    });
    return () => {
      active = false;
    };
  }, [refreshSession, setTheme]);

  return <>{children}</>;
}
```

Create `src/components/auth/AuthFormShell.tsx`:
```tsx
import Link from "next/link";
import type { ReactNode } from "react";
import { MussyLogo } from "@/components/brand/MussyLogo";

interface AuthFormShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthFormShell({ title, subtitle, children }: AuthFormShellProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
      <div className="flex items-center justify-between">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
        <Link
          href="/"
          className="mussy-focus-ring rounded-[8px] px-3 py-2 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          Back to app
        </Link>
      </div>

      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">{subtitle}</p>
      </div>

      <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        {children}
      </div>
    </main>
  );
}
```

Create `src/components/auth/GoogleOAuthButton.tsx`:
```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function GoogleOAuthButton({ nextPath = "/" }: { nextPath?: string }) {
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  async function handleGoogleSignIn() {
    if (!isSupabaseConfigured()) {
      toast({
        title: "Configure Supabase credentials in .env.local to enable Google OAuth",
        tone: "negative",
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error) {
        toast({ title: error.message, tone: "negative" });
        setLoading(false);
      }
    } catch {
      toast({ title: "Unable to start Google sign-in", tone: "negative" });
      setLoading(false);
    }
  }

  return (
    <Button
      variant="secondary"
      className="w-full"
      onClick={handleGoogleSignIn}
      disabled={loading}
    >
      {loading ? "Connecting to Google..." : "Continue with Google"}
    </Button>
  );
}
```

Update `src/app/(auth)/login/page.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { error?: { message?: string } | null };

      if (!res.ok) {
        setErrorMessage(json.error?.message || "Sign in failed");
        setSubmitting(false);
        return;
      }

      await refreshSession();
      toast({ title: "Signed in", tone: "positive" });
      router.push(nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/");
      router.refresh();
    } catch {
      setErrorMessage("Network error while signing in");
      setSubmitting(false);
    }
  }

  return (
    <AuthFormShell
      title="Sign in"
      subtitle="Access your saved library, playlists, and synced playback"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-[13px] text-[var(--text-secondary)]">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="listener@example.com"
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-[13px] text-[var(--text-secondary)]">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="mussy-focus-ring rounded-[6px] text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Forgot password
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        {errorMessage && (
          <p role="alert" className="text-[13px] text-[var(--status-negative)]">
            {errorMessage}
          </p>
        )}

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </Button>

        <div className="relative py-2 text-center">
          <span className="border-t border-[var(--border-hairline)] block" />
          <span className="relative -top-2.5 bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-muted)]">
            or
          </span>
        </div>

        <GoogleOAuthButton nextPath={nextPath} />

        <p className="pt-2 text-center text-[13px] text-[var(--text-secondary)]">
          New to Mussy?{" "}
          <Link
            href="/register"
            className="mussy-focus-ring rounded-[6px] font-medium text-[var(--text-primary)] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthFormShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[var(--bg-canvas)]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
```

Create `src/app/(auth)/register/page.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";

export default function RegisterPage() {
  const router = useRouter();
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName, username, email, password }),
      });
      const json = (await res.json()) as {
        data?: { requiresEmailVerification?: boolean } | null;
        error?: { message?: string } | null;
      };

      if (!res.ok) {
        setErrorMessage(json.error?.message || "Unable to create account");
        setSubmitting(false);
        return;
      }

      if (json.data?.requiresEmailVerification) {
        setVerificationSent(true);
        toast({ title: "Check your email to verify your account", tone: "positive" });
        setSubmitting(false);
        return;
      }

      await refreshSession();
      toast({ title: "Account created", tone: "positive" });
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Network error during registration");
      setSubmitting(false);
    }
  }

  return (
    <AuthFormShell
      title="Create account"
      subtitle="Sync your playlists, liked tracks, and listening history"
    >
      {verificationSent ? (
        <div className="space-y-4">
          <p className="text-[14px] leading-6 text-[var(--text-secondary)]">
            A verification link has been sent to <span className="text-[var(--text-primary)]">{email}</span>. Open the link to activate your account.
          </p>
          <Link
            href="/login"
            className="mussy-focus-ring inline-flex h-9 w-full items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[14px] font-medium text-[var(--cta-primary-ink)]"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reg-display" className="block text-[13px] text-[var(--text-secondary)]">
              Display name
            </label>
            <input
              id="reg-display"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Minh Nguyen"
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-username" className="block text-[13px] text-[var(--text-secondary)]">
              Username
            </label>
            <input
              id="reg-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="minh_audio"
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="block text-[13px] text-[var(--text-secondary)]">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="listener@example.com"
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="block text-[13px] text-[var(--text-secondary)]">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-[13px] text-[var(--status-negative)]">
              {errorMessage}
            </p>
          )}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? "Creating account..." : "Create account"}
          </Button>

          <div className="relative py-2 text-center">
            <span className="border-t border-[var(--border-hairline)] block" />
            <span className="relative -top-2.5 bg-[var(--bg-card)] px-2 text-[12px] text-[var(--text-muted)]">
              or
            </span>
          </div>

          <GoogleOAuthButton />

          <p className="pt-2 text-center text-[13px] text-[var(--text-secondary)]">
            Already have an account?{" "}
            <Link
              href="/login"
              className="mussy-focus-ring rounded-[6px] font-medium text-[var(--text-primary)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthFormShell>
  );
}
```

Create `src/app/(auth)/forgot-password/page.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { Button } from "@/components/ui/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as {
        data?: { message?: string } | null;
        error?: { message?: string } | null;
      };
      if (!res.ok) {
        setErrorMessage(json.error?.message || "Unable to request password reset");
      } else {
        setSentMessage(json.data?.message || "Reset instructions sent if account exists.");
      }
    } catch {
      setErrorMessage("Network error while sending reset email");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormShell
      title="Forgot password"
      subtitle="Enter your email to receive a password reset link"
    >
      {sentMessage ? (
        <div className="space-y-4">
          <p className="text-[14px] leading-6 text-[var(--text-secondary)]">{sentMessage}</p>
          <Link
            href="/login"
            className="mussy-focus-ring inline-flex h-9 w-full items-center justify-center rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[14px] font-medium text-[var(--text-primary)]"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-[13px] text-[var(--text-secondary)]">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="listener@example.com"
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-[13px] text-[var(--status-negative)]">
              {errorMessage}
            </p>
          )}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthFormShell>
  );
}
```

Create `src/app/(auth)/reset-password/page.tsx`:
```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    if (password !== confirm) {
      setErrorMessage("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { error?: { message?: string } | null };
      if (!res.ok) {
        setErrorMessage(json.error?.message || "Unable to update password");
        setSubmitting(false);
        return;
      }

      toast({ title: "Password updated", tone: "positive" });
      router.push("/login");
    } catch {
      setErrorMessage("Network error while resetting password");
      setSubmitting(false);
    }
  }

  return (
    <AuthFormShell title="Reset password" subtitle="Choose a new password for your Mussy account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="reset-password" className="block text-[13px] text-[var(--text-secondary)]">
            New password
          </label>
          <input
            id="reset-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reset-confirm" className="block text-[13px] text-[var(--text-secondary)]">
            Confirm password
          </label>
          <input
            id="reset-confirm"
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        {errorMessage && (
          <p role="alert" className="text-[13px] text-[var(--status-negative)]">
            {errorMessage}
          </p>
        )}

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? "Updating..." : "Update password"}
        </Button>
      </form>
    </AuthFormShell>
  );
}
```

Create `src/components/settings/ProfileSettingsForm.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Upload, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";

export function ProfileSettingsForm() {
  const status = useAuthStore((s) => s.status);
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setUsername(profile.username);
      setBio(profile.bio || "");
    }
  }, [profile]);

  if (status === "loading") {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (status !== "authenticated" || !profile) {
    return (
      <div className="space-y-4">
        <StateCard
          icon={User}
          title="Sign in to manage your profile"
          description="Your display name, unique handle, and avatar sync across all sessions."
        />
        <Link
          href="/login?next=/settings/profile"
          className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[14px] font-medium text-[var(--cta-primary-ink)]"
        >
          Sign in
        </Link>
      </div>
    );
  }

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/me/avatar", { method: "POST", body: form });
      const json = (await res.json()) as {
        data?: typeof profile;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({ title: json.error?.message || "Avatar upload failed", tone: "negative" });
      } else {
        setProfile(json.data);
        toast({ title: "Avatar updated", tone: "positive" });
      }
    } catch {
      toast({ title: "Network error uploading avatar", tone: "negative" });
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName,
          username,
          bio: bio.trim() ? bio.trim() : null,
        }),
      });
      const json = (await res.json()) as {
        data?: typeof profile;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({ title: json.error?.message || "Unable to save profile", tone: "negative" });
      } else {
        setProfile(json.data);
        toast({ title: "Profile saved", tone: "positive" });
      }
    } catch {
      toast({ title: "Network error saving profile", tone: "negative" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={profile.display_name}
              className="h-full w-full object-cover"
            />
          ) : (
            <User size={24} strokeWidth={1.5} className="text-[var(--text-muted)]" />
          )}
        </div>
        <div className="space-y-1">
          <p className="text-[14px] font-medium text-[var(--text-primary)]">
            {profile.display_name}
          </p>
          <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
            @{profile.username}
          </p>
        </div>
        <label className="mussy-focus-ring ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]">
          <Upload size={16} strokeWidth={1.5} />
          <span>{uploadingAvatar ? "Uploading..." : "Upload avatar"}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={uploadingAvatar}
            onChange={handleAvatarChange}
          />
        </label>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6"
      >
        <div className="space-y-1.5">
          <label htmlFor="profile-display" className="block text-[13px] text-[var(--text-secondary)]">
            Display name
          </label>
          <input
            id="profile-display"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-username" className="block text-[13px] text-[var(--text-secondary)]">
            Username
          </label>
          <input
            id="profile-username"
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="profile-bio" className="block text-[13px] text-[var(--text-secondary)]">
            Bio
          </label>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={400}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="mussy-focus-ring w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving..." : "Save profile"}
        </Button>
      </form>
    </div>
  );
}
```

Create `src/components/settings/AccountSettingsPanel.tsx`:
```tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Shield } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

export function AccountSettingsPanel() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const preferences = useAuthStore((s) => s.preferences);
  const setPreferences = useAuthStore((s) => s.setPreferences);
  const clearSession = useAuthStore((s) => s.clearSession);
  const setTheme = useUIStore((s) => s.setTheme);
  const { toast } = useToast();

  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  if (status === "loading") {
    return <Skeleton className="h-64 w-full" />;
  }

  if (status !== "authenticated" || !user || !preferences) {
    return (
      <div className="space-y-4">
        <StateCard
          icon={Shield}
          title="Sign in to manage account settings"
          description="Control your password, crossfade playback preferences, and session."
        />
        <Link
          href="/login?next=/settings/account"
          className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[14px] font-medium text-[var(--cta-primary-ink)]"
        >
          Sign in
        </Link>
      </div>
    );
  }

  async function updatePrefs(patch: Record<string, unknown>) {
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as {
        data?: typeof preferences;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({ title: json.error?.message || "Unable to update preferences", tone: "negative" });
      } else {
        setPreferences(json.data);
        if (json.data.theme) setTheme(json.data.theme);
        toast({ title: "Preferences updated", tone: "positive" });
      }
    } catch {
      toast({ title: "Network error updating preferences", tone: "negative" });
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handlePasswordUpdate(e: FormEvent) {
    e.preventDefault();
    setUpdatingPassword(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const json = (await res.json()) as { error?: { message?: string } | null };
      if (!res.ok) {
        toast({ title: json.error?.message || "Password update failed", tone: "negative" });
      } else {
        setNewPassword("");
        toast({ title: "Password updated", tone: "positive" });
      }
    } catch {
      toast({ title: "Network error updating password", tone: "negative" });
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearSession();
    toast({ title: "Signed out", tone: "neutral" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-medium text-[var(--text-primary)]">{user.email}</p>
            <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
              Role: {user.role} · {user.emailVerifiedAt ? "Verified" : "Verification pending"}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </div>

      <div className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <h2 className="text-[16px] font-medium text-[var(--text-primary)]">Playback preferences</h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] text-[var(--text-primary)]">Crossfade duration</p>
            <p className="text-[12px] text-[var(--text-secondary)]">Blend between consecutive tracks (0–12s)</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              aria-label="Crossfade seconds"
              type="range"
              min={0}
              max={12}
              step={1}
              value={preferences.crossfade_seconds}
              disabled={savingPrefs}
              onChange={(e) => void updatePrefs({ crossfade_seconds: Number(e.target.value) })}
              className="accent-[var(--accent)]"
            />
            <span className="font-mono-time w-8 text-right text-[13px] text-[var(--text-primary)]">
              {preferences.crossfade_seconds}s
            </span>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4">
          <span className="text-[14px] text-[var(--text-primary)]">Gapless playback</span>
          <input
            type="checkbox"
            checked={preferences.gapless_enabled}
            disabled={savingPrefs}
            onChange={(e) => void updatePrefs({ gapless_enabled: e.target.checked })}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </label>

        <label className="flex items-center justify-between gap-4">
          <span className="text-[14px] text-[var(--text-primary)]">Autoplay similar tracks</span>
          <input
            type="checkbox"
            checked={preferences.autoplay_enabled}
            disabled={savingPrefs}
            onChange={(e) => void updatePrefs({ autoplay_enabled: e.target.checked })}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </label>
      </div>

      <form
        onSubmit={handlePasswordUpdate}
        className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6"
      >
        <h2 className="text-[16px] font-medium text-[var(--text-primary)]">Change password</h2>
        <input
          aria-label="New password"
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Minimum 8 characters"
          className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
        />
        <Button type="submit" variant="primary" disabled={updatingPassword}>
          {updatingPassword ? "Updating..." : "Update password"}
        </Button>
      </form>
    </div>
  );
}
```

Update `src/app/(app)/settings/profile/page.tsx`:
```tsx
import Link from "next/link";
import { ProfileSettingsForm } from "@/components/settings/ProfileSettingsForm";

export default function ProfileSettingsPage() {
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Profile settings
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Display name, username, and avatar
          </p>
        </div>
        <Link
          href="/settings/account"
          className="mussy-focus-ring rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          Account & playback
        </Link>
      </div>
      <ProfileSettingsForm />
    </section>
  );
}
```

Create `src/app/(app)/settings/account/page.tsx`:
```tsx
import Link from "next/link";
import { AccountSettingsPanel } from "@/components/settings/AccountSettingsPanel";

export default function AccountSettingsPage() {
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            Account settings
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Security, playback behavior, and session management
          </p>
        </div>
        <Link
          href="/settings/profile"
          className="mussy-focus-ring rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          Edit profile
        </Link>
      </div>
      <AccountSettingsPanel />
    </section>
  );
}
```

Update `src/app/layout.tsx` (wrap children with `<AuthProvider>` inside `<ToastProvider>`):
```tsx
import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ThemeSync } from "@/components/theme/ThemeSync";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { PlayerDock } from "@/components/layout/PlayerDock";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Mussy",
  description: "Personal music streaming platform",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${dmSans.variable} ${jetbrainsMono.variable}`}>
      <body>
        <ThemeSync />
        <ToastProvider>
          <AuthProvider>
            {children}
            <PlayerDock />
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
```

Update `src/components/layout/TopBar.tsx` to show authenticated user pill & Admin shortcut (when `role === 'admin'`), or `"Sign in"` when unauthenticated:
```tsx
"use client";

import Link from "next/link";
import { Moon, Search, Shield, Sun, User } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

export function TopBar() {
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const authStatus = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 md:px-6 lg:px-8">
      <div className="flex items-center gap-3 md:hidden">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
      </div>

      <Link
        href="/search"
        className="mussy-focus-ring hidden md:flex h-9 w-full max-w-sm min-w-0 overflow-hidden items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--text-muted)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-secondary)]"
      >
        <Search size={16} strokeWidth={1.5} className="shrink-0" />
        <span className="truncate">Search tracks, artists, albums</span>
      </Link>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? (
            <Sun size={16} strokeWidth={1.5} />
          ) : (
            <Moon size={16} strokeWidth={1.5} />
          )}
        </Button>

        {authStatus === "authenticated" && user?.role === "admin" && (
          <Link
            href="/admin"
            aria-label="Admin dashboard"
            className="mussy-focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
          >
            <Shield size={16} strokeWidth={1.5} />
            <span className="hidden lg:inline">Admin</span>
          </Link>
        )}

        <Link
          href="/settings/profile"
          aria-label="Profile settings"
          className="mussy-focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          {profile?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt={profile.display_name} className="h-full w-full object-cover" />
          ) : (
            <User size={16} strokeWidth={1.5} />
          )}
        </Link>

        {authStatus === "authenticated" && profile ? (
          <Link
            href="/settings/account"
            className="mussy-focus-ring inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-raised)]"
          >
            {profile.display_name}
          </Link>
        ) : (
          <Link
            href="/login"
            className="mussy-focus-ring inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[13px] font-medium text-[var(--cta-primary-ink)] transition-opacity duration-150 ease-[var(--ease-mussy)] hover:opacity-90"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test -- tests/components/auth-and-settings.test.tsx tests/components/app-shell.test.tsx` and `npm run typecheck`
Expected: PASS (exit 0).

---

### Task 6: CC0 Synthesized WAV Sample Generator, Seed Artworks & Idempotent DB Seed

**Files:**
- Create: `supabase/seed/generate-cc0-samples.mjs`
- Create: `supabase/seed/seed-data.ts`
- Create: `supabase/seed/seed.ts`
- Modify: `package.json` (add `"seed:audio"`, `"seed:db"` scripts)
- Test: `tests/unit/seed-generator.test.ts`

**Interfaces:**
- Produces:
  - 8 valid RIFF PCM WAV tracks (`public/audio/seed/*.wav`) + 4 clean SVG cover artworks (`public/images/seed/*.svg`)
  - Deterministic `SEED_CATALOG` in `supabase/seed/seed-data.ts` (4 artists, 4 albums, 8 genres, 8 CC0 tracks, 8 LRC lyrics, 2 curated playlists, 2 editorial banners, 5 home sections)
  - Idempotent seed runner `supabase/seed/seed.ts` using `SUPABASE_SERVICE_ROLE_KEY`.

- [ ] **Step 1: Write failing seed generator test**

Create `tests/unit/seed-generator.test.ts`:
```ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_TRACKS, SEED_ALBUMS, SEED_ARTISTS, SEED_GENRES } from "../../supabase/seed/seed-data";

describe("CC0 seed catalog & generated audio", () => {
  it("keeps catalog referential consistency and CC0 licensing labels", () => {
    expect(SEED_ARTISTS.length).toBeGreaterThanOrEqual(4);
    expect(SEED_ALBUMS.length).toBeGreaterThanOrEqual(4);
    expect(SEED_GENRES.length).toBeGreaterThanOrEqual(6);
    expect(SEED_TRACKS.length).toBe(8);

    const artistIds = new Set(SEED_ARTISTS.map((a) => a.id));
    const albumIds = new Set(SEED_ALBUMS.map((a) => a.id));

    for (const track of SEED_TRACKS) {
      expect(artistIds.has(track.artist_id)).toBe(true);
      if (track.album_id) expect(albumIds.has(track.album_id)).toBe(true);
      expect(track.license_type).toBe("cc0");
      expect(track.rights_status).toBe("verified");
      expect(track.title).toContain("[Sample]");
    }
  });

  it("generated WAV files contain valid RIFF/WAVE headers matching declared durations", () => {
    for (const track of SEED_TRACKS) {
      const filePath = path.resolve(process.cwd(), "public", track.localAssetPath.replace(/^\//, ""));
      expect(fs.existsSync(filePath)).toBe(true);
      const buf = fs.readFileSync(filePath);
      expect(buf.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WAVE");
      // 22050 Hz * 16-bit mono = 44100 bytes/sec + 44 byte header
      const expectedMinBytes = 44 + track.duration_sec * 44100;
      expect(buf.length).toBe(expectedMinBytes);
    }
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm test -- tests/unit/seed-generator.test.ts`
Expected: FAIL resolving `seed-data.ts` and missing WAV files.

- [ ] **Step 3: Implement `generate-cc0-samples.mjs`, `seed-data.ts`, `seed.ts`, and update `package.json`**

Create `supabase/seed/seed-data.ts`:
```ts
export interface SeedTrackSpec {
  id: string;
  slug: string;
  title: string;
  artist_id: string;
  album_id: string;
  genre_slugs: string[];
  track_number: number;
  duration_sec: number;
  mood: string;
  bpm: number;
  baseFreqHz: number;
  chordRatios: number[];
  localAssetPath: string;
  storageObjectPath: string;
  cover_url: string;
  license_type: "cc0";
  license_attribution: string;
  source_provider: "cc0_seed";
  rights_status: "verified";
  is_downloadable: true;
  is_trending: boolean;
  is_featured: boolean;
  lrc: string;
}

export const SEED_ARTISTS = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "kuro-tape-ensemble",
    name: "Kuro Tape Ensemble",
    bio: "Synthesized ambient & late-night harmonic studies (CC0 test seed artist).",
    avatar_url: "/images/seed/cover-nocturne.svg",
    banner_url: "/images/seed/cover-nocturne.svg",
    is_verified: true,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "solstice-oscillator",
    name: "Solstice Oscillator",
    bio: "Warm modular arpeggios and analog drift studies (CC0 test seed artist).",
    avatar_url: "/images/seed/cover-solstice.svg",
    banner_url: "/images/seed/cover-solstice.svg",
    is_verified: true,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    slug: "lumen-harbor",
    name: "Lumen Harbor",
    bio: "Minimal piano-bell harmonics and quiet lo-fi pulses (CC0 test seed artist).",
    avatar_url: "/images/seed/cover-harbor.svg",
    banner_url: "/images/seed/cover-harbor.svg",
    is_verified: false,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "11111111-1111-4111-8111-111111111104",
    slug: "atelier-drift",
    name: "Atelier Drift",
    bio: "Deep focus drone and binaural chord progressions (CC0 test seed artist).",
    avatar_url: "/images/seed/cover-atelier.svg",
    banner_url: "/images/seed/cover-atelier.svg",
    is_verified: true,
    source_provider: "cc0_seed" as const,
  },
];

export const SEED_ALBUMS = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    slug: "midnight-console-vol-1",
    artist_id: SEED_ARTISTS[0]!.id,
    title: "Midnight Console Vol. 1 [Sample]",
    album_type: "album" as const,
    cover_url: "/images/seed/cover-nocturne.svg",
    release_year: 2026,
    release_date: "2026-02-14",
    description: "CC0 synthesized ambient test release.",
    status: "published" as const,
    is_featured: true,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    slug: "amber-pulse-ep",
    artist_id: SEED_ARTISTS[1]!.id,
    title: "Amber Pulse EP [Sample]",
    album_type: "ep" as const,
    cover_url: "/images/seed/cover-solstice.svg",
    release_year: 2026,
    release_date: "2026-05-03",
    description: "CC0 modular synth test EP.",
    status: "published" as const,
    is_featured: true,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    slug: "harbor-sketches",
    artist_id: SEED_ARTISTS[2]!.id,
    title: "Harbor Sketches [Sample]",
    album_type: "album" as const,
    cover_url: "/images/seed/cover-harbor.svg",
    release_year: 2025,
    release_date: "2025-11-20",
    description: "CC0 quiet acoustic-bell test album.",
    status: "published" as const,
    is_featured: false,
    source_provider: "cc0_seed" as const,
  },
  {
    id: "22222222-2222-4222-8222-222222222204",
    slug: "monochrome-horizon",
    artist_id: SEED_ARTISTS[3]!.id,
    title: "Monochrome Horizon [Sample]",
    album_type: "single" as const,
    cover_url: "/images/seed/cover-atelier.svg",
    release_year: 2026,
    release_date: "2026-09-01",
    description: "CC0 focus drone test single.",
    status: "published" as const,
    is_featured: false,
    source_provider: "cc0_seed" as const,
  },
];

export const SEED_GENRES = [
  { id: "33333333-3333-4333-8333-333333333301", slug: "ambient", name: "Ambient", color_hex: "#FF6B3D", sort_order: 1 },
  { id: "33333333-3333-4333-8333-333333333302", slug: "lofi", name: "Lo-Fi", color_hex: "#E5A048", sort_order: 2 },
  { id: "33333333-3333-4333-8333-333333333303", slug: "synthwave", name: "Synthwave", color_hex: "#4CC38A", sort_order: 3 },
  { id: "33333333-3333-4333-8333-333333333304", slug: "electronic", name: "Electronic", color_hex: "#60A5FA", sort_order: 4 },
  { id: "33333333-3333-4333-8333-333333333305", slug: "instrumental", name: "Instrumental", color_hex: "#A1A1A6", sort_order: 5 },
  { id: "33333333-3333-4333-8333-333333333306", slug: "focus", name: "Deep Focus", color_hex: "#38BDF8", sort_order: 6 },
  { id: "33333333-3333-4333-8333-333333333307", slug: "downtempo", name: "Downtempo", color_hex: "#FB7185", sort_order: 7 },
  { id: "33333333-3333-4333-8333-333333333308", slug: "acoustic", name: "Acoustic", color_hex: "#34D399", sort_order: 8 },
];

export const SEED_TRACKS: SeedTrackSpec[] = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    slug: "tape-horizon-sample",
    title: "Tape Horizon [Sample]",
    artist_id: SEED_ARTISTS[0]!.id,
    album_id: SEED_ALBUMS[0]!.id,
    genre_slugs: ["ambient", "focus"],
    track_number: 1,
    duration_sec: 12,
    mood: "Calm",
    bpm: 78,
    baseFreqHz: 220,
    chordRatios: [1, 1.25, 1.5],
    localAssetPath: "/audio/seed/tape-horizon.wav",
    storageObjectPath: "seed/tape-horizon.wav",
    cover_url: "/images/seed/cover-nocturne.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: true,
    is_featured: true,
    lrc: "[00:00.00] Tape reels spinning in quiet dark\n[00:04.00] Warm overtones settle across the room\n[00:08.00] Night frequencies fading softly out",
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    slug: "signal-drift-sample",
    title: "Signal Drift [Sample]",
    artist_id: SEED_ARTISTS[0]!.id,
    album_id: SEED_ALBUMS[0]!.id,
    genre_slugs: ["ambient", "downtempo"],
    track_number: 2,
    duration_sec: 12,
    mood: "Nocturnal",
    bpm: 84,
    baseFreqHz: 246.94,
    chordRatios: [1, 1.2, 1.5],
    localAssetPath: "/audio/seed/signal-drift.wav",
    storageObjectPath: "seed/signal-drift.wav",
    cover_url: "/images/seed/cover-nocturne.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: true,
    is_featured: false,
    lrc: "[00:00.00] Low carrier hum at midnight\n[00:04.00] Slow modulation across the dial\n[00:08.00] Drifting past the static edge",
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    slug: "amber-arp-sample",
    title: "Amber Arp [Sample]",
    artist_id: SEED_ARTISTS[1]!.id,
    album_id: SEED_ALBUMS[1]!.id,
    genre_slugs: ["synthwave", "electronic"],
    track_number: 1,
    duration_sec: 14,
    mood: "Energetic",
    bpm: 118,
    baseFreqHz: 261.63,
    chordRatios: [1, 1.25, 1.5, 1.875],
    localAssetPath: "/audio/seed/amber-arp.wav",
    storageObjectPath: "seed/amber-arp.wav",
    cover_url: "/images/seed/cover-solstice.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: true,
    is_featured: true,
    lrc: "[00:00.00] Clock sync locked at 118 BPM\n[00:05.00] Ember pulses rise through the filter\n[00:10.00] Clean harmonic release",
  },
  {
    id: "44444444-4444-4444-8444-444444444404",
    slug: "solstice-bloom-sample",
    title: "Solstice Bloom [Sample]",
    artist_id: SEED_ARTISTS[1]!.id,
    album_id: SEED_ALBUMS[1]!.id,
    genre_slugs: ["synthwave", "instrumental"],
    track_number: 2,
    duration_sec: 14,
    mood: "Uplifting",
    bpm: 110,
    baseFreqHz: 293.66,
    chordRatios: [1, 1.25, 1.5],
    localAssetPath: "/audio/seed/solstice-bloom.wav",
    storageObjectPath: "seed/solstice-bloom.wav",
    cover_url: "/images/seed/cover-solstice.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: false,
    is_featured: true,
    lrc: "[00:00.00] First daylight across the faders\n[00:05.00] Open fifths echoing clearly\n[00:10.00] Steady horizon ahead",
  },
  {
    id: "44444444-4444-4444-8444-444444444405",
    slug: "harbor-bell-sample",
    title: "Harbor Bell [Sample]",
    artist_id: SEED_ARTISTS[2]!.id,
    album_id: SEED_ALBUMS[2]!.id,
    genre_slugs: ["lofi", "acoustic"],
    track_number: 1,
    duration_sec: 12,
    mood: "Warm",
    bpm: 72,
    baseFreqHz: 329.63,
    chordRatios: [1, 1.2, 1.5],
    localAssetPath: "/audio/seed/harbor-bell.wav",
    storageObjectPath: "seed/harbor-bell.wav",
    cover_url: "/images/seed/cover-harbor.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: true,
    is_featured: false,
    lrc: "[00:00.00] Distant buoy rings in slow cadence\n[00:04.00] Gentle overtones over calm water\n[00:08.00] Fading into harbor mist",
  },
  {
    id: "44444444-4444-4444-8444-444444444406",
    slug: "rain-on-vinyl-sample",
    title: "Rain on Vinyl [Sample]",
    artist_id: SEED_ARTISTS[2]!.id,
    album_id: SEED_ALBUMS[2]!.id,
    genre_slugs: ["lofi", "downtempo"],
    track_number: 2,
    duration_sec: 12,
    mood: "Reflective",
    bpm: 76,
    baseFreqHz: 196.0,
    chordRatios: [1, 1.25, 1.5],
    localAssetPath: "/audio/seed/rain-on-vinyl.wav",
    storageObjectPath: "seed/rain-on-vinyl.wav",
    cover_url: "/images/seed/cover-harbor.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: false,
    is_featured: false,
    lrc: "[00:00.00] Needle drops in quiet rain\n[00:04.00] Soft sub-bass anchors the chord\n[00:08.00] Last measure gently decays",
  },
  {
    id: "44444444-4444-4444-8444-444444444407",
    slug: "graphite-study-sample",
    title: "Graphite Study [Sample]",
    artist_id: SEED_ARTISTS[3]!.id,
    album_id: SEED_ALBUMS[3]!.id,
    genre_slugs: ["focus", "instrumental"],
    track_number: 1,
    duration_sec: 15,
    mood: "Focused",
    bpm: 90,
    baseFreqHz: 174.61,
    chordRatios: [1, 1.5, 2],
    localAssetPath: "/audio/seed/graphite-study.wav",
    storageObjectPath: "seed/graphite-study.wav",
    cover_url: "/images/seed/cover-atelier.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: true,
    is_featured: true,
    lrc: "[00:00.00] Pure fifths tuned for deep concentration\n[00:05.00] Zero distraction across the spectrum\n[00:10.00] Precision cadence holds steady",
  },
  {
    id: "44444444-4444-4444-8444-444444444408",
    slug: "night-master-sample",
    title: "Night Master [Sample]",
    artist_id: SEED_ARTISTS[3]!.id,
    album_id: SEED_ALBUMS[3]!.id,
    genre_slugs: ["electronic", "focus"],
    track_number: 2,
    duration_sec: 15,
    mood: "Calm",
    bpm: 96,
    baseFreqHz: 207.65,
    chordRatios: [1, 1.2, 1.5],
    localAssetPath: "/audio/seed/night-master.wav",
    storageObjectPath: "seed/night-master.wav",
    cover_url: "/images/seed/cover-atelier.svg",
    license_type: "cc0",
    license_attribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    source_provider: "cc0_seed",
    rights_status: "verified",
    is_downloadable: true,
    is_trending: false,
    is_featured: false,
    lrc: "[00:00.00] Late studio bounce at 44.1 kHz\n[00:05.00] Balanced warmth on reference monitors\n[00:10.00] Fade to silence",
  },
];
```

Create `supabase/seed/generate-cc0-samples.mjs`:
```mjs
import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 22050;
const CHANNELS = 1;
const BITS_PER_SAMPLE = 16;

const TRACK_CONFIGS = [
  { file: "tape-horizon.wav", durationSec: 12, baseFreqHz: 220, ratios: [1, 1.25, 1.5] },
  { file: "signal-drift.wav", durationSec: 12, baseFreqHz: 246.94, ratios: [1, 1.2, 1.5] },
  { file: "amber-arp.wav", durationSec: 14, baseFreqHz: 261.63, ratios: [1, 1.25, 1.5, 1.875] },
  { file: "solstice-bloom.wav", durationSec: 14, baseFreqHz: 293.66, ratios: [1, 1.25, 1.5] },
  { file: "harbor-bell.wav", durationSec: 12, baseFreqHz: 329.63, ratios: [1, 1.2, 1.5] },
  { file: "rain-on-vinyl.wav", durationSec: 12, baseFreqHz: 196.0, ratios: [1, 1.25, 1.5] },
  { file: "graphite-study.wav", durationSec: 15, baseFreqHz: 174.61, ratios: [1, 1.5, 2] },
  { file: "night-master.wav", durationSec: 15, baseFreqHz: 207.65, ratios: [1, 1.2, 1.5] },
];

const COVERS = [
  { file: "cover-nocturne.svg", title: "Midnight Console", accent: "#FF6B3D", bg: "#19191B" },
  { file: "cover-solstice.svg", title: "Amber Pulse", accent: "#E5A048", bg: "#1B1917" },
  { file: "cover-harbor.svg", title: "Harbor Sketches", accent: "#4CC38A", bg: "#161B19" },
  { file: "cover-atelier.svg", title: "Monochrome Horizon", accent: "#60A5FA", bg: "#17191E" },
];

function buildWavBuffer(durationSec, baseFreqHz, ratios) {
  const numSamples = durationSec * SAMPLE_RATE;
  const dataSize = numSamples * CHANNELS * (BITS_PER_SAMPLE / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(CHANNELS, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * CHANNELS * (BITS_PER_SAMPLE / 8), 28);
  buffer.writeUInt16LE(CHANNELS * (BITS_PER_SAMPLE / 8), 32);
  buffer.writeUInt16LE(BITS_PER_SAMPLE, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const envFadeIn = Math.min(1, t / 0.4);
    const envFadeOut = Math.min(1, (durationSec - t) / 0.6);
    const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.5 * t);
    let sample = 0;
    for (let r = 0; r < ratios.length; r++) {
      sample += Math.sin(2 * Math.PI * baseFreqHz * ratios[r] * t) / ratios.length;
    }
    const pcm = Math.max(-1, Math.min(1, sample * 0.35 * envFadeIn * envFadeOut * pulse));
    buffer.writeInt16LE(Math.round(pcm * 32767), 44 + i * 2);
  }

  return buffer;
}

const audioDir = path.resolve(process.cwd(), "public/audio/seed");
const imageDir = path.resolve(process.cwd(), "public/images/seed");
fs.mkdirSync(audioDir, { recursive: true });
fs.mkdirSync(imageDir, { recursive: true });

for (const track of TRACK_CONFIGS) {
  const wav = buildWavBuffer(track.durationSec, track.baseFreqHz, track.ratios);
  fs.writeFileSync(path.join(audioDir, track.file), wav);
}

for (const cover of COVERS) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" fill="none">
  <rect width="400" height="400" fill="${cover.bg}"/>
  <circle cx="200" cy="200" r="128" stroke="${cover.accent}" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="200" cy="200" r="84" stroke="#EDEDED" stroke-opacity="0.16" stroke-width="1.5"/>
  <circle cx="200" cy="200" r="16" fill="${cover.accent}"/>
  <line x1="40" y1="340" x2="360" y2="340" stroke="#EDEDED" stroke-opacity="0.12" stroke-width="1"/>
</svg>\n`;
  fs.writeFileSync(path.join(imageDir, cover.file), svg);
}

console.log(`Generated ${TRACK_CONFIGS.length} CC0 WAV tracks and ${COVERS.length} SVG covers.`);
```

Create `supabase/seed/seed.ts`:
```ts
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database, Json } from "../../src/types/database.ts";
import { SEED_ALBUMS, SEED_ARTISTS, SEED_GENRES, SEED_TRACKS } from "./seed-data.ts";

function assertNoDbError(
  result: { error: { message: string } | null },
  context: string,
): void {
  if (result.error) {
    throw new Error(`${context}: ${result.error.message}`);
  }
}

function parseLrcLines(lrc: string): Array<{ timeMs: number; text: string }> {
  const lines: Array<{ timeMs: number; text: string }> = [];
  for (const rawLine of lrc.split("\n")) {
    const match = rawLine.match(/^\[(\d{2}):(\d{2})\.(\d{2})\]\s*(.*)$/);
    if (!match) continue;
    const min = Number(match[1]);
    const sec = Number(match[2]);
    const cs = Number(match[3]);
    lines.push({
      timeMs: min * 60_000 + sec * 1000 + cs * 10,
      text: match[4] ?? "",
    });
  }
  return lines;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.",
    );
  }

  const supabase = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Optional Admin bootstrap from env vars (idempotent)
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  let curatorUserId = "00000000-0000-4000-8000-000000000001";

  if (adminEmail && adminPassword) {
    const { data: listData } = await supabase.auth.admin.listUsers();
    const existing = listData?.users?.find((u) => u.email?.toLowerCase() === adminEmail.toLowerCase());
    if (existing) {
      curatorUserId = existing.id;
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { display_name: "Mussy Admin", username: "mussy_admin" },
      });
      if (createErr || !created.user) {
        throw createErr ?? new Error("Failed creating seed admin user");
      }
      curatorUserId = created.user.id;
    }
    await supabase
      .from("users")
      .update({ role: "admin", status: "active" })
      .eq("id", curatorUserId);
  } else {
    const { data: firstAdmin } = await supabase
      .from("users")
      .select("id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle();
    if (firstAdmin) curatorUserId = firstAdmin.id;
  }

  // 2. Genres, Artists, Albums
  assertNoDbError(await supabase.from("genres").upsert(SEED_GENRES, { onConflict: "id" }), "Seed genres");
  assertNoDbError(await supabase.from("artists").upsert(SEED_ARTISTS, { onConflict: "id" }), "Seed artists");
  assertNoDbError(await supabase.from("albums").upsert(SEED_ALBUMS, { onConflict: "id" }), "Seed albums");

  // 3. Upload CC0 WAV samples & upsert tracks + genres + synced lyrics
  const genreBySlug = new Map(SEED_GENRES.map((g) => [g.slug, g.id]));

  for (const track of SEED_TRACKS) {
    const localFile = path.resolve(process.cwd(), "public", track.localAssetPath.replace(/^\//, ""));
    let audioSourceType: "supabase_storage" | "external_licensed" = "external_licensed";
    let audioPath: string | null = null;
    let externalStreamUrl: string | null = track.localAssetPath;
    let fileSizeBytes: number | null = null;

    if (fs.existsSync(localFile)) {
      const bytes = fs.readFileSync(localFile);
      fileSizeBytes = bytes.length;
      const { error: uploadErr } = await supabase.storage
        .from("audio-tracks")
        .upload(track.storageObjectPath, bytes, { contentType: "audio/wav", upsert: true });
      if (!uploadErr) {
        audioSourceType = "supabase_storage";
        audioPath = track.storageObjectPath;
        externalStreamUrl = null;
      }
    }

    assertNoDbError(
      await supabase.from("tracks").upsert(
        {
          id: track.id,
          slug: track.slug,
          title: track.title,
          artist_id: track.artist_id,
          album_id: track.album_id,
          track_number: track.track_number,
          duration_sec: track.duration_sec,
          cover_url: track.cover_url,
          mood: track.mood,
          bpm: track.bpm,
          audio_source_type: audioSourceType,
          audio_path: audioPath,
          external_stream_url: externalStreamUrl,
          mime_type: "audio/wav",
          file_size_bytes: fileSizeBytes,
          license_type: track.license_type,
          license_attribution: track.license_attribution,
          source_provider: track.source_provider,
          rights_status: track.rights_status,
          is_downloadable: track.is_downloadable,
          is_trending: track.is_trending,
          is_featured: track.is_featured,
          status: "published",
        },
        { onConflict: "id" },
      ),
      `Seed track ${track.slug}`,
    );

    const tgRows = track.genre_slugs
      .map((s) => genreBySlug.get(s))
      .filter((gid): gid is string => Boolean(gid))
      .map((genre_id) => ({ track_id: track.id, genre_id }));
    if (tgRows.length > 0) {
      assertNoDbError(
        await supabase.from("track_genres").upsert(tgRows, { onConflict: "track_id,genre_id" }),
        `Seed track_genres ${track.slug}`,
      );
    }

    const synced = parseLrcLines(track.lrc);
    assertNoDbError(
      await supabase.from("lyrics").upsert(
        {
          track_id: track.id,
          format: "lrc",
          plain_text: synced.map((l) => l.text).join("\n"),
          synced_lines: synced as unknown as Json,
          language: "en",
          source_provider: "manual",
          is_instrumental: false,
          rights_attribution: track.license_attribution,
        },
        { onConflict: "track_id" },
      ),
      `Seed lyrics ${track.slug}`,
    );
  }

  // 4. Editorial Banners & Home Sections
  assertNoDbError(
    await supabase.from("editorial_banners").upsert(
      [
        {
          id: "55555555-5555-4555-8555-555555555501",
          title: "Midnight Console Vol. 1 [Sample]",
          subtitle: "CC0 ambient synthesizer studies — ready for lossless playback",
          image_url: "/images/seed/cover-nocturne.svg",
          cta_label: "Play album",
          target_type: "album",
          target_id: SEED_ALBUMS[0]!.id,
          sort_order: 1,
          is_active: true,
        },
        {
          id: "55555555-5555-4555-8555-555555555502",
          title: "Amber Pulse EP [Sample]",
          subtitle: "Modular arpeggios calibrated for late-night sessions",
          image_url: "/images/seed/cover-solstice.svg",
          cta_label: "Listen now",
          target_type: "album",
          target_id: SEED_ALBUMS[1]!.id,
          sort_order: 2,
          is_active: true,
        },
      ],
      { onConflict: "id" },
    ),
    "Seed banners",
  );

  assertNoDbError(
    await supabase.from("home_sections").upsert(
      [
        { slug: "trending-music", title: "Trending music", section_kind: "curated_tracks", sort_order: 1, is_visible: true },
        { slug: "new-releases", title: "New releases", section_kind: "curated_albums", sort_order: 2, is_visible: true },
        { slug: "music-by-mood", title: "Music by mood", section_kind: "mood", sort_order: 3, is_visible: true },
        { slug: "music-by-genre", title: "Music by genre", section_kind: "genre", sort_order: 4, is_visible: true },
      ],
      { onConflict: "slug" },
    ),
    "Seed home sections",
  );

  console.log(`Seed complete (tracks: ${SEED_TRACKS.length}, curator: ${curatorUserId}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

In `tsconfig.json`, enable `"allowImportingTsExtensions": true` alongside `"noEmit": true` so Node 24's native TypeScript runner (`node supabase/seed/seed.ts`) and `tsc --noEmit` both accept explicit `.ts` imports. In `package.json`, add `"seed:audio": "node supabase/seed/generate-cc0-samples.mjs"` and `"seed:db": "node supabase/seed/seed.ts"`.

- [ ] **Step 4: Generate sample WAV/SVG assets and verify test passes**

Run:
```bash
npm run seed:audio
npm test -- tests/unit/seed-generator.test.ts
npm run typecheck
```
Expected: `Generated 8 CC0 WAV tracks and 4 SVG covers.`, `seed-generator.test.ts` PASS, `typecheck` exit 0.

---

### Task 7: Phase 2 Verification Gate

- [ ] **Step 1: Run full automated checks**

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
Expected: All 4 commands exit with code `0`.

- [ ] **Step 2: Live Browser & API Route Verification**

Start server (`npm run build && npx next start -p 3000`):
- Inspect `/login`, `/register`, `/forgot-password`, `/reset-password`, `/settings/profile`, `/settings/account` across Desktop (`1440×900`), Tablet (`834×1194`), and Mobile (`390×844`) with 0 console/hydration errors.
- Confirm `/settings/profile` and `/settings/account` show clean `"Sign in to manage..."` states when unauthenticated (and confirm `/api/me` returns `503` when Supabase env is unconfigured or `401` when configured without session — zero `500` crashes).
- Document exact live Supabase migration/seed verification steps pending `.env.local` population.
