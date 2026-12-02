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
