/**
 * Parses and formats multi-artist collaboration credits so Vietnamese/English
 * connectors ("và", "cùng với", "với", "feat.", "&", "x") normalize cleanly to
 * "ft." and every individual artist becomes clickable to open their profile.
 */

const COLLAB_SPLIT_RE =
  /\s*(?:,\s*(?:và|and)\s+|\s+(?:cùng với|cùng|và|with|featuring|feat\.?|ft\.?|&|x)\s+|\s*,\s*|\s*\(\s*(?:cùng với|featuring|feat\.?|ft\.?)\s+|\s*\)\s*)/i;

const HAS_COLLAB_CONNECTOR_RE =
  /(?:\s+(?:cùng với|và|with|featuring|feat\.?|ft\.?|&|x)\s+|,|\(\s*(?:cùng với|feat\.?|ft\.?)\s+)/i;

function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanArtistToken(raw: string): string {
  return raw
    .replace(/^[\s()[\]•·\-–—:,]+/, "")
    .replace(/[\s()[\]•·\-–—:,]+$/, "")
    .replace(/^(?:cùng với|với|và|ft\.?|feat\.?|featuring)\s+/i, "")
    .trim();
}

function splitArtistString(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const parts = raw
    .split(COLLAB_SPLIT_RE)
    .map(cleanArtistToken)
    .filter((name) => name.length > 0 && name.length <= 60);
  return parts;
}

function extractFeaturedFromTitle(title: string | null | undefined): string[] {
  if (!title) return [];
  const match = title.match(
    /(?:[(\[]|\s)(?:cùng với|với|with|ft\.?|feat\.?|featuring)\s+([^()[\]]+?)(?:[)\]]|$)/i,
  );
  if (!match?.[1]) return [];
  return splitArtistString(match[1]);
}

export interface ParsedTitleFeat {
  mainTitle: string;
  featuredArtists: string[];
  wrappedInParens: boolean;
  trailingText: string;
}

/**
 * Extracts clickable featured artists from a song title such as:
 * - "Hãy Trao Cho Anh (feat. Snoop Dogg)"
 * - "Mới Em (cùng với Mcee Blue)"
 * - "Lạc Trôi ft. Artist A, Artist B"
 * Returns `featuredArtists: []` when the title has no featured artist credit.
 */
export function parseTrackTitleWithFeat(title: string): ParsedTitleFeat {
  const trimmed = title.trim();
  if (!trimmed) {
    return { mainTitle: "", featuredArtists: [], wrappedInParens: false, trailingText: "" };
  }

  // 1. Parenthesized or bracketed feat: "(cùng với X)", "(feat. X, Y)", "[ft. X]"
  const parenRe = /\s*([(\[])\s*(?:cùng với|với|with|featuring|feat\.?|ft\.?)\s+([^()[\]]+?)\s*[)\]]/i;
  const parenMatch = parenRe.exec(trimmed);
  if (parenMatch && parenMatch.index > 0 && parenMatch[2]) {
    const names = splitArtistString(parenMatch[2]);
    if (names.length > 0) {
      const mainTitle = trimmed.slice(0, parenMatch.index).trim();
      const trailingText = trimmed.slice(parenMatch.index + parenMatch[0].length);
      return {
        mainTitle,
        featuredArtists: names,
        wrappedInParens: true,
        trailingText,
      };
    }
  }

  // 2. Inline unparenthesized feat: "Song Title ft. X, Y" or "Song Title feat. X"
  const inlineRe = /\s+(?:cùng với|featuring|feat\.?|ft\.?)\s+([^()[\]]+)$/i;
  const inlineMatch = inlineRe.exec(trimmed);
  if (inlineMatch && inlineMatch.index > 0 && inlineMatch[1]) {
    const names = splitArtistString(inlineMatch[1]);
    if (names.length > 0) {
      return {
        mainTitle: trimmed.slice(0, inlineMatch.index).trim(),
        featuredArtists: names,
        wrappedInParens: false,
        trailingText: "",
      };
    }
  }

  return {
    mainTitle: trimmed,
    featuredArtists: [],
    wrappedInParens: false,
    trailingText: "",
  };
}

export interface ParsedArtistCredits {
  artists: string[];
  albumIsArtistCredits: boolean;
}

export function parseTrackArtistCredits(input: {
  artistName: string;
  albumTitle?: string | null;
  trackTitle?: string | null;
}): ParsedArtistCredits {
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushArtist = (name: string) => {
    const cleaned = cleanArtistToken(name);
    if (!cleaned) return;
    const key = normalizeKey(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key);
    ordered.push(cleaned);
  };

  const baseArtistNorm = normalizeKey(input.artistName);
  const albumRaw = (input.albumTitle ?? "").trim();
  const albumNorm = normalizeKey(albumRaw);

  // Detect when YouTube Music placed the artist collaboration string (or a dangling connector
  // like "và" / "&" from legacy cached items) inside albumTitle.
  let albumIsArtistCredits = false;
  const isStandaloneConnector =
    /^(?:và|cùng với|cùng|với|and|with|ft\.?|feat\.?|featuring|&|,|x)$/i.test(
      albumRaw,
    );
  if (albumRaw && isStandaloneConnector) {
    albumIsArtistCredits = true;
  } else if (albumRaw && baseArtistNorm) {
    if (albumNorm === baseArtistNorm) {
      albumIsArtistCredits = true;
    } else if (
      HAS_COLLAB_CONNECTOR_RE.test(albumRaw) &&
      albumNorm.includes(baseArtistNorm)
    ) {
      albumIsArtistCredits = true;
    }
  }

  if (
    albumIsArtistCredits &&
    !isStandaloneConnector &&
    albumRaw &&
    albumNorm !== baseArtistNorm
  ) {
    // Preserve YouTube Music's primary credit order (e.g., "Trúc Nhân" then "Wren Evans")
    for (const part of splitArtistString(albumRaw)) {
      pushArtist(part);
    }
  }

  for (const part of splitArtistString(input.artistName)) {
    pushArtist(part);
  }

  for (const feat of extractFeaturedFromTitle(input.trackTitle)) {
    pushArtist(feat);
  }

  if (ordered.length === 0 && input.artistName.trim()) {
    ordered.push(input.artistName.trim());
  }

  return {
    artists: ordered,
    albumIsArtistCredits,
  };
}

/**
 * Normalizes raw Vietnamese/English collaboration strings to "A ft. B, C"
 * for plain-text contexts like headers and tooltips.
 */
export function formatCollabText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || !HAS_COLLAB_CONNECTOR_RE.test(trimmed)) {
    return trimmed;
  }

  // If it's a song title with parenthetical "(cùng với ...)" or "(feat. ...)", normalize inside parens
  if (/\(\s*(?:cùng với|feat\.?|featuring)\s+/i.test(trimmed)) {
    return trimmed.replace(
      /\(\s*(?:cùng với|feat\.?|featuring)\s+([^)]+)\)/gi,
      (_full, inner: string) => {
        const names = splitArtistString(inner);
        return names.length > 0 ? `(ft. ${names.join(", ")})` : _full;
      },
    );
  }

  const names = splitArtistString(trimmed);
  if (names.length <= 1) return trimmed;
  return `${names[0]} ft. ${names.slice(1).join(", ")}`;
}
