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
