"use client";

import { Link } from "@/lib/router";
import { useRouter } from "@/lib/router";
import { useRef, useState, type FormEvent } from "react";
import { Download, Shield } from "lucide-react";
import { usePwaStore } from "@/components/pwa/PwaRegister";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";
import { useTranslation } from "@/stores/language-store";
import { usePlayerStore } from "@/stores/player-store";
import { useUIStore } from "@/stores/ui-store";
import type { UserPreferencesRow } from "@/types/database";

export function AccountSettingsPanel() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const preferences = useAuthStore((s) => s.preferences);
  const setPreferences = useAuthStore((s) => s.setPreferences);
  const clearSession = useAuthStore((s) => s.clearSession);

  const uiTheme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const storeCrossfade = usePlayerStore((s) => s.crossfadeSeconds);
  const setCrossfadeSeconds = usePlayerStore((s) => s.setCrossfadeSeconds);
  const storeGapless = usePlayerStore((s) => s.gaplessEnabled);
  const setGaplessEnabled = usePlayerStore((s) => s.setGaplessEnabled);
  const storeAutoplay = usePlayerStore((s) => s.autoplayEnabled);
  const setAutoplayEnabled = usePlayerStore((s) => s.setAutoplayEnabled);

  const { toast } = useToast();
  const { language, setLanguage, t } = useTranslation();
  const deferredPrompt = usePwaStore((s) => s.deferredPrompt);
  const isStandalone = usePwaStore((s) => s.isStandalone);
  const promptInstall = usePwaStore((s) => s.promptInstall);

  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [draftCrossfade, setDraftCrossfade] = useState<number | null>(null);
  const draftCrossfadeRef = useRef<number | null>(null);

  if (status === "loading") {
    return <Skeleton className="h-64 w-full" />;
  }

  const isAuthenticated = status === "authenticated" && Boolean(user && preferences);

  async function updatePrefs(patch: Record<string, unknown>) {
    if (!isAuthenticated) {
      if (patch.theme === "dark" || patch.theme === "light") {
        setTheme(patch.theme);
      }
      if (typeof patch.crossfade_seconds === "number") {
        setCrossfadeSeconds(patch.crossfade_seconds);
      }
      if (typeof patch.gapless_enabled === "boolean") {
        setGaplessEnabled(patch.gapless_enabled);
      }
      if (typeof patch.autoplay_enabled === "boolean") {
        setAutoplayEnabled(patch.autoplay_enabled);
      }
      toast({
        title: language === "vi" ? "Đã lưu cài đặt" : "Settings saved",
        tone: "positive",
      });
      return;
    }

    setSavingPrefs(true);
    try {
      const res = await fetch("/api/me/preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json()) as {
        data?: UserPreferencesRow | null;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({
          title: json.error?.message || "Unable to update preferences",
          tone: "negative",
        });
      } else {
        setPreferences(json.data);
        if (json.data.theme) setTheme(json.data.theme);
        const playerStore = usePlayerStore.getState();
        playerStore.setCrossfadeSeconds(json.data.crossfade_seconds);
        playerStore.setGaplessEnabled(json.data.gapless_enabled);
        playerStore.setAutoplayEnabled(json.data.autoplay_enabled);
        toast({ title: "Preferences updated", tone: "positive" });
      }
    } catch {
      toast({ title: "Network error updating preferences", tone: "negative" });
    } finally {
      setSavingPrefs(false);
    }
  }

  const activeTheme = isAuthenticated && preferences ? preferences.theme : uiTheme;
  const currentCrossfade =
    isAuthenticated && preferences ? preferences.crossfade_seconds : storeCrossfade;
  const displayedCrossfade = draftCrossfade ?? currentCrossfade;
  const activeGapless =
    isAuthenticated && preferences ? preferences.gapless_enabled : storeGapless;
  const activeAutoplay =
    isAuthenticated && preferences ? preferences.autoplay_enabled : storeAutoplay;

  function commitCrossfadeDraft() {
    const pending = draftCrossfadeRef.current;
    if (pending === null) return;
    draftCrossfadeRef.current = null;
    setDraftCrossfade(null);
    if (!isAuthenticated || pending !== preferences?.crossfade_seconds) {
      void updatePrefs({ crossfade_seconds: pending });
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
        toast({
          title: json.error?.message || "Password update failed",
          tone: "negative",
        });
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
      {/* Language Preference (Always available without profile) */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
          {t.displayLanguage}
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-[14px] text-[var(--text-primary)]">{t.displayLanguage}</p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {t.displayLanguageDesc}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={language === "vi" ? "primary" : "secondary"}
              size="sm"
              onClick={() => {
                setLanguage("vi");
                toast({
                  title: "Đã chuyển sang Tiếng Việt (Gợi ý nhạc Việt)",
                  tone: "positive",
                });
              }}
            >
              Tiếng Việt
            </Button>
            <Button
              variant={language === "en" ? "primary" : "secondary"}
              size="sm"
              onClick={() => {
                setLanguage("en");
                toast({
                  title: "Language switched to English (Global hits)",
                  tone: "positive",
                });
              }}
            >
              English
            </Button>
          </div>
        </div>
      </div>

      {/* Playback & Appearance Preferences (Works for both guests and signed-in users) */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
        <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
          {t.playbackPreferences}
        </h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] text-[var(--text-primary)]">{t.themeLabel}</p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {t.themeDesc}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={activeTheme === "dark" ? "primary" : "secondary"}
              size="sm"
              disabled={savingPrefs}
              onClick={() => void updatePrefs({ theme: "dark" })}
            >
              {t.dark}
            </Button>
            <Button
              variant={activeTheme === "light" ? "primary" : "secondary"}
              size="sm"
              disabled={savingPrefs}
              onClick={() => void updatePrefs({ theme: "light" })}
            >
              {t.light}
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] text-[var(--text-primary)]">
              {t.crossfadeDuration}
            </p>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {t.crossfadeDesc}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <input
              aria-label="Crossfade seconds"
              type="range"
              min={0}
              max={12}
              step={1}
              value={displayedCrossfade}
              onChange={(e) => {
                const next = Number(e.target.value);
                draftCrossfadeRef.current = next;
                setDraftCrossfade(next);
                usePlayerStore.getState().setCrossfadeSeconds(next);
              }}
              onPointerUp={commitCrossfadeDraft}
              onMouseUp={commitCrossfadeDraft}
              onTouchEnd={commitCrossfadeDraft}
              onKeyUp={commitCrossfadeDraft}
              onBlur={commitCrossfadeDraft}
              className="accent-[var(--accent)]"
            />
            <span className="font-mono-time w-8 text-right text-[13px] text-[var(--text-primary)]">
              {displayedCrossfade}s
            </span>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="text-[14px] text-[var(--text-primary)]">
            {t.gaplessPlayback}
          </span>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              checked={activeGapless}
              disabled={savingPrefs}
              onChange={(e) =>
                void updatePrefs({ gapless_enabled: e.target.checked })
              }
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="h-6 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] transition-colors duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] peer-disabled:opacity-50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-[var(--duration-fast)] ease-[var(--ease-bounce)] peer-checked:translate-x-4"
            />
          </span>
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span className="text-[14px] text-[var(--text-primary)]">
            {t.autoplaySimilar}
          </span>
          <span className="relative inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              checked={activeAutoplay}
              disabled={savingPrefs}
              onChange={(e) =>
                void updatePrefs({ autoplay_enabled: e.target.checked })
              }
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="h-6 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-raised)] transition-colors duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] peer-disabled:opacity-50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-[var(--duration-fast)] ease-[var(--ease-bounce)] peer-checked:translate-x-4"
            />
          </span>
        </label>
      </div>

      {deferredPrompt && !isStandalone ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
          <div>
            <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
              {language === "vi" ? "Ứng dụng Mussy" : "Mussy App"}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {language === "vi"
                ? "Cài đặt Mussy lên màn hình chính để mở nhanh như ứng dụng riêng"
                : "Install Mussy to your device for quick standalone launch"}
            </p>
          </div>
          <Button
            variant="accent"
            size="sm"
            onClick={() => void promptInstall()}
          >
            <Download size={15} strokeWidth={1.75} />
            <span>{language === "vi" ? "Cài app" : "Install app"}</span>
          </Button>
        </div>
      ) : null}

      {/* Account & Security (Authenticated) OR Optional Sign-in Prompt */}
      {isAuthenticated && user ? (
        <>
          <div className="space-y-3 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-medium text-[var(--text-primary)]">
                  {user.email}
                </p>
                <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
                  {t.roleLabel}: {user.role} ·{" "}
                  {user.emailVerifiedAt ? t.verified : t.verificationPending}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={handleSignOut}>
                {t.signOut}
              </Button>
            </div>
          </div>

          <form
            onSubmit={handlePasswordUpdate}
            className="space-y-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6"
          >
            <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
              {t.changePassword}
            </h2>
            <input
              aria-label="New password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t.min8Chars}
              className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
            />
            <Button type="submit" variant="primary" disabled={updatingPassword}>
              {updatingPassword ? t.updating : t.updatePassword}
            </Button>
          </form>
        </>
      ) : (
        <div className="space-y-4">
          <StateCard
            icon={Shield}
            title={t.signInToManageAccount}
            description={t.signInToManageAccountDesc}
          />
          <Link
            href="/login?next=/settings/account"
            className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[14px] font-medium text-[var(--cta-primary-ink)] transition-opacity duration-150 ease-[var(--ease-mussy)] hover:opacity-90"
          >
            {t.signIn}
          </Link>
        </div>
      )}
    </div>
  );
}
