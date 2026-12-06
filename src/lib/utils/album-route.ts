import type { PlayerTrack } from "@/types/player";

export type AlbumReleaseType = "album" | "ep" | "single";

export interface AlbumRouteInput {
  id?: string | null;
  browseId?: string | null;
  playlistId?: string | null;
  title: string;
  artistName?: string | null;
  artistId?: string | null;
  coverUrl?: string | null;
  year?: string | null;
  type?: AlbumReleaseType | null;
  tracks?: PlayerTrack[];
}

const PRELOADED_ALBUM_TRACKS_CACHE = new Map<string, PlayerTrack[]>();

export function normalizeAlbumMatchKey(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Computes a deterministic key used both for route identity and SavedAlbum matching.
 */
export function getCanonicalAlbumKey(input: {
  id?: string | null;
  browseId?: string | null;
  playlistId?: string | null;
  title: string;
  artistName?: string | null;
}): string {
  const explicitBrowse = input.browseId?.trim();
  if (explicitBrowse && (explicitBrowse.startsWith("MPRE") || explicitBrowse.startsWith("VL"))) {
    return explicitBrowse;
  }
  const explicitPlaylist = input.playlistId?.trim();
  if (explicitPlaylist) {
    return explicitPlaylist;
  }
  const explicitId = input.id?.trim();
  if (explicitId && explicitId !== input.title.trim()) {
    return explicitId;
  }
  const normArtist = normalizeAlbumMatchKey(input.artistName);
  const normTitle = normalizeAlbumMatchKey(input.title);
  if (normArtist && normTitle) {
    return `${normArtist}--${normTitle}`;
  }
  return normTitle || "album";
}

export function cacheAlbumTracks(albumKey: string, tracks: PlayerTrack[]): void {
  if (!albumKey || tracks.length === 0) return;
  PRELOADED_ALBUM_TRACKS_CACHE.set(albumKey, tracks);
}

export function getCachedAlbumTracks(albumKey: string): PlayerTrack[] | null {
  if (!albumKey) return null;
  return PRELOADED_ALBUM_TRACKS_CACHE.get(albumKey) ?? null;
}

export function buildAlbumHref(input: AlbumRouteInput): string {
  const canonicalKey = getCanonicalAlbumKey(input);
  if (input.tracks && input.tracks.length > 0) {
    cacheAlbumTracks(canonicalKey, input.tracks);
  }

  const params = new URLSearchParams();
  params.set("title", input.title);
  if (input.artistName?.trim()) params.set("artist", input.artistName.trim());
  if (input.artistId?.trim()) params.set("artistId", input.artistId.trim());
  if (input.browseId?.trim()) params.set("browseId", input.browseId.trim());
  if (input.playlistId?.trim()) params.set("playlistId", input.playlistId.trim());
  if (input.coverUrl?.trim()) params.set("cover", input.coverUrl.trim());
  if (input.year?.trim()) params.set("year", input.year.trim());
  if (input.type) params.set("type", input.type);

  const queryString = params.toString();
  return `/album/${encodeURIComponent(canonicalKey)}${queryString ? `?${queryString}` : ""}`;
}
