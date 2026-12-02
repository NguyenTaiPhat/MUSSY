# Mussy — Design & Architecture Specification

**Date:** 2026-11-30
**Status:** Approved Baseline (Pre-Implementation)
**Project Root:** `d:\PROJECT\MUSSY`

---

## 1. Product Identity & Visual Design System

### 1.1. 5-Line Direction (Unslop Verified)
- **Product:** A personal music streaming platform where listeners organize libraries, discover licensed tracks, and control continuous playback across desktop and mobile.
- **Character:** Focused, tactile, unhurried.
- **World:** Late-night listening room and studio mastering console — matte graphite surfaces, crisp timecode hairlines, leaving all color to album artwork and artists.
- **Moments:**
  1. Fullscreen Player & Synchronized Lyrics (artwork + active lyric line highlighted clearly while surrounding lines recede; click line to seek).
  2. Precision Scrub Bar & Admin Telemetry (hairline scrub bar with mono timecodes; single focused listener-activity chart in `/admin`).
- **Signature:** Studio Timecode Strip — consistent `JetBrains Mono` (`tabular-nums`) for track indices (`01`), durations (`03:42`), scrubber position, and lyric timestamps (`01:14`) anchored by `1px` hairlines.

### 1.2. Visual Tokens
- **Dark Mode (Default — Graphite Ramp):**
  - `--bg-rail`: `#0F0F10` (Sidebar / Navigation Rail)
  - `--bg-canvas`: `#141415` (Main Viewport)
  - `--bg-card`: `#19191B` (Cards, Panels)
  - `--bg-raised`: `#232325` (Hover, Active Row, Inputs)
  - `--border-hairline`: `rgba(237, 237, 237, 0.08)`
  - `--text-primary`: `#EDEDED`
  - `--text-secondary`: `#A1A1A6`
  - `--text-muted`: `#85858B` *(4.79:1 on `#19191B`, 5.02:1 on `#141415`)*
- **Light Mode (`[data-theme="light"]`):**
  - `--bg-rail`: `#F4F4F5`
  - `--bg-canvas`: `#FAFAFA`
  - `--bg-card`: `#FFFFFF`
  - `--bg-raised`: `#F4F4F5`
  - `--border-hairline`: `rgba(23, 23, 23, 0.08)`
  - `--text-primary`: `#171717`
  - `--text-secondary`: `#525252`
  - `--text-muted`: `#737373`
- **Single Accent & Semantic:**
  - `--accent`: `#FF6B3D`
  - `--accent-ink`: `#12110F` *(6.67:1 contrast on `#FF6B3D`)*
  - `--cta-primary-bg`: `#EDEDED` (dark) / `#171717` (light)
  - `--cta-primary-ink`: `#141415` (dark) / `#FAFAFA` (light)
  - `--status-positive`: `#4CC38A` (dark) / `#16A34A` (light)
  - `--status-negative`: `#E5484D` (dark) / `#DC2626` (light)
- **Typography:** `DM Sans` (weights `400`, `500`, rare `600`; sentence case everywhere) + `JetBrains Mono` (`tabular-nums`).
- **Spacing & Radii:** Strict `4px` scale (`4, 8, 12, 16, 20, 24, 32, 48, 64`). Controls `8px`, Cards `16px` (`padding: 8px`, inner media `8px` via `inner = outer - padding`), Panels `16px`, Keycaps `6px`.
- **Icons & Motion:** `lucide-react` exclusively (`16px` / `18px`, `strokeWidth: 1.5`). Single easing curve `cubic-bezier(0.22, 1, 0.36, 1)`. Transitions limited to `color`, `background-color`, `border-color`, `opacity`, `transform` (`120–180ms` controls, `160–220ms` menus, `300ms` sheets). Zero `transition-all`, zero `animate-pulse` decoration, zero hue gradients.

---

## 2. System Architecture & Boundaries

### 2.1. Stack & Runtime Assumptions
- **Framework:** Next.js App Router, React, TypeScript (`strict: true`), Tailwind CSS.
- **State:** Zustand split stores (`player-store`, `ui-store`, `library-store`) + ref/RAF-isolated playback progress subscription so 60fps time updates do not re-render shell/lists.
- **Backend & Data:** Next.js Route Handlers (`/api/*`) + Server Components + Supabase (`@supabase/ssr`, `@supabase/supabase-js`) for Auth, PostgreSQL (RLS), and Storage (HTTP `Range` CDN).
- **Testing:** Vitest + React Testing Library (`jsdom`) for unit/integration tests; Playwright/browser checks at phase gates.

### 2.2. Audio Engine & Streaming Contract
- **Root-Mounted Singleton:** `AudioEngineProvider` mounts in `src/app/layout.tsx` so navigation between `(app)`, `/settings`, and `/admin` never interrupts playback.
- **Dual-Deck HTML5 `<audio>`:** `deckA` and `deckB` allow true `0–12s` crossfade and `10s`-ahead gapless preloading without downloading entire audio files into RAM (`AudioContext.decodeAudioData` is avoided). Where browser CORS permits, optional Web Audio `GainNode` is used for smooth equal-power gain curves (supporting iOS Safari where `audio.volume` is read-only), gracefully falling back to clean deck handoff if cross-origin prevents Web Audio node binding.
- **HTTP Range, External Adapters & Rights Enforcement:**
  - Client requests `POST /api/tracks/[id]/playback-url`.
  - Server verifies `status = 'published'` and `rights_status = 'verified'`, then returns either a signed Storage CDN URL (`Accept-Ranges: bytes`, `206 Partial Content`), a licensed external MP3 stream (`audius`, `archive_org`, `jamendo`), a local CC0 sample URL, or a compliant `youtube_embed` (`external_video_id`).
  - **Approved Sanctioned External Integrations:**
    - **Direct HTML5 Audio:** **Audius REST API** (free, no API key), **Internet Archive Audio API** (free, no API key), **Jamendo API v3** (optional `JAMENDO_CLIENT_ID`), plus **Supabase Storage** (`audio-tracks` bucket).
    - **YouTube Official:** **YouTube Data API v3** (`YOUTUBE_API_KEY`) + **YouTube IFrame Player API** (`>= 200×200px` visible embed; no unauthorized `youtubei`/InnerTube stream extraction or background playback ToS bypass).
    - **Free Lyrics & Metadata:** **LRCLIB** (`https://lrclib.net/api/get` & `/api/search`, no API key, cached into `lyrics` table) + **MusicBrainz / iTunes Search API** (metadata-only enrichment).
- **Resilience & Hardware Controls:** Exponential backoff retry on `stalled`/`error` with signed URL refresh; full `navigator.mediaSession` action handlers (`play`, `pause`, `previoustrack`, `nexttrack`, `seekto`, `seekbackward`, `seekforward`) and position state sync; Sleep Timer; local + debounced `playback_sessions` persistence.

---

## 3. Database Schema (20 Tables + RLS)

Core tables (`supabase/migrations/`):
1. `users` (mirrored from `auth.users` via trigger: `id`, `email`, `role` `'user'|'admin'`, `status` `'active'|'suspended'`, `email_verified_at`, `last_login_at`, timestamps)
2. `profiles` (`id`, `user_id` unique, `username` citext unique, `display_name`, `avatar_url`, `bio`, timestamps)
3. `artists` (`id`, `slug`, `name`, `bio`, `avatar_url`, `banner_url`, `is_verified`, `total_plays`, `follower_count`, `source_provider`, `external_id`, timestamps)
4. `albums` (`id`, `slug`, `artist_id`, `title`, `album_type`, `cover_url`, `release_date`, `release_year`, `description`, `status`, `is_featured`, `source_provider`, `external_id`, timestamps)
5. `tracks` (`id`, `slug`, `title`, `artist_id`, `album_id`, `track_number`, `disc_number`, `duration_sec`, `cover_url`, `mood`, `bpm`, `is_explicit`, `audio_source_type` `'supabase_storage'|'external_licensed'|'youtube_embed'`, `audio_path`, `external_stream_url`, `external_video_id`, `external_id`, `mime_type`, `file_size_bytes`, `license_type`, `license_attribution`, `source_provider`, `rights_status`, `is_downloadable`, `is_trending`, `is_featured`, `play_count`, `like_count`, `status`, `search_tsv` generated, timestamps)
6. `genres` (`id`, `slug`, `name`, `description`, `color_hex`, `cover_url`, `sort_order`)
7. `track_genres` (`track_id`, `genre_id`)
8. `playlists` (`id`, `owner_id`, `share_slug`, `title`, `description`, `cover_url`, `is_public`, `is_curated`, `is_flagged`, `moderation_reason`, timestamps)
9. `playlist_tracks` (`id`, `playlist_id`, `track_id`, `added_by`, `position`, `added_at`)
10. `liked_songs` (`user_id`, `track_id`, `created_at`)
11. `followed_artists` (`user_id`, `artist_id`, `created_at`)
12. `saved_albums` (`user_id`, `album_id`, `created_at`)
13. `listening_history` (`id`, `user_id`, `track_id`, `context_type`, `context_id`, `play_count`, `last_played_at`)
14. `listening_events` (`id`, `user_id`, `track_id`, `event_type`, `played_ms`, `duration_ms`, `completion_rate`, `context_type`, `context_id`, `created_at`)
15. `user_preferences` (`user_id`, `theme`, `crossfade_seconds`, `gapless_enabled`, `autoplay_enabled`, `volume`, `is_muted`, `preferred_genre_ids`, `updated_at`)
16. `lyrics` (`id`, `track_id` unique, `format`, `plain_text`, `synced_lines` jsonb, `language`, `source_provider` `'manual'|'lrclib'`, `external_lrclib_id`, `is_instrumental`, `rights_attribution`, `updated_at`)
17. `playback_sessions` (`user_id`, `current_track_id`, `queue_track_ids`, `queue_index`, `position_sec`, `shuffle`, `repeat_mode`, `context_type`, `context_id`, `updated_at`)
18. `editorial_banners` (`id`, `title`, `subtitle`, `image_url`, `cta_label`, `target_type`, `target_id`, `sort_order`, `is_active`, timestamps)
19. `home_sections` (`id`, `slug`, `title`, `section_kind`, `config`, `sort_order`, `is_visible`, `updated_at`)
20. `search_history` (`id`, `user_id`, `query`, `created_at`)

**Security Rules:**
- RLS enabled on 100% of tables; `public.is_admin()` (`SECURITY DEFINER`) checks `users.role = 'admin' AND users.status = 'active'`.
- Users cannot write `public.users.role` or `public.users.status` directly; `profiles` is safe for self-update.
- Service Role key is strictly server-side (`src/lib/supabase/admin.ts`) and never referenced in client bundles.

---

## 4. Phased Delivery Plan
- **Phase 1:** Project Foundation (Next.js, Tailwind, Design Tokens, Custom SVG Logo, Responsive AppShell, UI Primitives).
- **Phase 2:** Authentication & Database (SQL Migrations, RLS, Auth flows + Google OAuth, Settings, CC0 Audio Generator + Seed).
- **Phase 3:** Music Core (Singleton Dual-Deck `AudioEngine`, Signed/Range Streaming, Bottom/Mini/Fullscreen Players, Queue, Crossfade/Gapless, Sleep Timer, Media Session).
- **Phase 4:** Music Experience (Home Shelves with varied density, Real-time Search + History, Explore, Library Sort/Filter/Grid-List/Licensed Download, Playlist CRUD + Reorder + Share, Artist & Album pages).
- **Phase 5:** Personalization (Likes/Follows/Saves, Listening History & Events, Synced Lyrics, Track Radio, Autoplay, Explainable Recommendation Engine).
- **Phase 6:** Admin Dashboard (`/admin` RBAC, KPIs + 1 Main Chart, Music/Artist/Album/Genre CRUD + Upload + Metadata Lookup, User Moderation, Playlist Moderation, Editorial Banners & Home CMS).
- **Phase 7:** Optimization, Security Audit, Full Test Verification & Deployment Readiness.
