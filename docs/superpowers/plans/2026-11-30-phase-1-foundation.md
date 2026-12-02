# Mussy Phase 1: Project Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Mussy Next.js App Router application with strict TypeScript, Tailwind CSS v4, Graphite + `#FF6B3D` unslop-verified design tokens, custom SVG brand identity, responsive Desktop/Tablet/Mobile shell, and working UI primitives verified by unit tests and production build.

**Architecture:** Root layout (`src/app/layout.tsx`) holds global fonts (`DM Sans`, `JetBrains Mono`), theme state, Toast notifications, and the persistent player dock host so future audio playback survives all route transitions. Route group `(app)` provides the responsive 3-zone shell (`Sidebar`, fluid `main` capped at `1440px`, default-collapsed `RightPanel`, bottom `PlayerDock`, mobile `MobileBottomNav`).

**Tech Stack:** Next.js `16.4.6`, React `19.3.1`, TypeScript (`strict: true`), Tailwind CSS `4.3.5`, Lucide React `1.84.0`, Zustand `5.1.0`, Vitest `5.1.2`, React Testing Library `16.3.3`.

## Global Constraints

- Unslop visual discipline: Graphite neutral ramp (`#0F0F10`, `#141415`, `#19191B`, `#232325`) + Light ramp (`#F4F4F5`, `#FAFAFA`, `#FFFFFF`), single accent `#FF6B3D` with `#12110F` dark ink (`6.67:1` contrast) on accent fills, `#EDEDED`/`#141415` primary dark-mode CTA.
- Typography: `DM Sans` (`400`, `500`, rare `600`; sentence case everywhere) + `JetBrains Mono` (`tabular-nums`). Zero uppercase wide-tracked labels, zero italics for emphasis, zero gradient text.
- Icons & Spacing: `lucide-react` (`16px`/`18px`, `strokeWidth={1.5}`) exclusively; zero emojis; strict `4px` spacing grid; nested radius math (`inner = outer - padding`).
- Motion: Single curve `cubic-bezier(0.22, 1, 0.36, 1)`; transition only `color`, `background-color`, `border-color`, `opacity`, `transform`; zero `transition-all`, zero `animate-pulse` decorative loops, zero `hover:scale` on cards.
- Zero fake buttons or dead links: every visible navigation link or control must execute a real route transition or UI state change.
- Strict TypeScript (`"strict": true`) and no `SUPABASE_SERVICE_ROLE_KEY` exposure to client.

---

### Task 1: Project Scaffolding, Strict TypeScript, Tailwind v4 & Vitest Harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `eslint.config.mjs`
- Create: `vitest.config.ts`
- Create: `tests/setup.ts`
- Create: `tests/smoke/foundation.test.ts`
- Create: `.env.example`
- Create: `.gitignore`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`; TypeScript path alias `@/* -> ./src/*`; Vitest `jsdom` environment with `@testing-library/jest-dom`.

- [ ] **Step 1: Write `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`**

Create `.gitignore`:
```gitignore
node_modules/
.next/
out/
coverage/
.env
.env.local
.env*.local
*.tsbuildinfo
next-env.d.ts
```

Create `.env.example`:
```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Create `package.json`:
```json
{
  "name": "mussy",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@supabase/ssr": "^0.12.7",
    "@supabase/supabase-js": "^2.119.2",
    "lucide-react": "^1.84.0",
    "next": "^16.4.6",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "zod": "^4.6.7",
    "zustand": "^5.1.0"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4.3.5",
    "@testing-library/jest-dom": "^8.0.0",
    "@testing-library/react": "^16.3.3",
    "@types/node": "^26.6.11",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.0",
    "eslint": "^9.0.0",
    "eslint-config-next": "^16.4.6",
    "jsdom": "^31.0.1",
    "tailwindcss": "^4.3.5",
    "typescript": "^5.8.0",
    "vitest": "^5.1.2"
  }
}
```
*(Note: Keep TypeScript `^5.8.0` or check compatibility with `eslint-config-next` if `7.0.2` introduces breaking lint/Next plugin behavior — adjust during `npm install` only if verified needed.)*

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

Create `next.config.ts`:
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
};

export default nextConfig;
```

Create `postcss.config.mjs`:
```js
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
```

Create `eslint.config.mjs`:
```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
```

Create `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
```

Create `tests/setup.ts`:
```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 2: Write failing smoke test**

Create `tests/smoke/foundation.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/constants";

describe("Mussy foundation", () => {
  it("resolves workspace alias and app identity", () => {
    expect(APP_NAME).toBe("Mussy");
  });
});
```

- [ ] **Step 3: Install dependencies and verify test fails before creating `src/lib/constants.ts`**

Run:
```bash
npm install
npm test
```
Expected: FAIL resolving `@/lib/constants`.

- [ ] **Step 4: Create `src/lib/constants.ts` and re-run smoke test**

```ts
export const APP_NAME = "Mussy";
export const APP_TAGLINE = "Focused music streaming and library control";
```

Run:
```bash
npm test
```
Expected: PASS (`1 passed`).

---

### Task 2: Design System Tokens, Utility Helpers & Timecode Formatter

**Files:**
- Create: `src/lib/utils/cn.ts`
- Create: `src/lib/utils/format-duration.ts`
- Create: `src/lib/theme/tokens.ts`
- Create: `src/app/globals.css`
- Test: `tests/unit/format-duration.test.ts`

**Interfaces:**
- Produces:
  - `cn(...inputs: Array<string | false | null | undefined>): string`
  - `formatDuration(seconds: number): string`
  - `MUSSY_TOKENS` color/motion/radius reference object
  - CSS custom properties (`--bg-rail`, `--bg-canvas`, `--bg-card`, `--bg-raised`, `--border-hairline`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent`, `--accent-ink`, `--cta-primary-bg`, `--cta-primary-ink`, `--status-positive`, `--status-negative`, `--ease-mussy`).

- [ ] **Step 1: Write failing tests for `formatDuration` and `cn`**

Create `tests/unit/format-duration.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/utils/format-duration";
import { cn } from "@/lib/utils/cn";

describe("formatDuration", () => {
  it("formats zero and negative/non-finite numbers as 00:00", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(-5)).toBe("00:00");
    expect(formatDuration(Number.NaN)).toBe("00:00");
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe("00:00");
  });

  it("formats seconds under one hour as MM:SS with zero padding", () => {
    expect(formatDuration(7)).toBe("00:07");
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(222.9)).toBe("03:42");
  });

  it("formats durations of one hour or longer as H:MM:SS", () => {
    expect(formatDuration(3600)).toBe("1:00:00");
    expect(formatDuration(3849)).toBe("1:04:09");
  });
});

describe("cn", () => {
  it("joins truthy class names and drops falsy values", () => {
    expect(cn("px-4", false && "hidden", undefined, null, "py-2")).toBe(
      "px-4 py-2",
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/unit/format-duration.test.ts`
Expected: FAIL (`Cannot find module '@/lib/utils/format-duration'`).

- [ ] **Step 3: Implement `cn.ts`, `format-duration.ts`, `tokens.ts`, and `globals.css`**

Create `src/lib/utils/cn.ts`:
```ts
export function cn(
  ...inputs: Array<string | false | null | undefined>
): string {
  return inputs.filter(Boolean).join(" ");
}
```

Create `src/lib/utils/format-duration.ts`:
```ts
/** Format duration in seconds into fixed-width studio timecode (MM:SS or H:MM:SS). */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return "00:00";
  }

  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }

  return `${mm}:${ss}`;
}
```

Create `src/lib/theme/tokens.ts`:
```ts
export const MUSSY_TOKENS = {
  dark: {
    bgRail: "#0F0F10",
    bgCanvas: "#141415",
    bgCard: "#19191B",
    bgRaised: "#232325",
    borderHairline: "rgba(237, 237, 237, 0.08)",
    textPrimary: "#EDEDED",
    textSecondary: "#A1A1A6",
    textMuted: "#85858B",
    ctaPrimaryBg: "#EDEDED",
    ctaPrimaryInk: "#141415",
    statusPositive: "#4CC38A",
    statusNegative: "#E5484D",
  },
  light: {
    bgRail: "#F4F4F5",
    bgCanvas: "#FAFAFA",
    bgCard: "#FFFFFF",
    bgRaised: "#F4F4F5",
    borderHairline: "rgba(23, 23, 23, 0.08)",
    textPrimary: "#171717",
    textSecondary: "#525252",
    textMuted: "#737373",
    ctaPrimaryBg: "#171717",
    ctaPrimaryInk: "#FAFAFA",
    statusPositive: "#16A34A",
    statusNegative: "#DC2626",
  },
  accent: "#FF6B3D",
  accentInk: "#12110F",
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;
```

Create `src/app/globals.css`:
```css
@import "tailwindcss";

:root,
[data-theme="dark"] {
  color-scheme: dark;
  --bg-rail: #0f0f10;
  --bg-canvas: #141415;
  --bg-card: #19191b;
  --bg-raised: #232325;
  --border-hairline: rgba(237, 237, 237, 0.08);
  --text-primary: #ededed;
  --text-secondary: #a1a1a6;
  --text-muted: #85858b;
  --accent: #ff6b3d;
  --accent-ink: #12110f;
  --cta-primary-bg: #ededed;
  --cta-primary-ink: #141415;
  --status-positive: #4cc38a;
  --status-negative: #e5484d;
  --ease-mussy: cubic-bezier(0.22, 1, 0.36, 1);
}

[data-theme="light"] {
  color-scheme: light;
  --bg-rail: #f4f4f5;
  --bg-canvas: #fafafa;
  --bg-card: #ffffff;
  --bg-raised: #f4f4f5;
  --border-hairline: rgba(23, 23, 23, 0.08);
  --text-primary: #171717;
  --text-secondary: #525252;
  --text-muted: #737373;
  --accent: #ff6b3d;
  --accent-ink: #12110f;
  --cta-primary-bg: #171717;
  --cta-primary-ink: #fafafa;
  --status-positive: #16a34a;
  --status-negative: #dc2626;
}

@layer base {
  html,
  body {
    background-color: var(--bg-canvas);
    color: var(--text-primary);
    font-family: var(--font-sans), system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }

  * {
    border-color: var(--border-hairline);
  }
}

.font-mono-time {
  font-family: var(--font-mono), ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
}

.mussy-focus-ring:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- tests/unit/format-duration.test.ts`
Expected: PASS.

---

### Task 3: Custom SVG Brand Identity (`MussyLogo`, Favicon) & UI Primitives

**Files:**
- Create: `src/components/brand/MussyLogo.tsx`
- Create: `src/app/icon.svg`
- Create: `src/components/ui/Button.tsx`
- Create: `src/components/ui/Skeleton.tsx`
- Create: `src/components/ui/StateCard.tsx`
- Create: `src/components/ui/ToastProvider.tsx`
- Test: `tests/components/ui-primitives.test.tsx`

**Interfaces:**
- Consumes: `cn` from `@/lib/utils/cn`
- Produces:
  - `MussyLogo({ compact?: boolean, className?: string })`
  - `Button({ variant?: 'primary' | 'secondary' | 'ghost' | 'accent', size?: 'sm' | 'md' | 'icon', ...buttonProps })`
  - `Skeleton({ className?: string })`
  - `StateCard({ icon, title, description, actionLabel?, onAction?, tone?: 'neutral' | 'error' })`
  - `ToastProvider` + `useToast(): { toast(input: { title: string; tone?: 'neutral' | 'positive' | 'negative' }): void }`

- [ ] **Step 1: Write failing component tests**

Create `tests/components/ui-primitives.test.tsx`:
```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Music } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { Button } from "@/components/ui/Button";
import { StateCard } from "@/components/ui/StateCard";
import { ToastProvider, useToast } from "@/components/ui/ToastProvider";

function ToastHarness() {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() => toast({ title: "Saved to library", tone: "positive" })}
    >
      Trigger toast
    </button>
  );
}

describe("UI Primitives", () => {
  it("renders flat Mussy SVG logo with wordmark when not compact", () => {
    render(<MussyLogo />);
    expect(screen.getByText("Mussy")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Mussy" })).toBeInTheDocument();
  });

  it("hides wordmark in compact mode", () => {
    render(<MussyLogo compact />);
    expect(screen.queryByText("Mussy")).not.toBeInTheDocument();
  });

  it("renders Button variants and triggers click", () => {
    const onClick = vi.fn();
    render(
      <Button variant="accent" onClick={onClick}>
        Play track
      </Button>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play track" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders StateCard with optional action button", () => {
    const retry = vi.fn();
    render(
      <StateCard
        icon={Music}
        title="Nothing queued"
        description="Select a track to start listening"
        actionLabel="Browse catalog"
        onAction={retry}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Browse catalog" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("shows and dismisses a toast notification", () => {
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Trigger toast" }));
    expect(screen.getByText("Saved to library")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText("Saved to library")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/ui-primitives.test.tsx`
Expected: FAIL (`Cannot find module '@/components/brand/MussyLogo'`).

- [ ] **Step 3: Implement `MussyLogo.tsx`, `icon.svg`, `Button.tsx`, `Skeleton.tsx`, `StateCard.tsx`, `ToastProvider.tsx`**

Create `src/app/icon.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" rx="8" fill="#141415"/>
  <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="#EDEDED" stroke-opacity="0.12" stroke-width="1.5"/>
  <rect x="7" y="10" width="3" height="12" rx="1.5" fill="#EDEDED"/>
  <rect x="12.5" y="7" width="3" height="18" rx="1.5" fill="#FF6B3D"/>
  <rect x="18" y="11" width="3" height="14" rx="1.5" fill="#EDEDED"/>
  <rect x="23.5" y="9" width="2.5" height="14" rx="1.25" fill="#A1A1A6"/>
</svg>
```

Create `src/components/brand/MussyLogo.tsx`:
```tsx
import { cn } from "@/lib/utils/cn";

interface MussyLogoProps {
  compact?: boolean;
  className?: string;
}

export function MussyLogo({ compact = false, className }: MussyLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        role="img"
        aria-label="Mussy"
        viewBox="0 0 28 28"
        fill="none"
        className="h-7 w-7 shrink-0"
      >
        <rect
          width="28"
          height="28"
          rx="7"
          fill="var(--bg-card)"
          stroke="var(--border-hairline)"
        />
        <rect x="6" y="8" width="2.5" height="12" rx="1.25" fill="var(--text-primary)" />
        <rect x="10.75" y="5.5" width="2.5" height="17" rx="1.25" fill="var(--accent)" />
        <rect x="15.5" y="9.5" width="2.5" height="13" rx="1.25" fill="var(--text-primary)" />
        <rect x="20.25" y="7.5" width="2.25" height="13" rx="1.125" fill="var(--text-muted)" />
      </svg>
      {!compact && (
        <span className="text-[17px] font-medium tracking-tight text-[var(--text-primary)]">
          Mussy
        </span>
      )}
    </span>
  );
}
```

Create `src/components/ui/Button.tsx`:
```tsx
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "accent";
type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] hover:opacity-90",
  secondary:
    "bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-card)]",
  ghost:
    "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
  accent:
    "bg-[var(--accent)] text-[var(--accent-ink)] font-medium hover:brightness-95",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-[8px]",
  md: "h-9 px-4 text-[14px] rounded-[8px]",
  icon: "h-9 w-9 p-0 rounded-[8px]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "mussy-focus-ring inline-flex items-center justify-center gap-2 font-medium transition-[color,background-color,border-color,opacity,transform] duration-150 ease-[var(--ease-mussy)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
});
```

Create `src/components/ui/Skeleton.tsx`:
```tsx
import { cn } from "@/lib/utils/cn";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[8px] bg-[var(--bg-raised)] border border-[var(--border-hairline)]",
        className,
      )}
    />
  );
}
```

Create `src/components/ui/StateCard.tsx`:
```tsx
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

interface StateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "neutral" | "error";
  className?: string;
}

export function StateCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = "neutral",
  className,
}: StateCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6",
        className,
      )}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)]">
        <Icon
          size={18}
          strokeWidth={1.5}
          className={
            tone === "error"
              ? "text-[var(--status-negative)]"
              : "text-[var(--text-secondary)]"
          }
        />
      </div>
      <div className="space-y-1">
        <h3 className="text-[15px] font-medium text-[var(--text-primary)]">
          {title}
        </h3>
        <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
```

Create `src/components/ui/ToastProvider.tsx`:
```tsx
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type ToastTone = "neutral" | "positive" | "negative";

interface ToastItem {
  id: string;
  title: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (input: { title: string; tone?: ToastTone }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, tone = "neutral" }: { title: string; tone?: ToastTone }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { id, title, tone }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-24 z-50 flex w-full max-w-xs flex-col gap-2 md:right-6 md:bottom-24"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              "pointer-events-auto flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)]",
            )}
          >
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  item.tone === "positive" && "bg-[var(--status-positive)]",
                  item.tone === "negative" && "bg-[var(--status-negative)]",
                  item.tone === "neutral" && "bg-[var(--accent)]",
                )}
              />
              <span>{item.title}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismiss(item.id)}
              className="mussy-focus-ring rounded-[6px] p-1 text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- tests/components/ui-primitives.test.tsx`
Expected: PASS.

---

### Task 4: Client UI Shell Store (`useUIStore`) & Navigation Model

**Files:**
- Create: `src/types/navigation.ts`
- Create: `src/stores/ui-store.ts`
- Test: `tests/stores/ui-store.test.ts`

**Interfaces:**
- Produces:
  - `RightPanelTab = "now-playing" | "queue" | "lyrics" | "artist"`
  - `ThemeMode = "dark" | "light"`
  - `useUIStore`: `{ sidebarCollapsed, rightPanelOpen, rightPanelTab, theme, toggleSidebar, setRightPanelOpen, openRightPanelTab, toggleRightPanelTab, setTheme, toggleTheme }`

- [ ] **Step 1: Write failing store test**

Create `tests/stores/ui-store.test.ts`:
```ts
import { beforeEach, describe, expect, it } from "vitest";
import { useUIStore } from "@/stores/ui-store";

describe("useUIStore", () => {
  beforeEach(() => {
    useUIStore.setState({
      sidebarCollapsed: false,
      rightPanelOpen: false,
      rightPanelTab: "queue",
      theme: "dark",
    });
  });

  it("keeps right panel closed by default and toggles tab cleanly", () => {
    expect(useUIStore.getState().rightPanelOpen).toBe(false);

    useUIStore.getState().toggleRightPanelTab("lyrics");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("lyrics");

    // Clicking the same active tab closes the panel
    useUIStore.getState().toggleRightPanelTab("lyrics");
    expect(useUIStore.getState().rightPanelOpen).toBe(false);
  });

  it("switches right panel tab while staying open", () => {
    useUIStore.getState().toggleRightPanelTab("queue");
    useUIStore.getState().toggleRightPanelTab("artist");
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("artist");
  });

  it("toggles sidebar and theme", () => {
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);

    useUIStore.getState().toggleTheme();
    expect(useUIStore.getState().theme).toBe("light");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/stores/ui-store.test.ts`
Expected: FAIL (`Cannot find module '@/stores/ui-store'`).

- [ ] **Step 3: Implement `src/types/navigation.ts` and `src/stores/ui-store.ts`**

Create `src/types/navigation.ts`:
```ts
export type RightPanelTab = "now-playing" | "queue" | "lyrics" | "artist";
export type ThemeMode = "dark" | "light";
```

Create `src/stores/ui-store.ts`:
```ts
"use client";

import { create } from "zustand";
import type { RightPanelTab, ThemeMode } from "@/types/navigation";

interface UIState {
  sidebarCollapsed: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  theme: ThemeMode;
  toggleSidebar: () => void;
  setRightPanelOpen: (open: boolean) => void;
  openRightPanelTab: (tab: RightPanelTab) => void;
  toggleRightPanelTab: (tab: RightPanelTab) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  sidebarCollapsed: false,
  rightPanelOpen: false,
  rightPanelTab: "queue",
  theme: "dark",
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  openRightPanelTab: (tab) => set({ rightPanelOpen: true, rightPanelTab: tab }),
  toggleRightPanelTab: (tab) => {
    const { rightPanelOpen, rightPanelTab } = get();
    if (rightPanelOpen && rightPanelTab === tab) {
      set({ rightPanelOpen: false });
      return;
    }
    set({ rightPanelOpen: true, rightPanelTab: tab });
  },
  setTheme: (theme) => set({ theme }),
  toggleTheme: () =>
    set((state) => ({ theme: state.theme === "dark" ? "light" : "dark" })),
}));
```

- [ ] **Step 4: Run test to verify pass**

Run: `npm test -- tests/stores/ui-store.test.ts`
Expected: PASS.

---

### Task 5: Root Layout, Persistent Responsive AppShell, PlayerDock & Foundation Routes

**Files:**
- Create: `src/components/theme/ThemeSync.tsx`
- Create: `src/components/layout/Sidebar.tsx`
- Create: `src/components/layout/TopBar.tsx`
- Create: `src/components/layout/RightPanel.tsx`
- Create: `src/components/layout/MobileBottomNav.tsx`
- Create: `src/components/layout/PlayerDock.tsx`
- Create: `src/components/layout/AppShell.tsx`
- Create: `src/app/layout.tsx`
- Create: `src/app/(app)/layout.tsx`
- Create: `src/app/(app)/page.tsx`
- Create: `src/app/(app)/search/page.tsx`
- Create: `src/app/(app)/explore/page.tsx`
- Create: `src/app/(app)/library/page.tsx`
- Create: `src/app/(app)/liked/page.tsx`
- Create: `src/app/(app)/settings/profile/page.tsx`
- Create: `src/app/(auth)/login/page.tsx`
- Test: `tests/components/app-shell.test.tsx`

**Interfaces:**
- Consumes: `MussyLogo`, `Button`, `StateCard`, `ToastProvider`, `useUIStore`, `formatDuration`.
- Produces: Complete responsive navigation shell across `(app)` and `(auth)` with persistent `PlayerDock` slot, real working Queue/Lyrics panel toggles, real working theme switcher, and zero dead links.

- [ ] **Step 1: Write failing AppShell test**

Create `tests/components/app-shell.test.tsx`:
```tsx
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { PlayerDock } from "@/components/layout/PlayerDock";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { useUIStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("AppShell", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useUIStore.setState({
      sidebarCollapsed: false,
      rightPanelOpen: false,
      rightPanelTab: "queue",
      theme: "dark",
    });
  });

  it("renders primary navigation links and opens RightPanel when Queue is toggled", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main content slot</div>
        </AppShell>
        <PlayerDock />
      </ToastProvider>,
    );

    expect(screen.getAllByText("Home").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Search").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Explore").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Your library").length).toBeGreaterThan(0);
    expect(screen.getByText("Main content slot")).toBeInTheDocument();

    expect(screen.queryByRole("complementary", { name: "Context panel" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Toggle queue panel" }));
    expect(screen.getByRole("complementary", { name: "Context panel" })).toBeInTheDocument();
  });

  it("toggles theme between dark and light", () => {
    render(
      <ToastProvider>
        <AppShell>
          <div>Main</div>
        </AppShell>
      </ToastProvider>,
    );

    const toggle = screen.getByRole("button", { name: "Switch to light mode" });
    fireEvent.click(toggle);
    expect(useUIStore.getState().theme).toBe("light");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/app-shell.test.tsx`
Expected: FAIL (`Cannot find module '@/components/layout/AppShell'`).

- [ ] **Step 3: Implement layout components, root layout, and navigable foundation routes**

Create `src/components/theme/ThemeSync.tsx`:
```tsx
"use client";

import { useEffect } from "react";
import { useUIStore } from "@/stores/ui-store";

export function ThemeSync() {
  const theme = useUIStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  return null;
}
```

Create `src/components/layout/Sidebar.tsx`:
```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Heart,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { useUIStore } from "@/stores/ui-store";
import { cn } from "@/lib/utils/cn";

const PRIMARY_NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/explore", label: "Explore", icon: Compass },
];

const LIBRARY_NAV = [
  { href: "/library", label: "Your library", icon: Library },
  { href: "/liked", label: "Liked songs", icon: Heart },
];

export function Sidebar() {
  const pathname = usePathname();
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);

  return (
    <aside
      aria-label="Primary sidebar"
      className={cn(
        "hidden md:sticky md:top-0 md:flex md:h-dvh md:flex-col shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-rail)] p-4 md:pb-[100px] transition-[width] duration-200 ease-[var(--ease-mussy)]",
        collapsed ? "w-[72px]" : "w-[240px]",
      )}
    >
      <div className="flex h-9 items-center justify-between gap-2">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo compact={collapsed} />
        </Link>
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="mussy-focus-ring flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          {collapsed ? (
            <PanelLeftOpen size={16} strokeWidth={1.5} />
          ) : (
            <PanelLeftClose size={16} strokeWidth={1.5} />
          )}
        </button>
      </div>

      <nav className="mt-6 flex flex-col gap-1" aria-label="Discover navigation">
        {!collapsed && (
          <span className="px-2 pb-1 text-[12px] font-normal text-[var(--text-muted)]">
            Discover
          </span>
        )}
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "mussy-focus-ring flex h-9 items-center gap-2.5 rounded-[8px] px-2 text-[14px] transition-colors duration-150",
                active
                  ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
              )}
            >
              <span className="flex w-5 shrink-0 items-center justify-center">
                <Icon
                  size={16}
                  strokeWidth={1.5}
                  className={active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}
                />
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <nav className="mt-6 flex flex-col gap-1" aria-label="Library navigation">
        {!collapsed && (
          <span className="px-2 pb-1 text-[12px] font-normal text-[var(--text-muted)]">
            Library
          </span>
        )}
        {LIBRARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "mussy-focus-ring flex h-9 items-center gap-2.5 rounded-[8px] px-2 text-[14px] transition-colors duration-150",
                active
                  ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-medium border border-[var(--border-hairline)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]",
              )}
            >
              <span className="flex w-5 shrink-0 items-center justify-center">
                <Icon
                  size={16}
                  strokeWidth={1.5}
                  className={active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}
                />
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
```

Create `src/components/layout/TopBar.tsx`:
```tsx
"use client";

import Link from "next/link";
import { Moon, Search, Sun, User } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { Button } from "@/components/ui/Button";
import { useUIStore } from "@/stores/ui-store";

export function TopBar() {
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 md:px-6 lg:px-8">
      <div className="flex items-center gap-3 md:hidden">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
      </div>

      <Link
        href="/search"
        className="mussy-focus-ring hidden md:flex h-9 w-full max-w-sm items-center gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-[13px] text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-secondary)]"
      >
        <Search size={16} strokeWidth={1.5} />
        <span>Search tracks, artists, albums</span>
      </Link>

      <div className="flex items-center gap-2">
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

        <Link
          href="/settings/profile"
          aria-label="Profile settings"
          className="mussy-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          <User size={16} strokeWidth={1.5} />
        </Link>

        <Link
          href="/login"
          className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-3.5 text-[13px] font-medium text-[var(--cta-primary-ink)] transition-opacity duration-150 hover:opacity-90"
        >
          Sign in
        </Link>
      </div>
    </header>
  );
}
```

Create `src/components/layout/RightPanel.tsx`:
```tsx
"use client";

import { Disc3, ListMusic, Mic2, X } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";
import { useUIStore } from "@/stores/ui-store";
import type { RightPanelTab } from "@/types/navigation";
import { cn } from "@/lib/utils/cn";

const TABS: Array<{ id: RightPanelTab; label: string }> = [
  { id: "now-playing", label: "Now playing" },
  { id: "queue", label: "Queue" },
  { id: "lyrics", label: "Lyrics" },
  { id: "artist", label: "Artist" },
];

export function RightPanel() {
  const open = useUIStore((s) => s.rightPanelOpen);
  const activeTab = useUIStore((s) => s.rightPanelTab);
  const setOpen = useUIStore((s) => s.setRightPanelOpen);
  const openTab = useUIStore((s) => s.openRightPanelTab);

  if (!open) {
    return null;
  }

  return (
    <aside
      aria-label="Context panel"
      className="fixed inset-x-0 top-16 bottom-[120px] z-20 flex flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-rail)] p-4 md:sticky md:top-0 md:inset-auto md:z-auto md:h-dvh md:w-[320px] md:shrink-0 md:pb-[100px]"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => openTab(tab.id)}
                className={cn(
                  "mussy-focus-ring rounded-[6px] px-2.5 py-1 text-[12px] font-medium whitespace-nowrap transition-colors duration-150",
                  selected
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close context panel"
          className="mussy-focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>

      <div className="mt-4 flex-1 overflow-y-auto">
        {activeTab === "queue" && (
          <StateCard
            icon={ListMusic}
            title="Queue is empty"
            description="Tracks you play or add next will appear here in Phase 3."
          />
        )}
        {activeTab === "lyrics" && (
          <StateCard
            icon={Mic2}
            title="No synchronized lyrics"
            description="Select a track with LRC or plain lyrics to follow along."
          />
        )}
        {(activeTab === "now-playing" || activeTab === "artist") && (
          <StateCard
            icon={Disc3}
            title="No active track"
            description="Playback details and artist credits appear here when audio starts."
          />
        )}
      </div>
    </aside>
  );
}
```

Create `src/components/layout/PlayerDock.tsx`:
```tsx
"use client";

import { Disc3, ListMusic, Mic2 } from "lucide-react";
import { useUIStore } from "@/stores/ui-store";
import { formatDuration } from "@/lib/utils/format-duration";
import { cn } from "@/lib/utils/cn";

export function PlayerDock() {
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const rightPanelTab = useUIStore((s) => s.rightPanelTab);
  const toggleRightPanelTab = useUIStore((s) => s.toggleRightPanelTab);

  return (
    <div
      role="region"
      aria-label="Playback dock"
      className="fixed right-0 bottom-14 left-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-rail)] md:bottom-0"
    >
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:h-[84px] md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] md:h-12 md:w-12">
            <Disc3 size={18} strokeWidth={1.5} className="text-[var(--text-muted)]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
              Ready for playback
            </p>
            <p className="truncate text-[12px] text-[var(--text-muted)]">
              Audio engine activates in Phase 3
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-3">
          <span className="font-mono-time text-[12px] text-[var(--text-muted)]">
            {formatDuration(0)} / {formatDuration(0)}
          </span>
          <div className="h-[2px] w-48 rounded-full bg-[var(--bg-raised)]" />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Toggle queue panel"
            onClick={() => toggleRightPanelTab("queue")}
            className={cn(
              "mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors duration-150",
              rightPanelOpen && rightPanelTab === "queue"
                ? "bg-[var(--bg-raised)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
            )}
          >
            <ListMusic size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Toggle lyrics panel"
            onClick={() => toggleRightPanelTab("lyrics")}
            className={cn(
              "mussy-focus-ring flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors duration-150",
              rightPanelOpen && rightPanelTab === "lyrics"
                ? "bg-[var(--bg-raised)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]",
            )}
          >
            <Mic2 size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
```

Create `src/components/layout/MobileBottomNav.tsx`:
```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library, Search, User } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const MOBILE_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/library", label: "Library", icon: Library },
  { href: "/settings/profile", label: "Profile", icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-40 flex h-14 items-center justify-around border-t border-[var(--border-hairline)] bg-[var(--bg-rail)] px-2 md:hidden"
    >
      {MOBILE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "mussy-focus-ring flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px]",
              active
                ? "text-[var(--text-primary)] font-medium"
                : "text-[var(--text-muted)]",
            )}
          >
            <Icon
              size={18}
              strokeWidth={1.5}
              className={active ? "text-[var(--accent)]" : undefined}
            />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
```

Create `src/components/layout/AppShell.tsx`:
```tsx
"use client";

import type { ReactNode } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { RightPanel } from "@/components/layout/RightPanel";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col pb-32 md:pb-[84px]">
        <TopBar />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 lg:px-8">
          {children}
        </main>
      </div>
      <RightPanel />
      <MobileBottomNav />
    </div>
  );
}
```

Create `src/app/layout.tsx`:
```tsx
import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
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
          {children}
          <PlayerDock />
        </ToastProvider>
      </body>
    </html>
  );
}
```

Create `src/app/(app)/layout.tsx`:
```tsx
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";

export default function MainAppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
```

Create foundation route pages (`src/app/(app)/page.tsx`, `search/page.tsx`, `explore/page.tsx`, `library/page.tsx`, `liked/page.tsx`, `settings/profile/page.tsx`, `src/app/(auth)/login/page.tsx`) — each concise, honest, zero fake data:

Create `src/app/(app)/page.tsx`:
```tsx
import { Disc3 } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function HomePage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Listen
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Foundation shell ready for Phase 2 catalog and Phase 3 audio playback
        </p>
      </div>

      <StateCard
        icon={Disc3}
        title="Catalog not connected yet"
        description="Connect Supabase schema and seed tracks in Phase 2 to load releases, personalized mixes, and charts."
      />
    </section>
  );
}
```

Create `src/app/(app)/search/page.tsx`:
```tsx
import { Search } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function SearchPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Search
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Real-time catalog search activates once the database is wired in Phase 2 and Phase 4
        </p>
      </div>
      <StateCard
        icon={Search}
        title="Search index pending"
        description="PostgreSQL trigram and full-text search endpoints connect here in Phase 4."
      />
    </section>
  );
}
```

Create `src/app/(app)/explore/page.tsx`:
```tsx
import { Compass } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function ExplorePage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Explore
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Genres, moods, and charts
        </p>
      </div>
      <StateCard
        icon={Compass}
        title="Genres and charts pending"
        description="Curated moods and genre taxonomy populate after Phase 2 seeding."
      />
    </section>
  );
}
```

Create `src/app/(app)/library/page.tsx`:
```tsx
import { Library } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function LibraryPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Your library
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Saved playlists, albums, followed artists, and history
        </p>
      </div>
      <StateCard
        icon={Library}
        title="Library sync activates in Phase 2"
        description="Sign in once authentication is connected to view synced collections."
      />
    </section>
  );
}
```

Create `src/app/(app)/liked/page.tsx`:
```tsx
import { Heart } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function LikedSongsPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Liked songs
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Tracks you mark as favorites
        </p>
      </div>
      <StateCard
        icon={Heart}
        title="No liked tracks yet"
        description="Liked tracks sync across devices after Phase 2 and Phase 5 wiring."
      />
    </section>
  );
}
```

Create `src/app/(app)/settings/profile/page.tsx`:
```tsx
import { User } from "lucide-react";
import { StateCard } from "@/components/ui/StateCard";

export default function ProfileSettingsPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
          Profile settings
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Display name, username, avatar, and listening preferences
        </p>
      </div>
      <StateCard
        icon={User}
        title="Account controls connect in Phase 2"
        description="Profile editing and avatar upload wire to Supabase Auth and Storage in Phase 2."
      />
    </section>
  );
}
```

Create `src/app/(auth)/login/page.tsx`:
```tsx
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { MussyLogo } from "@/components/brand/MussyLogo";
import { StateCard } from "@/components/ui/StateCard";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 pb-24">
      <div className="flex items-center justify-between">
        <Link href="/" className="mussy-focus-ring rounded-[8px]">
          <MussyLogo />
        </Link>
        <Link
          href="/"
          className="mussy-focus-ring rounded-[8px] px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          Back to app
        </Link>
      </div>

      <StateCard
        icon={KeyRound}
        title="Authentication activates in Phase 2"
        description="Email sign-in, password reset, verification, and Google OAuth will be connected in Phase 2."
      />
    </main>
  );
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- tests/components/app-shell.test.tsx`
Expected: PASS.

---

### Task 6: Phase 1 Verification Gate

- [ ] **Step 1: Run full automated checks**

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
Expected: All 4 commands exit with code `0`, zero TypeScript errors, zero ESLint errors, all tests passing.

- [ ] **Step 2: Visual & Responsive Runtime Verification**

Start dev server (`npm run dev`), inspect `http://localhost:3000` at Desktop (`1440×900`), Tablet (`834×1194`), and Mobile (`390×844`):
- Verify zero console/hydration errors.
- Verify Sidebar collapses cleanly on desktop, Mobile Bottom Nav shows 4 tabs above `PlayerDock`, Right Panel opens/closes cleanly via Queue/Lyrics buttons, Theme toggle switches between Dark Graphite and Light mode cleanly, and zero horizontal overflow occurs at any breakpoint.
