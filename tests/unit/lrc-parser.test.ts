import { describe, expect, it } from "vitest";
import { findActiveLyricIndex, parseLrc } from "@/lib/lyrics/lrc-parser";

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
