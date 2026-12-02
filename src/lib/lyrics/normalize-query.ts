export interface LyricsSearchCandidate {
  trackName: string;
  artistName: string;
}

const NOISE_BRACKETS_RE =
  /[\(\[][^)\]]*(?:official|video|audio|lyrics|lyric|mv|visualizer|hd|4k|remaster|live|version|sample|explicit|clean|prod\.|feat\.|ft\.|mix|radio\s*edit|slowed|reverb)[^)\]]*[\)\]]/gi;
const TRAILING_FEAT_RE = /\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i;
const ARTIST_TOPIC_RE = /\s+-\s*Topic$/i;
const EXTRA_SPACES_RE = /\s{2,}/g;
const ARTIST_SPLIT_RE = /\s*(?:,|&|\/|\bx\b|\bft\.?\b|\bfeat\.?\b|\bfeaturing\b|cùng với|và)\s*/i;

/**
 * Normalizes track titles and artist names for fuzzy comparison across
 * Vietnamese diacritics, punctuation, and casing differences.
 */
export function normalizeLyricsCompareText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(EXTRA_SPACES_RE, " ")
    .trim();
}

function hasWholePhraseMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  if (needle.length < 4) return false;
  return (
    haystack.startsWith(`${needle} `) ||
    haystack.endsWith(` ${needle}`) ||
    haystack.includes(` ${needle} `)
  );
}

function expandArtistTokens(rawArtist: string): string[] {
  const tokens = new Set<string>();
  const cleaned = cleanArtistName(rawArtist);
  for (const source of [rawArtist, cleaned]) {
    const full = normalizeLyricsCompareText(source);
    if (full) tokens.add(full);
    for (const part of source.split(ARTIST_SPLIT_RE)) {
      const normPart = normalizeLyricsCompareText(part);
      if (normPart) tokens.add(normPart);
    }
  }
  return Array.from(tokens);
}

export function isArtistMatch(
  expectedArtists: string[],
  candidateArtist: string,
): boolean {
  const actualTokens = expandArtistTokens(candidateArtist);
  if (actualTokens.length === 0) return false;

  for (const expectedRaw of expectedArtists) {
    const expectedTokens = expandArtistTokens(expectedRaw);
    for (const expected of expectedTokens) {
      for (const actual of actualTokens) {
        if (
          hasWholePhraseMatch(actual, expected) ||
          hasWholePhraseMatch(expected, actual)
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

export function isTitleMatch(
  expectedTitles: string[],
  candidateTitle: string,
): boolean {
  const actualClean = normalizeLyricsCompareText(cleanMetadataString(candidateTitle));
  const actualRaw = normalizeLyricsCompareText(candidateTitle);
  const actuals = [actualClean, actualRaw].filter(Boolean);
  if (actuals.length === 0) return false;

  for (const expectedRaw of expectedTitles) {
    const expectedClean = normalizeLyricsCompareText(cleanMetadataString(expectedRaw));
    const expectedNorm = normalizeLyricsCompareText(expectedRaw);
    for (const expected of [expectedClean, expectedNorm]) {
      if (!expected) continue;
      for (const actual of actuals) {
        if (
          actual === expected ||
          hasWholePhraseMatch(actual, expected) ||
          hasWholePhraseMatch(expected, actual)
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

export function cleanMetadataString(raw: string): string {
  return raw
    .replace(NOISE_BRACKETS_RE, " ")
    .replace(TRAILING_FEAT_RE, "")
    .replace(EXTRA_SPACES_RE, " ")
    .trim();
}

export function cleanArtistName(raw: string): string {
  return raw
    .replace(ARTIST_TOPIC_RE, "")
    .replace(/VEVO$/i, "")
    .replace(TRAILING_FEAT_RE, "")
    .replace(EXTRA_SPACES_RE, " ")
    .trim();
}

/**
 * Generates ordered `{ trackName, artistName }` candidates from noisy media titles
 * (e.g. YouTube `"Artist - Song Title (Official MV)" -> { trackName: "Song Title", artistName: "Artist" }`).
 */
export function buildLyricsCandidates(
  rawTitle: string,
  rawArtist: string,
): LyricsSearchCandidate[] {
  const candidates: LyricsSearchCandidate[] = [];
  const seen = new Set<string>();

  const push = (trackName: string, artistName: string) => {
    const t = trackName.trim();
    const a = artistName.trim();
    if (!t || !a) return;
    const key = `${t.toLowerCase()}::${a.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ trackName: t, artistName: a });
  };

  const cleanedTitle = cleanMetadataString(rawTitle);
  const cleanedArtist = cleanArtistName(rawArtist) || rawArtist.trim();

  push(rawTitle, rawArtist);
  push(cleanedTitle, cleanedArtist);

  // Split "Artist - Track Title" common on YouTube / SoundCloud / Archive uploads
  const dashSplit = cleanedTitle.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const left = dashSplit[0]?.trim() ?? "";
    const right = dashSplit.slice(1).join(" - ").trim();
    if (left && right) {
      push(right, cleanArtistName(left));
      push(left, cleanArtistName(right));
    }
  }

  return candidates;
}
