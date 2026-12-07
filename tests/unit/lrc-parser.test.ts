import { describe, expect, it } from "vitest";
import {
  buildKaraokeWordGradient,
  resolveInterpolatedEffectiveMs,
} from "@/lib/lyrics/karaoke-clock";
import {
  computeKaraokeWordProgress,
  ensureKaraokeLines,
  findActiveLyricIndex,
  hasExactWordTimingTags,
  parseLrc,
} from "@/lib/lyrics/lrc-parser";

describe("parseLrc", () => {
  it("parses centisecond timestamps and trims lyric text", () => {
    const input = "[00:00.00] Tape reels spinning\n[00:04.25] Warm overtones settle";

    expect(parseLrc(input)).toEqual([
      { timeMs: 0, text: "Tape reels spinning" },
      { timeMs: 4250, text: "Warm overtones settle" },
    ]);
  });

  it("handles CRLF newlines, single-digit minutes, omitted decimals, and millisecond decimals", () => {
    const input = [
      "[0:05] Opening breath",
      "[01:02.5] Half second line",
      "[01:02.05] Fifty millisecond line",
      "[01:02.123] Precise millisecond line",
    ].join("\r\n");

    expect(parseLrc(input)).toEqual([
      { timeMs: 5000, text: "Opening breath" },
      { timeMs: 62050, text: "Fifty millisecond line" },
      { timeMs: 62123, text: "Precise millisecond line" },
      { timeMs: 62500, text: "Half second line" },
    ]);
  });

  it("expands multiple timestamps on one line and sorts ascending by timeMs", () => {
    const input = [
      "[01:02.50][00:12.00] Chorus line",
      "[00:04.00] Verse line",
    ].join("\n");

    expect(parseLrc(input)).toEqual([
      { timeMs: 4000, text: "Verse line" },
      { timeMs: 12000, text: "Chorus line" },
      { timeMs: 62500, text: "Chorus line" },
    ]);
  });

  it("ignores LRC metadata ID tags and empty lyric lines", () => {
    const input = [
      "[ar:Kuro Tape Ensemble]",
      "[ti:Tape Horizon]",
      "[al:Midnight Console]",
      "[by:Mussy]",
      "[offset:+500]",
      "[00:01.00]   ",
      "[00:03.00]",
      "[00:05.00] [Intro] Signal locked",
    ].join("\n");

    expect(parseLrc(input)).toEqual([
      { timeMs: 5000, text: "[Intro] Signal locked" },
    ]);
  });

  it("returns an empty array for blank input", () => {
    expect(parseLrc("")).toEqual([]);
    expect(parseLrc("   \r\n  ")).toEqual([]);
  });
});

describe("findActiveLyricIndex", () => {
  const lines = [
    { timeMs: 1000, text: "First" },
    { timeMs: 4000, text: "Second" },
    { timeMs: 8500, text: "Third" },
  ];

  it("returns -1 when lines is empty or position is before the first line", () => {
    expect(findActiveLyricIndex([], 0)).toBe(-1);
    expect(findActiveLyricIndex(lines, -500)).toBe(-1);
    expect(findActiveLyricIndex(lines, 999)).toBe(-1);
  });

  it("returns the active line index at exact boundaries and between timestamps", () => {
    expect(findActiveLyricIndex(lines, 1000)).toBe(0);
    expect(findActiveLyricIndex(lines, 3999)).toBe(0);
    expect(findActiveLyricIndex(lines, 4000)).toBe(1);
    expect(findActiveLyricIndex(lines, 8499)).toBe(1);
    expect(findActiveLyricIndex(lines, 8500)).toBe(2);
    expect(findActiveLyricIndex(lines, 90000)).toBe(2);
  });

  it("returns the largest matching index when duplicate timestamps exist", () => {
    const duplicated = [
      { timeMs: 2000, text: "Line A" },
      { timeMs: 2000, text: "Line B" },
      { timeMs: 6000, text: "Line C" },
    ];

    expect(findActiveLyricIndex(duplicated, 2000)).toBe(1);
  });
});

describe("Karaoke word-timing parsers and hybrid estimation (Hướng A)", () => {
  it("parses Enhanced LRC inline word timestamps and preserves shifted multi-timestamps", () => {
    const input = [
      "[00:10.00][00:40.00]<00:10.00>Anh <00:10.40>yêu <00:10.90>em",
      "[00:12.00]Simple line",
    ].join("\n");

    expect(hasExactWordTimingTags(input)).toBe(true);

    const parsed = parseLrc(input);
    expect(parsed).toHaveLength(3);

    expect(parsed[0]!.timeMs).toBe(10_000);
    expect(parsed[0]!.text).toBe("Anh yêu em");
    expect(parsed[0]!.wordTimingSource).toBe("exact");
    expect(parsed[0]!.words).toEqual([
      { startMs: 10_000, endMs: 10_400, text: "Anh", suffix: " " },
      { startMs: 10_400, endMs: 10_900, text: "yêu", suffix: " " },
      { startMs: 10_900, endMs: 11_840, text: "em" },
    ]);

    // Explicit closing inline timestamp overrides natural breath estimate
    const closed = parseLrc("[00:10.00]<00:10.00>Anh <00:10.50>ơi<00:11.20>");
    expect(closed[0]!.words).toEqual([
      { startMs: 10_000, endMs: 10_500, text: "Anh", suffix: " " },
      { startMs: 10_500, endMs: 11_200, text: "ơi" },
    ]);

    // Shifted repeat chorus at +30s
    expect(parsed[2]!.timeMs).toBe(40_000);
    expect(parsed[2]!.words?.[0]?.startMs).toBe(40_000);
    expect(parsed[2]!.words?.[1]?.startMs).toBe(40_400);
    expect(parsed[2]!.words?.[2]?.startMs).toBe(40_900);
  });

  it("parses NetEase YRC word-level lines and skips JSON metadata lines", () => {
    const input = [
      '{"t":0,"c":[{"tx":"Credit"}]}',
      "[11460,2730](11460,210,0)I (11670,180,0)do (11850,120,0)the (11970,540,0)same",
      "[14190,1900](14190,400,0)你(14590,500,0)好(15090,600,0)吗",
    ].join("\n");

    expect(hasExactWordTimingTags(input)).toBe(true);

    const parsed = parseLrc(input);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      timeMs: 11_460,
      endTimeMs: 14_190,
      text: "I do the same",
      wordTimingSource: "exact",
    });
    expect(parsed[0]!.words).toEqual([
      { startMs: 11_460, endMs: 11_670, text: "I", suffix: " " },
      { startMs: 11_670, endMs: 11_850, text: "do", suffix: " " },
      { startMs: 11_850, endMs: 11_970, text: "the", suffix: " " },
      { startMs: 11_970, endMs: 12_510, text: "same" },
    ]);

    // CJK characters join without bogus spaces
    expect(parsed[1]!.text).toBe("你好吗");
    expect(parsed[1]!.words).toHaveLength(3);
  });

  it("caps estimated line durations across long instrumental breaks without stretching words", () => {
    const lines = parseLrc([
      "[00:10.00]Em ơi",
      "[00:50.00]Câu sau nhạc dạo",
    ].join("\n"));

    const enriched = ensureKaraokeLines(lines, 180);
    expect(enriched[0]!.wordTimingSource).toBe("estimated");
    expect(enriched[0]!.words).toHaveLength(2);
    // Short 2-word phrase must finish well before the 40-second instrumental break ends
    expect(enriched[0]!.endTimeMs!).toBeGreaterThan(12_000);
    expect(enriched[0]!.endTimeMs!).toBeLessThan(20_000);
    expect(enriched[0]!.words![1]!.endMs).toBe(enriched[0]!.endTimeMs);

    // During instrumental break after phrase finishes, progress stays at 1.0 (100%)
    expect(computeKaraokeWordProgress(enriched[0]!.words![1]!, 28_000)).toBe(1);
  });

  it("builds valid boundary gradients and smooth monotonic clock interpolation", () => {
    expect(buildKaraokeWordGradient(0, "#ffffff", "rgba(255,255,255,0.4)")).toBe(
      "linear-gradient(90deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.4) 100%)",
    );
    expect(buildKaraokeWordGradient(1, "#ffffff", "rgba(255,255,255,0.4)")).toBe(
      "linear-gradient(90deg, #ffffff 0%, #ffffff 100%)",
    );
    expect(buildKaraokeWordGradient(0.5, "#ffffff", "#888888")).toContain("42.00%");

    // Monotonic guard avoids backward jitter during normal play, but allows backward seek (>300ms)
    expect(
      resolveInterpolatedEffectiveMs(
        {
          baseMs: 10_000,
          capturedAtPerf: 1000,
          lastPaintedEffectiveMs: 10_180,
          status: "playing",
          lineKey: "l1",
        },
        0,
        1050,
      ),
    ).toBe(10_180);

    expect(
      resolveInterpolatedEffectiveMs(
        {
          baseMs: 4_000,
          capturedAtPerf: 1000,
          lastPaintedEffectiveMs: 10_180,
          status: "playing",
          lineKey: "l1",
        },
        0,
        1020,
      ),
    ).toBe(4_020);
  });
});
