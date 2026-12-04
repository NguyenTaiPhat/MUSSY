import type { ExtendedSourceProvider, PlayerTrack } from "@/types/player";
import type { LicenseTypeDb } from "@/types/database";

const SOURCE_LABELS: Record<ExtendedSourceProvider, string> = {
  cc0_seed: "CC0 Sample",
  admin_upload: "Mussy Catalog",
  jamendo: "Jamendo",
  audius: "Audius",
  archive_org: "Internet Archive",
  youtube_embed: "YouTube",
  deezer: "Deezer · 30s",
  itunes: "iTunes · 30s",
  direct_url: "Direct Link",
  local: "Local Audio",
};

const LICENSE_LABELS: Record<LicenseTypeDb, string> = {
  cc0: "CC0 Public Domain",
  cc_by: "Creative Commons BY",
  cc_by_sa: "Creative Commons BY-SA",
  public_domain: "Public Domain",
  owned: "Original Catalog",
  licensed: "Licensed Stream",
  youtube_official: "Official YouTube Embedded Player",
};

export function getSourceBadgeLabel(sourceProvider: ExtendedSourceProvider): string {
  return SOURCE_LABELS[sourceProvider] ?? "Catalog";
}

export function getTrackAttributionText(track: PlayerTrack): string {
  if (track.licenseAttribution && track.licenseAttribution.trim().length > 0) {
    return track.licenseAttribution.trim();
  }
  const license = LICENSE_LABELS[track.licenseType] ?? "Licensed";
  const source = getSourceBadgeLabel(track.sourceProvider);
  return `${license} · ${source}`;
}
