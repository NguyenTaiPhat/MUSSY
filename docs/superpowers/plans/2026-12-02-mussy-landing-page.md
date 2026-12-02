# Mussy Landing Page Implementation Plan

> **For agentic workers:** Execute task-by-task following TDD where testable logic applies, keeping `d:\PROJECT\MUSSY\landing\` strictly isolated from the root Tauri app (`src/`, `src-tauri/`, `dist/`). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone, luxury-grade bilingual (VI/EN), dual-theme (Dark/Light) landing page for Mussy in `d:\PROJECT\MUSSY\landing/` featuring interactive product previews (playable CC0 audio + 60fps spectrum canvas, 3-mode Widget morpher, live Mini Lyrics customizer, tactile Global Hotkeys deck), direct in-web Windows `.exe`/`.msi` download synced with GitHub Releases API (+ fallback), explicit multi-platform statuses (Windows ready, macOS coming soon, Android APK coming soon, iOS not ready yet), Updates Spotlight & Roadmap, interactive Changelog (`v1.0.3` → `v1.0.0` + auto future tags), and VietQR author support modal.

**Architecture:** Standalone Vite 6 + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 project inside `landing/` with `base: "./"` for portable static deployment (Vercel, Cloudflare Pages, GitHub Pages). Shared contexts manage Theme, Language, GitHub Releases state, and the Demo Audio Player so Hero and Playground remain tightly synchronized.

**Tech Stack:** Vite 6, React 19, TypeScript 5.8, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion, Lucide React, `qrcode`, Vitest, React Testing Library, jsdom.

## Global Constraints

- Directory isolation: All landing page code lives inside `d:\PROJECT\MUSSY\landing/`; zero changes to root `package.json`, `src/`, `src-tauri/`, or `dist/`.
- Explicit platform statuses:
  - Windows 10/11: Available now (`Sẵn sàng`), direct `.exe` (NSIS) & `.msi` download right inside the web page.
  - macOS (Apple Silicon & Intel): Coming Soon (`Đang ra mắt`).
  - Android (APK): Coming Soon (`Đang ra mắt`).
  - iOS (iPhone & iPad): Not Ready Yet (`Chưa sẵn sàng`).
- Bilingual VI (default) & EN toggle; Dark Mode (default) & Light Mode toggle with zero FOUC.
- Craft floor compliance: zero eyebrow/kicker labels above headings, zero gradient text, zero nested cards, zero emoji icons, zero `feTurbulence` noise or decorative grids, custom themed selection/scrollbar/focus rings, `<MotionConfig reducedMotion="user">`, GPU-composited animations only.
- Git safety: Do NOT run `git commit` or `git push` unless explicitly authorized by the user.

---

### Task 1: Scaffold Standalone `landing/` Project & Copy Seed Media Assets

**Files:**
- Create: `landing/package.json`
- Create: `landing/tsconfig.json`
- Create: `landing/vite.config.ts`
- Create: `landing/vitest.config.ts`
- Create: `landing/index.html`
- Create: `landing/src/index.css`
- Create: `landing/src/test/setup.ts`
- Copy assets from root `public/` to `landing/public/` (`logo.svg`, 4 seed `.wav` audio files, 4 seed cover `.svg` files)

**Interfaces:**
- Produces: runnable npm scripts (`dev`, `build`, `preview`, `typecheck`, `test`), design tokens CSS variables (`--bg-void`, `--bg-canvas`, `--bg-surface`, `--bg-raised`, `--border-hairline`, `--border-strong`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent`, `--accent-ink`, `--status-ready`, `--status-soon`, `--status-unavailable`), themed scrollbar/selection/focus surfaces.

- [ ] **Step 1:** Create `landing/package.json`, `landing/tsconfig.json`, `landing/vite.config.ts`, `landing/vitest.config.ts`, `landing/index.html`, `landing/src/index.css`, and `landing/src/test/setup.ts`.
- [ ] **Step 2:** Copy `public/logo.svg`, 4 CC0 seed `.wav` files (`rain-on-vinyl.wav`, `amber-arp.wav`, `night-master.wav`, `solstice-bloom.wav`), and 4 seed cover `.svg` files (`cover-nocturne.svg`, `cover-atelier.svg`, `cover-harbor.svg`, `cover-solstice.svg`) into `landing/public/`.
- [ ] **Step 3:** Run `npm install` in `landing/` and verify dependencies install cleanly.

---

### Task 2: Core Data Models, GitHub Releases Client (+ Fallback), VietQR & Format Utilities (TDD)

**Files:**
- Create: `landing/src/types/release.ts`
- Create: `landing/src/lib/cn.ts`
- Create: `landing/src/lib/format.ts`
- Create: `landing/src/lib/vietqr.ts`
- Create: `landing/src/data/releases-fallback.ts`
- Create: `landing/src/lib/github-releases.ts`
- Test: `landing/src/test/github-releases.test.ts`

**Interfaces:**
- Produces:
  - `ReleaseEntry`, `ReleaseAsset`, `ReleaseChangeItem`, `ChangeCategory` (`"feature" | "ui" | "fix" | "system"`), `ReleasesResult`
  - `parseGitHubReleases(raw: GitHubReleaseApiItem[], fallback: ReleaseEntry[]): ReleaseEntry[]`
  - `fetchMussyReleases(options?: { forceRefresh?: boolean; fetchImpl?: typeof fetch }): Promise<ReleasesResult>`
  - `triggerDirectDownload(url: string, filename?: string): void`
  - `buildVietQrPayload(params: VietQrParams): string`
  - `formatBytes(bytes?: number | null): string`, `formatDuration(sec: number): string`, `formatReleaseDate(iso: string, lang: "vi" | "en"): string`

- [ ] **Step 1:** Write failing unit tests in `landing/src/test/github-releases.test.ts` covering `.exe`/`.msi` asset matching (ignoring `.sig` files), enriching curated `v1.0.3`–`v1.0.0` entries with live asset URLs & sizes, automatically prepending unseen future versions (`v1.0.4+`) with parsed release bullets, and silent fallback on network error/HTTP 403.
- [ ] **Step 2:** Run `npm test -- github-releases` in `landing/` and verify expected failure.
- [ ] **Step 3:** Implement `release.ts`, `cn.ts`, `format.ts`, `vietqr.ts`, `releases-fallback.ts`, and `github-releases.ts`.
- [ ] **Step 4:** Run `npm test -- github-releases` and verify 100% pass.

---

### Task 3: Bilingual Dictionary, Demo Tracks, Theme/Language/Releases/Audio Contexts

**Files:**
- Create: `landing/src/data/i18n.ts`
- Create: `landing/src/data/demo-tracks.ts`
- Create: `landing/src/hooks/useTheme.tsx`
- Create: `landing/src/hooks/useLanguage.tsx`
- Create: `landing/src/hooks/useReleases.ts`
- Create: `landing/src/hooks/useDemoPlayer.tsx`

**Interfaces:**
- Produces:
  - `ThemeProvider`, `useTheme()` (`theme: "dark" | "light"`, `toggleTheme()`, `setTheme()`)
  - `LanguageProvider`, `useLanguage()` (`lang: "vi" | "en"`, `setLang()`, `toggleLang()`, `t` typed copy dictionary)
  - `useReleases()` (`releases`, `latest`, `loading`, `source: "live" | "cache" | "fallback"`, `totalDownloads`)
  - `DemoPlayerProvider`, `useDemoPlayer()` (`tracks`, `currentTrack`, `currentIndex`, `isPlaying`, `currentTime`, `duration`, `repeatMode`, `activeLyric`, `nextLyric`, `widgetStyle`, `setWidgetStyle`, `cycleWidgetStyle`, `miniLyricsVisible`, `setMiniLyricsVisible`, `togglePlay`, `selectTrack`, `nextTrack`, `prevTrack`, `seek`, `cycleRepeat`, `analyserRef`)

- [ ] **Step 1:** Create complete bilingual VI/EN copy in `landing/src/data/i18n.ts` with natural, confident Vietnamese and English copy (no robotic translations, no eyebrow kickers).
- [ ] **Step 2:** Create 4 curated CC0 demo tracks in `landing/src/data/demo-tracks.ts` with calibrated ambient RGB hues (`dark` & `light` variants) and time-synced bilingual lyric lines.
- [ ] **Step 3:** Implement `useTheme.tsx`, `useLanguage.tsx`, `useReleases.ts`, and `useDemoPlayer.tsx` (lazy `<audio>` loading on Play + optional Web Audio `AnalyserNode` + clean timer fallback when audio is unsupported in jsdom).

---

### Task 4: Bespoke UI Primitives, Studio Navbar & Footer + VietQR Modal

**Files:**
- Create: `landing/src/components/ui/MussyLogo.tsx`
- Create: `landing/src/components/ui/PlatformIcons.tsx`
- Create: `landing/src/components/ui/SpotlightCard.tsx`
- Create: `landing/src/components/ui/MagneticButton.tsx`
- Create: `landing/src/components/ui/ScrollProgressRail.tsx`
- Create: `landing/src/components/layout/Navbar.tsx`
- Create: `landing/src/components/layout/Footer.tsx`
- Create: `landing/src/components/support/VietQrModal.tsx`

**Interfaces:**
- Consumes: `useTheme`, `useLanguage`, `useReleases`, `buildVietQrPayload`
- Produces: reusable motion/visual primitives + floating header + VietQR support dialog (`TPBank 1000 5025 333 — NGUYEN TAI PHAT`, quick amounts `0 / 20000 / 50000 / 100000`, copy STK).

- [ ] **Step 1:** Implement `MussyLogo.tsx` (matching exact brand 4-bar equalizer SVG), `PlatformIcons.tsx` (clean vector Windows, Apple, Android, GitHub marks), `SpotlightCard.tsx` (pointer-tracked radial highlight via CSS vars, zero React re-renders), `MagneticButton.tsx`, and `ScrollProgressRail.tsx`.
- [ ] **Step 2:** Implement `Navbar.tsx` (floating glass pill bar on scroll, animated `layoutId` VI/EN switch, animated Sun/Moon switch, live version Download CTA, responsive mobile menu) and `Footer.tsx`.
- [ ] **Step 3:** Implement `VietQrModal.tsx` with accessible Escape/backdrop close, stylized SVG QR matrix matching Mussy app's custom rounded dots + `#FF6B3D` finder eye, amount pills, and copy-account-number confirmation.

---

### Task 5: Hero Section & Interactive Mussy Desktop Stage

**Files:**
- Create: `landing/src/components/hero/SpectrumCanvas.tsx`
- Create: `landing/src/components/hero/InteractiveAppStage.tsx`
- Create: `landing/src/components/hero/HeroSection.tsx`

**Interfaces:**
- Consumes: `useDemoPlayer`, `useReleases`, `useLanguage`, `useTheme`, `MagneticButton`
- Produces: Hero section with dynamic track-synced ambient lighting, latest release jump pill, direct Windows download action (accepts `onDownload` callback for toast guidance), and interactive 3D-tilting Mussy Desktop window with real playable audio, scrubbable timeline, live 60fps spectrum bars, and YouTube Music-style horizontal shelf preview.

- [ ] **Step 1:** Build `SpectrumCanvas.tsx` rendering crisp 60fps reactive studio frequency bars (reads real `AnalyserNode` when playing, gently breathes with low-amplitude harmonic wave when paused or in reduced-motion static bars).
- [ ] **Step 2:** Build `InteractiveAppStage.tsx` replicating Mussy's real graphite desktop titlebar, sidebar, horizontal YouTube Music shelf cards, active track hero card, scrub bar with `JetBrains Mono` timecodes, and active synced lyric strip, with smooth desktop-only pointer 3D perspective tilt.
- [ ] **Step 3:** Build `HeroSection.tsx` combining editorial typography (`Plus Jakarta Sans` + italic `Newsreader` accent), direct `.exe` download button + file metadata, and `InteractiveAppStage`.

---

### Task 6: Interactive Feature Playground (Widget, Mini Lyrics, Hotkeys, Efficiency)

**Files:**
- Create: `landing/src/components/playground/WidgetPreviewLab.tsx`
- Create: `landing/src/components/playground/MiniLyricsLab.tsx`
- Create: `landing/src/components/playground/HotkeysLab.tsx`
- Create: `landing/src/components/playground/EfficiencyGauge.tsx`
- Create: `landing/src/components/playground/FeaturePlayground.tsx`

**Interfaces:**
- Consumes: `useDemoPlayer`, `useLanguage`, `useTheme`, `SpotlightCard`
- Produces: 4-module interactive studio showcase where visitors test real Mussy behaviors directly in the browser.

- [ ] **Step 1:** Build `WidgetPreviewLab.tsx` faithfully reproducing Mussy's 3 widget modes (`Thẻ đầy đủ`, `Thanh gọn`, `Đĩa xoay Vinyl`) with Framer Motion spring morphing, spinning vinyl platter synced to `isPlaying`, working Pin (`Always on Top`), Repeat, and playback controls.
- [ ] **Step 2:** Build `MiniLyricsLab.tsx` with live floating synchronized lyrics over a subtle ambient stage, interactive sliders for Font Size (`16–32px`) and Opacity (`40–100%`), plus Click-Through lock (`Xuyên chuột`) simulation state.
- [ ] **Step 3:** Build `HotkeysLab.tsx` with tactile mechanical keycaps (`Ctrl+Alt+Space`, `→`, `←`, `W`, `L`) that depress on click or mapped keyboard press and trigger real actions on `useDemoPlayer` (Play/Pause, Next, Prev, Cycle Widget Mode, Toggle Mini Lyrics).
- [ ] **Step 4:** Build `EfficiencyGauge.tsx` with scroll-triggered animated bars comparing Tauri v2 + Rust footprint (~10 MB installer, ~45 MB active / ~18 MB System Tray) against typical Electron clients (~160 MB installer, ~350+ MB RAM), clearly labeled as benchmark reference values, alongside YouTube Music 2-way Sync & Auto-Updater highlights.
- [ ] **Step 5:** Assemble asymmetric high-craft editorial grid in `FeaturePlayground.tsx`.

---

### Task 7: Direct Download Hub (4 Platforms) & Download Guide Toast

**Files:**
- Create: `landing/src/components/download/DownloadGuideToast.tsx`
- Create: `landing/src/components/download/DownloadHub.tsx`

**Interfaces:**
- Consumes: `useReleases`, `useLanguage`, `SpotlightCard`, `MagneticButton`, `PlatformIcons`, `triggerDirectDownload`
- Produces: Direct in-web Windows `.exe`/`.msi` download center + explicit status cards for macOS (`Đang ra mắt`), Android APK (`Đang ra mắt`), and iOS (`Chưa sẵn sàng`), plus interactive post-download guidance toast.

- [ ] **Step 1:** Build `DownloadGuideToast.tsx` showing active download confirmation, filename, 2-step quick Windows install guidance, SmartScreen note (for open-source signed/unsigned builds), and direct fallback GitHub Releases link.
- [ ] **Step 2:** Build `DownloadHub.tsx` with:
  - Featured **Windows 10/11 (64-bit)** console: live version, date, `.exe` (NSIS) vs `.msi` spring-pill selector, file size, one-click direct download CTA, and live GitHub download count when available.
  - **macOS (Apple Silicon & Intel)** card with `Đang ra mắt` / `Coming Soon` amber status badge, development progress bar, and GitHub Releases watch link.
  - **Android (APK)** card with `Đang ra mắt` / `Coming Soon` amber status badge, development progress bar, and GitHub Releases watch link.
  - **iOS (iPhone & iPad)** card with `Chưa sẵn sàng` / `Not Ready Yet` calm monochrome status badge and honest explanation.

---

### Task 8: Updates Spotlight, Roadmap, Interactive Changelog & App Assembly

**Files:**
- Create: `landing/src/components/changelog/UpdatesSpotlight.tsx`
- Create: `landing/src/components/changelog/ChangelogTimeline.tsx`
- Create: `landing/src/App.tsx`
- Create: `landing/src/main.tsx`

**Interfaces:**
- Consumes: `useReleases`, `useLanguage`, `SpotlightCard`, all page sections
- Produces: Complete assembled landing page wrapped in `<MotionConfig reducedMotion="user">`, `ThemeProvider`, `LanguageProvider`, `DemoPlayerProvider`.

- [ ] **Step 1:** Build `UpdatesSpotlight.tsx` showcasing latest release highlights ("Có gì mới ở v1.0.3") paired with the multi-platform Roadmap ("Lộ trình cập nhật": macOS Universal Build, Android APK, upcoming audio features, iOS status).
- [ ] **Step 2:** Build `ChangelogTimeline.tsx` with Framer Motion `layoutId` category filter (`Tất cả` / `Tính năng` / `Giao diện` / `Sửa lỗi`), scroll-linked vertical studio progress rail, expandable details, and per-version direct `.exe` / `.msi` / GitHub Release buttons.
- [ ] **Step 3:** Wire all sections, shared `handleDirectDownload`, `DownloadGuideToast`, and `VietQrModal` cleanly in `landing/src/App.tsx` and `landing/src/main.tsx`.

---

### Task 9: Comprehensive UI Tests, Typecheck, Production Build & Live Browser Verification

**Files:**
- Create: `landing/src/test/landing-ui.test.tsx`

- [ ] **Step 1:** Write `landing/src/test/landing-ui.test.tsx` verifying:
  - All 4 platforms render with exact statuses (Windows direct download `.exe`/`.msi`, macOS `Đang ra mắt`, Android APK `Đang ra mắt`, iOS `Chưa sẵn sàng`).
  - Clicking Download triggers direct download handler and displays `DownloadGuideToast`.
  - Switching between the 3 Widget styles updates preview state.
  - Changelog filter buttons filter visible change entries accurately.
  - Switching language (`VI` ↔ `EN`) updates UI labels; switching theme (`dark` ↔ `light`) updates `document.documentElement.dataset.theme`.
- [ ] **Step 2:** Run `npm test`, `npm run typecheck`, and `npm run build` inside `landing/` — verify 100% pass, zero errors.
- [ ] **Step 3:** Check `git status` at root `d:\PROJECT\MUSSY` to confirm zero unintended changes to the desktop Tauri app.
- [ ] **Step 4:** Launch `landing/` dev server and inspect rendered UI in the real browser (desktop & mobile viewports, Dark & Light themes, interactive flows, console errors), polish any visual imperfections found, and re-verify!
