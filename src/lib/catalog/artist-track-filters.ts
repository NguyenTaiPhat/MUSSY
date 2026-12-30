import type { PlayerTrack } from "@/types/player";

export type ArtistTrackCategory = "all" | "solo" | "collabs";

export type ArtistTrackSortBy =
  | "popular"
  | "views_desc"
  | "views_asc"
  | "release_desc"
  | "release_asc"
  | "duration_desc"
  | "duration_asc"
  | "title_asc";

export type ArtistDurationBucket = "all" | "short" | "medium" | "long";

export interface ArtistTrackFilterState {
  category: ArtistTrackCategory;
  sortBy: ArtistTrackSortBy;
  year: string; // "all" | "unknown" | "YYYY"
  durationBucket: ArtistDurationBucket;
  likedOnly: boolean;
  query: string;
}

export const DEFAULT_ARTIST_TRACK_FILTER_STATE: ArtistTrackFilterState = {
  category: "all",
  sortBy: "popular",
  year: "all",
  durationBucket: "all",
  likedOnly: false,
  query: "",
};

const SAFE_YEAR_RE = /\b((?:19|20)\d{2})\b/;
const ISO_DATE_RE = /^((?:19|20)\d{2})(?:-(\d{2})(?:-(\d{2}))?)?/;

export function normalizeArtistSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function isCollaborationTrack(
  track: PlayerTrack,
  artistName: string,
): boolean {
  const titleLower = track.title.toLowerCase();
  if (
    /\b(ft\.?|feat\.?|featuring)\b/i.test(titleLower) ||
    titleLower.includes("cùng với") ||
    /\s+x\s+/i.test(titleLower)
  ) {
    return true;
  }

  const normalizedArtist = normalizeArtistSearchText(artistName);

  const checkArtistCredit = (value: string | null | undefined): boolean => {
    const trimmed = (value ?? "").trim();
    if (!trimmed) return false;
    const normalizedVal = normalizeArtistSearchText(trimmed);
    if (normalizedArtist && normalizedVal === normalizedArtist) return false;
    if (
      /\b(ft\.?|feat\.?|featuring)\b/i.test(trimmed) ||
      trimmed.toLowerCase().includes("cùng với") ||
      /\s+(và|and|with|&|x)\s+/i.test(trimmed) ||
      trimmed.includes(",")
    ) {
      return true;
    }
    return false;
  };

  if (checkArtistCredit(track.artistName)) {
    return true;
  }
  if (checkArtistCredit(track.albumTitle)) {
    return true;
  }
  return false;
}

function parseLocaleDecimalNumber(
  rawNum: string,
  hasUnitSuffix: boolean,
): number | null {
  const cleaned = rawNum.trim().replace(/\s+/g, "");
  if (!cleaned) return null;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // European / Vietnamese style: 1.234,5 -> 1234.5
      const normalized = cleaned.replace(/\./g, "").replace(",", ".");
      const n = Number(normalized);
      return Number.isFinite(n) ? n : null;
    }
    // English style: 1,234.5 -> 1234.5
    const normalized = cleaned.replace(/,/g, "");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  if (hasComma) {
    const parts = cleaned.split(",");
    if (parts.length > 2) {
      // Thousands grouping: 1,234,567
      const n = Number(parts.join(""));
      return Number.isFinite(n) ? n : null;
    }
    const [whole, frac] = parts as [string, string];
    if (!hasUnitSuffix && frac.length === 3 && whole.length >= 1) {
      // e.g. "12,345 views" -> thousands separator
      const n = Number(`${whole}${frac}`);
      return Number.isFinite(n) ? n : null;
    }
    // e.g. "1,2 Tr" or "1,5M" -> decimal comma
    const n = Number(`${whole}.${frac}`);
    return Number.isFinite(n) ? n : null;
  }

  if (hasDot) {
    const parts = cleaned.split(".");
    if (parts.length > 2) {
      // Vietnamese thousands grouping: 1.234.567
      const n = Number(parts.join(""));
      return Number.isFinite(n) ? n : null;
    }
    const [whole, frac] = parts as [string, string];
    if (!hasUnitSuffix && frac.length === 3 && whole.length >= 1) {
      // e.g. "12.345 lượt xem" -> Vietnamese thousands separator
      const n = Number(`${whole}${frac}`);
      return Number.isFinite(n) ? n : null;
    }
    // e.g. "1.2M" or "4.5K" -> decimal dot
    const n = Number(`${whole}.${frac}`);
    return Number.isFinite(n) ? n : null;
  }

  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parses YouTube Music play/view count strings in English or Vietnamese.
 * Examples: "1.2B plays", "45M views", "820K plays", "12,345 views",
 * "1,2 Tr lượt phát", "450 N lượt xem", "1,5 T lượt xem", "12.345 lượt phát".
 */
export function parsePlayCountText(
  text: string | null | undefined,
): number | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const hasPlayContext =
    /\b(plays?|views?|streams?|listens?)\b/i.test(lower) ||
    /lượt\s*(?:phát|xem|nghe)/i.test(lower);

  // Match number + optional unit suffix (Vietnamese: Tỷ/Ty/Triệu/Trieu/Tr/Nghìn/Ngin/N; English: B/M/K)
  const match =
    /(\d[\d.,]*)\s*(tỷ|ty|triệu|trieu|nghìn|nghin|ngàn|ngan|tr|b|m|k|n|t)?(?=\s|$|\b|lượt)/iu.exec(
      lower,
    );
  if (!match) return null;

  const rawNum = match[1];
  if (!rawNum) return null;
  const suffix = (match[2] ?? "").toLowerCase();

  // Reject bare 4-digit years like "2024" unless play/view context or unit suffix is present
  if (!suffix && !hasPlayContext) {
    if (/^(?:19|20)\d{2}$/.test(rawNum)) {
      return null;
    }
    if (!/^[\d.,]+$/.test(trimmed)) {
      return null;
    }
  }

  let multiplier = 1;
  switch (suffix) {
    case "k":
    case "n":
    case "nghìn":
    case "nghin":
    case "ngàn":
    case "ngan":
      multiplier = 1_000;
      break;
    case "m":
    case "tr":
    case "triệu":
    case "trieu":
      multiplier = 1_000_000;
      break;
    case "b":
    case "t":
    case "tỷ":
    case "ty":
      multiplier = 1_000_000_000;
      break;
    default:
      multiplier = 1;
      break;
  }

  const base = parseLocaleDecimalNumber(rawNum, suffix.length > 0);
  if (base === null || base < 0) return null;

  const result = Math.round(base * multiplier);
  return Number.isFinite(result) && result >= 0 ? result : null;
}

export function getTrackPlayCount(track: PlayerTrack): number | null {
  if (
    typeof track.playCount === "number" &&
    Number.isFinite(track.playCount) &&
    track.playCount >= 0
  ) {
    return Math.round(track.playCount);
  }
  return parsePlayCountText(track.playCountText);
}

function formatCompactDecimal(value: number, lang: "vi" | "en"): string {
  const rounded =
    value >= 100
      ? Math.round(value).toString()
      : value >= 10
        ? value.toFixed(1).replace(/\.0$/, "")
        : value.toFixed(1).replace(/\.0$/, "");
  return lang === "vi" ? rounded.replace(".", ",") : rounded;
}

export function formatPlayCount(
  count: number | null | undefined,
  rawText: string | null | undefined,
  lang: "vi" | "en",
): string | null {
  const resolved =
    typeof count === "number" && Number.isFinite(count) && count >= 0
      ? Math.round(count)
      : parsePlayCountText(rawText);

  if (resolved !== null) {
    if (resolved >= 1_000_000_000) {
      const scaled = formatCompactDecimal(resolved / 1_000_000_000, lang);
      return lang === "vi" ? `${scaled} T` : `${scaled}B`;
    }
    if (resolved >= 1_000_000) {
      const scaled = formatCompactDecimal(resolved / 1_000_000, lang);
      return lang === "vi" ? `${scaled} Tr` : `${scaled}M`;
    }
    if (resolved >= 1_000) {
      const scaled = formatCompactDecimal(resolved / 1_000, lang);
      return lang === "vi" ? `${scaled} N` : `${scaled}K`;
    }
    return resolved.toString();
  }

  const trimmedRaw = typeof rawText === "string" ? rawText.trim() : "";
  return trimmedRaw || null;
}

export function getTrackReleaseYear(track: PlayerTrack): string | null {
  if (typeof track.releaseDate === "string" && track.releaseDate.trim()) {
    const isoMatch = ISO_DATE_RE.exec(track.releaseDate.trim());
    if (isoMatch?.[1]) {
      return isoMatch[1];
    }
  }
  if (typeof track.releaseYear === "string" && track.releaseYear.trim()) {
    const yrMatch = SAFE_YEAR_RE.exec(track.releaseYear.trim());
    if (yrMatch?.[1]) {
      return yrMatch[1];
    }
  }
  return null;
}

/**
 * Returns a UTC epoch timestamp in milliseconds representing a track's release date/year,
 * or null if neither `releaseDate` nor `releaseYear` is available/valid.
 */
export function getTrackReleaseTimestamp(track: PlayerTrack): number | null {
  if (typeof track.releaseDate === "string" && track.releaseDate.trim()) {
    const trimmed = track.releaseDate.trim();
    const isoMatch = ISO_DATE_RE.exec(trimmed);
    if (isoMatch?.[1]) {
      const year = Number.parseInt(isoMatch[1], 10);
      const month = isoMatch[2] ? Number.parseInt(isoMatch[2], 10) : 1;
      const day = isoMatch[3] ? Number.parseInt(isoMatch[3], 10) : 1;
      if (
        year >= 1900 &&
        year <= 2099 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31
      ) {
        return Date.UTC(year, month - 1, day);
      }
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  if (typeof track.releaseYear === "string" && track.releaseYear.trim()) {
    const yrMatch = SAFE_YEAR_RE.exec(track.releaseYear.trim());
    if (yrMatch?.[1]) {
      const year = Number.parseInt(yrMatch[1], 10);
      if (year >= 1900 && year <= 2099) {
        return Date.UTC(year, 0, 1);
      }
    }
  }

  return null;
}

export function extractAvailableYears(tracks: PlayerTrack[]): string[] {
  const years = new Set<string>();
  for (const track of tracks) {
    const yr = getTrackReleaseYear(track);
    if (yr) {
      years.add(yr);
    }
  }
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

/**
 * Counts active non-default filter/sort selections excluding `category` and `query`.
 */
export function countActiveArtistFilters(
  state: ArtistTrackFilterState,
): number {
  let count = 0;
  if (state.sortBy !== "popular") count += 1;
  if (state.year !== "all") count += 1;
  if (state.durationBucket !== "all") count += 1;
  if (state.likedOnly) count += 1;
  return count;
}

function matchesDurationBucket(
  durationSec: number,
  bucket: ArtistDurationBucket,
): boolean {
  if (bucket === "all") return true;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return false;
  if (bucket === "short") return durationSec < 180;
  if (bucket === "medium") return durationSec >= 180 && durationSec <= 300;
  return durationSec > 300;
}

export function filterAndSortArtistTracks(
  tracks: PlayerTrack[],
  artistName: string,
  state: ArtistTrackFilterState,
  likedIds?: ReadonlySet<string>,
): PlayerTrack[] {
  const normalizedQuery = normalizeArtistSearchText(state.query);

  const indexed: Array<{ track: PlayerTrack; origIdx: number }> = [];

  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i]!;

    // 1. Category (all / solo / collabs)
    if (state.category !== "all") {
      const isCollab = isCollaborationTrack(track, artistName);
      if (state.category === "solo" && isCollab) continue;
      if (state.category === "collabs" && !isCollab) continue;
    }

    // 2. Year filter
    if (state.year !== "all") {
      const yr = getTrackReleaseYear(track);
      if (state.year === "unknown") {
        if (yr !== null) continue;
      } else if (yr !== state.year) {
        continue;
      }
    }

    // 3. Duration bucket
    if (!matchesDurationBucket(track.durationSec, state.durationBucket)) {
      continue;
    }

    // 4. Liked only
    if (state.likedOnly) {
      if (!likedIds || !likedIds.has(track.id)) continue;
    }

    // 5. Search query (accent-insensitive across title, album, artist, releaseYear)
    if (normalizedQuery) {
      const haystack = normalizeArtistSearchText(
        `${track.title} ${track.albumTitle ?? ""} ${track.artistName} ${track.releaseYear ?? ""}`,
      );
      if (!haystack.includes(normalizedQuery)) continue;
    }

    indexed.push({ track, origIdx: i });
  }

  if (state.sortBy === "popular") {
    return indexed.map((entry) => entry.track);
  }

  const compareNullableNumbers = (
    a: number | null,
    b: number | null,
    direction: "asc" | "desc",
    origA: number,
    origB: number,
  ): number => {
    const aMissing = a === null;
    const bMissing = b === null;
    if (aMissing && bMissing) return origA - origB;
    if (aMissing) return 1; // Missing always sorts to the bottom
    if (bMissing) return -1;
    if (a !== b) {
      return direction === "desc" ? b - a : a - b;
    }
    return origA - origB;
  };

  indexed.sort((left, right) => {
    switch (state.sortBy) {
      case "views_desc":
        return compareNullableNumbers(
          getTrackPlayCount(left.track),
          getTrackPlayCount(right.track),
          "desc",
          left.origIdx,
          right.origIdx,
        );
      case "views_asc":
        return compareNullableNumbers(
          getTrackPlayCount(left.track),
          getTrackPlayCount(right.track),
          "asc",
          left.origIdx,
          right.origIdx,
        );
      case "release_desc":
        return compareNullableNumbers(
          getTrackReleaseTimestamp(left.track),
          getTrackReleaseTimestamp(right.track),
          "desc",
          left.origIdx,
          right.origIdx,
        );
      case "release_asc":
        return compareNullableNumbers(
          getTrackReleaseTimestamp(left.track),
          getTrackReleaseTimestamp(right.track),
          "asc",
          left.origIdx,
          right.origIdx,
        );
      case "duration_desc": {
        const dA =
          Number.isFinite(left.track.durationSec) && left.track.durationSec > 0
            ? left.track.durationSec
            : null;
        const dB =
          Number.isFinite(right.track.durationSec) && right.track.durationSec > 0
            ? right.track.durationSec
            : null;
        return compareNullableNumbers(dA, dB, "desc", left.origIdx, right.origIdx);
      }
      case "duration_asc": {
        const dA =
          Number.isFinite(left.track.durationSec) && left.track.durationSec > 0
            ? left.track.durationSec
            : null;
        const dB =
          Number.isFinite(right.track.durationSec) && right.track.durationSec > 0
            ? right.track.durationSec
            : null;
        return compareNullableNumbers(dA, dB, "asc", left.origIdx, right.origIdx);
      }
      case "title_asc": {
        const cmp = left.track.title.localeCompare(right.track.title, "vi", {
          sensitivity: "base",
          numeric: true,
        });
        return cmp !== 0 ? cmp : left.origIdx - right.origIdx;
      }
      default:
        return left.origIdx - right.origIdx;
    }
  });

  return indexed.map((entry) => entry.track);
}
