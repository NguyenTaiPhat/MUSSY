import type { SyncedLyricLine, SyncedLyricWord } from "@/types/player";

const LEADING_TIMESTAMP_RE = /^\s*\[(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?\]/;
const INLINE_WORD_TAG_RE = /<(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?>/g;
const YRC_LINE_RE = /^\s*\[(\d+),(\d+)\](.+)$/;
const YRC_WORD_TAG_RE = /\((\d+),(\d+),(-?\d+)\)/g;
const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const TRAILING_PUNCT_RE = /^[.,!?;:'"’”)）\]】…」』~、。！？]+$/;

function toMs(minutes: number, seconds: number, frac?: string): number {
  const millis = frac ? Number(frac.padEnd(3, "0").slice(0, 3)) : 0;
  return minutes * 60_000 + seconds * 1000 + millis;
}

function splitChunkTextAndSuffix(rawChunk: string): {
  leadingSpaces: string;
  body: string;
  suffix: string;
} {
  const leadMatch = rawChunk.match(/^\s+/);
  const leadingSpaces = leadMatch ? leadMatch[0] : "";
  const afterLead = leadingSpaces ? rawChunk.slice(leadingSpaces.length) : rawChunk;
  const trailMatch = afterLead.match(/\s+$/);
  const suffix = trailMatch ? trailMatch[0] : "";
  const body = suffix ? afterLead.slice(0, afterLead.length - suffix.length) : afterLead;
  return { leadingSpaces, body, suffix };
}

/**
 * Splits display lyric text into syllable/word tokens without splitting Latin diacritics,
 * while separating CJK/kana/hangul characters individually so karaoke sweeps smoothly.
 */
export function tokenizeTextForKaraoke(
  text: string,
): Array<{ text: string; suffix: string; weight: number }> {
  const tokens: Array<{ text: string; suffix: string; weight: number }> = [];
  const trimmed = text.trim();
  if (!trimmed) return tokens;

  const chunkRe = /(\S+)(\s*)/g;
  let match: RegExpExecArray | null;
  while ((match = chunkRe.exec(trimmed)) !== null) {
    const wordChunk = match[1] ?? "";
    const trailingSpace = match[2] ?? "";
    if (!wordChunk) continue;

    if (!CJK_CHAR_RE.test(wordChunk)) {
      tokens.push({
        text: wordChunk,
        suffix: trailingSpace,
        weight: computeTokenWeight(wordChunk),
      });
      continue;
    }

    // Split mixed CJK + Latin chunks cleanly, keeping trailing punctuation on the previous token
    const subTokens: string[] = [];
    let latinBuffer = "";
    for (const ch of Array.from(wordChunk)) {
      if (CJK_CHAR_RE.test(ch)) {
        if (latinBuffer) {
          subTokens.push(latinBuffer);
          latinBuffer = "";
        }
        subTokens.push(ch);
      } else if (TRAILING_PUNCT_RE.test(ch) && subTokens.length > 0 && !latinBuffer) {
        const lastIdx = subTokens.length - 1;
        subTokens[lastIdx] = `${subTokens[lastIdx]}${ch}`;
      } else {
        latinBuffer += ch;
      }
    }
    if (latinBuffer) {
      subTokens.push(latinBuffer);
    }

    subTokens.forEach((part, idx) => {
      tokens.push({
        text: part,
        suffix: idx === subTokens.length - 1 ? trailingSpace : "",
        weight: computeTokenWeight(part),
      });
    });
  }

  return tokens;
}

function computeTokenWeight(token: string): number {
  const core = token.replace(/[.,!?;:'"’”)）\]】…」』~、。！？]/g, "");
  const chars = Array.from(core);
  let weight: number;
  if (chars.some((c) => CJK_CHAR_RE.test(c))) {
    weight = Math.max(1.2, chars.length * 1.45);
  } else {
    // Balanced weight for tonal 1-syllable Vietnamese words and multi-syllable English words
    weight = Math.max(1, Math.min(3.5, 0.72 + chars.length * 0.14));
  }
  if (/[.,!?…、。！？]$/.test(token)) {
    weight += /[,.、]$/.test(token) ? 0.35 : 0.6;
  }
  return weight;
}

function distributeSpanAcrossTokens(
  tokens: Array<{ text: string; suffix: string; weight: number }>,
  startMs: number,
  endMs: number,
): SyncedLyricWord[] {
  if (tokens.length === 0) return [];
  const safeStart = Math.max(0, Math.round(startMs));
  const safeEnd = Math.max(safeStart, Math.round(endMs));
  const span = safeEnd - safeStart;
  const totalWeight = tokens.reduce((sum, tok) => sum + tok.weight, 0) || tokens.length;

  let cursor = safeStart;
  let weightAcc = 0;
  return tokens.map((tok, idx) => {
    weightAcc += tok.weight;
    const wStart = cursor;
    const wEnd =
      idx === tokens.length - 1
        ? safeEnd
        : Math.max(wStart, Math.round(safeStart + (span * weightAcc) / totalWeight));
    cursor = wEnd;
    return {
      startMs: wStart,
      endMs: wEnd,
      text: tok.text,
      ...(tok.suffix ? { suffix: tok.suffix } : {}),
    };
  });
}

function parseYrcLine(rawLine: string): SyncedLyricLine | null {
  const match = rawLine.match(YRC_LINE_RE);
  if (!match) return null;

  const lineStartMs = Number(match[1]);
  const lineDurMs = Number(match[2]);
  const body = match[3] ?? "";
  if (!Number.isFinite(lineStartMs) || !Number.isFinite(lineDurMs)) {
    return null;
  }

  YRC_WORD_TAG_RE.lastIndex = 0;
  const tagMatches: Array<{ startMs: number; durMs: number; index: number; endIndex: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = YRC_WORD_TAG_RE.exec(body)) !== null) {
    tagMatches.push({
      startMs: Number(m[1]),
      durMs: Number(m[2]),
      index: m.index,
      endIndex: m.index + m[0].length,
    });
  }
  if (tagMatches.length === 0) return null;

  const words: SyncedLyricWord[] = [];
  for (let i = 0; i < tagMatches.length; i++) {
    const tag = tagMatches[i]!;
    const nextStartIdx =
      i + 1 < tagMatches.length ? tagMatches[i + 1]!.index : body.length;
    const rawChunk = body.slice(tag.endIndex, nextStartIdx);
    const { leadingSpaces, body: chunkBody, suffix } = splitChunkTextAndSuffix(rawChunk);

    if (leadingSpaces && words.length > 0) {
      const prev = words[words.length - 1]!;
      prev.suffix = `${prev.suffix ?? ""}${leadingSpaces}`;
    }

    if (!chunkBody) {
      if (suffix && words.length > 0) {
        const prev = words[words.length - 1]!;
        prev.suffix = `${prev.suffix ?? ""}${suffix}`;
      }
      continue;
    }

    const wStart = Math.max(0, tag.startMs);
    const wEnd = wStart + Math.max(0, tag.durMs);
    const subTokens = /\s/.test(chunkBody)
      ? tokenizeTextForKaraoke(chunkBody)
      : [{ text: chunkBody, suffix: "", weight: 1 }];

    if (subTokens.length === 1) {
      words.push({
        startMs: wStart,
        endMs: wEnd,
        text: subTokens[0]!.text,
        ...(suffix ? { suffix } : {}),
      });
    } else {
      const distributed = distributeSpanAcrossTokens(subTokens, wStart, wEnd);
      if (suffix && distributed.length > 0) {
        const last = distributed[distributed.length - 1]!;
        last.suffix = `${last.suffix ?? ""}${suffix}`;
      }
      words.push(...distributed);
    }
  }

  const text = words
    .map((w) => `${w.text}${w.suffix ?? ""}`)
    .join("")
    .trim();
  if (!text) return null;

  const lastWordEnd = words[words.length - 1]?.endMs ?? lineStartMs;
  const endTimeMs =
    lineDurMs > 0
      ? Math.max(lineStartMs + lineDurMs, lastWordEnd)
      : Math.max(lineStartMs, lastWordEnd);

  return {
    timeMs: lineStartMs,
    text,
    endTimeMs,
    words,
    wordTimingSource: "exact",
  };
}

function parseEnhancedLrcSegments(
  remaining: string,
  lineStartMs: number,
): {
  text: string;
  segments: Array<{ startMs: number; endMs: number | null; body: string; suffix: string }>;
} | null {
  INLINE_WORD_TAG_RE.lastIndex = 0;
  const matches: Array<{ timeMs: number; index: number; endIndex: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = INLINE_WORD_TAG_RE.exec(remaining)) !== null) {
    matches.push({
      timeMs: toMs(Number(m[1]), Number(m[2]), m[3]),
      index: m.index,
      endIndex: m.index + m[0].length,
    });
  }
  if (matches.length === 0) return null;

  const rawSegments: Array<{
    startMs: number;
    endMs: number | null;
    body: string;
    suffix: string;
  }> = [];

  // Handle text appearing between `[mm:ss.xx]` and first `<mm:ss.xx>` tag
  if (matches[0]!.index > 0) {
    const prefixChunk = remaining.slice(0, matches[0]!.index);
    const { body, suffix } = splitChunkTextAndSuffix(prefixChunk);
    if (body) {
      rawSegments.push({
        startMs: lineStartMs,
        endMs: matches[0]!.timeMs,
        body,
        suffix,
      });
    }
  }

  for (let i = 0; i < matches.length; i++) {
    const tag = matches[i]!;
    const nextMatch = i + 1 < matches.length ? matches[i + 1]! : null;
    const rawChunk = remaining.slice(tag.endIndex, nextMatch ? nextMatch.index : remaining.length);
    const { leadingSpaces, body, suffix } = splitChunkTextAndSuffix(rawChunk);

    if (leadingSpaces && rawSegments.length > 0) {
      rawSegments[rawSegments.length - 1]!.suffix += leadingSpaces;
    }
    if (!body) {
      if (suffix && rawSegments.length > 0) {
        rawSegments[rawSegments.length - 1]!.suffix += suffix;
      }
      continue;
    }

    rawSegments.push({
      startMs: tag.timeMs,
      endMs: nextMatch ? nextMatch.timeMs : null,
      body,
      suffix,
    });
  }

  const text = rawSegments
    .map((s) => `${s.body}${s.suffix}`)
    .join("")
    .trim();
  if (!text) return null;

  // If the line ended with an explicit closing timestamp tag (empty body after last tag), attach its endMs
  const lastTag = matches[matches.length - 1]!;
  const trailingAfterLast = remaining.slice(lastTag.endIndex).trim();
  if (!trailingAfterLast && rawSegments.length > 0) {
    const lastSeg = rawSegments[rawSegments.length - 1]!;
    if (lastSeg.endMs === null || lastTag.timeMs >= lastSeg.startMs) {
      lastSeg.endMs = Math.max(lastSeg.startMs, lastTag.timeMs);
    }
  }

  return { text, segments: rawSegments };
}

function buildExactWordsFromEnhancedSegments(
  segments: Array<{ startMs: number; endMs: number | null; body: string; suffix: string }>,
  shiftMs: number,
  fallbackLineEndMs: number,
): { words: SyncedLyricWord[]; endTimeMs: number } {
  const words: SyncedLyricWord[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const shiftedStart = Math.max(0, seg.startMs + shiftMs);
    const rawEnd =
      seg.endMs !== null
        ? Math.max(shiftedStart, seg.endMs + shiftMs)
        : Math.max(shiftedStart + 350, fallbackLineEndMs);

    const subTokens = /\s/.test(seg.body)
      ? tokenizeTextForKaraoke(seg.body)
      : [{ text: seg.body, suffix: "", weight: 1 }];

    if (subTokens.length === 1) {
      words.push({
        startMs: shiftedStart,
        endMs: rawEnd,
        text: subTokens[0]!.text,
        ...(seg.suffix ? { suffix: seg.suffix } : {}),
      });
    } else {
      const distributed = distributeSpanAcrossTokens(subTokens, shiftedStart, rawEnd);
      if (seg.suffix && distributed.length > 0) {
        const last = distributed[distributed.length - 1]!;
        last.suffix = `${last.suffix ?? ""}${seg.suffix}`;
      }
      words.push(...distributed);
    }
  }

  const endTimeMs = words[words.length - 1]?.endMs ?? fallbackLineEndMs;
  return { words, endTimeMs };
}

/**
 * Checks whether raw lyrics text contains word-level karaoke timing tags
 * (Enhanced LRC `<mm:ss.xx>` or NetEase YRC `[lineStart,dur](wordStart,dur,0)`).
 */
export function hasExactWordTimingTags(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
      continue;
    }
    if (YRC_LINE_RE.test(trimmed)) {
      return true;
    }
    if (LEADING_TIMESTAMP_RE.test(trimmed) && /<\d{1,3}:[0-5]\d(?:\.\d{1,3})?>/.test(trimmed)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes natural singing bounds and proportional per-word timings for a line-level LRC row.
 * Caps phrase duration so instrumental interludes never drag the final word across long gaps.
 */
export function buildEstimatedLineWords(
  text: string,
  lineStartMs: number,
  nextLineTimeMs: number | null,
  fallbackTrackDurationMs?: number | null,
): { endTimeMs: number; words: SyncedLyricWord[] } {
  const tokens = tokenizeTextForKaraoke(text);
  const safeStart = Math.max(0, Math.round(lineStartMs));
  if (tokens.length === 0) {
    return { endTimeMs: safeStart, words: [] };
  }

  const totalWeight = tokens.reduce((sum, tok) => sum + tok.weight, 0) || tokens.length;
  const naturalMaxMs = Math.max(2200, Math.min(10_500, totalWeight * 540 + 1200));

  let hardLimitMs: number;
  if (nextLineTimeMs !== null && nextLineTimeMs > safeStart) {
    hardLimitMs = nextLineTimeMs - safeStart;
  } else if (
    typeof fallbackTrackDurationMs === "number" &&
    Number.isFinite(fallbackTrackDurationMs) &&
    fallbackTrackDurationMs > safeStart
  ) {
    hardLimitMs = Math.min(fallbackTrackDurationMs - safeStart, naturalMaxMs);
  } else {
    hardLimitMs = Math.max(2000, Math.min(8500, totalWeight * 480 + 800));
  }

  const breathGapMs =
    nextLineTimeMs !== null && hardLimitMs > 1600
      ? Math.min(260, hardLimitMs * 0.08)
      : 0;
  const targetSpanMs = Math.min(hardLimitMs - breathGapMs, naturalMaxMs);
  const safeSpanMs = Math.min(
    hardLimitMs,
    Math.max(Math.min(hardLimitMs, 350), targetSpanMs),
  );
  const endTimeMs = Math.round(safeStart + safeSpanMs);

  return {
    endTimeMs,
    words: distributeSpanAcrossTokens(tokens, safeStart, endTimeMs),
  };
}

/**
 * Enriches parsed synced lines so every line has Karaoke word timings:
 * - Lines with exact YRC or Enhanced LRC word timing preserve their exact words (`wordTimingSource: "exact"`).
 * - Line-level LRC rows receive intelligent estimated word timings (`wordTimingSource: "estimated"`).
 */
export function ensureKaraokeLines(
  lines: SyncedLyricLine[],
  trackDurationSec?: number | null,
): SyncedLyricLine[] {
  if (lines.length === 0) return [];
  const fallbackTrackDurationMs =
    typeof trackDurationSec === "number" &&
    Number.isFinite(trackDurationSec) &&
    trackDurationSec > 0
      ? trackDurationSec * 1000
      : null;

  return lines.map((line, idx) => {
    const nextLineTimeMs =
      idx + 1 < lines.length ? lines[idx + 1]!.timeMs : null;

    if (line.words && line.words.length > 0 && line.wordTimingSource === "exact") {
      const estimatedTailEnd = buildEstimatedLineWords(
        line.text,
        line.timeMs,
        nextLineTimeMs,
        fallbackTrackDurationMs,
      ).endTimeMs;
      const lastWord = line.words[line.words.length - 1]!;
      const words = line.words.map((w, wIdx) => {
        if (wIdx === line.words!.length - 1 && w.endMs <= w.startMs && estimatedTailEnd > w.startMs) {
          return { ...w, endMs: estimatedTailEnd };
        }
        return w;
      });
      const resolvedEndMs =
        typeof line.endTimeMs === "number" && line.endTimeMs > line.timeMs
          ? line.endTimeMs
          : Math.max(lastWord.endMs, estimatedTailEnd);

      return {
        ...line,
        endTimeMs: resolvedEndMs,
        words,
        wordTimingSource: "exact",
      };
    }

    const estimated = buildEstimatedLineWords(
      line.text,
      line.timeMs,
      nextLineTimeMs,
      fallbackTrackDurationMs,
    );
    return {
      ...line,
      endTimeMs: estimated.endTimeMs,
      words: estimated.words,
      wordTimingSource: "estimated",
    };
  });
}

/**
 * Returns normalized sweep progress `[0, 1]` for a single karaoke word at `positionMs`.
 */
export function computeKaraokeWordProgress(
  word: Pick<SyncedLyricWord, "startMs" | "endMs">,
  positionMs: number,
): number {
  if (positionMs < word.startMs) return 0;
  const span = word.endMs - word.startMs;
  if (span <= 0) {
    return 1;
  }
  if (positionMs >= word.endMs) return 1;
  return Math.max(0, Math.min(1, (positionMs - word.startMs) / span));
}

/**
 * Parses an LRC, Enhanced LRC (`<mm:ss.xx>`), or NetEase YRC (`[start,dur](start,dur,0)`)
 * string into ascending timestamped lyric lines.
 * Standard line-level LRC rows preserve the exact `{ timeMs, text }` shape.
 */
export function parseLrc(lrc: string): SyncedLyricLine[] {
  if (!lrc || !lrc.trim()) {
    return [];
  }

  interface PendingEnhancedEntry {
    timeMs: number;
    text: string;
    primaryTimeMs: number;
    segments: Array<{ startMs: number; endMs: number | null; body: string; suffix: string }>;
  }

  const lines: SyncedLyricLine[] = [];
  const pendingEnhanced: Array<{ lineIdx: number; entry: PendingEnhancedEntry }> = [];

  for (const rawLine of lrc.split(/\r?\n/)) {
    const trimmedRaw = rawLine.trim();
    if (!trimmedRaw) continue;
    if (trimmedRaw.startsWith("{") && trimmedRaw.endsWith("}")) {
      continue;
    }

    const yrcParsed = parseYrcLine(trimmedRaw);
    if (yrcParsed) {
      lines.push(yrcParsed);
      continue;
    }

    let remaining = rawLine;
    const timestamps: number[] = [];

    while (true) {
      const match = remaining.match(LEADING_TIMESTAMP_RE);
      if (!match) break;

      timestamps.push(toMs(Number(match[1]), Number(match[2]), match[3]));
      remaining = remaining.slice(match[0].length);
    }

    if (timestamps.length === 0) continue;

    const primaryTimeMs = timestamps[0]!;
    const enhanced = parseEnhancedLrcSegments(remaining, primaryTimeMs);
    if (enhanced) {
      for (const timeMs of timestamps) {
        const lineIdx = lines.length;
        lines.push({
          timeMs,
          text: enhanced.text,
          wordTimingSource: "exact",
        });
        pendingEnhanced.push({
          lineIdx,
          entry: {
            timeMs,
            text: enhanced.text,
            primaryTimeMs,
            segments: enhanced.segments,
          },
        });
      }
      continue;
    }

    const text = remaining.trim();
    if (!text) continue;

    for (const timeMs of timestamps) {
      lines.push({ timeMs, text });
    }
  }

  // Build ordered index map before sorting so pendingEnhanced references resolve to next line timestamps
  const indexed = lines.map((line, origIdx) => ({ line, origIdx }));
  indexed.sort((a, b) => a.line.timeMs - b.line.timeMs);

  if (pendingEnhanced.length > 0) {
    const sortedPosByOrig = new Map<number, number>();
    indexed.forEach((item, sortedIdx) => {
      sortedPosByOrig.set(item.origIdx, sortedIdx);
    });

    for (const pending of pendingEnhanced) {
      const sortedIdx = sortedPosByOrig.get(pending.lineIdx) ?? 0;
      const nextLine = indexed[sortedIdx + 1]?.line ?? null;
      const fallbackEndMs = buildEstimatedLineWords(
        pending.entry.text,
        pending.entry.timeMs,
        nextLine ? nextLine.timeMs : null,
      ).endTimeMs;

      const shiftMs = pending.entry.timeMs - pending.entry.primaryTimeMs;
      const built = buildExactWordsFromEnhancedSegments(
        pending.entry.segments,
        shiftMs,
        fallbackEndMs,
      );
      const targetLine = indexed[sortedIdx]!.line;
      targetLine.endTimeMs = built.endTimeMs;
      targetLine.words = built.words;
      targetLine.wordTimingSource = "exact";
    }
  }

  return indexed.map((item) => item.line);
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

/**
 * Computes manual `offsetSec` for 1-Tap Anchor Sync when the user locks a lyric line
 * (`lineTimeMs`) to the current playback position (`currentPositionMs`).
 * Snaps to 0.05s precision and clamps to [-45, 45] seconds (1:1 with Mussy Android).
 */
export function computeAnchorOffsetSec(
  currentPositionMs: number,
  lineTimeMs: number,
): number {
  if (!Number.isFinite(currentPositionMs) || !Number.isFinite(lineTimeMs)) {
    return 0;
  }
  const rawSec = (currentPositionMs - lineTimeMs) / 1000;
  const snapped = Math.round(rawSec * 20) / 20;
  const clamped = Math.max(-45, Math.min(45, snapped));
  return Math.abs(clamped) < 0.025 ? 0 : clamped;
}

/**
 * Formats a lyrics sync offset in seconds with 0.05s-safe precision (e.g. "+1.25s", "-0.30s", "0.00s").
 */
export function formatLyricsOffsetSec(offsetSec: number): string {
  if (!Number.isFinite(offsetSec) || Math.abs(offsetSec) < 0.025) {
    return "0.00s";
  }
  return offsetSec > 0
    ? `+${offsetSec.toFixed(2)}s`
    : `${offsetSec.toFixed(2)}s`;
}
