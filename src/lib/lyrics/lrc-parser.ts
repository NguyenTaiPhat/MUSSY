import type { SyncedLyricLine } from "@/types/player";

const LEADING_TIMESTAMP_RE = /^\s*\[(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?\]/;

/**
 * Parses an LRC-formatted string into ascending timestamped lyric lines.
 * Supports multiple timestamps per line, centisecond/millisecond decimals,
 * CRLF/LF line endings, and ignores metadata ID tags or empty lines.
 */
export function parseLrc(lrc: string): SyncedLyricLine[] {
  if (!lrc || !lrc.trim()) {
    return [];
  }

  const lines: SyncedLyricLine[] = [];

  for (const rawLine of lrc.split(/\r?\n/)) {
    let remaining = rawLine;
    const timestamps: number[] = [];

    while (true) {
      const match = remaining.match(LEADING_TIMESTAMP_RE);
      if (!match) break;

      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const frac = match[3];
      const millis = frac ? Number(frac.padEnd(3, "0").slice(0, 3)) : 0;

      timestamps.push(minutes * 60_000 + seconds * 1000 + millis);
      remaining = remaining.slice(match[0].length);
    }

    if (timestamps.length === 0) continue;

    const text = remaining.trim();
    if (!text) continue;

    for (const timeMs of timestamps) {
      lines.push({ timeMs, text });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

/**
 * Finds the active lyric line index for a playback position in milliseconds.
 * Returns -1 when there are no lines or playback is before the first line.
 */
export function findActiveLyricIndex(
  lines: SyncedLyricLine[],
  positionMs: number,
): number {
  const first = lines[0];
  if (!first || positionMs < first.timeMs) {
    return -1;
  }

  let low = 0;
  let high = lines.length - 1;
  let activeIndex = -1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const candidate = lines[mid];
    if (!candidate) break;

    if (candidate.timeMs <= positionMs) {
      activeIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return activeIndex;
}
