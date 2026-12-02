# Mussy Landing Page — Design & Architecture Specification

**Date:** 2026-12-02  
**Status:** Approved Design (Pending Final Spec Review)  
**Target Directory:** `d:\PROJECT\MUSSY\landing`  
**Repository:** `https://github.com/NguyenTaiPhat/MUSSY`

---

## 1. Product Goal & Scope

Build a standalone, luxury-grade web landing page for **Mussy** — an ultra-lightweight open-source Windows music desktop application built with Tauri v2 (Rust + WebView2) + React 19 + Tailwind CSS v4.

### Core User Requirements
1. **Product Showcase ("Giới thiệu"):** Clearly communicate Mussy's value proposition, architecture efficiency, YouTube Music sync, 3 Desktop Widget styles, Click-through Mini Lyrics, Dynamic Ambient Backdrop, Global Hotkeys, System Tray background playback, and Auto-Updater.
2. **Direct In-Web Download ("Tải ngay trong web"):** One-click direct download of Windows `.exe` (NSIS) and `.msi` installers right from the landing page without forcing users to navigate away to GitHub release asset lists.
3. **Explicit Multi-Platform Statuses:**
   - **Windows 10/11:** Available now — Direct download (`.exe` / `.msi`).
   - **macOS (Apple Silicon & Intel):** Coming Soon (`Đang ra mắt` / `Coming Soon`).
   - **Android (APK):** Coming Soon (`Đang ra mắt` / `Coming Soon`).
   - **iOS (iPhone & iPad):** Not Ready Yet (`Chưa sẵn sàng` / `Not Ready Yet`).
4. **Updates & Changelog ("Các cập nhật" & "Changelog"):**
   - Highlight the latest release updates ("Có gì mới") alongside a transparent multi-platform & feature Roadmap ("Lộ trình cập nhật").
   - Interactive versioned Changelog (`v1.0.3` → `v1.0.0`, plus auto-ingestion of future `v1.0.4+` releases from GitHub Releases API) with category filtering and per-release direct downloads.
5. **Luxury Craft, Motion & Rich Interactivity:**
   - Direction: **Acoustic Studio Luxury** — matte studio graphite surfaces, precision hairline framing, Dynamic Ambient Backdrop synced to playable demo tracks, fluid Framer Motion physics, spotlight borders, magnetic CTAs, and live interactive product previews (playable audio + 60fps spectrum canvas, 3-mode Widget morpher, Mini Lyrics customizer, tactile Global Hotkeys deck).
6. **Bilingual & Dual Theme:** Vietnamese (default) & English toggle (`VI / EN`), Dark Mode (default) & Light Mode toggle with smooth animated switches mirroring the Mussy desktop app.
7. **Deployment Isolation:** Standalone Vite + React 19 + TypeScript + Tailwind CSS v4 project inside `landing/` so it deploys cleanly to Vercel, Cloudflare Pages, or GitHub Pages without affecting the root Tauri v2 desktop bundle (`dist/`).

---

## 2. Visual Identity & Motion System

### 2.1. Color Tokens (Aligned with Mussy Brand DNA)

| Token | Dark Mode (Default) | Light Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-void` | `#09090B` | `#F4F4F6` | Deepest backdrop / outer shell |
| `--bg-canvas` | `#0F0F12` | `#FAFAFB` | Primary page canvas |
| `--bg-surface` | `#16161A` | `#FFFFFF` | Cards, panels, showcase frames |
| `--bg-raised` | `#1F1F24` | `#F1F1F4` | Hover surfaces, active controls, keycaps |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | `rgba(17, 17, 20, 0.08)` | 1px structural framing |
| `--border-strong` | `rgba(255, 255, 255, 0.16)` | `rgba(17, 17, 20, 0.16)` | Interactive hover borders |
| `--text-primary` | `#F3F3F5` | `#141417` | Headlines & high-emphasis text |
| `--text-secondary` | `#A1A1AA` | `#52525B` | Body copy & descriptions |
| `--text-muted` | `#71717A` | `#71717A` | Metadata, captions, subtle labels |
| `--accent` | `#FF6B3D` | `#EA582B` | Signature Mussy Signal Vermilion |
| `--accent-ink` | `#12110F` | `#FFFFFF` | High-contrast text on accent |
| `--status-ready` | `#4CC38A` | `#16A34A` | Windows Available badge |
| `--status-soon` | `#F5A623` | `#D97706` | macOS & Android APK Coming Soon badge |
| `--status-unavailable` | `#71717A` | `#71717A` | iOS Not Ready badge |

- **Dynamic Ambient Backdrop:** Active demo track exposes two calibrated ambient RGB hues (`ambientPrimary`, `ambientSecondary`) applied as soft radial blurs (`opacity` tuned separately for dark vs light mode) transitioning smoothly over `800ms`.

### 2.2. Typography
- **Primary UI & Display:** `Plus Jakarta Sans` (400, 500, 600, 700, 800) — crisp Vietnamese diacritics, tight negative tracking on display sizes.
- **Editorial Accent:** `Newsreader` (italic 400/500) — sparingly used on highlighted keywords in hero/section headings for tactile hi-fi luxury contrast.
- **Studio Timecode & Technical Data:** `JetBrains Mono` (400, 500, `tabular-nums`) — version tags (`v1.0.3`), file sizes (`8.4 MB`), track timestamps (`01:12 / 03:20`), keycaps (`Ctrl+Alt+Space`), RAM metrics.

### 2.3. Motion Language
- **Unified Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` for reveals/transitions; damped springs (`stiffness: 380, damping: 32`) for `layoutId` shared-element pills (language toggle, widget mode switcher, changelog filters, installer format toggle).
- **Signature Interactions:**
  - Cursor-tracking radial spotlight border sheen (`SpotlightCard`) with zero React re-renders (CSS custom properties `--mouse-x` / `--mouse-y` updated via DOM ref).
  - Subtle magnetic pull (`MagneticButton`) on primary CTAs (disabled on touch/reduced-motion).
  - Scroll-linked top hairline progress indicator and Changelog timeline rail (`useScroll` + `useSpring`).
  - Subtle 3D perspective tilt on the Hero Interactive App Stage on pointer move (desktop only, clamped to `±5deg`).
- **Accessibility:** Root wrapped in `<MotionConfig reducedMotion="user">`; all transitions strictly GPU-composited (`transform`, `opacity`).

---

## 3. Page Architecture & Sections

1. **Floating Studio Navbar (`Navbar.tsx`):**
   - Brand lockup (Mussy 4-bar equalizer SVG + wordmark), section links (`Giới thiệu`, `Trải nghiệm`, `Tải về`, `Cập nhật`, `Changelog`), spring-pill `VI / EN` switcher, animated Dark/Light toggle, direct download CTA pill showing live latest version (`v1.0.3`), and responsive mobile drawer.
2. **Hero & Interactive Desktop Stage (`HeroSection.tsx` + `InteractiveAppStage.tsx`):**
   - Latest release pill (links to `#changelog`), bold editorial headline, concise value proposition, primary direct Windows `.exe` download button (with instant format hint) + secondary "Trải nghiệm tương tác" scroll button + key architecture pills (`Tauri v2 + Rust`, `YouTube Music Sync`, `Open Source MIT`).
   - **Live Interactive Mussy Desktop Window:** Realistic dark/light-synced desktop frame showing sidebar, curated YouTube Music-style shelves, live playing track card, interactive 60fps `SpectrumCanvas` visualizer, scrubbable progress bar, track selector (4 CC0 seed audio tracks), play/pause/next/prev/repeat controls, and synced active lyric preview. Switching tracks smoothly shifts the ambient backdrop across the Hero.
3. **Interactive Feature Playground (`FeaturePlayground.tsx`):**
   - **Module A — Desktop Widget Switcher (`WidgetPreviewLab.tsx`):** Interactive preview of all 3 real Mussy widget styles (`Thẻ đầy đủ` / `Thanh gọn` / `Đĩa xoay Vinyl`) synced to the demo player. Smooth Framer Motion container morphing, spinning vinyl disc when playing, functional Pin (`Always on Top`) and Repeat toggles.
   - **Module B — Mini Lyrics Live Customizer (`MiniLyricsLab.tsx`):** Floating lyric preview over a simulated wallpaper with live sliders for **Font Size (`16px–32px`)**, **Opacity (`40%–100%`)**, and **Click-through Lock (`Xuyên chuột`)** toggle showing real-time synchronized lyrics.
   - **Module C — Global Hotkeys Tactile Deck (`HotkeysLab.tsx`):** Interactive mechanical keycap simulator (`Ctrl+Alt+Space`, `Ctrl+Alt+→`, `Ctrl+Alt+←`, `Ctrl+Alt+W`, `Ctrl+Alt+L`). Clicking keycaps or pressing mapped shortcuts (`Space` / `N` / `P` inside lab focus) visually depresses keys and drives the live demo player/widget state.
   - **Module D — Native Efficiency Gauge (`EfficiencyGauge.tsx`):** Scroll-animated bar & metric comparison showcasing Tauri v2 + Rust (`~10 MB` installer, `~45 MB` active / `~18 MB` System Tray RAM) vs typical Electron music apps (`~160 MB` installer, `~350+ MB` RAM), plus System Tray & Auto-Updater callouts.
4. **Direct Download Hub — 4 Platforms (`DownloadHub.tsx`):**
   - **Windows 10/11 (Featured Hero Card — Ready):**
     - Status badge: `Sẵn sàng · Windows 10/11 (64-bit)` (`Available Now`).
     - Live version badge, release date, file size (from GitHub Releases API or fallback), and installer format segmented toggle: **`.exe` (NSIS — Khuyên dùng)** vs **`.msi` (Windows Installer)**.
     - Primary button triggers direct download right in the browser, switches to confirmation state, and opens a sleek non-intrusive `DownloadGuideToast` showing file name, 2-step quick install instructions, and fallback mirror link to GitHub Releases.
   - **macOS (Apple Silicon & Intel):**
     - Status badge: **`Đang ra mắt`** (`Coming Soon`).
     - Visual progress indicator + crisp description of upcoming Universal `.dmg` (Apple Silicon M-series & Intel) Tauri v2 native build + link to watch releases on GitHub.
   - **Android (APK):**
     - Status badge: **`Đang ra mắt`** (`Coming Soon`).
     - Visual progress indicator + description of upcoming standalone `.apk` build with YouTube Music sync & background playback + GitHub watch link.
   - **iOS (iPhone & iPad):**
     - Status badge: **`Chưa sẵn sàng`** (`Not Ready Yet`).
     - Calm monochrome styling communicating clearly that iOS is not yet available due to platform & distribution constraints, without misleading fake download buttons.
5. **Updates Spotlight & Interactive Changelog (`UpdatesSpotlight.tsx` + `ChangelogTimeline.tsx`):**
   - **Updates Spotlight ("Các cập nhật nổi bật & Lộ trình"):**
     - Left: Featured breakdown of the newest release (`v1.0.3` — horizontal YT Music Home shelves, Artist cinema hero video backdrop, scroll-to-top fix) + Auto-Updater callout.
     - Right: **Release Roadmap ("Lộ trình cập nhật")** showing status tracks: `Đang phát triển` (macOS Universal `.dmg`, Android `.apk`), `Sắp tới` (Equalizer preset sharing, Library offline metadata cache), `Chưa triển khai` (iOS client).
   - **Changelog Studio Ledger (`#changelog`):**
     - Category filter bar (`Tất cả` / `Tính năng` / `Giao diện` / `Sửa lỗi`) with Framer Motion `layoutId` indicator.
     - Vertical studio timeline with scroll-linked progress glow showing `v1.0.3`, `v1.0.2`, `v1.0.1`, `v1.0.0`, plus any future GitHub Release (`v1.0.4+`) automatically prepended.
     - Each entry shows version tag, release date, summary, categorized change items, expandable raw release notes (for live future tags), and direct `.exe` / `.msi` / GitHub Release buttons.
6. **Footer & Author Support (`Footer.tsx` + `VietQrModal.tsx`):**
   - Minimal studio footer with links to GitHub Repository, Releases, Issue Tracker, License, and "Ủng hộ tác giả (VietQR)" button opening an accessible modal with real EMVCo VietQR (`TPBank — 1000 5025 333 — NGUYEN TAI PHAT`), quick amount pills (`Tùy ý / 20k / 50k / 100k`), and one-click copy account number.

---

## 4. Technical Architecture & Data Flow

### 4.1. Directory Structure (`d:\PROJECT\MUSSY\landing/`)
```text
landing/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── public/
│   ├── logo.svg
│   ├── audio/
│   │   ├── rain-on-vinyl.wav
│   │   ├── amber-arp.wav
│   │   ├── night-master.wav
│   │   └── solstice-bloom.wav
│   └── images/
│       ├── cover-atelier.svg
│       ├── cover-harbor.svg
│       ├── cover-nocturne.svg
│       └── cover-solstice.svg
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    ├── types/
    │   └── release.ts
    ├── data/
    │   ├── i18n.ts
    │   ├── demo-tracks.ts
    │   └── releases-fallback.ts
    ├── lib/
    │   ├── cn.ts
    │   ├── format.ts
    │   ├── github-releases.ts
    │   └── vietqr.ts
    ├── hooks/
    │   ├── useTheme.tsx
    │   ├── useLanguage.tsx
    │   ├── useReleases.ts
    │   └── useDemoPlayer.tsx
    ├── components/
    │   ├── ui/
    │   │   ├── MussyLogo.tsx
    │   │   ├── SpotlightCard.tsx
    │   │   ├── MagneticButton.tsx
    │   │   └── ScrollProgressRail.tsx
    │   ├── layout/
    │   │   ├── Navbar.tsx
    │   │   └── Footer.tsx
    │   ├── hero/
    │   │   ├── HeroSection.tsx
    │   │   ├── InteractiveAppStage.tsx
    │   │   └── SpectrumCanvas.tsx
    │   ├── playground/
    │   │   ├── FeaturePlayground.tsx
    │   │   ├── WidgetPreviewLab.tsx
    │   │   ├── MiniLyricsLab.tsx
    │   │   ├── HotkeysLab.tsx
    │   │   └── EfficiencyGauge.tsx
    │   ├── download/
    │   │   ├── DownloadHub.tsx
    │   │   └── DownloadGuideToast.tsx
    │   ├── changelog/
    │   │   ├── UpdatesSpotlight.tsx
    │   │   └── ChangelogTimeline.tsx
    │   └── support/
    │       └── VietQrModal.tsx
    └── test/
        ├── setup.ts
        ├── github-releases.test.ts
        └── landing-ui.test.tsx
```

### 4.2. GitHub Releases Sync & Fallback Contract
- **Endpoint:** `https://api.github.com/repos/NguyenTaiPhat/MUSSY/releases?per_page=12`
- **Caching:** `sessionStorage` key `mussy-landing:releases:v1` with 10-minute TTL.
- **Asset Matching:**
  - `exe`: first asset whose filename ends with `.exe` (preferring `setup.exe` / `x64-setup.exe`, strictly excluding `.sig`).
  - `msi`: first asset whose filename ends with `.msi` (strictly excluding `.sig`).
- **Merge Strategy:**
  - Curated records in `releases-fallback.ts` hold rich bilingual VI/EN categorized items (`feature`, `ui`, `fix`, `system`) for `v1.0.3`, `v1.0.2`, `v1.0.1`, `v1.0.0`.
  - When live GitHub data arrives:
    - Matching tags enrich curated entries with real `publishedAt`, real `exe`/`msi` direct `browser_download_url`, real `sizeBytes`, and live `downloadCount`.
    - Newer unseen tags (e.g., `v1.0.4+`) are parsed from GitHub `body` (splitting markdown bullets into change entries) and prepended automatically as the latest release.
- **Error Handling:** Network error, non-200 HTTP status, rate limit (`403`), or 6-second timeout silently falls back to `releases-fallback.ts` using deterministic GitHub Releases download links (`https://github.com/NguyenTaiPhat/MUSSY/releases/latest` / tag download URLs). No crash or broken UI ever occurs.

### 4.3. Demo Audio Engine (`useDemoPlayer.tsx`)
- Single shared React Context wrapping Hero + Feature Playground so clicking Play/Next/Scrub/Repeat/Hotkey in any module controls the same live audio & lyric timeline.
- Audio files copied from root `public/audio/seed/` into `landing/public/audio/` (`preload="none"` so zero bytes download until user clicks Play).
- Optional Web Audio `AudioContext` + `AnalyserNode` initialized lazily on first user gesture; safely degrades to smooth procedural spectrum animation when paused or when browser audio policies restrict Web Audio.
- Time-synced lyric lines (VI & EN) computed via binary/linear timestamp lookup against `currentTimeSec`.

### 4.4. Browser Support & Performance Constraints
- Zero FOUC via inline theme & lang bootstrap script in `landing/index.html`.
- `vite.config.ts` uses `base: "./"` so the built `landing/dist` deploys cleanly on both root domains (Vercel/Cloudflare Pages) and subpath hosts (GitHub Pages `/MUSSY/`).
- No modification to root `package.json`, `src/`, or `src-tauri/`.

---

## 5. Verification Plan

1. **Automated Tests (`landing/npm test`):**
   - `github-releases.test.ts`: verifies asset extraction (`.exe`, `.msi`, ignoring `.sig`), live-to-curated merging, automatic prepending of future releases (`v1.0.4+`), and offline/error fallback.
   - `landing-ui.test.tsx`: verifies 4 platform cards and exact required statuses (Windows ready + direct `.exe`/`.msi` download trigger, macOS `Đang ra mắt`, Android APK `Đang ra mắt`, iOS `Chưa sẵn sàng`), Widget 3-mode switching, Changelog tag filtering, bilingual `VI/EN` switch, and Dark/Light theme toggle.
2. **Static Verification:** `npm run typecheck` (`tsc --noEmit`) and `npm run build` (`vite build`) pass with zero errors in `landing/`.
3. **Root Regression Safety:** Verify root `git status` shows no unintended modifications to the Tauri app.
4. **Live Browser Verification:** Launch `landing` dev/preview server, inspect via built-in browser across Desktop (`1440px`) and Mobile (`390px`), verify Dark & Light themes, interactive audio/widget/lyrics/hotkeys/download/changelog/VietQR modal flows, and confirm zero console errors.
