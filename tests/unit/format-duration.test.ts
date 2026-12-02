import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/utils/format-duration";
import { cn } from "@/lib/utils/cn";

describe("formatDuration", () => {
  it("formats zero and negative/non-finite numbers as 00:00", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(-5)).toBe("00:00");
    expect(formatDuration(Number.NaN)).toBe("00:00");
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe("00:00");
  });

  it("formats seconds under one hour as MM:SS with zero padding", () => {
    expect(formatDuration(7)).toBe("00:07");
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(222.9)).toBe("03:42");
  });

  it("formats durations of one hour or longer as H:MM:SS", () => {
    expect(formatDuration(3600)).toBe("1:00:00");
    expect(formatDuration(3849)).toBe("1:04:09");
  });
});

describe("cn", () => {
  it("joins truthy class names and drops falsy values", () => {
    expect(cn("px-4", false && "hidden", undefined, null, "py-2")).toBe(
      "px-4 py-2",
    );
  });
});
