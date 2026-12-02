# Phase 3: Music Core — Implementation Plan

> **For agentic workers:** Execute via Subagent-Driven Development (TDD -> Implementer -> Self/Spec Check -> Reviewer -> Fix Loop).

**Goal:** Build Mussy's global, single-instance music playback core supporting local/Supabase Storage HTTP `206` Range streaming, official external sources (Jamendo, Audius, Internet Archive, and official YouTube Data API v3 + IFrame Player API `>= 200x200px`), LRCLIB synchronized lyrics with DB caching, dual-deck HTML5 crossfade/gapless playback, Media Session keyboard/OS integration, persistent playback dock & expanded sheet, wired RightPanel tabs, and live playable listening hub.

**Architecture Principles:**
- Single shared player core mounted once in root `src/app/layout.tsx` (`<AudioEngineProvider />` + `<PlayerDock />`) so music continues uninterrupted across route transitions.
- Separate high-frequency playback time (`usePlaybackProgressStore`) from low-frequency control/queue state (`usePlayerStore`) to prevent frame-by-frame re-renders of the application shell.
- Server-only secrets (`YOUTUBE_API_KEY`, `JAMENDO_CLIENT_ID`, `SUPABASE_SERVICE_ROLE_KEY`) remain strictly isolated behind Next.js Route Handlers using `getExternalMediaConfig()` and `getServerSupabaseEnv()`.
- Graceful dual-mode operation: uses live Supabase PostgreSQL + Storage when configured, and falls back seamlessly to CC0 WAV seed assets (`SEED_TRACKS`) + external APIs when Supabase Cloud env vars are blank.
- Strict compliance: YouTube uses only official Data API v3 + official IFrame Player API in a visible container `>= 200px x 200px` whenever playing; never scrapes or extracts raw YouTube audio streams.
- `unslop` visual discipline: Graphite dark ramp (`#0F0F10`, `#141415`, `#19191B`, `#232325`) & Light ramp (`#FAFAFA`, `#FFFFFF`, `#F4F4F5`), single accent `#FF6B3D`, `DM Sans` + `JetBrains Mono` (`tabular-nums`), `lucide-react` (`strokeWidth={1.5}`), zero emojis, zero `transition-all`, zero `animate-pulse`.

---

## Task 1: Canonical Player Types, Seed Catalog Lookup, LRC Parser & LRCLIB Client

**Files:**
- Create: `src/types/player.ts`
- Create: `src/lib/catalog/seed-fallback.ts`
- Create: `src/lib/lyrics/lrc-parser.ts`
- Create: `src/lib/lyrics/lrclib.ts`
- Create: `tests/unit/seed-fallback.test.ts`
- Create: `tests/unit/lrc-parser.test.ts`
- Create: `tests/unit/lrclib.test.ts`

**Specifications:**
1. `src/types/player.ts`:
   - `RepeatMode = "off" | "all" | "one"`
   - `PlaybackStatus = "idle" | "loading" | "playing" | "paused" | "buffering" | "retrying" | "error"`
   - `PlayerTrack`:
     - `id: string`
     - `slug: string`
     - `title: string`
     - `artistId: string | null`
     - `artistName: string`
     - `artistBio?: string | null`
     - `albumId: string | null`
     - `albumTitle?: string | null`
     - `durationSec: number`
     - `coverUrl: string | null`
     - `audioSourceType: AudioSourceTypeDb` (`"supabase_storage" | "external_licensed" | "youtube_embed"`)
     - `sourceProvider: SourceProviderDb`
     - `licenseType: LicenseTypeDb`
     - `licenseAttribution?: string | null`
     - `audioPath?: string | null`
     - `externalStreamUrl?: string | null`
     - `externalVideoId?: string | null`
     - `externalId?: string | null`
     - `isDownloadable: boolean`
     - `mood?: string | null`
     - `bpm?: number | null`
   - `PlaybackDescriptor`:
     - `trackId: string`
     - `sourceType: AudioSourceTypeDb`
     - `streamUrl: string | null`
     - `videoId: string | null`
     - `mimeType: string | null`
     - `sourceProvider: SourceProviderDb`
     - `licenseType: LicenseTypeDb`
     - `licenseAttribution: string | null`
     - `expiresAt: string | null`
   - `SyncedLyricLine`: `{ timeMs: number; text: string }`
   - `LyricsPayload`:
     - `found: boolean`
     - `trackId: string`
     - `format: "lrc" | "plain"`
     - `plainText: string | null`
     - `syncedLines: SyncedLyricLine[]`
     - `language: string`
     - `isInstrumental: boolean`
     - `sourceProvider: "manual" | "lrclib"`
     - `rightsAttribution: string | null`
   - Utility helpers: `sanitizeMediaUrl(url: string | null | undefined): string | null` (permits local `/` paths excluding `//`, and `https:` URLs only; rejects `javascript:`, `data:`, `http:` except `http://localhost` in dev? Actually keep `https:` + relative `/...` only to prevent mixed content & XSS!).
2. `src/lib/catalog/seed-fallback.ts`:
   - Maps `SEED_TRACKS`, `SEED_ARTISTS`, `SEED_ALBUMS` from `../../supabase/seed/seed-data` (resolved cleanly via `@/../supabase/seed/seed-data` or relative path) into `PlayerTrack[]` + helper lookup `getSeedTrackById(id)`, `getAllSeedTracks()`, `getSeedLyrics(id)`, `resolveSeedAudioAbsolutePath(audioPath)` with strict path traversal prevention against `path.resolve(process.cwd(), "public/audio/seed")`.
3. `src/lib/lyrics/lrc-parser.ts`:
   - `parseLrc(lrc: string): SyncedLyricLine[]` supporting `[MM:SS.xx]`, `[MM:SS.xxx]`, multiple timestamps on one line (`[00:10.00][00:25.00]Chorus`), skipping metadata tags like `[ar:...]`, `[ti:...]`, `[by:...]`, and sorting ascending by `timeMs`.
   - `findActiveLyricIndex(lines: SyncedLyricLine[], positionMs: number): number` (returns `-1` before first line, otherwise highest index where `line.timeMs <= positionMs`).
4. `src/lib/lyrics/lrclib.ts`:
   - `fetchLrclibLyrics({ trackName, artistName, albumName, durationSec }, userAgent)`: queries `https://lrclib.net/api/get` with `User-Agent` header and `AbortSignal.timeout(5000)`. On `404` or empty body, falls back to `https://lrclib.net/api/search?q=...` and picks closest duration match (within `15s` if `durationSec` given, else first match with synced/plain lyrics). Parses `syncedLyrics` via `parseLrc`. Returns `null` if unavailable or on network error (never throws unhandled rejections).

**Verification:** `npm test -- tests/unit/seed-fallback.test.ts tests/unit/lrc-parser.test.ts tests/unit/lrclib.test.ts`

---

## Task 2: External Media Adapters & Playback / Stream / Lyrics API Routes

**Files:**
- Create: `src/lib/validators/playback.ts`
- Create: `src/lib/audio/external-adapters.ts`
- Create: `src/lib/audio/range-stream.ts`
- Create: `src/app/api/external/search/route.ts`
- Create: `src/app/api/tracks/[id]/playback-url/route.ts`
- Create: `src/app/api/tracks/[id]/lyrics/route.ts`
- Create: `src/app/api/stream/[id]/route.ts`
- Create: `tests/unit/external-adapters.test.ts`
- Create: `tests/api/playback-routes.test.ts`

**Specifications:**
1. `src/lib/audio/external-adapters.ts` (Server-only module — guard `typeof window !== "undefined"`):
   - Uses `getExternalMediaConfig()` (`youtubeApiKey`, `jamendoClientId`, `audiusAppName`).
   - `searchJamendoTracks(query, limit)`: calls `https://api.jamendo.com/v3.0/tracks/?client_id=...&format=json&limit=...&namesearch=...&audioformat=mp32` (4.5s timeout). Normalizes tracks into `PlayerTrack` (`id: "ext:jamendo:" + item.id`, `audioSourceType: "external_licensed"`, `sourceProvider: "jamendo"`, `licenseType: "cc_by"`, `externalStreamUrl: sanitizeMediaUrl(item.audio)` — using Jamendo's signed CDN stream URL, NOT exposing `client_id`!).
   - `searchAudiusTracks(query, limit)`: calls `https://api.audius.co/v1/tracks/search?query=...&app_name=...` (4.5s timeout). Normalizes into `PlayerTrack` (`id: "ext:audius:" + item.id`, `audioSourceType: "external_licensed"`, `sourceProvider: "audius"`, `externalStreamUrl: "https://api.audius.co/v1/tracks/" + encodeURIComponent(item.id) + "/stream?app_name=" + encodeURIComponent(appName)`).
   - `searchArchiveOrgTracks(query, limit)`: searches `https://archive.org/advancedsearch.php?q=(title:(...) OR creator:(...)) AND mediatype:(audio)&fl[]=identifier,title,creator,licenseurl&rows=...&output=json` (4.5s timeout) and fetches top results' `https://archive.org/metadata/{id}` in parallel to find the first clean `.mp3`/`.ogg`/`.flac` file (`https://archive.org/download/{id}/{encodedFile}`).
   - `searchYouTubeVideos(query, limit)`: calls official YouTube Data API v3 `search` (`part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=...&q=...&key=...`), then batch calls `videos` (`part=contentDetails&id=...&key=...`) to parse ISO-8601 duration (`PT#H#M#S`). Normalizes into `PlayerTrack` (`id: "ext:youtube_embed:" + videoId`, `audioSourceType: "youtube_embed"`, `sourceProvider: "youtube_embed"`, `externalVideoId: videoId`, `licenseType: "youtube_official"`, `externalStreamUrl: null`). Never includes `youtubeApiKey` in response!
   - `resolveExternalPlayback(provider, externalId)`: re-resolves playable stream/video descriptor for Jamendo / Audius / Archive.org / YouTube without leaking server keys.
   - `searchAllExternalSources({ query, source, limit })`: runs requested providers (`"all"` or specific provider) via `Promise.allSettled`, returns `{ tracks, providers: Array<{ provider, status, count, message? }> }`.
2. `src/lib/audio/range-stream.ts`:
   - `parseRangeHeader(rangeHeader: string | null, totalSize: number): { ok: true; start: number; end: number } | { ok: false } | null` supporting `bytes=start-end`, `bytes=start-`, and suffix `bytes=-suffix` cleanly. Rejects invalid/out-of-bounds ranges -> `416 Range Not Satisfiable` with `Content-Range: bytes */${totalSize}`.
   - `streamLocalAudioFile(absPath: string, rangeHeader: string | null, headOnly: boolean, mimeType: string)`: opens file descriptor with `fs.promises.open` (`stat` size, reads sliced `fs.createReadStream(absPath, { start, end })` converted cleanly via Web `ReadableStream`), returns `206 Partial Content` when `Range` header is present (or `200 OK` if absent) with `Accept-Ranges: bytes`, `Content-Range`, `Content-Length`, `Content-Type`, and `Cache-Control: private, max-age=300`.
   - `proxyRemoteRangeStream(signedUrl: string, rangeHeader: string | null, headOnly: boolean)`: validates HTTPS URL, forwards `Range` header to Supabase Storage signed URL, returns upstream stream (`206` or `200`) with `Accept-Ranges: bytes`, `Content-Range`, `Content-Length`, `Content-Type`.
3. Routes:
   - `GET /api/external/search`: validates `{ q, source, limit }` via Zod (`q` min 1 max 120), rate-limits `30 / 60s / IP`, executes `searchAllExternalSources`.
   - `POST /api/tracks/[id]/playback-url`: validates `[id]` (UUID or `ext:<provider>:<id>`), rate-limits `60 / 60s / IP`.
     - If `ext:...`: validates provider/id and returns sanitized `PlaybackDescriptor` via `resolveExternalPlayback`.
     - If UUID + `isSupabaseConfigured()`: queries `tracks` (`status = 'published'`, `rights_status = 'verified'`). Enforces published + verified checks (`404` / `403`). For `supabase_storage`, returns `{ sourceType: "supabase_storage", streamUrl: "/api/stream/" + track.id, ... }`. For `external_licensed`, sanitizes/refreshes URL. For `youtube_embed`, returns `{ sourceType: "youtube_embed", videoId, streamUrl: null, ... }`.
     - If UUID + NOT `isSupabaseConfigured()`: checks `getSeedTrackById(id)`; if found returns `/api/stream/${id}`.
   - `GET` & `HEAD /api/stream/[id]`: rate-limited (`120 / 60s / IP`), verifies track is `published` + `rights_status === 'verified'` (DB or CC0 seed fallback). If local seed asset exists under `public/audio/seed/`, streams via `streamLocalAudioFile` with HTTP `206`; if DB track points to Supabase Storage `audio-tracks` bucket (`audio_path`), creates short-lived signed URL (120s) with service role / user client and proxies via `proxyRemoteRangeStream` (with fallback to seed file if `audio_path` starts with `seed/` and Storage object isn't uploaded yet). Supports `HEAD` cleanly.
   - `GET /api/tracks/[id]/lyrics`: reads optional `?title=&artist=&album=&duration=`. Order: (1) CC0 seed LRC if unconfigured DB + seed match; (2) DB `public.lyrics` row if configured DB + UUID; (3) DB `tracks` + `artists` metadata lookup (if UUID) -> LRCLIB lookup -> cache upsert into `public.lyrics` via admin client if UUID & configured DB; (4) returns `{ found: false, ... }` cleanly (`200`) if still missing.

**Verification:** `npm test -- tests/unit/external-adapters.test.ts tests/api/playback-routes.test.ts`

---

## Task 3: Player Zustand Stores, Queue/Shuffle/Repeat Logic, Persistence & Media Session

**Files:**
- Create: `src/stores/player-store.ts`
- Create: `src/lib/audio/player-persistence.ts`
- Create: `src/lib/audio/media-session.ts`
- Create: `tests/stores/player-store.test.ts`
- Create: `tests/unit/media-session.test.ts`

**Specifications:**
1. `src/stores/player-store.ts`:
   - Exports `usePlaybackProgressStore` (high-frequency): `{ currentTimeSec, durationSec, bufferedSec, setProgress, resetProgress }` — only subscribed to by scrubber & lyrics active line!
   - Exports `usePlayerStore` (control/queue state):
     - State: `currentTrack: PlayerTrack | null`, `queue: PlayerTrack[]`, `queueIndex: number`, `shuffle: boolean`, `shuffledOrder: number[]`, `repeatMode: RepeatMode`, `volume: number` (`0..1`, default `0.85`), `isMuted: boolean`, `crossfadeSeconds: number` (`0..12`, default `0`), `gaplessEnabled: boolean` (`true`), `autoplayEnabled: boolean` (`true`), `sleepTimerEndsAt: number | null`, `sleepAfterTrack: boolean`, `status: PlaybackStatus`, `errorMessage: string | null`, `expandedOpen: boolean`, `seekRequestSeq: number`, `seekTargetSec: number | null`.
     - Actions:
       - `playTrack(track, queue?, startIndex?)`: sets queue (deduping or preserving provided list), resolves `shuffledOrder` if `shuffle` active with clicked track at front, sets `currentTrack`, resets progress, sets `status: "loading"`.
       - `enqueueNext(track)` / `addToQueue(track)` / `removeFromQueue(index)` / `moveQueueItem(fromIndex, toIndex)` / `clearQueue()` / `jumpToQueueIndex(index)` — maintains coherent `queueIndex` & `shuffledOrder`.
       - `togglePlayPause()` / `setStatus(status, errorMessage?)`
       - `nextTrack(reason?: "manual" | "ended")`: handles `repeatMode === "one"` (on `"ended"`, requests restart `0`; on `"manual"`, advances if queue allows), `shuffle` order traversal, `repeatMode === "all"` wraparound, or stops cleanly (`"paused"` at start/end) when `repeatMode === "off"` at last track.
       - `previousTrack(currentTimeSec?: number)`: if `currentTimeSec > 3`, triggers `requestSeek(0)`; else goes to previous track in active order (wrapping on `repeatMode === "all"`).
       - `toggleShuffle()`, `cycleRepeatMode()`, `setVolume(v)`, `toggleMute()`, `setCrossfadeSeconds(s)`, `setGaplessEnabled(v)`, `setSleepTimer(minutes | "end-of-track" | null)`, `requestSeek(sec)`, `setExpandedOpen(open)`, `hydrateSavedState(...)`.
2. `src/lib/audio/player-persistence.ts`:
   - Reads/writes `mussy:player-state:v1` cleanly inside `try/catch` (`typeof window !== "undefined"`).
   - Validates hydrated snapshot safely (`sanitizeMediaUrl`, numeric bounds).
   - Formats `toServerPlaybackSessionPayload(state, positionSec)` checking UUID regex for `currentTrack.id` and `queue` UUIDs so non-UUID `ext:*` tracks never trigger `400` validation failures on `/api/me/playback-session`!
3. `src/lib/audio/media-session.ts`:
   - `syncMediaSessionMetadata(track: PlayerTrack | null)`
   - `syncMediaSessionState({ status, durationSec, positionSec })`
   - `bindMediaSessionHandlers({ onPlay, onPause, onPrevious, onNext, onSeekTo, onSeekBackward, onSeekForward }): () => void`
   - Safely guards `"mediaSession" in navigator` and wrapped `setPositionState` errors (some browsers throw if `position > duration`).

**Verification:** `npm test -- tests/stores/player-store.test.ts tests/unit/media-session.test.ts`

---

## Task 4: Singleton Dual-Deck Audio Engine, YouTube IFrame Deck & `AudioEngineProvider`

**Files:**
- Create: `src/lib/audio/audio-engine.ts`
- Create: `src/components/player/YouTubeEmbedDeck.tsx`
- Create: `src/components/player/AudioEngineProvider.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `next.config.ts`
- Create: `tests/unit/audio-engine.test.ts`
- Create: `tests/components/youtube-embed-deck.test.tsx`

**Specifications:**
1. `src/lib/audio/audio-engine.ts`:
   - Singleton class `MussyAudioEngine` with injected/default `<audio>` factory (making headless unit tests super clean without flaky browser media decoders!).
   - Holds `deckA`, `deckB`, `activeDeckIndex` (`0 | 1`), `crossfadeState`, `preloadedTrackId`, `retryTimer`, `retryCount`, `rafId` / tick interval (`250ms` fallback when hidden + `requestAnimationFrame` when smooth UI scrubbing needed).
   - Resolves descriptor via `POST /api/tracks/[id]/playback-url` (with AbortController for rapid skips!). Wait: if track is external, we pass/resolve safely so clicking rapidly cancels in-flight resolution for stale track IDs!
   - **Crossfade (`crossfadeSeconds > 0`):** Only triggers between two HTML5 audio tracks (`audioSourceType !== "youtube_embed"`). Preloads `upcomingTrack` onto inactive deck at `remaining <= crossfadeSeconds + 3`. When `remaining <= crossfadeSeconds` (and track duration > `crossfadeSeconds * 2`), starts incoming deck, ramps outgoing gain `1 -> 0` and incoming gain `0 -> 1` multiplied by `effectiveVolume`, promotes incoming deck when fade completes!
   - **Gapless preload:** When `gaplessEnabled && crossfadeSeconds === 0`, preloads `upcomingTrack` onto inactive deck when `remaining <= 10s`.
   - **Mixed HTML5 <-> YouTube mutex:** When switching to a `youtube_embed` track, immediately stops/fades out any playing HTML5 deck cleanly (`pause()` + reset `currentTime = 0`) and notifies `YouTubeEmbedDeck` via store state. When switching back to HTML5 audio, store updates ensure `YouTubeEmbedDeck` pauses cleanly before/as HTML5 deck plays.
   - **Resilience:** Retries `MEDIA_ERR_NETWORK` / `stalled` recovery up to `2` times (`800ms`, `1600ms`), downgrades cleanly from `"playing"` to `"paused"` if `play()` throws `NotAllowedError` (auto-restore on mount without user gesture), reports permanent decode errors (`"Track could not be played"`).
2. `src/components/player/YouTubeEmbedDeck.tsx`:
   - Dynamically loads `https://www.youtube.com/iframe_api` on first `youtube_embed` track activation.
   - Renders visible container `min-w-[200px] min-h-[200px] w-full aspect-video` (ToS compliant). Supports `"stage"` placement (inside `RightPanel` `now-playing` or `ExpandedPlayer`) AND a fallback persistent root-level floating stage (`w-[256px] h-[200px]`, collapsible only by pausing!) in `AudioEngineProvider` when a YouTube track is active and neither `RightPanel` (`now-playing`) nor `ExpandedPlayer` is open, ensuring uninterrupted playback across route transitions without ever hiding the official player!
   - Syncs `status` (`playing` -> `playVideo()`, `paused` -> `pauseVideo()`, `seekTargetSec` -> `seekTo()`), reports progress (`getCurrentTime()`, `getDuration()`) into `usePlaybackProgressStore`, triggers `nextTrack("ended")` on `YT.PlayerState.ENDED`.
3. `src/components/player/AudioEngineProvider.tsx` & `src/app/layout.tsx`:
   - Mounts once inside `RootLayout` (inside `<AuthProvider>`, sibling to `<PlayerDock />`).
   - Hydrates `localStorage` saved queue/track/position on mount (`paused`, non-intrusive).
   - Syncs `useAuthStore.preferences` (`crossfade_seconds`, `gapless_enabled`, `volume`, `is_muted`) into `usePlayerStore` once on sign-in, and debounces `PUT /api/me/playback-session` (every 8s during playback and on pause/track change when authenticated + track ID is UUID).
   - Enforces `sleepTimerEndsAt` countdown check every `1s` when active -> pauses playback and fires toast `"Sleep timer paused playback"`.
4. `next.config.ts`:
   - Add explicit `remotePatterns` (`*.supabase.co`, `i.ytimg.com`, `*.ytimg.com`, `usercontent.jamendo.com`, `*.jamendo.com`, `*.audius.co`, `archive.org`, `*.archive.org`).

**Verification:** `npm test -- tests/unit/audio-engine.test.ts tests/components/youtube-embed-deck.test.tsx`

---

## Task 5: PlayerDock, ExpandedPlayer, RightPanel Context Views & Settings Slider Fix

**Files:**
- Create: `src/components/player/ProgressScrubber.tsx`
- Create: `src/components/player/SleepTimerControl.tsx`
- Create: `src/components/player/ExpandedPlayer.tsx`
- Modify: `src/components/layout/PlayerDock.tsx`
- Modify: `src/components/layout/RightPanel.tsx`
- Modify: `src/components/settings/AccountSettingsPanel.tsx`
- Create: `tests/components/player-ui.test.tsx`

**Specifications:**
1. `ProgressScrubber.tsx`:
   - Subscribes to `usePlaybackProgressStore` (`currentTimeSec`, `durationSec`) + `usePlayerStore` (`currentTrack`, `requestSeek`).
   - Uses `font-mono-time` (`tabular-nums`), accessible `<input type="range">` overlaid/styled with clean 2px–4px track (`--bg-raised` / `--accent` fill, zero glow), commits `requestSeek` smoothly on scrub release/keyboard step while previewing scrub timestamp locally while dragging.
2. `SleepTimerControl.tsx`:
   - Clean accessible dropdown/popover (`Off`, `15 min`, `30 min`, `45 min`, `60 min`, `End of track`), showing live remaining minutes badge cleanly.
3. `PlayerDock.tsx`:
   - Keeps auth route hiding (`/login`, `/register`, `/forgot-password`, `/reset-password`).
   - Desktop (`md:h-[84px]`): Left (artwork + title + artist + subtle source tag), Center (Shuffle, Prev, Play/Pause CTA, Next, Repeat + `ProgressScrubber`), Right (Sleep timer, Queue toggle `aria-label="Toggle queue panel"`, Lyrics toggle `aria-label="Toggle lyrics panel"`, Expand button `aria-label="Expand player"`, Volume mute toggle + slider).
   - Mobile (`<768px`, `h-16` above `MobileBottomNav`): slim top 2px progress indicator, compact artwork + title/artist button opening `ExpandedPlayer`, Play/Pause + Next controls (`min-h-[40px] min-w-[40px]` touch targets). Zero horizontal overflow on `390px`.
4. `ExpandedPlayer.tsx`:
   - Fullscreen sheet (`role="dialog"`, `aria-modal="true"`, `aria-label="Expanded player"`, `Escape` closes, backdrop/chevron collapses).
   - Displays artwork or visible `>=200x200` `YouTubeEmbedDeck` stage, license attribution pill (e.g. `CC0`, `CC BY — Jamendo`, `Official YouTube`), full `ProgressScrubber`, transport buttons, volume, crossfade/sleep quick controls, and mobile-friendly Queue / Lyrics view switcher.
5. `RightPanel.tsx`:
   - Preserves outer `<aside aria-label="Context panel">` classes and `"Queue is empty"` empty state so `tests/components/app-shell.test.tsx` continues passing 100%.
   - Wires all 4 tabs:
     - `now-playing`: active track artwork + `YouTubeEmbedDeck` stage (when `audioSourceType === "youtube_embed"`) + metadata + license attribution + Open Expanded Player action.
     - `queue`: active track badge, upcoming items with Move Up/Down, Remove, Jump to Track, Clear Upcoming.
     - `lyrics`: fetches `/api/tracks/${track.id}/lyrics?title=...&artist=...&album=...&duration=...` when `currentTrack` changes; renders synced clickable LRC lines highlighting `findActiveLyricIndex`, plain text fallback, instrumental card, or clean empty state (`"No synchronized lyrics"`).
     - `artist`: shows artist credit, bio/source metadata, album title.
6. `AccountSettingsPanel.tsx`:
   - Fix Phase 2 deferred minor: manage `draftCrossfade` state locally during range drag; immediately reflect in `usePlayerStore.getState().setCrossfadeSeconds(val)` on change and call `updatePrefs({ crossfade_seconds: val })` cleanly on `onPointerUp` / `onKeyUp` / `onBlur` (only if changed), without setting `disabled={savingPrefs}` on the range input mid-drag! Also sync `gapless_enabled` & `autoplay_enabled` toggles into `usePlayerStore`.

**Verification:** `npm test -- tests/components/player-ui.test.tsx tests/components/app-shell.test.tsx tests/components/auth-and-settings.test.tsx`

---

## Task 6: Live Playable CC0 Sample & External Search Listening Hub on Home (`(app)/page.tsx`)

**Files:**
- Create: `src/components/catalog/TrackRow.tsx`
- Create: `src/components/catalog/Phase3MusicHub.tsx`
- Modify: `src/app/(app)/page.tsx`
- Create: `tests/components/music-hub.test.tsx`

**Specifications:**
1. `TrackRow.tsx`:
   - Reusable, accessible track row used across home/search hubs (`4px` grid, `44px` cover thumbnail or `Disc3` fallback, Play/Pause indicator on active track, title, artist, source badge, mono duration, "Add to queue" button, "Lyrics" quick open).
2. `Phase3MusicHub.tsx` + `src/app/(app)/page.tsx`:
   - Replaces static "Catalog not connected yet" placeholder on `/` with a focused Phase 3 live listening surface:
     - Section 1: **Search external & licensed audio** — search bar + source filter tabs (`All`, `YouTube`, `Jamendo`, `Audius`, `Archive.org`) hitting `GET /api/external/search` with debounced/submit query + clear loading/error/empty states + provider health notes if a key is missing/rate-limited.
     - Section 2: **Mussy CC0 Seed Catalog** — renders the 8 verified CC0 local/storage WAV tracks (`getAllSeedTracks()`), "Play all" & "Shuffle all" header actions, and per-track Play / Add to Queue controls so playback, crossfade, Range `206` seeking, Queue, and LRC lyrics work offline/without external keys right out of the box.
   - Server component `src/app/(app)/page.tsx` reads `getAllSeedTracks()` (or DB published tracks + artists when Supabase configured!) and passes initial seed tracks to `<Phase3MusicHub />`.

**Verification Gate (Whole Phase 3):**
1. `npm run typecheck` -> exit `0`
2. `npm run lint` -> exit `0`
3. `npm test` -> all tests pass (no skipped tests)
4. `npm run build` -> clean Next.js production build
5. Browser verification on built server (`http://localhost:3100`):
   - Play CC0 seed track -> verify `<audio>` plays via `/api/stream/[id]` (`206 Partial Content` on seek), scrub bar updates, queue advances, RightPanel Queue & Lyrics tabs highlight & seek, route transition to `/explore` & `/settings/account` keeps playback uninterrupted!
   - Search live external sources (`YouTube`, `Jamendo`) -> verify results load cleanly with zero leaked keys, official YouTube IFrame player renders visible `>= 200x200px`, switching back to Jamendo/CC0 track pauses YouTube cleanly!
   - Verify Responsive (`1440x900`, `834x1194`, `390x844`), `ExpandedPlayer` mobile sheet, Dark & Light themes, 0 console/page errors, 0 horizontal overflow.
