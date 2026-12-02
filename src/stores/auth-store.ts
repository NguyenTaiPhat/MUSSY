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
        set({
          status: "unauthenticated",
          user: null,
          profile: null,
          preferences: null,
        });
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
      set({
        status: "unauthenticated",
        user: null,
        profile: null,
        preferences: null,
      });
      return null;
    }
  },
}));
