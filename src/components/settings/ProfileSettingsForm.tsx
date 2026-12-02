"use client";

import { Link } from "@/lib/router";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Upload, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StateCard } from "@/components/ui/StateCard";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuthStore } from "@/stores/auth-store";
import { useTranslation } from "@/stores/language-store";
import type { ProfilesRow } from "@/types/database";

export function ProfileSettingsForm() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);
  const { toast } = useToast();

  const [draftDisplayName, setDraftDisplayName] = useState<string | null>(null);
  const [draftUsername, setDraftUsername] = useState<string | null>(null);
  const [draftBio, setDraftBio] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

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
          title={t.signInToManageProfile}
          description={t.signInToManageProfileDesc}
        />
        <Link
          href="/login?next=/settings/profile"
          className="mussy-focus-ring inline-flex h-9 items-center justify-center rounded-[8px] bg-[var(--cta-primary-bg)] px-4 text-[14px] font-medium text-[var(--cta-primary-ink)] transition-opacity duration-150 ease-[var(--ease-mussy)] hover:opacity-90"
        >
          {t.signIn}
        </Link>
      </div>
    );
  }

  const activeProfile = profile;
  const displayName = draftDisplayName ?? activeProfile.display_name;
  const username = draftUsername ?? activeProfile.username;
  const bio = draftBio ?? activeProfile.bio ?? "";

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/me/avatar", { method: "POST", body: form });
      const json = (await res.json()) as {
        data?: ProfilesRow | null;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({
          title: json.error?.message || "Avatar upload failed",
          tone: "negative",
        });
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
        data?: ProfilesRow | null;
        error?: { message?: string } | null;
      };
      if (!res.ok || !json.data) {
        toast({
          title: json.error?.message || "Unable to save profile",
          tone: "negative",
        });
      } else {
        setProfile(json.data);
        setDraftDisplayName(null);
        setDraftUsername(null);
        setDraftBio(null);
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
          {activeProfile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeProfile.avatar_url}
              alt={activeProfile.display_name}
              className="h-full w-full object-cover"
            />
          ) : (
            <User size={18} strokeWidth={1.5} className="text-[var(--text-muted)]" />
          )}
        </div>
        <div className="space-y-1">
          <p className="text-[14px] font-medium text-[var(--text-primary)]">
            {activeProfile.display_name}
          </p>
          <p className="font-mono-time text-[12px] text-[var(--text-muted)]">
            @{activeProfile.username}
          </p>
        </div>
        <label className="mussy-focus-ring ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 ease-[var(--ease-mussy)] hover:bg-[var(--bg-canvas)]">
          <Upload size={16} strokeWidth={1.5} />
          <span>{uploadingAvatar ? t.uploading : t.uploadAvatar}</span>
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
        <div className="space-y-2">
          <label
            htmlFor="profile-display"
            className="block text-[13px] text-[var(--text-secondary)]"
          >
            {t.displayName}
          </label>
          <input
            id="profile-display"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDraftDisplayName(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="profile-username"
            className="block text-[13px] text-[var(--text-secondary)]"
          >
            {t.username}
          </label>
          <input
            id="profile-username"
            type="text"
            required
            value={username}
            onChange={(e) => setDraftUsername(e.target.value)}
            className="mussy-focus-ring h-10 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="profile-bio"
            className="block text-[13px] text-[var(--text-secondary)]"
          >
            {t.bio}
          </label>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={400}
            value={bio}
            onChange={(e) => setDraftBio(e.target.value)}
            className="mussy-focus-ring w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] p-3 text-[14px] text-[var(--text-primary)]"
          />
        </div>

        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? t.saving : t.saveProfile}
        </Button>
      </form>
    </div>
  );
}
